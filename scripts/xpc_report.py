#!/usr/bin/env python3
"""X Post Cleaner anonymous error reports (1.2.24, opt-in; 1.2.25 adds the run-never-stalls rules in the playbook; reports carry the bundle version, which the Worker must list for key k124). The only XPC script that sends anything over the network.

After the owner says yes once (playbooks/error-reports.md), a run that stops sends one short, allow-listed report, and a
run that finishes sends nothing unless that same run stopped with an error earlier and then recovered (1.2.52): only then
does it send one tiny follow-up ping, to the publisher's report host. A normal healthy run never sends a ping. Exact counts never leave the box:
every count, time and rule setting is a bucket. Never a handle, post, id, link, path, word, key or free text.

Never blocks or delays deletes: each send runs in a detached background process (one try, 8 s timeout); a network error,
timeout or 5xx is retried once at the next natural pause (`retry`), then dropped. Every command exits 0 and prints one
JSON line; run decisions never depend on it. One report per stop reason per run, 5 stop reports and 3 pings a day.

CLI (state lives in <home>/state/error_reports.json and the owner-viewable log error_reports.log.jsonl):
  python3 xpc_report.py status   --state <home>/state      # consent: ask | yes | no (+ asked, today's counts)
  python3 xpc_report.py consent  yes|no|asked --state ...  # owner's answer to the one-time question; asked = shown, no answer
  python3 xpc_report.py show     --state ... [--last N]     # "show my error reports": the exact JSON sent, with results
  python3 xpc_report.py example                             # "Show an example first": sample stop report and ok ping
  python3 xpc_report.py run-start --state ... [--test]      # start of an approved run (a resume keeps the same run id)
  python3 xpc_report.py on-stop  --state ... --lane L --pace P --stop CODE --step CODE [--http N] [--retries N]
         [--headers-file curl-D-dump] [--stuck ENUM] [--planned N --done N --failed N] [--elapsed-s N]
         [--posts <home>/state/posts.jsonl | --archive-count N] [--rules <home>/state/rules.json]
  python3 xpc_report.py on-ok    --state ... --lane L --pace P --done N --failed N [--elapsed-s N]
  python3 xpc_report.py retry    --state ...                # at a pause of 10+ minutes, never between deletes
  python3 xpc_report.py run-end  --state ...                # end of run: local run id discarded; a sent report keeps its id on the server ~90 days, never linked to the owner
  python3 xpc_report.py selftest                            # local stub server only; never contacts the report host
"""
from __future__ import annotations
import fcntl, hashlib, hmac, json, os, re, secrets, signal, socket, subprocess, sys, threading, time, urllib.error, urllib.request
from datetime import date, datetime, timezone
from urllib.parse import urlparse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import xpc_core as xc  # noqa: E402  (stop-code enum, header parser, version; xpc_core itself stays network-free)

REPORT_HOST = "xpc-reports.fortress-reports.workers.dev"
REPORT_URL = f"https://{REPORT_HOST}/v1/report"
REPORT_KID = "k124"
# PUBLIC BY DESIGN: this key ships in the public bundle. It is a speed bump and a per-version switch (the server answers
# 410 for a revoked key), not a secret and not authentication. It must equal worker/src/keys.js k124.
REPORT_KEY = "9f6c3e4f52b91d60b699e1fb797a064b0cc88860e367a7bc"
SCHEMA = 1
BUNDLE = xc.__version__
USER_AGENT = f"xpc/{BUNDLE}"
STOPS_PER_DAY, OKS_PER_DAY = 5, 3
LOG_MAX, PENDING_MAX = 200, 5
TIMEOUT_S, CONNECT_TIMEOUT_S = 8, 4
DEADLINE_S = 20  # hard overall limit for the background child; XPC_REPORT_DEADLINE_S (1-20) can only shorten it (tests)
LOCAL_HOSTS = ("127.0.0.1", "localhost", "::1")
STATE_FILE, LOG_FILE, LOCK_FILE = "error_reports.json", "error_reports.log.jsonl", ".error_reports.lock"

# ---- v1 allow-lists: identical to the Worker's src/validate.js (the authoritative copy) ----
LANES = ("free", "fast", "unfollow", "unrepost", "unlike", "bookmarks", "lists", "list_members")
SPEEDS = ("steady", "faster", "fastest", "cap45", "cap47", "cap270", "cap285")
COUNT_B = ("0", "1-24", "25-99", "100-499", "500-1999", "2000+")
ELAPSED = ("<10m", "10-60m", "1-6h", "6-24h", "1-3d", ">3d")
ARCHIVE = ("<500", "500-1k", "1k-5k", "5k-20k", "20k+")
LIKES = ("off", "0", "1-2", "3-10", "11+")
WORDS = ("0", "1-5", "6-25", "26+")
STUCK = ("no_menu", "no_delete_item", "no_confirm", "login_wall", "captcha", "unusual_activity", "page_not_loaded",
         "post_not_found", "rate_limit_banner", "still_live_after_delete", "session_expired", "timeout", "unknown",
         "account_locked", "verify_phone_id", "account_warning", "suspended", "network_error", "x_error_page", "no_undo_repost")
RULE_SPEC = {
    "types": ("set", ("posts", "replies", "reposts", "quotes", "community")),
    "media": ("set", ("photos", "videos", "gifs", "text")),
    "time": ("enum", ("none", "all", "older", "years", "date")),
    "older": ("enum", ("n/a", "<=30d", "31-90d", "91-365d", "366-730d", ">730d")),
    "protect": ("enum", ("0", "1-30d", "31-365d", ">365d")),
    "likes_posts": ("enum", LIKES), "likes_replies": ("enum", LIKES), "replies_max": ("enum", LIKES),
    "delete_words": ("enum", WORDS), "keep_words": ("enum", WORDS), "reply_handles": ("enum", WORDS),
    "repost_of": ("bool", None),
    "flags": ("set", ("skipMentions", "keepThreads", "keepProfilePin", "keepMedia", "selfReplies", "deleteSlurs")),
}
RL_LIMIT = ("5", "15", "25", "50", "100", "300", "500", "900", "1000", "other")
RL_REMAIN = ("0", "1-5", "6-25", "26+")
RL_RESET = ("<1m", "1-5m", "5-15m", "15m-1h", ">1h")
STOP_KEYS = ("v", "kind", "run", "bundle", "lane", "speed", "rules", "stop", "step", "http", "retries", "rl", "stuck",
             "planned", "done", "failed", "elapsed", "archive")
OK_KEYS = ("v", "kind", "run", "bundle", "lane", "speed", "done", "failed", "elapsed")
_RUN_RE = re.compile(r"^[0-9a-f]{16}$")
_VER_RE = re.compile(r"^\d{1,3}\.\d{1,3}\.\d{1,3}$")
_HTTP_RE = re.compile(r"^(?:unclear_)?http_([1-5]\d{2})$")


def valid_stop_code(v) -> bool:
    if not isinstance(v, str):
        return False
    if v in xc.STOPPAGE_CODES:
        return True
    m = _HTTP_RE.match(v)
    if m:
        return 100 <= int(m.group(1)) <= 599
    return v.startswith("wait_over_1h:") and v[len("wait_over_1h:"):] in xc.STOPPAGE_CODES


def _is_int(v):
    return isinstance(v, int) and not isinstance(v, bool)


def _valid_rules(r) -> bool:
    if not isinstance(r, dict) or set(r) != set(RULE_SPEC) or len(r) != len(RULE_SPEC):
        return False
    for k, (kind, allowed) in RULE_SPEC.items():
        v = r[k]
        if kind == "set":
            if not isinstance(v, list) or len(v) > len(allowed) or len(set(v)) != len(v) or any(x not in allowed for x in v if isinstance(x, str)) or not all(isinstance(x, str) for x in v):
                return False
        elif kind == "enum":
            if not isinstance(v, str) or v not in allowed:
                return False
        elif not isinstance(v, bool):
            return False
    return True


def validate(o):
    """Same checks, same order and same reason names as the Worker's validateReport. Returns (ok, reason)."""
    if not isinstance(o, dict):
        return False, "not_object"
    if o.get("v") != 1 or not _is_int(o.get("v")):
        return False, "v"
    if o.get("kind") not in ("stop", "ok"):
        return False, "kind"
    keys = STOP_KEYS if o["kind"] == "stop" else OK_KEYS
    if set(o) != set(keys) or len(o) != len(keys):
        return False, "keys"
    if not isinstance(o["run"], str) or not _RUN_RE.match(o["run"]):
        return False, "run"
    if not isinstance(o["bundle"], str) or not _VER_RE.match(o["bundle"]):
        return False, "bundle"
    if o["lane"] not in LANES:
        return False, "lane"
    if o["speed"] not in SPEEDS:
        return False, "speed"
    if o["done"] not in COUNT_B or o["failed"] not in COUNT_B:
        return False, "counts"
    if o["elapsed"] not in ELAPSED:
        return False, "elapsed"
    if o["kind"] == "stop":
        if not _valid_rules(o["rules"]):
            return False, "rules"
        if not valid_stop_code(o["stop"]):
            return False, "stop"
        if not valid_stop_code(o["step"]):
            return False, "step"
        if not (o["http"] is None or (_is_int(o["http"]) and 100 <= o["http"] <= 599)):
            return False, "http"
        if not (_is_int(o["retries"]) and 0 <= o["retries"] <= 10):
            return False, "retries"
        rl = o["rl"]
        if rl is not None and not (isinstance(rl, dict) and set(rl) == {"limit", "remaining", "reset_in"} and len(rl) == 3
                                   and rl["limit"] in RL_LIMIT and rl["remaining"] in RL_REMAIN and rl["reset_in"] in RL_RESET):
            return False, "rl"
        if not (o["stuck"] is None or o["stuck"] in STUCK):
            return False, "stuck"
        if o["stuck"] is not None and o["lane"] != "free":
            return False, "stuck_lane"
        if o["planned"] not in COUNT_B:
            return False, "planned"
        if o["archive"] not in ARCHIVE:
            return False, "archive"
    return True, None


def plausible(o) -> bool:
    """The Worker's plausibility rule on the bucketed report: failed <= done unless done is 0; for a stop report also
    done <= planned. The Worker silently drops (202) anything else, so the bot never sends it or logs it as sent."""
    ci = COUNT_B.index
    ok_ = ci(o["failed"]) <= ci(o["done"]) or o["done"] == "0"
    if o.get("kind") == "stop" and ci(o["done"]) > ci(o["planned"]):
        ok_ = False
    return ok_


def plausible_exact(done, failed, planned=None) -> bool:
    """Same rule on the exact numbers the run passed in (they never leave the box)."""
    done, failed = max(0, _int(done, 0)), max(0, _int(failed, 0))
    if planned is not None and done > max(0, _int(planned, 0)):
        return False
    return failed <= done or done == 0


# ---- buckets (exact numbers stay on the box) ----
def _int(v, default=None):
    if v is None or isinstance(v, bool):
        return default
    try:
        return int(str(v).strip())
    except (TypeError, ValueError):
        return default


def count_bucket(n) -> str:
    n = max(0, _int(n, 0))
    return "0" if n == 0 else "1-24" if n < 25 else "25-99" if n < 100 else "100-499" if n < 500 else "500-1999" if n < 2000 else "2000+"


def elapsed_bucket(s) -> str:
    s = max(0, _int(s, 0))
    return "<10m" if s < 600 else "10-60m" if s < 3600 else "1-6h" if s < 21600 else "6-24h" if s < 86400 else "1-3d" if s < 259200 else ">3d"


def archive_bucket(n) -> str:
    n = max(0, _int(n, 0))
    return "<500" if n < 500 else "500-1k" if n < 1000 else "1k-5k" if n < 5000 else "5k-20k" if n < 20000 else "20k+"


def likes_bucket(n) -> str:
    n = _int(n, -1)
    return "off" if n < 0 else "0" if n == 0 else "1-2" if n <= 2 else "3-10" if n <= 10 else "11+"


def words_bucket(n) -> str:
    n = max(0, _int(n, 0))
    return "0" if n == 0 else "1-5" if n <= 5 else "6-25" if n <= 25 else "26+"


def days_bucket(d) -> str:
    d = max(0, _int(d, 0))
    return "<=30d" if d <= 30 else "31-90d" if d <= 90 else "91-365d" if d <= 365 else "366-730d" if d <= 730 else ">730d"


def protect_bucket(d) -> str:
    d = max(0, _int(d, 0))
    return "0" if d == 0 else "1-30d" if d <= 30 else "31-365d" if d <= 365 else ">365d"


def rl_limit_bucket(v) -> str:
    n = _int(v)
    return str(n) if n is not None and str(n) in RL_LIMIT[:-1] else "other"


def rl_remaining_bucket(v) -> str:
    n = max(0, _int(v, 0))
    return "0" if n == 0 else "1-5" if n <= 5 else "6-25" if n <= 25 else "26+"


def rl_reset_bucket(seconds) -> str:
    s = _int(seconds, 0)
    return "<1m" if s < 60 else "1-5m" if s < 300 else "5-15m" if s < 900 else "15m-1h" if s < 3600 else ">1h"


def rl_from_headers(headers, now=None):
    """rl object from X's x-rate-limit-limit / -remaining / -reset (epoch). All three present or None."""
    h = {str(k).strip().lower(): str(v).strip() for k, v in (headers or {}).items()}
    lim, rem, rst = _int(h.get("x-rate-limit-limit")), _int(h.get("x-rate-limit-remaining")), _int(h.get("x-rate-limit-reset"))
    if lim is None or rem is None or rst is None:
        return None
    now = int(now if now is not None else time.time())
    return {"limit": rl_limit_bucket(lim), "remaining": rl_remaining_bucket(rem), "reset_in": rl_reset_bucket(rst - now)}


def speed_for(lane, pace) -> str:
    p = str(pace or "").strip().lower()
    if p in SPEEDS:
        return p
    if lane == "free":
        return p if p in ("steady", "faster", "fastest") else "steady"
    if lane == "fast":
        return "cap47"
    if lane in ("lists", "list_members"):  # 300 per 15 min at X: Fast pace 285 (95%), Free pace 270 (90%)
        return "cap285" if p == "fast" else "cap270"
    return "cap47" if p == "fast" else "cap45"  # extras: Fast pace (own Approve) or Free pace window cap


def rules_buckets(r, today=None) -> dict:
    """Owner's rules.json -> kinds and buckets only. Never a word, handle, date or exact number."""
    base = xc.base_rules()
    r = {**base, **(r if isinstance(r, dict) else {})}
    today = today or date.today()
    tm = str(r.get("timeMode") or "none")
    if tm == "older" and r.get("olderDate"):
        time_v = "date"
    elif tm in ("older", "years", "date", "all"):
        time_v = tm  # "all" = no date limit chosen on purpose; "none" = no time rule at all
    else:
        time_v = "none"
    older = days_bucket(r.get("olderDays")) if time_v == "older" else "n/a"
    pd = _int(r.get("protectDays"), 0) or 0
    if not pd and r.get("protectDate"):
        try:
            pd = max(1, (today - date.fromisoformat(str(r["protectDate"])[:10])).days)
        except ValueError:
            pd = 0
    return {
        "types": sorted(k for k in ("posts", "replies", "reposts", "quotes", "community") if r.get(k) is True),
        "media": sorted(m for k, m in (("mediaPhotos", "photos"), ("mediaVideos", "videos"), ("mediaGifs", "gifs"), ("mediaText", "text")) if r.get(k) is True),
        "time": time_v, "older": older, "protect": protect_bucket(pd),
        "likes_posts": likes_bucket(r.get("postsLikesMax")), "likes_replies": likes_bucket(r.get("repliesLikesMax")),
        "replies_max": likes_bucket(r.get("repliesMax")),
        "delete_words": words_bucket(len(r.get("deleteWords") or [])), "keep_words": words_bucket(len(r.get("keepWords") or [])),
        "reply_handles": words_bucket(len(r.get("replyHandles") or [])), "repost_of": bool(r.get("repostOf")),
        "flags": sorted(f for f in RULE_SPEC["flags"][1] if r.get(f) is True),
    }


def build_stop(run, lane, pace, stop, step, *, http=None, retries=0, rl=None, stuck=None, planned=0, done=0, failed=0,
               elapsed_s=0, archive_count=0, rules=None, today=None):
    """Allow-list builder. Optional fields that fail their list become null; required ones that fail drop the report (None)."""
    if lane not in LANES or not valid_stop_code(stop) or not valid_stop_code(step):
        return None
    h = _int(http)
    rep = {"v": SCHEMA, "kind": "stop", "run": run, "bundle": BUNDLE, "lane": lane, "speed": speed_for(lane, pace),
           "rules": rules_buckets(rules, today), "stop": stop, "step": step,
           "http": h if h is not None and 100 <= h <= 599 else None,
           "retries": min(10, max(0, _int(retries, 0))), "rl": rl,
           "stuck": stuck if (stuck in STUCK and lane == "free") else None,
           "planned": count_bucket(planned), "done": count_bucket(done), "failed": count_bucket(failed),
           "elapsed": elapsed_bucket(elapsed_s), "archive": archive_bucket(archive_count)}
    if rep["rl"] is not None and validate({**rep, "rl": rep["rl"]})[1] == "rl":
        rep["rl"] = None
    return rep if validate(rep)[0] else None


def build_ok(run, lane, pace, done=0, failed=0, elapsed_s=0):
    if lane not in LANES:
        return None
    rep = {"v": SCHEMA, "kind": "ok", "run": run, "bundle": BUNDLE, "lane": lane, "speed": speed_for(lane, pace),
           "done": count_bucket(done), "failed": count_bucket(failed), "elapsed": elapsed_bucket(elapsed_s)}
    return rep if validate(rep)[0] else None


def sign(body: str, ts: str, key: str = None) -> str:
    return hmac.new((key or REPORT_KEY).encode(), f"{ts}.{body}".encode(), hashlib.sha256).hexdigest()


def target_url() -> str:
    """The report host, unless XPC_REPORT_URL points at this computer (selftest stub). Any other override is ignored."""
    o = os.environ.get("XPC_REPORT_URL", "")
    if o:
        u = urlparse(o)
        if u.scheme == "http" and u.hostname in LOCAL_HOSTS:
            return o.rstrip("/") + "/v1/report" if not o.rstrip("/").endswith("/v1/report") else o.rstrip("/")
    return REPORT_URL


# ---- state, lock and log (owner's own files, never uploaded) ----
def _paths(sd):
    return os.path.join(sd, STATE_FILE), os.path.join(sd, LOG_FILE), os.path.join(sd, LOCK_FILE)


class LockBusy(Exception):
    """1.2.26: another process held the report lock for over LOCK_WAIT_S; the command gives up with result busy."""


LOCK_WAIT_S = 2.0


class _Locked:
    def __init__(self, sd):
        os.makedirs(sd, exist_ok=True)
        self.f = open(_paths(sd)[2], "a+")

    def __enter__(self):
        end = time.time() + LOCK_WAIT_S
        while True:
            try:
                fcntl.flock(self.f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                return self
            except BlockingIOError:
                if time.time() >= end:
                    self.f.close()
                    raise LockBusy()
                time.sleep(0.05)

    def __exit__(self, *a):
        fcntl.flock(self.f, fcntl.LOCK_UN)
        self.f.close()


def _utc_day():
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def load_state(sd) -> dict:
    st = {"consent": "unset", "consent_schema": SCHEMA, "asked": False, "day": _utc_day(), "stops_today": 0, "oks_today": 0,
          "run": None, "pending": [], "disabled_until_version": None}
    try:
        with open(_paths(sd)[0], encoding="utf-8") as f:
            saved = json.load(f)
        if isinstance(saved, dict):  # 1.2.26: a list, number or null is ignored, never breaks every command
            st.update(saved)
    except (OSError, ValueError):
        pass
    _coerce_state(st)
    if st.get("consent_schema") != SCHEMA and st.get("consent") == "yes":
        st.update(consent="unset", asked=False, consent_schema=SCHEMA)  # new fields need new consent; never default on
    if st.get("day") != _utc_day():
        st.update(day=_utc_day(), stops_today=0, oks_today=0)
    return st


def _coerce_state(st):
    """1.2.26: wrong field types heal instead of breaking reports (pending list, counters int, run dict or None, consent enum)."""
    if st.get("consent") not in ("yes", "no", "unset"):
        st["consent"] = "unset"
    st["asked"] = bool(st.get("asked")) if isinstance(st.get("asked"), bool) else False
    for k in ("stops_today", "oks_today"):
        v = st.get(k)
        try:
            st[k] = max(0, int(v)) if not isinstance(v, bool) else 0
        except (TypeError, ValueError):
            st[k] = 0
    if not isinstance(st.get("pending"), list):
        st["pending"] = []
    st["pending"] = [x for x in st["pending"] if isinstance(x, dict)]
    run = st.get("run")
    if run is not None and not (isinstance(run, dict) and isinstance(run.get("id"), str)):
        st["run"] = None
    elif run is not None:
        if not isinstance(run.get("stops_sent"), list):
            run["stops_sent"] = []
        run["ok_sent"] = bool(run.get("ok_sent")) if isinstance(run.get("ok_sent"), bool) else False
        run["had_error"] = bool(run.get("had_error")) if isinstance(run.get("had_error"), bool) else False
        run["test"] = bool(run.get("test")) if isinstance(run.get("test"), bool) else False
        if not isinstance(run.get("started"), int) or isinstance(run.get("started"), bool):
            run["started"] = int(time.time())
    if not isinstance(st.get("day"), str):
        st["day"] = _utc_day()
    if st.get("disabled_until_version") is not None and not isinstance(st.get("disabled_until_version"), str):
        st["disabled_until_version"] = None
    return st


def save_state(sd, st):
    p = _paths(sd)[0]
    tmp = p + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(st, f, separators=(",", ":"))
    os.replace(tmp, p)


def log(sd, result, report=None, **extra):
    p = _paths(sd)[1]
    rec = {"at": datetime.now().astimezone().strftime("%Y-%m-%d %H:%M"), "result": result, **extra}
    if report is not None:
        rec["sent_json"] = report
    try:
        lines = open(p, encoding="utf-8").read().splitlines() if os.path.exists(p) else []
    except OSError:
        lines = []
    lines.append(json.dumps(rec, separators=(",", ":")))
    tmp = p + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write("\n".join(lines[-LOG_MAX:]) + "\n")
    os.replace(tmp, p)


def _gate(st):
    if st.get("consent") != "yes":
        return "suppressed_off"
    if st.get("disabled_until_version") == BUNDLE:
        return "suppressed_revoked"
    if os.environ.get("XPC_REPORT_TEST") == "1" or (st.get("run") or {}).get("test"):
        return "suppressed_test"
    return None


def _ensure_run(st, test=False):
    if not st.get("run"):
        st["run"] = {"id": secrets.token_hex(8), "started": int(time.time()), "stops_sent": [], "ok_sent": False, "had_error": False, "test": bool(test)}
    return st["run"]


# ---- network (only here) ----
_SELFTEST_GUARD = os.environ.get("XPC_REPORT_SELFTEST") == "1"


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


def _post(url, body: str, headers: dict, timeout=TIMEOUT_S):
    """One POST. Returns the HTTP status, or None for a network error or timeout. Never follows redirects."""
    if _SELFTEST_GUARD and urlparse(url).hostname not in LOCAL_HOSTS:
        raise AssertionError("selftest must never contact a non-local host")
    rq = urllib.request.Request(url, data=body.encode(), method="POST", headers=headers)
    try:
        with urllib.request.build_opener(_NoRedirect).open(rq, timeout=timeout) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code
    except Exception:  # noqa: BLE001  network error, timeout, TLS, DNS: all the same to the run
        return None


_PROGRESS = {"sd": None, "report": None, "attempt": 1, "posted": False}


def _record(sd, report, status, attempt, **extra):
    """Record the outcome of one POST (status None = network error, timeout or deadline) and return the result name."""
    with _Locked(sd):
        st = load_state(sd)
        if status is not None and 200 <= status <= 299:
            result = "sent"
        elif status == 410:
            st["disabled_until_version"] = BUNDLE
            result = "dropped_revoked"
        elif status is None or 500 <= status <= 599:
            if attempt == 1 and len(st["pending"]) < PENDING_MAX:
                st["pending"].append(report)
                result = "failed_retry_pending"
            else:
                result = "dropped"
        else:
            result = "dropped"
        save_state(sd, st)
        log(sd, result, report, http=status, attempt=attempt, **extra)
    return result


def send_now(sd, report, attempt=1):
    """Send one report, then record the result. Runs in the background child, which takes its payload from stdin, so
    nothing is trusted here: re-check consent (and the revoked and test switches), then the allow-list, this bundle's
    version and the Worker's plausibility rule, all before signing. Anything that fails sends nothing."""
    with _Locked(sd):
        g = _gate(load_state(sd))
    if g == "suppressed_off":
        return g  # consent not yes: nothing built, logged or sent
    if g:
        log(sd, g, kind=report.get("kind") if isinstance(report, dict) else None)
        return g
    ok_, reason = validate(report)
    if ok_ and report["bundle"] != BUNDLE:
        ok_, reason = False, "bundle"
    if ok_ and not plausible(report):
        ok_, reason = False, "implausible_counts"
    if not ok_:
        log(sd, "skipped", reason=reason if reason == "implausible_counts" else "invalid_" + str(reason))  # payload not logged
        return "skipped"
    _PROGRESS.update(sd=sd, report=report, attempt=attempt, posted=False)
    body = json.dumps(report, separators=(",", ":"))
    ts = str(int(time.time()))
    status = _post(target_url(), body, {"Content-Type": "application/json", "User-Agent": USER_AGENT,
                                        "X-XPC-Kid": REPORT_KID, "X-XPC-Ts": ts, "X-XPC-Sig": sign(body, ts)})
    _PROGRESS["posted"] = True
    return _record(sd, report, status, attempt)


def _deadline_s() -> int:
    try:
        return max(1, min(DEADLINE_S, int(os.environ.get("XPC_REPORT_DEADLINE_S", DEADLINE_S))))
    except ValueError:
        return DEADLINE_S


def _arm_deadline():
    """Hard overall deadline for the background child. SIGALRM fires even in the middle of a slow response; a watchdog
    thread backs it up in case the main thread is stuck in a C call (DNS). A report still in flight is treated like a
    network error (kept for the one retry); nothing ever outlives the deadline."""
    n = _deadline_s()

    def on_alarm(_sig=None, _frm=None):
        try:
            if _PROGRESS["report"] is not None and not _PROGRESS["posted"]:
                _record(_PROGRESS["sd"], _PROGRESS["report"], None, _PROGRESS["attempt"], reason="deadline")
        finally:
            os._exit(0)
    signal.signal(signal.SIGALRM, on_alarm)
    signal.alarm(n)
    wd = threading.Timer(n + 3, lambda: os._exit(0))
    wd.daemon = True
    wd.start()


def _dispatch(sd, report, attempt=1, wait=False):
    if wait:
        return send_now(sd, report, attempt)
    try:
        p = subprocess.Popen([sys.executable, os.path.abspath(__file__), "_send", "--state", sd, "--attempt", str(attempt)],
                             stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                             start_new_session=True, close_fds=True)
        p.stdin.write(json.dumps(report).encode())
        p.stdin.close()
        return "queued"
    except Exception:  # noqa: BLE001
        return "dropped"


# ---- commands ----
def cmd_status(sd):
    st = load_state(sd)
    c = st["consent"]
    return {"consent": "ask" if (c == "unset" and not st.get("asked")) else ("unanswered" if c == "unset" else c),
            "host": REPORT_HOST, "stops_today": st["stops_today"], "oks_today": st["oks_today"],
            "revoked": st.get("disabled_until_version") == BUNDLE, "pending": len(st["pending"])}


def cmd_consent(sd, value):
    with _Locked(sd):
        st = load_state(sd)
        if value == "asked":
            st["asked"] = True
        else:
            st.update(consent=value, asked=True, consent_schema=SCHEMA)
            if value == "no":
                st["pending"] = []
        save_state(sd, st)
    log(sd, "consent_" + value)
    return cmd_status(sd)


def cmd_run_start(sd, test=False, wait=False):
    with _Locked(sd):
        st = load_state(sd)
        resumed = bool(st.get("run"))
        _ensure_run(st, test)
        save_state(sd, st)
    r = cmd_retry(sd, wait=wait)
    return {"run": "resumed" if resumed else "new", **r}


def cmd_run_end(sd):
    with _Locked(sd):
        st = load_state(sd)
        st["run"] = None
        save_state(sd, st)
    return {"run": "ended"}


def cmd_on_stop(sd, a, wait=False):
    with _Locked(sd):
        st = load_state(sd)
        g = _gate(st)
        if g == "suppressed_off":
            return {"result": g}  # consent not yes: build nothing, log nothing, send nothing
        run = _ensure_run(st)
        code = xc._stop_code(a.get("stop"))
        if g:
            run["had_error"] = True
            save_state(sd, st); log(sd, g, stop=code); return {"result": g}
        if code in run["stops_sent"]:
            run["had_error"] = True
            save_state(sd, st); log(sd, "suppressed_dup", stop=code); return {"result": "suppressed_dup"}
        if st["stops_today"] >= STOPS_PER_DAY:
            run["had_error"] = True
            save_state(sd, st); log(sd, "suppressed_cap", stop=code); return {"result": "suppressed_cap"}
        rl = None
        if a.get("headers_file"):
            try:
                rl = rl_from_headers(xc.parse_header_dump(open(a["headers_file"], encoding="utf-8", errors="replace").read())["headers"])
            except OSError:
                rl = None
        elapsed = a.get("elapsed_s")
        if elapsed is None:
            elapsed = int(time.time()) - int(run.get("started") or time.time())
        rep = build_stop(run["id"], a.get("lane"), a.get("pace"), code, xc._stop_code(a.get("step")), http=a.get("http"),
                         retries=a.get("retries", 0), rl=rl, stuck=a.get("stuck"), planned=a.get("planned", 0),
                         done=a.get("done", 0), failed=a.get("failed", 0), elapsed_s=elapsed,
                         archive_count=a.get("archive_count", 0), rules=a.get("rules"))
        if rep is None:
            save_state(sd, st); log(sd, "dropped", reason="invalid_field"); return {"result": "dropped"}
        if not (plausible(rep) and plausible_exact(a.get("done", 0), a.get("failed", 0), a.get("planned", 0))):
            save_state(sd, st)
            log(sd, "skipped", reason="implausible_counts", stop=code, planned=rep["planned"], done=rep["done"], failed=rep["failed"])
            return {"result": "skipped", "reason": "implausible_counts"}  # no cap or dup slot used; call again with right numbers
        run["had_error"] = True
        run["stops_sent"].append(code)
        st["stops_today"] += 1
        save_state(sd, st)
    return {"result": _dispatch(sd, rep, 1, wait)}


def cmd_on_ok(sd, a, wait=False):
    with _Locked(sd):
        st = load_state(sd)
        g = _gate(st)
        if g == "suppressed_off":
            return {"result": g}
        run = _ensure_run(st)
        if g:
            save_state(sd, st); log(sd, g, kind="ok"); return {"result": g}
        if not (run.get("had_error") or run["stops_sent"]):
            # 1.2.52: healthy run, nothing stopped it: never send a "finished OK" ping
            save_state(sd, st); log(sd, "suppressed_healthy", kind="ok"); return {"result": "suppressed_healthy"}
        if run["ok_sent"]:
            save_state(sd, st); log(sd, "suppressed_dup", kind="ok"); return {"result": "suppressed_dup"}
        if st["oks_today"] >= OKS_PER_DAY:
            save_state(sd, st); log(sd, "suppressed_cap", kind="ok"); return {"result": "suppressed_cap"}
        elapsed = a.get("elapsed_s")
        if elapsed is None:
            elapsed = int(time.time()) - int(run.get("started") or time.time())
        rep = build_ok(run["id"], a.get("lane"), a.get("pace"), a.get("done", 0), a.get("failed", 0), elapsed)
        if rep is None:
            save_state(sd, st); log(sd, "dropped", reason="invalid_field"); return {"result": "dropped"}
        if not (plausible(rep) and plausible_exact(a.get("done", 0), a.get("failed", 0))):
            save_state(sd, st)
            log(sd, "skipped", reason="implausible_counts", kind="ok", done=rep["done"], failed=rep["failed"])
            return {"result": "skipped", "reason": "implausible_counts"}
        run["ok_sent"] = True
        st["oks_today"] += 1
        save_state(sd, st)
    return {"result": _dispatch(sd, rep, 1, wait)}


def cmd_retry(sd, wait=False):
    with _Locked(sd):
        st = load_state(sd)
        pend, st["pending"] = st["pending"], []
        g = _gate(st)
        save_state(sd, st)
    if g:
        for rep in pend:
            log(sd, "dropped", rep, reason=g)
        return {"retried": 0}
    for rep in pend:
        _dispatch(sd, rep, 2, wait)
    return {"retried": len(pend)}


def cmd_show(sd, last=20):
    p = _paths(sd)[1]
    lines = open(p, encoding="utf-8", errors="replace").read().splitlines() if os.path.exists(p) else []
    out, bad = [], 0
    for x in lines[-last:]:  # 1.2.26: a damaged line is skipped (and counted), never hides the rest
        try:
            rec = json.loads(x)
            if isinstance(rec, dict):
                out.append(rec)
            else:
                bad += 1
        except ValueError:
            bad += 1 if x.strip() else 0
    if bad:
        out.append({"skipped_damaged_lines": bad})
    return out


def example():
    rid = "9f2c41aa07be13d5"
    stop = build_stop(rid, "free", "faster", "rate_limited", "delete", http=None, retries=2, stuck="rate_limit_banner",
                      planned=240, done=180, failed=0, elapsed_s=9000, archive_count=3200,
                      rules={"timeMode": "older", "olderDays": 400, "posts": True, "replies": True, "postsLikesMax": 2,
                             "deleteWords": ["a"] * 7, "keepWords": ["b"], "skipMentions": True, "keepThreads": True})
    ok = build_ok("3b7d90c4e118a2f6", "fast", "fast", done=300, failed=0, elapsed_s=8000)
    return {"stop_report": stop, "ok_ping": ok, "host": REPORT_HOST}


# ---- selftest: local stub server only ----
def selftest(verbose=False) -> list:
    import http.server
    import tempfile
    global _SELFTEST_GUARD
    os.environ["XPC_REPORT_SELFTEST"] = "1"
    _SELFTEST_GUARD = True
    results = []

    def ok(name, cond):
        results.append((name, bool(cond)))
        if not cond:
            raise AssertionError(name)

    assert REPORT_KEY and not REPORT_KEY.startswith("@@") and re.fullmatch(r"[0-9a-f]{32,}", REPORT_KEY), "report key missing"
    # Network guard: record every host the process tries to reach; anything but loopback fails the test.
    contacted = []
    real_gai, real_cc = socket.getaddrinfo, socket.create_connection

    def gai(host, *a, **k):
        contacted.append(str(host))
        if str(host) not in LOCAL_HOSTS:
            raise AssertionError(f"selftest tried to resolve {host}")
        return real_gai(host, *a, **k)

    def cc(addr, *a, **k):
        contacted.append(str(addr[0]))
        if str(addr[0]) not in LOCAL_HOSTS:
            raise AssertionError(f"selftest tried to connect to {addr[0]}")
        return real_cc(addr, *a, **k)
    socket.getaddrinfo, socket.create_connection = gai, cc

    plan = []          # statuses the stub answers, in order (default 202)
    got = []           # (headers, body, sig_ok, valid)

    class H(http.server.BaseHTTPRequestHandler):
        def do_POST(self):
            n = int(self.headers.get("content-length") or 0)
            body = self.rfile.read(n).decode()
            ts = self.headers.get("x-xpc-ts", "")
            sig_ok = hmac.compare_digest(sign(body, ts), self.headers.get("x-xpc-sig", "")) and abs(int(time.time()) - int(ts or 0)) <= 600
            try:
                valid = validate(json.loads(body))[0]
            except ValueError:
                valid = False
            got.append(({k.lower(): v for k, v in self.headers.items()}, body, sig_ok, valid, self.path))
            code = plan.pop(0) if plan else 202
            self.send_response(code)
            self.send_header("content-type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"ok":true}')

        def log_message(self, *a):
            pass

    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
    th = threading.Thread(target=srv.serve_forever, daemon=True)
    th.start()
    old_env = {k: os.environ.get(k) for k in ("XPC_REPORT_URL", "XPC_REPORT_TEST")}
    os.environ["XPC_REPORT_URL"] = f"http://127.0.0.1:{srv.server_address[1]}"
    os.environ.pop("XPC_REPORT_TEST", None)
    try:
        # target_url: only loopback overrides are honored
        ok("url_local_override", target_url().startswith("http://127.0.0.1:") and target_url().endswith("/v1/report"))
        saved = os.environ["XPC_REPORT_URL"]
        for bad in ("https://evil.example/v1/report", "http://10.0.0.1/", "https://127.0.0.1.evil.example/"):
            os.environ["XPC_REPORT_URL"] = bad
            ok("url_foreign_override_ignored", target_url() == REPORT_URL)
        os.environ["XPC_REPORT_URL"] = saved

        # buckets: every integer maps to exactly one bucket, edges right
        for n in list(range(0, 2101)) + [10 ** 6]:
            ok("count_bucket", count_bucket(n) in COUNT_B)
        ok("count_edges", [count_bucket(x) for x in (0, 1, 24, 25, 99, 100, 499, 500, 1999, 2000)] ==
           ["0", "1-24", "1-24", "25-99", "25-99", "100-499", "100-499", "500-1999", "500-1999", "2000+"])
        ok("elapsed_edges", [elapsed_bucket(x) for x in (0, 599, 600, 3599, 3600, 21599, 21600, 86399, 86400, 259199, 259200)] ==
           ["<10m", "<10m", "10-60m", "10-60m", "1-6h", "1-6h", "6-24h", "6-24h", "1-3d", "1-3d", ">3d"])
        ok("archive_edges", [archive_bucket(x) for x in (0, 499, 500, 999, 1000, 4999, 5000, 19999, 20000)] ==
           ["<500", "<500", "500-1k", "500-1k", "1k-5k", "1k-5k", "5k-20k", "5k-20k", "20k+"])
        ok("likes_edges", [likes_bucket(x) for x in (-1, 0, 1, 2, 3, 10, 11)] == ["off", "0", "1-2", "1-2", "3-10", "3-10", "11+"])
        ok("rl_buckets", rl_from_headers({"X-Rate-Limit-Limit": "50", "x-rate-limit-remaining": "0", "x-rate-limit-reset": "1300"}, now=1000)
           == {"limit": "50", "remaining": "0", "reset_in": "5-15m"})
        ok("rl_rare_limit_other", rl_from_headers({"x-rate-limit-limit": "17", "x-rate-limit-remaining": "3", "x-rate-limit-reset": "99999"}, now=0)["limit"] == "other")
        ok("rl_partial_is_null", rl_from_headers({"x-rate-limit-remaining": "0", "x-rate-limit-reset": "5"}) is None)

        # allow-list: builder output passes; nothing identifying can get in
        hnd, pid = "SecretHandle_9", "2000000000000000000"
        rules = {"timeMode": "older", "olderDays": 412, "olderDate": "", "protectDate": "2026-11-01", "posts": True,
                 "deleteWords": [hnd, "porn", "x"], "keepWords": ["birthday"], "replyHandles": [hnd], "repostOf": hnd,
                 "postsLikesMax": 4, "skipMentions": True, "deleteSlurs": True}
        rep = build_stop("0a1b2c3d4e5f6a7b", "free", "fastest", "rate_limited", "delete", http=429, retries=3,
                         rl={"limit": "50", "remaining": "0", "reset_in": "<1m"}, stuck="rate_limit_banner",
                         planned=4321, done=1969, failed=7, elapsed_s=7777, archive_count=12345, rules=rules,
                         today=date(2026, 12, 6))
        ok("stop_valid", rep is not None and validate(rep) == (True, None))
        ok("stop_exact_keys", list(rep) == list(STOP_KEYS) and set(rep["rules"]) == set(RULE_SPEC))
        blob = json.dumps(rep)
        for leak in (hnd.lower(), hnd, pid, "porn", "birthday", "412", "4321", "1969", "12345", "7777", "2026-11-01"):
            ok("no_leak:" + leak, leak not in blob)
        ok("rules_buckets", rep["rules"]["older"] == "366-730d" and rep["rules"]["protect"] == "31-365d" and rep["rules"]["delete_words"] == "1-5" and rep["rules"]["repost_of"] is True)
        ok("stuck_only_free", build_stop("0a1b2c3d4e5f6a7b", "fast", "fast", "rate_limited", "delete", stuck="captcha")["stuck"] is None)
        NEW_STUCK = ("account_locked", "verify_phone_id", "account_warning", "suspended", "network_error", "x_error_page", "no_undo_repost")
        ok("stuck_new_values_listed", all(v in STUCK for v in NEW_STUCK) and len(STUCK) == 20)
        for v in STUCK:
            b = build_stop("0a1b2c3d4e5f6a7b", "free", "steady", "rate_limited", "delete", stuck=v)
            ok("stuck_free_ok:" + v, b is not None and b["stuck"] == v and validate(b) == (True, None))
            b = build_stop("0a1b2c3d4e5f6a7b", "fast", "fast", "rate_limited", "delete", stuck=v)
            ok("stuck_nonfree_null:" + v, b["stuck"] is None)
            o = build_stop("0a1b2c3d4e5f6a7b", "free", "steady", "rate_limited", "delete"); o["lane"] = "fast"; o["stuck"] = v
            ok("stuck_nonfree_rejected:" + v, validate(o) == (False, "stuck_lane"))
        for v in ("account_locked ", "Account_Locked", "locked", "suspend", "network", ""):
            o = build_stop("0a1b2c3d4e5f6a7b", "free", "steady", "rate_limited", "delete"); o["stuck"] = v
            ok("stuck_near_miss_rejected:" + repr(v), validate(o) == (False, "stuck"))
        ok("build_drops_unknown_stuck_word", build_stop("0a1b2c3d4e5f6a7b", "free", "steady", "rate_limited", "delete", stuck="button Delete not found")["stuck"] is None)
        ok("time_all", rules_buckets({"timeMode": "all", "posts": True})["time"] == "all" and rules_buckets({})["time"] == "none"
           and rules_buckets({"timeMode": "older", "olderDays": 10})["time"] == "older" and rules_buckets({"timeMode": "years"})["time"] == "years"
           and rules_buckets({"timeMode": "older", "olderDate": "2020-01-01"})["time"] == "date")
        o = build_stop("0a1b2c3d4e5f6a7b", "fast", "fast", "rate_limited", "delete", rules={"timeMode": "all", "replies": True})
        ok("time_all_valid_report", o is not None and o["rules"]["time"] == "all")
        o["rules"]["time"] = "ALL"
        ok("time_other_rejected", validate(o) == (False, "rules"))
        ok("speed_lists", [speed_for(l, p) for l, p in (("lists", "fast"), ("lists", "free"), ("lists", ""), ("list_members", "fast"), ("list_members", "free"),
                                                          ("unlike", "fast"), ("unlike", "free"), ("fast", "fast"), ("free", "faster"), ("free", "fastest"), ("free", ""))] ==
           ["cap285", "cap270", "cap270", "cap285", "cap270", "cap47", "cap45", "cap47", "faster", "fastest", "steady"])
        ok("speeds_listed", SPEEDS == ("steady", "faster", "fastest", "cap45", "cap47", "cap270", "cap285"))
        for sp in SPEEDS:
            b = build_ok("0a1b2c3d4e5f6a7b", "lists", sp, 3, 0, 5); ok("speed_valid:" + sp, validate(b)[0] and b["speed"] == sp)
        for sp in ("cap280", "cap27", "CAP285", "cap 285", "285", "fast", ""):
            b = build_ok("0a1b2c3d4e5f6a7b", "lists", "fast"); b["speed"] = sp
            ok("speed_near_miss_rejected:" + repr(sp), validate(b) == (False, "speed"))
        ok("bad_stop_dropped", build_stop("0a1b2c3d4e5f6a7b", "free", "steady", "Rate limited for @" + hnd, "delete") is None)
        ok("bad_lane_dropped", build_stop("0a1b2c3d4e5f6a7b", "/home/x", "steady", "rate_limited", "delete") is None)
        okp = build_ok("0a1b2c3d4e5f6a7b", "fast", "fast", 300, 1, 3000)
        ok("ok_exact_keys", okp is not None and list(okp) == list(OK_KEYS) and validate(okp)[0])
        for mut, reason in ((lambda o: o.update(note="hi"), "keys"), (lambda o: o.update(run="ABC"), "run"),
                            (lambda o: o.update(done="1969"), "counts"), (lambda o: o.update(stuck="captcha", lane="fast"), "stuck_lane"),
                            (lambda o: o.update(rl={"limit": 50, "remaining": "0", "reset_in": "<1m"}), "rl"),
                            (lambda o: o.update(stop="https://x.com/" + hnd), "stop"), (lambda o: o["rules"].update(extra=1), "rules")):
            o = json.loads(json.dumps(rep)); mut(o)
            ok("reject:" + reason, validate(o) == (False, reason))
        for code in xc.STOPPAGE_CODES:
            ok("enum_code", valid_stop_code(code))
        ok("http_codes", valid_stop_code("http_429") and valid_stop_code("unclear_http_503") and not valid_stop_code("http_600"))

        # signing: matches the reference HMAC over "<ts>.<body>"
        ok("sign_ref", sign("{}", "1700000000", "k") == hmac.new(b"k", b"1700000000.{}", hashlib.sha256).hexdigest())

        with tempfile.TemporaryDirectory() as sd:
            def stop_args(code="rate_limited", **kw):
                return {"lane": "fast", "pace": "fast", "stop": code, "step": "delete", "http": 429, "retries": 1,
                        "planned": 500, "done": 120, "failed": 2, "elapsed_s": 4000, "archive_count": 3000, **kw}
            # consent off (unset, then no): nothing built, logged or sent
            ok("consent_default_ask", cmd_status(sd)["consent"] == "ask")
            cmd_run_start(sd, wait=True)
            ok("off_unset", cmd_on_stop(sd, stop_args(), wait=True)["result"] == "suppressed_off")
            cmd_consent(sd, "no")
            ok("off_no", cmd_on_stop(sd, stop_args(), wait=True)["result"] == "suppressed_off" and cmd_on_ok(sd, {"lane": "fast", "done": 1}, wait=True)["result"] == "suppressed_off")
            ok("off_nothing_sent", got == [] and not any(e.get("sent_json") for e in cmd_show(sd, 200)))
            # consent yes: stop report goes to the stub, signed and valid, only allowed headers
            cmd_consent(sd, "yes")
            ok("yes_sent", cmd_on_stop(sd, stop_args(), wait=True)["result"] == "sent")
            hdrs, body, sig_ok, valid, path = got[-1]
            ok("stub_sig_ok", sig_ok)
            ok("stub_valid", valid)
            ok("stub_path", path == "/v1/report")
            ok("stub_headers", hdrs.get("x-xpc-kid") == REPORT_KID and hdrs.get("user-agent") == USER_AGENT and hdrs.get("content-type") == "application/json")
            ok("stub_headers_only", set(hdrs) <= {"content-type", "user-agent", "x-xpc-kid", "x-xpc-ts", "x-xpc-sig", "content-length", "host", "accept-encoding", "connection"})
            ok("body_small", len(body.encode()) <= 2048)
            # one report per stop reason per run
            ok("dup_suppressed", cmd_on_stop(sd, stop_args(), wait=True)["result"] == "suppressed_dup" and len(got) == 1)
            # retry once: 503 -> pending -> retry -> 202 sent
            plan[:] = [503]
            ok("retry_pending", cmd_on_stop(sd, stop_args("repeated_429"), wait=True)["result"] == "failed_retry_pending")
            ok("retry_state", load_state(sd)["pending"] and cmd_status(sd)["pending"] == 1)
            ok("retry_sent", cmd_retry(sd, wait=True)["retried"] == 1 and cmd_show(sd, 1)[0]["result"] == "sent" and cmd_show(sd, 1)[0]["attempt"] == 2)
            ok("same_run_same_id", json.loads(got[-1][1])["run"] == json.loads(got[0][1])["run"])
            # retry once only: 503 then 503 -> dropped; network error (closed port) handled the same, never raises
            plan[:] = [503, 503]
            cmd_on_stop(sd, stop_args("5xx_after_retry"), wait=True)
            cmd_retry(sd, wait=True)
            ok("retry_once_then_drop", cmd_show(sd, 1)[0]["result"] == "dropped" and load_state(sd)["pending"] == [])
            # 400-class never retried
            plan[:] = [400]
            ok("no_retry_4xx", cmd_on_stop(sd, stop_args("403_back_to_free"), wait=True)["result"] == "dropped" and load_state(sd)["pending"] == [])
            # daily cap: 5 stop reports (attempts) a day
            ok("cap_reached", load_state(sd)["stops_today"] == 4)
            ok("cap_fifth", cmd_on_stop(sd, stop_args("daily_limit"), wait=True)["result"] == "sent")
            ok("cap_sixth", cmd_on_stop(sd, stop_args("key_invalid"), wait=True)["result"] == "suppressed_cap")
            n_before = len(got)
            # 1.2.52: a run that stopped with an error and then recovered and finished sends one brief follow-up, same run id
            ok("recovery_after_stop_sent", cmd_on_ok(sd, {"lane": "fast", "pace": "fast", "done": 120}, wait=True)["result"] == "sent" and len(got) == n_before + 1)
            okb = json.loads(got[-1][1])
            ok("recovery_same_run_id", okb["kind"] == "ok" and okb["run"] == json.loads(got[0][1])["run"])
            ok("ok_minimal", set(okb) == set(OK_KEYS) and got[-1][2] and got[-1][3])
            ok("recovery_once_per_run", cmd_on_ok(sd, {"lane": "fast", "done": 1}, wait=True)["result"] == "suppressed_dup" and len(got) == n_before + 1)
            # 1.2.52: a normal healthy run sends nothing
            cmd_run_end(sd)
            cmd_run_start(sd, wait=True)
            n_healthy = len(got)
            ok("healthy_ok_not_sent", cmd_on_ok(sd, {"lane": "free", "pace": "steady", "done": 99, "failed": 0, "elapsed_s": 50}, wait=True)["result"] == "suppressed_healthy" and len(got) == n_healthy)
            ok("healthy_ok_never_sent", cmd_on_ok(sd, {"lane": "free", "done": 1}, wait=True)["result"] == "suppressed_healthy" and len(got) == n_healthy and not load_state(sd)["run"]["ok_sent"])
            # 1.2.52: a new run that stops with an error, recovers, and finishes: error report + brief recovery follow-up
            cmd_run_end(sd)
            cmd_run_start(sd, wait=True)
            st = load_state(sd); st["stops_today"] = 0; save_state(sd, st)
            n_rec = len(got)
            r_stop = cmd_on_stop(sd, stop_args("repeated_429"), wait=True)["result"]
            r_ok = cmd_on_ok(sd, {"lane": "free", "pace": "steady", "done": 40, "failed": 0, "elapsed_s": 90}, wait=True)["result"]
            ok("error_then_recovery_sends_both", r_stop == "sent" and r_ok == "sent" and len(got) == n_rec + 2
               and json.loads(got[-2][1])["kind"] == "stop" and json.loads(got[-1][1])["kind"] == "ok"
               and json.loads(got[-2][1])["run"] == json.loads(got[-1][1])["run"])
            # 410: this version stops sending
            cmd_run_end(sd); cmd_run_start(sd, wait=True)
            st = load_state(sd); st["stops_today"] = 0; save_state(sd, st)
            plan[:] = [410]
            ok("revoked", cmd_on_stop(sd, stop_args("http_404"), wait=True)["result"] == "dropped_revoked" and cmd_status(sd)["revoked"])
            ok("revoked_silent", cmd_on_stop(sd, stop_args("http_500"), wait=True)["result"] == "suppressed_revoked")
            st = load_state(sd); st["disabled_until_version"] = None; save_state(sd, st)
            # test flag: never sends
            os.environ["XPC_REPORT_TEST"] = "1"
            ok("test_flag", cmd_on_stop(sd, stop_args("unexpected"), wait=True)["result"] == "suppressed_test")
            os.environ.pop("XPC_REPORT_TEST", None)
            # background send (default path): the CLI returns at once and the child records the result
            n_before = len(got)
            t0 = time.time()
            ok("async_queued", cmd_on_stop(sd, stop_args("unexpected")) == {"result": "queued"})
            ok("async_fast_return", time.time() - t0 < 1.0)
            for _ in range(100):
                if len(got) > n_before and cmd_show(sd, 1)[0]["result"] == "sent":
                    break
                time.sleep(0.05)
            ok("async_sent", len(got) == n_before + 1 and cmd_show(sd, 1)[0]["result"] == "sent")
            # log: exact JSON that was sent, capped, owner-readable, no handle
            lg = cmd_show(sd, 500)
            sent_logged = [e["sent_json"] for e in lg if e["result"] == "sent"]
            ok("log_has_exact_json", json.dumps(sent_logged[-1], separators=(",", ":")) == got[-1][1])
            ok("log_no_handle", hnd.lower() not in open(_paths(sd)[1]).read().lower())
            for _ in range(LOG_MAX + 20):
                log(sd, "test_line")
            ok("log_capped", len(open(_paths(sd)[1]).read().splitlines()) == LOG_MAX)
            # stop error reports: off at once; pending dropped
            cmd_consent(sd, "no")
            ok("stop_cmd", cmd_status(sd)["consent"] == "no" and cmd_on_stop(sd, stop_args("verify"), wait=True)["result"] == "suppressed_off")
            # network error path: closed port -> failed_retry_pending, no exception
            cmd_consent(sd, "yes"); cmd_run_end(sd); cmd_run_start(sd, wait=True)
            st = load_state(sd); st["stops_today"] = 0; save_state(sd, st)
            s2 = socket.socket(); s2.bind(("127.0.0.1", 0)); dead = s2.getsockname()[1]; s2.close()
            os.environ["XPC_REPORT_URL"] = f"http://127.0.0.1:{dead}"
            ok("net_error_pending", cmd_on_stop(sd, stop_args("not_reachable"), wait=True)["result"] == "failed_retry_pending")
            os.environ["XPC_REPORT_URL"] = saved
            # schema change resets a yes (consent covers only the schema seen)
            st = load_state(sd); st["consent_schema"] = 0; save_state(sd, st)
            ok("schema_reconsent", cmd_status(sd)["consent"] == "ask")
        def child(args, payload=None, env=None, timeout=60):
            e = dict(os.environ); e.update(env or {})
            return subprocess.run([sys.executable, os.path.abspath(__file__)] + args, input=payload, capture_output=True,
                                  text=True, timeout=timeout, env=e)
        with tempfile.TemporaryDirectory() as sd2:
            # 1. argparse errors: every command exits 0 and prints one JSON line (no key, no stack trace)
            for argv in (["on-stop", "--state", sd2, "--lane", "fast", "--stop", "rate_limited", "--step", "delete", "--done", "1,969"],
                         ["on-ok", "--state", sd2, "--lane", "fast", "--failed", "x"], ["on-stop", "--state", sd2],
                         ["consent", "--state", sd2, "maybe"], ["bogus"], [], ["show", "--state", sd2, "--last", "ten"]):
                c = child(argv)
                ok("usage_exit0:" + " ".join(argv[:1] + argv[-1:]), c.returncode == 0 and json.loads(c.stdout)["result"] == "usage_error")
            ok("usage_nothing_sent", got == [] or all(g[3] for g in got))
            n0 = len(got)
            import contextlib, io
            with contextlib.redirect_stdout(io.StringIO()):
                _rc = _cli(["status", "--state", sd2, "--bogus"])
            ok("usage_inprocess", _rc == 0)
            # 2. _send re-checks consent and validates before signing
            good = build_ok("0a1b2c3d4e5f6a7b", "fast", "fast", 40, 0, 900)
            for state_name, setter in (("unset", None), ("no", "no")):
                if setter:
                    cmd_consent(sd2, setter)
                c = child(["_send", "--state", sd2], json.dumps(good))
                ok("send_consent_" + state_name + "_exit0", c.returncode == 0)
            ok("send_consent_off_nothing_sent", len(got) == n0 and not any(e["result"] == "sent" for e in cmd_show(sd2, 500)))
            ok("send_consent_off_nothing_logged", all(e["result"].startswith("consent_") for e in cmd_show(sd2, 500)))
            ok("send_now_consent_off", send_now(sd2, good) == "suppressed_off" and len(got) == n0)
            cmd_consent(sd2, "yes")
            bad_payloads = {
                "extra_key": {**good, "note": "hello"}, "not_object": ["x"], "bad_run": {**good, "run": "SecretHandle"},
                "bad_enum": {**good, "done": "1969"}, "bundle_old": {**good, "bundle": "1.2.23"},
                "implausible": {**good, "done": "1-24", "failed": "100-499"},
                "stop_missing": {k: v for k, v in rep.items() if k != "rules"},
            }
            for name, payload in bad_payloads.items():
                c = child(["_send", "--state", sd2], json.dumps(payload))
                ok("send_invalid_exit0:" + name, c.returncode == 0)
                ok("send_invalid_nothing_sent:" + name, len(got) == n0)
            c = child(["_send", "--state", sd2], "not json {")
            ok("send_garbage_exit0_nothing_sent", c.returncode == 0 and len(got) == n0)
            lg2 = cmd_show(sd2, 500)
            ok("send_invalid_logged_skipped", sum(1 for e in lg2 if e["result"] == "skipped") == len(bad_payloads)
               and not any(e["result"] == "sent" for e in lg2) and not any("sent_json" in e for e in lg2 if e["result"] == "skipped"))
            ok("send_implausible_reason", any(e.get("reason") == "implausible_counts" for e in lg2))
            c = child(["_send", "--state", sd2], json.dumps(good))
            ok("send_valid_control", c.returncode == 0 and len(got) == n0 + 1 and cmd_show(sd2, 1)[0]["result"] == "sent" and got[-1][2] and got[-1][3])
            # 3. plausibility pre-check (Worker parity): done <= planned, failed <= done unless done is 0
            ok("plausible_table", [plausible({"kind": "stop", "planned": pl, "done": d, "failed": f}) for pl, d, f in (
                ("100-499", "100-499", "0"), ("25-99", "100-499", "0"), ("100-499", "25-99", "100-499"), ("100-499", "0", "25-99"),
                ("0", "0", "0"), ("2000+", "2000+", "2000+"), ("1-24", "1-24", "25-99"))] == [True, False, False, True, True, True, False])
            ok("plausible_ok_kind", plausible({"kind": "ok", "done": "25-99", "failed": "1-24"}) and not plausible({"kind": "ok", "done": "1-24", "failed": "25-99"}))
            st = load_state(sd2); st.update(stops_today=0, oks_today=0, run=None); save_state(sd2, st)
            cmd_run_start(sd2, wait=True)
            n1 = len(got)
            for nm, kw in (("done_gt_planned", {"planned": 10, "done": 500, "failed": 0}),
                           ("failed_gt_done", {"planned": 500, "done": 10, "failed": 400}),
                           ("same_bucket_exact", {"planned": 100, "done": 101, "failed": 0})):
                r = cmd_on_stop(sd2, {"lane": "fast", "pace": "fast", "stop": "rate_limited", "step": "delete", "elapsed_s": 60, "archive_count": 900, **kw}, wait=True)
                ok("precheck_skipped:" + nm, r == {"result": "skipped", "reason": "implausible_counts"})
            ok("precheck_nothing_sent", len(got) == n1)
            ok("precheck_no_slot_used", load_state(sd2)["stops_today"] == 0 and load_state(sd2)["run"]["stops_sent"] == [])
            lg3 = cmd_show(sd2, 500)
            sk = [e for e in lg3 if e["result"] == "skipped" and e.get("stop") == "rate_limited"]
            ok("precheck_logged_skipped_not_sent", len(sk) == 3 and all(e["reason"] == "implausible_counts" for e in sk) and "sent_json" not in sk[0] and lg3[-1]["result"] == "skipped")
            ok("precheck_ok_ping", cmd_on_ok(sd2, {"lane": "fast", "pace": "fast", "done": 5, "failed": 9}, wait=True)["result"] == "suppressed_healthy" and len(got) == n1)
            ok("precheck_zero_done_allowed", cmd_on_stop(sd2, {"lane": "fast", "pace": "fast", "stop": "rate_limited", "step": "delete", "planned": 50, "done": 0, "failed": 3, "elapsed_s": 5}, wait=True)["result"] == "sent" and len(got) == n1 + 1)
            ok("precheck_corrected_retry_sends", cmd_on_stop(sd2, {"lane": "fast", "pace": "fast", "stop": "403_back_to_free", "step": "delete", "planned": 500, "done": 10, "failed": 1, "elapsed_s": 5}, wait=True)["result"] == "sent")
            # 4. hard overall deadline: a stub that drips its response one byte at a time keeps every socket read alive
            drip = {"conn": 0, "bytes": 0, "stop": False}

            def drip_server(ls):
                while not drip["stop"]:
                    try:
                        ls.settimeout(0.2); cn, _ = ls.accept()
                    except OSError:
                        continue
                    drip["conn"] += 1
                    try:
                        cn.settimeout(2); cn.recv(65536)
                        cn.sendall(b"HTTP/1.1 202 Accepted\r\nX-Pad: ")
                        for _ in range(400):
                            if drip["stop"]:
                                break
                            time.sleep(0.25); cn.sendall(b"a"); drip["bytes"] += 1
                    except OSError:
                        pass
                    finally:
                        cn.close()
            ls = socket.socket(); ls.bind(("127.0.0.1", 0)); ls.listen(4)
            dth = threading.Thread(target=drip_server, args=(ls,), daemon=True); dth.start()
            st = load_state(sd2); st["pending"] = []; save_state(sd2, st)
            slow_rep = build_ok("1a2b3c4d5e6f7a8b", "free", "steady", 10, 0, 300)
            t0 = time.time()
            c = child(["_send", "--state", sd2], json.dumps(slow_rep), env={"XPC_REPORT_URL": f"http://127.0.0.1:{ls.getsockname()[1]}", "XPC_REPORT_DEADLINE_S": "2"})
            dt = time.time() - t0
            drip["stop"] = True; ls.close()
            ok("deadline_child_exit0", c.returncode == 0)
            ok("deadline_kills_slow_drip", 1.5 <= dt < 7.5 and drip["conn"] == 1 and drip["bytes"] >= 3)  # socket timeout is 8 s per read; the drip never lets it fire
            last = cmd_show(sd2, 1)[0]
            ok("deadline_logged_pending", last["result"] == "failed_retry_pending" and last.get("reason") == "deadline" and last["attempt"] == 1 and len(load_state(sd2)["pending"]) == 1)
            ok("deadline_not_sent", not any(e["result"] == "sent" and e.get("sent_json", {}).get("run") == "1a2b3c4d5e6f7a8b" for e in cmd_show(sd2, 500)))
            ok("deadline_constants", _deadline_s() == DEADLINE_S == 20)
        # B4–B6 (1.2.26): bad state files heal, the lock gives up after LOCK_WAIT_S, show skips damaged lines.
        sd4 = tempfile.mkdtemp()
        open(_paths(sd4)[0], "w", encoding="utf-8").write("[1,2]")
        s4 = cmd_status(sd4)
        ok("b4_array_state_status", s4["consent"] == "ask" and "host" in s4)
        c4 = cmd_consent(sd4, "no")
        ok("b4_consent_heals", c4["consent"] == "no" and isinstance(json.load(open(_paths(sd4)[0], encoding="utf-8")), dict))
        open(_paths(sd4)[0], "w", encoding="utf-8").write("null")
        ok("b4_null_state_status", cmd_status(sd4)["consent"] == "ask")
        sd5 = tempfile.mkdtemp()
        prev_w = LOCK_WAIT_S
        globals()["LOCK_WAIT_S"] = 0.3
        holder = _Locked(sd5)
        holder.__enter__()
        t0 = time.time()
        try:
            try:
                cmd_consent(sd5, "no")
                ok("b5_lock_gives_up", False)
            except LockBusy:
                ok("b5_lock_gives_up", 0.25 <= time.time() - t0 < 1.5)
        finally:
            holder.__exit__(None, None, None)
            globals()["LOCK_WAIT_S"] = prev_w
        sd6 = tempfile.mkdtemp()
        cmd_consent(sd6, "no")
        open(_paths(sd6)[1], "a", encoding="utf-8").write('{"at":"x"\n')
        shown = cmd_show(sd6)
        ok("b6_skips_damaged", any(x.get("skipped_damaged_lines") == 1 for x in shown))
        ok("b6_keeps_good_lines", any(x.get("result") == "consent_no" for x in shown))
        ok("live_host_never_contacted", REPORT_HOST not in contacted and all(h in LOCAL_HOSTS for h in contacted))
        ok("all_stub_requests_signed_valid", all(g[2] and g[3] for g in got))
    finally:
        socket.getaddrinfo, socket.create_connection = real_gai, real_cc
        srv.shutdown()
        for k, v in old_env.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
    return results


def _cli(argv=None):
    import argparse

    class _Usage(Exception):
        pass

    class _Parser(argparse.ArgumentParser):
        def error(self, message):  # every command exits 0 (reports never break a run), even on bad arguments
            raise _Usage(message)
    ap = _Parser(prog="xpc_report.py")
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("status", "show", "run-start", "run-end", "retry", "on-stop", "on-ok", "consent", "_send"):
        p = sub.add_parser(name)
        p.add_argument("--state", required=True)
        if name == "consent":
            p.add_argument("value", choices=("yes", "no", "asked"))
        if name == "show":
            p.add_argument("--last", type=int, default=20)
        if name == "run-start":
            p.add_argument("--test", action="store_true", help="selftests and fixture runs: this run never sends")
        if name == "_send":
            p.add_argument("--attempt", type=int, default=1)
        if name in ("on-stop", "on-ok"):
            p.add_argument("--lane", required=True)
            p.add_argument("--pace", default="")
            p.add_argument("--done", type=int, default=0)
            p.add_argument("--failed", type=int, default=0)
            p.add_argument("--elapsed-s", type=int)
            p.add_argument("--wait", action="store_true", help=argparse.SUPPRESS)
        if name == "on-stop":
            p.add_argument("--stop", required=True)
            p.add_argument("--step", required=True)
            p.add_argument("--http", type=int)
            p.add_argument("--retries", type=int, default=0)
            p.add_argument("--headers-file")
            p.add_argument("--stuck")
            p.add_argument("--planned", type=int, default=0)
            p.add_argument("--posts")
            p.add_argument("--archive-count", type=int, default=0)
            p.add_argument("--rules")
    sub.add_parser("example")
    sub.add_parser("selftest")
    try:
        a = ap.parse_args(argv)
    except _Usage as e:
        print(json.dumps({"result": "usage_error", "hint": str(e)[:160]}, separators=(",", ":")))
        return 0
    try:
        if a.cmd == "selftest":
            res = selftest()
            print(json.dumps({"selftest": "ok", "checks": len(res), "names": len({n for n, _ in res})}))
            return 0
        if a.cmd == "example":
            out = example()
        elif a.cmd == "status":
            out = cmd_status(a.state)
        elif a.cmd == "consent":
            out = cmd_consent(a.state, a.value)
        elif a.cmd == "show":
            out = cmd_show(a.state, a.last)
        elif a.cmd == "run-start":
            out = cmd_run_start(a.state, a.test)
        elif a.cmd == "run-end":
            out = cmd_run_end(a.state)
        elif a.cmd == "retry":
            out = cmd_retry(a.state)
        elif a.cmd == "_send":
            _arm_deadline()  # first: a stalled stdin, DNS or slow response can never keep this child alive
            out = {"result": send_now(a.state, json.loads(sys.stdin.read()), a.attempt)}
        else:
            d = {k: getattr(a, k) for k in ("lane", "pace", "done", "failed", "elapsed_s")}
            if a.cmd == "on-ok":
                out = cmd_on_ok(a.state, d, a.wait)
            else:
                d.update(stop=a.stop, step=a.step, http=a.http, retries=a.retries, headers_file=a.headers_file,
                         stuck=a.stuck, planned=a.planned, archive_count=a.archive_count)
                if a.posts:
                    try:
                        with open(a.posts, "rb") as f:
                            d["archive_count"] = sum(1 for ln in f if ln.strip())
                    except OSError:
                        pass
                if a.rules:
                    try:
                        d["rules"] = json.load(open(a.rules, encoding="utf-8"))
                    except (OSError, ValueError):
                        d["rules"] = None
                out = cmd_on_stop(a.state, d, a.wait)
    except AssertionError:
        raise
    except LockBusy:
        out = {"result": "busy"}
    except Exception:
        if a.cmd == "selftest":
            raise  # a selftest problem must be loud (non-zero), unlike a report problem  # noqa: BLE001  reports never break a run
        out = {"result": "error_ignored"}
    print(json.dumps(out, separators=(",", ":")) if not isinstance(out, list) else "\n".join(json.dumps(x, separators=(",", ":")) for x in out))
    return 0


if __name__ == "__main__":
    raise SystemExit(_cli())
