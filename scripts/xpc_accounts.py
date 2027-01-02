"""X Post Cleaner 1.2.50: several X accounts in one home, and one delete queue.

Layout (nothing of 1.2.49 moves, so a rollback still reads it):
  <home>/state, <home>/archive               account #1 (the first account; "home": ".")
  <home>/accounts/<slug>/state, archive, logs, browser-profile   every added account
  <home>/accounts/registry.json              the account list (handle, X id, color, avatar, archive dates, profile)
  <home>/accounts/queue.json                 the delete queue (one account deletes at a time)

Rules: every plan, Approve and run names its handle and is refused for any other account; deletes never run on two
accounts at once; a lock or verification check on any account pauses the whole queue (same computer, same connection);
one daily action cap across all accounts plus each account's own pace cap. Writes nothing on X.
"""
import hashlib
import json
import os
import re
import shutil
import sys
from datetime import datetime, timedelta, date

__version__ = "1.2.58"

PACE_CAPS = {"steady": 100, "faster": 200, "fastest": 350}
GLOBAL_CAP_DEFAULT = 350          # every browser action on every account, per local day
GAP_MIN_DEFAULT = 20              # minutes between one account's run finishing and the next account starting
FAST_PER_DAY = 4512               # Fast lane posts and replies per day (own key), same as XPC paced delete
ARCHIVE_LINK_DAYS = 7             # X keeps an archive download link for a few days; remind before it lapses
ARCHIVE_STALE_DAYS = 30           # older archives miss newer posts; remind to request a fresh one
PARALLEL_NOTICE = ("Can't run deletes on two accounts at the same time; it raises the chance X locks your accounts "
                   "for automation under its own rules.")
QUEUE_OFFER = "Queue it instead? It starts on its own after the current run, with a short gap."
# Distinct, readable on dark and light paper; later accounts get golden-angle hues (no cap on accounts).
PALETTE = ["#1D9BF0", "#E0245E", "#17BF63", "#FFAD1F", "#794BC4", "#F45D22", "#0B7A75", "#8D6E63", "#1F3A93", "#9ACD32", "#FF69B4", "#90A4AE"]
HARD_CODES = ("account_locked", "verify_phone_id", "verify_email", "captcha", "login_wall", "unusual_activity",
              "account_warning", "suspended", "hard", "lock", "verify")


def _tz():
    try:
        import xpc_core as X
        return X.TZ
    except Exception:
        from datetime import timezone
        return timezone.utc


def _now(now=None):
    return now or datetime.now(_tz())


def _h(s):
    return str(s or "").strip().lstrip("@").strip()


def _hl(s):
    return _h(s).lower()


def _rj(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            v = json.load(f)
        return v if isinstance(v, type(default)) else default
    except Exception:
        return default


def _wj(path, obj):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    tmp = path + ".%d.tmp" % os.getpid()
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def default_home():
    try:
        import xpc_core as X
        return X.XPC_HOME
    except Exception:
        return os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))


def reg_path(home):
    return os.path.join(home, "accounts", "registry.json")


def queue_path(home):
    return os.path.join(home, "accounts", "queue.json")


def slug_for(handle, xid=""):
    h = re.sub(r"[^A-Za-z0-9_]", "", _h(handle))[:15] or "account"
    return h + "-" + hashlib.sha1((str(xid) or _hl(handle)).encode()).hexdigest()[:8]


def color_for(i):
    if i < len(PALETTE):
        return PALETTE[i]
    hue = int((i * 137.508) % 360)
    import colorsys
    r, g, b = colorsys.hls_to_rgb(hue / 360.0, 0.45, 0.75)
    return "#%02X%02X%02X" % (int(r * 255), int(g * 255), int(b * 255))


def avatar_for(handle):
    a = re.sub(r"[^A-Za-z0-9]", "", _h(handle))
    return (a[:2] or "?").upper()


# ---------------------------------------------------------------- registry
def _safe_home(rel):
    """An account's folder is "." (the first account) or accounts/<one name>; anything else (absolute, "..",
    nested) is a hand-edited registry and is never used."""
    if not isinstance(rel, str) or rel in ("", "."):
        return rel in ("", ".")
    parts = rel.replace("\\", "/").split("/")
    return len(parts) == 2 and parts[0] == "accounts" and re.fullmatch(r"[A-Za-z0-9_]{1,15}-[0-9a-f]{8}", parts[1]) is not None


def load(home):
    r = _rj(reg_path(home), {})
    if not isinstance(r, dict):
        r = {}
    raw = r.get("accounts", [])
    raw = raw if isinstance(raw, list) else []
    accs = [a for a in raw if isinstance(a, dict) and _h(a.get("handle")) and _safe_home(a.get("home") or ".")]
    bad = [a for a in raw if isinstance(a, dict) and a not in accs]
    try:
        cap = int(r.get("global_cap") or GLOBAL_CAP_DEFAULT)
    except (TypeError, ValueError):
        cap = GLOBAL_CAP_DEFAULT
    cap = min(max(cap, 25), 350)
    return {"v": 1, "accounts": accs, "global_cap": cap, "_refused": bad}


def save(home, reg):
    out = {k: v for k, v in reg.items() if k != "_refused"}
    out["accounts"] = list(reg.get("accounts", [])) + list(reg.get("_refused", []))
    _wj(reg_path(home), out)


def find(reg, handle):
    hl = _hl(handle)
    for a in reg["accounts"]:
        if _hl(a.get("handle")) == hl:
            return a
    return None


def account_dir(home, acc):
    rel = acc.get("home") or "."
    if not _safe_home(rel):
        raise ValueError("account folder outside this bot's accounts folder")
    return os.path.normpath(os.path.join(home, rel))


def state_dir(home, handle, reg=None):
    reg = reg or load(home)
    a = find(reg, handle)
    if not a:
        return None
    return os.path.join(account_dir(home, a), "state")


def _rgb(c):
    try:
        return tuple(int(c[k:k + 2], 16) for k in (1, 3, 5))
    except (ValueError, TypeError):
        return (0, 0, 0)


def _cdist(a, b):
    # "redmean" distance: close to how different two colors look, cheap
    r1, g1, b1 = _rgb(a)
    r2, g2, b2 = _rgb(b)
    rm = (r1 + r2) / 2.0
    return ((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2) ** 0.5


def _next_color(reg):
    """The palette first; after 12 accounts, the candidate hue and shade farthest from every color already used (no cap)."""
    used = [a.get("color") for a in reg["accounts"] if a.get("color")]
    for c in PALETTE:
        if c not in used:
            return c
    import colorsys
    best, best_d = None, -1.0
    for hi in range(48):
        for li in (0.36, 0.5, 0.64):
            r, g, b = colorsys.hls_to_rgb(hi / 48.0, li, 0.7)
            c = "#%02X%02X%02X" % (int(r * 255), int(g * 255), int(b * 255))
            d = min(_cdist(c, u) for u in used) if used else 999.0
            if d > best_d:
                best, best_d = c, d
    return best


def migrate(home, now=None):
    """Upgrade: the 1.2.49 single account becomes account #1, in place (home "."). Nothing is moved or rewritten in state/.
    Safe to run again; it only adds what is missing."""
    reg = load(home)
    made = False
    acct = _rj(os.path.join(home, "state", "account.json"), {})
    h = _h(acct.get("handle") or acct.get("username"))
    notes = []
    if h and not find(reg, h):
        reg["accounts"].insert(0, {"handle": h, "id": str(acct.get("id") or ""), "slug": slug_for(h, acct.get("id")),
                                   "home": ".", "primary": True, "color": _next_color(reg), "avatar": avatar_for(h),
                                   "added_at": _now(now).isoformat(timespec="seconds"), "profile_dir": "",
                                   "archive": _archive_dates(os.path.join(home, "state"))})
        made = True
    elif not h and not reg["accounts"]:
        notes.append("No signed-in account saved yet; the first account is added at sign-in.")
    # Older per-account folders (accounts/<handle>-<hash>/state/account.json) for a different handle are listed too.
    root = os.path.join(home, "accounts")
    if os.path.isdir(root):
        for d in sorted(os.listdir(root)):
            p = os.path.join(root, d)
            if not os.path.isdir(p):
                continue
            a2 = _rj(os.path.join(p, "state", "account.json"), {})
            h2 = _h(a2.get("handle") or a2.get("username"))
            if not h2:
                continue
            if find(reg, h2):
                if not any((x.get("home") or ".") == os.path.join("accounts", d) for x in reg["accounts"]):
                    notes.append("accounts/%s is an older copy for @%s; left as it is (not used)." % (d, h2))
                continue
            reg["accounts"].append({"handle": h2, "id": str(a2.get("id") or ""), "slug": d, "home": os.path.join("accounts", d),
                                    "primary": False, "color": _next_color(reg), "avatar": avatar_for(h2),
                                    "added_at": _now(now).isoformat(timespec="seconds"), "profile_dir": "",
                                    "archive": _archive_dates(os.path.join(p, "state"))})
            made = True
    if made or not os.path.exists(reg_path(home)):
        if reg["accounts"]:
            save(home, reg)
    return {"ok": True, "changed": made, "accounts": [a["handle"] for a in reg["accounts"]], "notes": notes}


def _archive_dates(sd):
    meta = _rj(os.path.join(sd, "import_meta.json"), {})
    req = _rj(os.path.join(sd, "archive_request.json"), {})
    return {"generated_at": str(meta.get("archive_generated_at") or meta.get("generated_at") or ""),
            "imported_at": str(meta.get("parsed_at") or ""),
            "requested_at": str(req.get("requested_at") or ""),
            "link_expires": str(req.get("link_expires") or req.get("archive_link_expires") or "")}


def add(home, handle, xid="", profile_dir=None, now=None):
    """"Add account" after the owner signs in: makes accounts/<slug>/ with state, archive, logs and its own browser
    profile folder, claims the folder for that handle, and lists it. Pulling the archive is the next step (XPC archive import
    with --out <that state folder>)."""
    h = _h(handle)
    if not re.fullmatch(r"[A-Za-z0-9_]{1,15}", h):
        return {"ok": False, "error": "That is not an X handle (letters, numbers and _ only, up to 15)."}
    migrate(home, now)
    reg = load(home)
    if find(reg, h):
        return {"ok": False, "error": "@%s is already in your accounts." % h, "already": True}
    if xid and any(str(a.get("id") or "") == str(xid) for a in reg["accounts"]):
        other = [a["handle"] for a in reg["accounts"] if str(a.get("id") or "") == str(xid)][0]
        return {"ok": False, "error": "That X account is already listed as @%s (it changed its handle). Nothing was added." % other}
    first = not reg["accounts"]
    slug = slug_for(h, xid)
    rel = "." if first else os.path.join("accounts", slug)
    d = os.path.normpath(os.path.join(home, rel))
    for sub in ("state", "archive", "logs"):
        os.makedirs(os.path.join(d, sub), exist_ok=True)
    if first:
        prof = profile_dir or os.path.join(home, "accounts", slug, "browser-profile")
    else:
        prof = profile_dir or os.path.join(d, "browser-profile")
    os.makedirs(prof, exist_ok=True)
    acct_file = os.path.join(d, "state", "account.json")
    if not os.path.exists(acct_file):
        _wj(acct_file, {"handle": h, "id": str(xid or "")})
    _wj(os.path.join(d, "state", "owner.json"), {"handle": h, "id": str(xid or "")})
    entry = {"handle": h, "id": str(xid or ""), "slug": slug, "home": rel, "primary": first, "color": _next_color(reg),
             "avatar": avatar_for(h), "added_at": _now(now).isoformat(timespec="seconds"),
             "profile_dir": os.path.relpath(prof, home), "archive": _archive_dates(os.path.join(d, "state"))}
    reg["accounts"].append(entry)
    save(home, reg)
    return {"ok": True, "account": entry, "state": os.path.join(d, "state"), "archive": os.path.join(d, "archive"),
            "profile": prof, "count": len(reg["accounts"])}


def _inside(path, root):
    rp, rr = os.path.realpath(path), os.path.realpath(root)
    return rp != rr and (rp + os.sep).startswith(rr + os.sep)


def remove(home, handle, confirm="", now=None):
    """Wipes the account's folder and browser profile, after the owner types the confirm phrase "REMOVE @handle".
    Never the first account (its data is the home itself), never one that is running or waiting in the queue."""
    reg = load(home)
    a = find(reg, handle)
    if not a and any(_hl(x.get("handle")) == _hl(handle) for x in reg.get("_refused", [])):
        return {"ok": False, "error": "@%s's folder is outside this bot's accounts folder (the account list was edited by hand), so nothing was deleted." % _h(handle)}
    if not a:
        return {"ok": False, "error": "@%s is not in your accounts." % _h(handle)}
    h = a["handle"]
    phrase = "REMOVE @%s" % h
    if (a.get("home") or ".") == "." or a.get("primary"):
        return {"ok": False, "error": "@%s is your first account; its data is this bot's main folder, so it can't be removed here. Nothing was deleted." % h}
    q = load_queue(home)
    busy = [i for i in q["items"] if _hl(i["handle"]) == _hl(h) and i["status"] in ("queued", "running")]
    if busy:
        return {"ok": False, "error": "@%s is %s in the delete queue. Take it out of the queue first. Nothing was deleted." % (h, busy[0]["status"])}
    if confirm.strip() != phrase:
        return {"ok": False, "needs_confirm": True, "confirm_phrase": phrase,
                "line": "This deletes everything saved for @%s on this computer: archive, rules, keep lists, goals, feed, logs and its browser sign-in. Nothing on X changes. Type %s to confirm." % (h, phrase)}
    d = account_dir(home, a)
    acc_root = os.path.join(home, "accounts")
    wiped = []
    if not _inside(d, acc_root):
        return {"ok": False, "error": "Refused: that folder is outside this bot's accounts folder. Nothing was deleted."}
    prof = os.path.normpath(os.path.join(home, a.get("profile_dir") or ""))
    if a.get("profile_dir") and os.path.isdir(prof) and not _inside(prof, d):
        if _inside(prof, acc_root) or _inside(prof, os.path.join(home, "profiles")):
            shutil.rmtree(prof)
            wiped.append(os.path.relpath(prof, home))
    if os.path.isdir(d):
        shutil.rmtree(d)
        wiped.append(os.path.relpath(d, home))
    reg["accounts"] = [x for x in reg["accounts"] if _hl(x["handle"]) != _hl(h)]
    save(home, reg)
    q["items"] = [i for i in q["items"] if _hl(i["handle"]) != _hl(h)]
    save_queue(home, q)
    return {"ok": True, "removed": h, "wiped": wiped, "count": len(reg["accounts"])}


# ---------------------------------------------------------------- guards
def refusal(what, made_for, signed_in):
    a, b = _h(made_for), _h(signed_in)
    if not a:
        return "This %s doesn't say which X account it is for, so it can't be used. Nothing was done. Redo it while signed in as the account you want to clean." % what
    if b and a.lower() != b.lower():
        return "This %s was made for @%s, but @%s is signed in. Nothing was done. Sign in as @%s, or redo it for @%s." % (what, a, b, a, b)
    return ""


def guard(home, handle, signed_in="", what="plan", code_handle=None, archive_id=None, state=None,
          delegate_handle="", signed_in_id="", verified_type=""):
    """One check for every plan, Approve, queue entry and run: the handle it names must be a listed account, must be the one
    signed in (1.2.55: fails closed when signed_in is empty/unknown; None is for offline queue checks only), must match the
    code it came from, the folder it reads must belong to it, and the archive in that folder must be that account's.
    1.2.55: returns Acting on @handle (account ID), detects delegate/team access, handle renames by numeric X user_id,
    and Organization accounts (Business/Government)."""
    reg = load(home)
    h = _h(handle)
    if not h:
        return {"ok": False, "line": refusal(what, "", signed_in)}
    a = find(reg, h)
    if reg["accounts"] and not a:
        return {"ok": False, "line": "@%s isn't one of your accounts here. Nothing was done. Say \"add account\" to add it." % h}
    # 1.2.55: Fail closed when signed-in handle is unknown (empty string); None is reserved for offline queue checks
    if signed_in is not None and not _h(signed_in):
        return {"ok": False, "line": "Could not confirm which X account is signed in. Nothing was done. Open X, check who is signed in, and try again."}
    sd = state or (os.path.join(account_dir(home, a), "state") if a else os.path.join(home, "state"))
    own = _rj(os.path.join(sd, "owner.json"), {})
    acct = _rj(os.path.join(sd, "account.json"), {})
    want_id = str((a or {}).get("id") or acct.get("id") or "")
    meta = _rj(os.path.join(sd, "import_meta.json"), {})
    arch_id = str(archive_id if archive_id is not None else (meta.get("archive_account_id") or meta.get("own_id") or ""))
    acct_id = want_id or arch_id
    # 1.2.55: Handle rename detection by immutable numeric X account ID
    if signed_in is not None and _h(signed_in) and _hl(signed_in) != h.lower():
        sid = str(signed_in_id or "").strip()
        if sid and acct_id and sid == acct_id:
            return {
                "ok": False, "renamed": True, "old_handle": h, "new_handle": _h(signed_in), "account_id": acct_id,
                "line": "Handle appears renamed from @%s to @%s (same account ID %s). Nothing was done yet — confirm the rename to resume on @%s." % (h, _h(signed_in), acct_id, _h(signed_in)),
            }
        return {"ok": False, "line": refusal(what, h, signed_in)}
    if code_handle is not None and _h(code_handle) and _hl(code_handle) != h.lower():
        return {"ok": False, "line": refusal(what, _h(code_handle), h)}
    if code_handle is not None and not _h(code_handle):
        return {"ok": False, "line": refusal(what, "", h)}
    folder_h = _h(own.get("handle") or acct.get("handle") or acct.get("username"))
    if folder_h and folder_h.lower() != h.lower():
        return {"ok": False, "line": "This folder holds @%s's data, not @%s's. Nothing was done." % (folder_h, h)}
    if want_id and arch_id and want_id != arch_id:
        return {"ok": False, "line": "The archive in @%s's folder belongs to a different X account. Nothing was done. Pull @%s's own archive." % (h, h)}
    acting_on = ("Acting on @%s (account ID %s)" % (h, acct_id)) if acct_id else ("Acting on @%s" % h)
    del_h = _h(delegate_handle or acct.get("delegate_handle") or "")
    delegate = bool(del_h and del_h.lower() != h.lower())
    delegate_note = (
        "You're signed in as @%s with team access to @%s%s. Confirm before changing anything."
        % (del_h, h, f" (account ID {acct_id})" if acct_id else "")
    ) if delegate else ""
    vtype = str(verified_type or acct.get("verified_type") or "").strip()
    is_org = vtype.lower() in ("business", "government")
    org_note = (
        "Organization account (%s check). Admins or affiliates may also post or delete — confirm who approved this cleanup before running."
        % ("gold" if vtype.lower() == "business" else "gray")
    ) if is_org else ""
    return {
        "ok": True, "line": "", "state": sd, "acting_on": acting_on, "account_id": acct_id,
        "delegate": delegate, "delegate_handle": del_h if delegate else "", "delegate_note": delegate_note,
        "organization_account": is_org, "verified_type": vtype, "org_note": org_note,
    }


def check_concurrent_activity(sd, recent_events=None, now=None, window_sec=300):
    """1.2.55: Detect recent delete/rate-limit activity within window_sec that suggests another XPC copy
    on another computer is running on the same X account."""
    t_now = _now(now)
    hits = []
    for ev in (recent_events or []):
        ts = ev.get("at") or ev.get("timestamp")
        kind = str(ev.get("kind") or ev.get("event") or "").lower()
        if not ts:
            continue
        try:
            dt = datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
            if dt.tzinfo is not None and t_now.tzinfo is None:
                dt = dt.replace(tzinfo=None)
            age = (t_now - dt).total_seconds()
            if 0 <= age <= window_sec and kind in ("delete", "rate_limit", "429", "batch_start"):
                hits.append({"kind": kind, "age_sec": int(age), "source": str(ev.get("source") or "another session")})
        except ValueError:
            pass
    if hits:
        return {
            "ok": False, "concurrent": True, "hits": hits,
            "line": "Another cleaner or session appears active on this X account in the last 5 minutes. Wait until it finishes so two copies don't clash.",
        }
    return {"ok": True, "concurrent": False, "hits": [], "line": ""}


# ---------------------------------------------------------------- budget
def _markers(sd):
    out = []
    if not sd or not os.path.isdir(sd):
        return out
    for n in os.listdir(sd):
        if n.startswith("resume_marker") and n.endswith(".json"):
            m = _rj(os.path.join(sd, n), {})
            if m:
                out.append(m)
    return out


def account_actions_today(sd, today):
    """Never undercounts: the largest count any of the account's markers holds for today."""
    best = 0
    for m in _markers(sd):
        if str(m.get("day_key") or "") == today:
            best = max(best, int(m.get("free_actions_today") or 0), int(m.get("actions_today") or 0))
    return best


def account_pace(sd):
    for m in sorted(_markers(sd), key=lambda m: str(m.get("updated_at") or ""), reverse=True):
        p = m.get("pace")
        if isinstance(p, dict):
            p = p.get("current")
        if str(p or "").lower() in PACE_CAPS:
            return str(p).lower()
    return "steady"


def budget(home, handle, now=None, reg=None):
    """Actions this account may still take today: the smaller of its own pace cap and what the global cap has left."""
    reg = reg or load(home)
    today = _now(now).date().isoformat()
    used = {}
    for a in reg["accounts"]:
        used[a["handle"]] = account_actions_today(os.path.join(account_dir(home, a), "state"), today)
    total = sum(used.values())
    a = find(reg, handle)
    if not a:
        return {"ok": False, "error": "@%s isn't one of your accounts here." % _h(handle)}
    sd = os.path.join(account_dir(home, a), "state")
    pace = account_pace(sd)
    own_left = max(0, PACE_CAPS[pace] - used.get(a["handle"], 0))
    glob_left = max(0, reg["global_cap"] - total)
    left = min(own_left, glob_left)
    line = ""
    if left == 0:
        line = ("@%s reached today's %s pace (%d)." % (a["handle"], pace.capitalize(), PACE_CAPS[pace]) if own_left == 0 else
                "All accounts together reached today's cap of %d actions. Deletes continue tomorrow." % reg["global_cap"])
    return {"ok": True, "handle": a["handle"], "left": left, "own_left": own_left, "global_left": glob_left,
            "global_cap": reg["global_cap"], "global_used": total, "pace": pace, "day_key": today, "line": line}


def set_global_cap(home, cap):
    reg = load(home)
    cap = int(cap)
    if cap < 25 or cap > 350:
        return {"ok": False, "error": "The cap across all accounts is between 25 and 350 actions a day."}
    reg["global_cap"] = cap
    save(home, reg)
    return {"ok": True, "global_cap": cap}


# ---------------------------------------------------------------- queue
def load_queue(home):
    q = _rj(queue_path(home), {})
    items = [i for i in q.get("items", []) if isinstance(i, dict) and _h(i.get("handle"))]
    return {"v": 1, "items": items, "paused": q.get("paused") if isinstance(q.get("paused"), dict) else None,
            "gap_min": int(q.get("gap_min") or GAP_MIN_DEFAULT), "last_finished_at": str(q.get("last_finished_at") or ""),
            "log": [x for x in q.get("log", []) if isinstance(x, dict)][-200:]}


def save_queue(home, q):
    _wj(queue_path(home), q)


def _qlog(q, now, event, handle="", **kw):
    q["log"].append({"at": _now(now).isoformat(timespec="seconds"), "event": event, "handle": handle, **kw})


def running(q):
    for i in q["items"]:
        if i["status"] == "running":
            return i
    return None


def _batch_info(home, handle, batch_file):
    """The approved batch for this account: its handle must match; returns (info, refusal)."""
    reg = load(home)
    a = find(reg, handle)
    if not a:
        return None, "@%s isn't one of your accounts here. Nothing was done." % _h(handle)
    sd = os.path.join(account_dir(home, a), "state")
    p = batch_file if os.path.isabs(batch_file or "") else os.path.join(sd, batch_file or "approved_batch.json")
    b = _rj(p, {})
    if not b:
        return None, "No approved list found for @%s. Approve its cleanup list first (preview, then Approve)." % a["handle"]
    bh = _h(b.get("handle"))
    r = refusal("approved list", bh, a["handle"])
    if r:
        return None, r
    if not _inside(p, account_dir(home, a)) and (a.get("home") or ".") != ".":
        return None, "That approved list is not in @%s's folder. Nothing was done." % a["handle"]
    ids = b.get("ids") or b.get("queue") or []
    total = int(b.get("n") or b.get("total") or b.get("count") or len(ids) or 0)
    return {"handle": a["handle"], "batch_file": os.path.relpath(p, home), "batch_id": str(b.get("batch_id") or b.get("id") or os.path.basename(p)),
            "total": total, "lane": str(b.get("lane") or "free"), "rules_hash": str(b.get("rules_hash") or ""),
            "export_sha256": str(b.get("export_sha256") or "")}, ""


def try_start(home, handle, batch_file="approved_batch.json", signed_in="", now=None):
    """Called before the first delete of an approved run. Another account running: refuse with the notice and offer the queue."""
    g = guard(home, handle, signed_in, what="delete run")
    if not g["ok"]:
        return {"ok": False, "start": False, "line": g["line"]}
    info, why = _batch_info(home, handle, batch_file)
    if why:
        return {"ok": False, "start": False, "line": why}
    q = load_queue(home)
    if q["paused"]:
        return {"ok": False, "start": False, "paused": True, "line": pause_line(q)}
    r = running(q)
    if r and _hl(r["handle"]) != _hl(info["handle"]):
        return {"ok": False, "start": False, "notice": PARALLEL_NOTICE, "offer_queue": True, "offer": QUEUE_OFFER,
                "running": r["handle"], "line": PARALLEL_NOTICE + " " + QUEUE_OFFER}
    if r and _hl(r["handle"]) == _hl(info["handle"]):
        return {"ok": True, "start": True, "already_running": True, "item": r}
    others = [i for i in q["items"] if i["status"] == "queued" and _hl(i["handle"]) != _hl(info["handle"])]
    mine = [i for i in q["items"] if i["status"] == "queued" and _hl(i["handle"]) == _hl(info["handle"])]
    if others and not mine:
        # Accounts already waiting go first; this one joins the end of the queue (its own Approve still applies).
        return {"ok": False, "start": False, "offer_queue": True, "waiting": [i["handle"] for i in others],
                "line": "@%s %s waiting in the queue. Queue @%s after %s?" % (", @".join(i["handle"] for i in others),
                                                                     "is" if len(others) == 1 else "are", info["handle"], "it" if len(others) == 1 else "them")}
    first_q = [i for i in q["items"] if i["status"] == "queued"]
    if mine and first_q and _hl(first_q[0]["handle"]) != _hl(info["handle"]):
        return {"ok": False, "start": False, "line": "@%s is ahead of @%s in the queue; it starts on its own in that order." % (first_q[0]["handle"], info["handle"])}
    if mine and q["last_finished_at"]:
        try:
            ready = datetime.fromisoformat(q["last_finished_at"]) + timedelta(minutes=q["gap_min"])
            if _now(now) < ready:
                return {"ok": False, "start": False, "wait_until": ready.isoformat(timespec="seconds"),
                        "line": "@%s starts at %s (a short gap between accounts)." % (info["handle"], ready.strftime("%-I:%M %p"))}
        except ValueError:
            pass
    item = mine[0] if mine else {"handle": info["handle"], "added_at": _now(now).isoformat(timespec="seconds"), **info}
    item.update(status="running", started_at=_now(now).isoformat(timespec="seconds"))
    if not mine:
        q["items"].insert(0, item)
    _qlog(q, now, "start", info["handle"], batch_id=info["batch_id"])
    save_queue(home, q)
    return {"ok": True, "start": True, "item": item}


def enqueue(home, handle, batch_file="approved_batch.json", approved=False, signed_in="", now=None):
    """The owner approved this account's run while another runs: it waits and starts on its own afterwards. approved=True
    means the Approve for this account's list passed its batch check just now (the owner's own reply); without it nothing is queued."""
    if not approved:
        return {"ok": False, "line": "Queueing needs this account's own Approve (its preview, then Approve). Nothing was queued."}
    g = guard(home, handle, None, what="queued run")
    if not g["ok"]:
        return {"ok": False, "line": g["line"]}
    info, why = _batch_info(home, handle, batch_file)
    if why:
        return {"ok": False, "line": why}
    q = load_queue(home)
    if any(_hl(i["handle"]) == _hl(info["handle"]) and i["status"] in ("queued", "running") for i in q["items"]):
        return {"ok": False, "already": True, "line": "@%s is already in the queue." % info["handle"]}
    item = {"handle": info["handle"], "status": "queued", "added_at": _now(now).isoformat(timespec="seconds"),
            "approved_at": _now(now).isoformat(timespec="seconds"), **info}
    q["items"].append(item)
    _qlog(q, now, "queued", info["handle"], batch_id=info["batch_id"])
    save_queue(home, q)
    pos = [i["handle"] for i in q["items"] if i["status"] in ("queued", "running")].index(info["handle"]) + 1
    return {"ok": True, "queued": True, "position": pos,
            "line": "@%s is queued (#%d). It starts on its own after the current run, with a %d-minute gap. No second Approve needed." % (info["handle"], pos, q["gap_min"])}


def finish(home, handle, now=None):
    q = load_queue(home)
    r = running(q)
    if not r or _hl(r["handle"]) != _hl(handle):
        return {"ok": False, "line": "@%s isn't the account running now." % _h(handle)}
    r.update(status="done", finished_at=_now(now).isoformat(timespec="seconds"))
    q["last_finished_at"] = r["finished_at"]
    _qlog(q, now, "done", r["handle"])
    save_queue(home, q)
    return {"ok": True, "done": r["handle"], "next": next_step(home, now=now, dry=True)}


def is_hard(code):
    c = str(code or "").lower()
    return any(k in c for k in HARD_CODES)


def stop(home, handle, code="", kind="", now=None):
    """A slowdown, lock or verification check on a running account. Hard (lock, verify, captcha, warning, suspension) pauses
    the WHOLE queue: the accounts share this computer and connection, so X may treat them together. Soft stops change nothing here."""
    q = load_queue(home)
    hard = (kind == "hard") or (kind != "soft" and is_hard(code))
    if not hard:
        return {"ok": True, "paused": False, "line": ""}
    q["paused"] = {"handle": _h(handle), "code": str(code or "hard"), "at": _now(now).isoformat(timespec="seconds")}
    _qlog(q, now, "paused", _h(handle), code=str(code or "hard"))
    save_queue(home, q)
    return {"ok": True, "paused": True, "line": pause_line(q)}


def pause_line(q):
    p = q.get("paused") or {}
    waiting = [i["handle"] for i in q["items"] if i["status"] == "queued"]
    rest = (" @" + ", @".join(waiting) + " wait too.") if waiting else ""
    return ("X stopped @%s (%s). The whole queue is paused because your accounts share this computer and connection.%s "
            "Clear it on X, then say Resume." % (p.get("handle", "?"), str(p.get("code", "check")).replace("_", " "), rest))


def resume(home, owner_said=False, now=None):
    if not owner_said:
        return {"ok": False, "line": "Only the owner's Resume restarts the queue."}
    q = load_queue(home)
    was = q["paused"]
    q["paused"] = None
    _qlog(q, now, "resumed", (was or {}).get("handle", ""))
    save_queue(home, q)
    return {"ok": True, "resumed": bool(was), "next": next_step(home, now=now, dry=True)}


def next_step(home, now=None, dry=False):
    """What the queue does now. Running account → continue it (its marker says where). Paused → wait for the owner.
    Otherwise the first queued account starts once the gap since the last finish has passed and the day has budget."""
    q = load_queue(home)
    n = _now(now)
    if q["paused"]:
        return {"action": "paused", "line": pause_line(q)}
    r = running(q)
    if r:
        return {"action": "continue", "handle": r["handle"], "batch_file": r.get("batch_file")}
    waiting = [i for i in q["items"] if i["status"] == "queued"]
    if not waiting:
        return {"action": "idle"}
    nxt = waiting[0]
    if q["last_finished_at"]:
        try:
            ready = datetime.fromisoformat(q["last_finished_at"]) + timedelta(minutes=q["gap_min"])
            if n < ready:
                return {"action": "wait", "handle": nxt["handle"], "until": ready.isoformat(timespec="seconds"),
                        "line": "@%s starts at %s (a short gap between accounts)." % (nxt["handle"], ready.strftime("%-I:%M %p"))}
        except ValueError:
            pass
    b = budget(home, nxt["handle"], now=n)
    if b.get("ok") and b["left"] == 0:
        return {"action": "wait", "handle": nxt["handle"], "until": (datetime.combine(n.date() + timedelta(days=1), datetime.min.time())).replace(tzinfo=n.tzinfo).isoformat(timespec="seconds"), "line": b["line"]}
    g = guard(home, nxt["handle"], None, what="queued run")
    if not g["ok"]:
        return {"action": "blocked", "handle": nxt["handle"], "line": g["line"]}
    if dry:
        return {"action": "start", "handle": nxt["handle"], "batch_file": nxt.get("batch_file")}
    nxt.update(status="running", started_at=n.isoformat(timespec="seconds"))
    _qlog(q, now, "auto_start", nxt["handle"])
    save_queue(home, q)
    return {"action": "start", "handle": nxt["handle"], "batch_file": nxt.get("batch_file"), "auto": True,
            "line": "@%s started on its own (approved when you queued it)." % nxt["handle"]}


def move(home, handle, to):
    q = load_queue(home)
    act = [i for i in q["items"] if i["status"] == "queued"]
    it = [i for i in act if _hl(i["handle"]) == _hl(handle)]
    if not it:
        return {"ok": False, "line": "@%s isn't waiting in the queue." % _h(handle)}
    act.remove(it[0])
    to = max(0, min(int(to), len(act)))
    act.insert(to, it[0])
    others = [i for i in q["items"] if i["status"] != "queued"]
    q["items"] = [i for i in others if i["status"] == "running"] + act + [i for i in others if i["status"] != "running"]
    save_queue(home, q)
    return {"ok": True, "order": [i["handle"] for i in act]}


def dequeue(home, handle, now=None):
    q = load_queue(home)
    it = [i for i in q["items"] if _hl(i["handle"]) == _hl(handle) and i["status"] in ("queued", "running")]
    if not it:
        return {"ok": False, "line": "@%s isn't in the queue." % _h(handle)}
    if it[0]["status"] == "running":
        return {"ok": False, "line": "@%s is deleting now. Say Pause first; then it can come out of the queue." % it[0]["handle"]}
    it[0]["status"] = "removed"
    _qlog(q, now, "removed", it[0]["handle"])
    save_queue(home, q)
    return {"ok": True, "removed": it[0]["handle"], "line": "@%s is out of the queue. Its approved list is kept; approve again to queue it." % it[0]["handle"]}


def apply_code(home, code, now=None):
    """XPCQ1.<base64 JSON {o: [handles in order], r: [handles to take out]}> from the Page's queue box."""
    import base64
    s = str(code or "").strip()
    if not s.startswith("XPCQ1."):
        return {"ok": False, "line": "That isn't a queue code from the Page."}
    try:
        raw = s[6:]
        if len(raw) > 20000:
            raise ValueError("too long")
        d = json.loads(base64.b64decode(raw + "=" * (-len(raw) % 4)).decode("utf-8"))
        if not isinstance(d, dict) or not isinstance(d.get("o", []), list) or not isinstance(d.get("r", []), list):
            raise ValueError("shape")
    except Exception:
        return {"ok": False, "line": "That queue code is damaged. Copy it again from the Page."}
    out = {"ok": True, "removed": [], "order": None}
    for h in d.get("r", []) or []:
        r = dequeue(home, h, now)
        if r["ok"]:
            out["removed"].append(r["removed"])
    order = [x for x in (d.get("o") or []) if isinstance(x, str)]
    for pos, h in enumerate(order[:PAGE_QUEUE_ROWS * 4]):
        m = move(home, h, pos)
        if m["ok"]:
            out["order"] = m["order"]
    return out


def _remaining(home, item, reg):
    a = find(reg, item["handle"])
    if not a:
        return 0
    sd = os.path.join(account_dir(home, a), "state")
    done = 0
    for m in _markers(sd):
        if str(m.get("approved_batch_id") or "") == str(item.get("batch_id") or ""):
            done = max(done, int(m.get("next_index") or 0))
    return max(0, int(item.get("total") or 0) - done)


def etas(home, now=None):
    """Finish date per account in queue order, one account at a time, each day limited by the account's own pace and by
    what the global cap leaves. Estimates (X can slow a run down)."""
    reg = load(home)
    q = load_queue(home)
    n = _now(now)
    today = n.date()
    order = ([running(q)] if running(q) else []) + [i for i in q["items"] if i["status"] == "queued"]
    used_today = sum(account_actions_today(os.path.join(account_dir(home, a), "state"), today.isoformat()) for a in reg["accounts"])
    day, cap_left = today, max(0, reg["global_cap"] - used_today)
    out = []
    for it in order:
        a = find(reg, it["handle"])
        if not a:
            continue
        sd = os.path.join(account_dir(home, a), "state")
        pace = account_pace(sd)
        left = _remaining(home, it, reg)
        fast = it.get("lane") == "fast"
        own_today = account_actions_today(sd, today.isoformat()) if day == today else 0
        start_day = day
        guard_days = 0
        while left > 0 and guard_days < 4000:
            per = FAST_PER_DAY if fast else min(PACE_CAPS[pace] - own_today, cap_left)
            per = max(0, per)
            take = min(left, per)
            left -= take
            if not fast:
                cap_left -= take
            if left > 0:
                day += timedelta(days=1)
                cap_left, own_today = reg["global_cap"], 0
                guard_days += 1
            else:
                own_today += take
        out.append({"handle": it["handle"], "status": it["status"], "remaining": _remaining(home, it, reg), "pace": pace,
                    "starts": start_day.isoformat(), "finish": day.isoformat(), "color": a.get("color"), "lane": it.get("lane", "free")})
    return {"items": out, "global_cap": reg["global_cap"], "used_today": used_today, "paused": bool(q["paused"]),
            "gap_min": q["gap_min"], "note": "Estimates. One account deletes at a time; X can slow a run down."}


def busy(home):
    """For the update gate: a running or queued delete keeps the install waiting ('running' or 'unfinished')."""
    q = load_queue(home)
    if running(q):
        return "running"
    if q["paused"]:
        return "unfinished"
    if any(i["status"] == "queued" for i in q["items"]):
        return "unfinished"
    return ""


def one_liner(home, now=None):
    """One combined daily line across accounts (Page only)."""
    reg = load(home)
    n = _now(now)
    today = n.date().isoformat()
    parts = []
    total = 0
    e = {x["handle"].lower(): x for x in etas(home, now)["items"]}
    q = load_queue(home)
    qorder = [x.lower() for x in e]
    accs = sorted(reg["accounts"], key=lambda a: qorder.index(a["handle"].lower()) if a["handle"].lower() in qorder else 10 ** 6)
    for a in accs:
        sd = os.path.join(account_dir(home, a), "state")
        used = account_actions_today(sd, today)
        total += used
        st = e.get(a["handle"].lower())
        if used or st:
            bit = "@%s %d today" % (a["handle"], used)
            if st:
                bit += ", " + ("done by %s" % _md(st["finish"]) if st["status"] == "running" else "queued, about %s" % _md(st["finish"]))
            parts.append(bit)
    if not parts:
        return {"line": ""}
    line = "; ".join(parts) + ". %d of %d actions used across accounts." % (total, reg["global_cap"])
    if q["paused"]:
        line += " Queue paused: X stopped @%s." % q["paused"].get("handle", "?")
    return {"line": line}


def _md(iso):
    try:
        d = date.fromisoformat(iso)
        return d.strftime("%b ") + str(d.day)
    except ValueError:
        return iso


# ---------------------------------------------------------------- archive expiry
def set_archive(home, handle, requested_at=None, link_expires=None, generated_at=None):
    reg = load(home)
    a = find(reg, handle)
    if not a:
        return {"ok": False, "error": "@%s isn't one of your accounts here." % _h(handle)}
    ar = a.setdefault("archive", {})
    for k, v in (("requested_at", requested_at), ("link_expires", link_expires), ("generated_at", generated_at)):
        if v:
            ar[k] = v
    save(home, reg)
    return {"ok": True, "archive": ar}


def expiry(home, now=None):
    """Per-account archive reminders: a download link about to lapse, or an archive old enough to miss newer posts."""
    reg = load(home)
    n = _now(now)
    out = []
    for a in reg["accounts"]:
        ar = dict(a.get("archive") or {})
        ar.update({k: v for k, v in _archive_dates(os.path.join(account_dir(home, a), "state")).items() if v and not ar.get(k)})
        line, level = "", ""
        le = ar.get("link_expires")
        if le and not ar.get("imported_at"):
            try:
                t = datetime.fromisoformat(le)
                if t.tzinfo is None:
                    t = t.replace(tzinfo=n.tzinfo)
                hrs = (t - n).total_seconds() / 3600
                if hrs < 0:
                    line, level = "@%s: the archive download link expired. Request a new archive." % a["handle"], "expired"
                elif hrs < 48:
                    line, level = "@%s: the archive download link expires %s. Download it before then." % (a["handle"], t.strftime("%b %-d, %-I:%M %p")), "soon"
            except ValueError:
                pass
        base = ar.get("generated_at") or ar.get("imported_at")
        if not line and base:
            try:
                t = datetime.fromisoformat(base[:19])
                age = (n.replace(tzinfo=None) - t).days
                if age >= ARCHIVE_STALE_DAYS:
                    line, level = "@%s: the archive is %d days old and misses newer posts. Request a fresh one before the next cleanup." % (a["handle"], age), "stale"
            except ValueError:
                pass
        if not line and not base and not le:
            line, level = "@%s: no archive yet. Request it so counts can load." % a["handle"], "none"
        out.append({"handle": a["handle"], "level": level, "line": line})
    return {"items": out, "reminders": [x["line"] for x in out if x["line"]]}


# ---------------------------------------------------------------- Page summaries
def summary(home, a, now=None):
    """Light per-account numbers for the pill view. Counts only, never post text."""
    import xpc_core as X
    sd = os.path.join(account_dir(home, a), "state")
    out = {"handle": a["handle"], "color": a.get("color") or PALETTE[0], "avatar": a.get("avatar") or avatar_for(a["handle"])}
    pp = os.path.join(sd, "posts.jsonl")
    posts = X._read_posts(pp) if os.path.exists(pp) else []
    rules = _rj(os.path.join(sd, "rules.json"), {})
    kept = _rj(os.path.join(sd, "keep_list.json"), {})
    keep_ids = kept.get("ids") if isinstance(kept.get("ids"), list) else []
    out["posts"] = len(posts)
    if posts:
        try:
            v = X.compute_verdicts(posts, rules or X.base_rules(), pins=keep_ids, handle=a["handle"])
            out["del"], out["keep"] = int(v.get("matched", 0)), int(v.get("kept", 0))
        except Exception:
            out["del"], out["keep"] = -1, -1
        try:
            h = X.account_health(posts)
            sig = h.get("signals") or []
            out["health"] = {"n": len(sig), "top": [str(s.get("code"))[:24] for s in sig[:3]], "line": str(h.get("summary") or "")[:80]}
        except Exception:
            out["health"] = {"n": -1, "top": [], "line": ""}
        cut = (_now(now) - timedelta(days=30)).date().isoformat()
        out["posts30"] = sum(1 for p in posts if str(p.get("created_at") or p.get("date") or "")[:10] >= cut)
    else:
        out.update({"del": 0, "keep": 0, "health": {"n": 0, "top": [], "line": ""}, "posts30": 0})
    words = []
    for k in ("deleteWords", "keepWords"):
        w = rules.get(k)
        if isinstance(w, list):
            words.append("%s %d" % ("delete words" if k == "deleteWords" else "keep words", len(w)))
    kinds = [k for k in ("posts", "replies", "reposts", "quotes", "community") if rules.get(k)]
    out["rules"] = (", ".join(kinds) or "no kinds picked") + ("; " + ", ".join(words) if words else "") + ("; %d kept" % len(keep_ids) if keep_ids else "")
    st = _rj(os.path.join(sd, "analytics", "settings.json"), {})
    goals = st.get("goals") if isinstance(st.get("goals"), list) else []
    out["goals"] = [str(g.get("toward") or g.get("away") or g.get("id") or "goal")[:30] for g in goals if isinstance(g, dict)][:3]
    out["expiry"] = ""
    for x in expiry(home, now)["items"]:
        if _hl(x["handle"]) == _hl(a["handle"]):
            t = x["line"].split(": ", 1)[-1] if x["line"] else ""
            out["expiry"] = (t[:1].upper() + t[1:]) if t else ""
    q = load_queue(home)
    it = [i for i in q["items"] if _hl(i["handle"]) == _hl(a["handle"]) and i["status"] in ("queued", "running")]
    out["run"] = it[0]["status"] if it else ""
    try:  # 1.2.51: copycat counts and the payout line from this account's own guard files
        import xpc_guard
        g = xpc_guard.summary(sd)
        if g:
            out["guard"] = g
    except Exception:
        pass
    return out


def page_rows(home, signed_in="", now=None, sums=None):
    """ACCOUNTS rows for page-state --accounts: the 1.2.49 fields (handle, status, active) plus color, avatar and the summary."""
    reg = load(home)
    rows = []
    e = {x["handle"].lower(): x for x in etas(home, now)["items"]}
    for a in reg["accounts"]:
        s = (sums or {}).get(a["handle"].lower()) or summary(home, a, now)
        st = e.get(a["handle"].lower())
        status = "This account" if _hl(a["handle"]) == _hl(signed_in) else ("Deleting now" if s.get("run") == "running" else ("Queued" if s.get("run") == "queued" else "Ready"))
        if st:
            s["eta"] = st["finish"]
        rows.append({"handle": a["handle"], "status": status, "active": _hl(a["handle"]) == _hl(signed_in),
                     "color": s["color"], "avatar": s["avatar"], "sum": {k: v for k, v in s.items() if k not in ("handle", "color", "avatar")}})
    return rows


def page_queue(home, now=None):
    e = etas(home, now)
    q = load_queue(home)
    shown = e["items"][:PAGE_QUEUE_ROWS]
    return {"items": [{"handle": i["handle"], "status": i["status"], "remaining": i["remaining"], "finish": i["finish"],
                       "color": i["color"]} for i in shown], "more": len(e["items"]) - len(shown),
            "cap": e["global_cap"], "used": e["used_today"], "paused": pause_line(q) if q["paused"] else "",
            "gap": q["gap_min"], "line": one_liner(home, now)["line"]}


PAGE_EDIT_MAX = 19500   # one EditCanvas call (old + new text of every edit) stays under 20,000 B
PAGE_QUEUE_ROWS = 25    # the queue box lists the first 25; the rest is a count (the bot keeps the full order)


def _slim_rows(rows, full, keep_n=None):
    """Rows for the Page within one update: accounts named in full keep their summary, others carry the pill fields
    only (the Page says their numbers stay on the bot's computer). keep_n trims the lightest rows from the end, never
    an active, running or queued one; the Page shows the trimmed count as +N more."""
    out = []
    for r in rows:
        r2 = dict(r)
        if r2.get("avatar") == avatar_for(r2["handle"]):
            r2.pop("avatar")
        if _hl(r2["handle"]) not in full:
            sm = r2.pop("sum", None) or {}
            if sm.get("run"):   # the pill still says Deleting or Queued, with its date
                r2["sum"] = {k: sm[k] for k in ("run", "eta") if sm.get(k)}
        out.append(r2)
    if keep_n is None or keep_n >= len(out):
        return out, 0
    must = lambda r: r.get("active") or r.get("status") in ("Deleting now", "Queued") or _hl(r["handle"]) in full
    pri = [r for r in out if must(r)]
    rest = [r for r in out if not must(r)]
    keep = set(id(r) for r in pri + rest[:max(0, keep_n - len(pri))])
    kept = [r for r in out if id(r) in keep]
    return kept, len(out) - len(kept)



def _decl_spans(src, name):
    """Every declaration of name (const name ... ;) that starts a statement (after ; { } or at the start), so text
    inside a comment or a string never counts as the declaration."""
    out = []
    import xpc_core as _X
    for m in re.finditer(r"(?<![A-Za-z0-9_$])const\s+" + re.escape(name) + r"(?![A-Za-z0-9_$])", src):
        k = m.start() - 1
        while k >= 0 and src[k] in " \t\r\n":
            k -= 1
        if k >= 0 and src[k] not in ";{}":
            continue
        eq = src.find("=", m.end())
        if eq < 0:
            continue
        end = _X._stmt_end(src, eq + 1)
        if end is None:
            continue
        out.append((m.start(), eq, end))
    return out


PAGE_TOO_OLD = "This Page is still on the older version and needs the 1.2.50 Page update first. Nothing was changed."
PAGE_DAMAGED = "This Page file isn't a readable Page (its account lines are damaged or repeated). Save the current Page again and retry. Nothing was changed."
PAGE_MISSING = "page-edit needs --canvas with the current Page file (saved from ReadCanvas). Nothing was changed."


def _balanced(text, open_c, close_c):
    t = text.strip()
    if not (t.startswith(open_c) and t.endswith(close_c)):
        return False
    depth, quote, esc = 0, None, False
    for c in t:
        if quote:
            if esc:
                esc = False
            elif c == "\\":
                esc = True
            elif c == quote:
                quote = None
            continue
        if c in "\"'" or c == chr(96):
            quote = c
        elif c in "[{(":
            depth += 1
        elif c in "]})":
            depth -= 1
            if depth < 0:
                return False
    return depth == 0 and quote is None


def page_canvas_check(canvas):
    """(src, None) when canvas is a readable 1.2.50 Page with exactly one ACCOUNTS and one ACCOUNT_QUEUE declaration;
    else (None, refusal dict). ACCOUNTS_MORE is optional (a Page without it just gets no +N more count)."""
    if not canvas:
        return None, {"ok": False, "error": PAGE_MISSING, "line": PAGE_MISSING}
    if not os.path.exists(canvas):
        return None, {"ok": False, "error": "That Page file isn't there: %s. Nothing was changed." % canvas,
                      "line": "That Page file isn't there. Save the current Page again and retry. Nothing was changed."}
    if not os.path.isfile(canvas):
        return None, {"ok": False, "error": "That isn't a Page file: %s. Nothing was changed." % canvas,
                      "line": "That isn't a Page file. Save the current Page again and retry. Nothing was changed."}
    try:
        with open(canvas, encoding="utf-8") as f:
            src = f.read()
    except UnicodeDecodeError:
        return None, {"ok": False, "error": PAGE_DAMAGED, "line": PAGE_DAMAGED}
    except OSError as e:
        return None, {"ok": False, "error": "That Page file can't be read (%s). Nothing was changed." % e.__class__.__name__,
                      "line": "That Page file can't be read. Save the current Page again and retry. Nothing was changed."}
    acc, que, more = _decl_spans(src, "ACCOUNTS"), _decl_spans(src, "ACCOUNT_QUEUE"), _decl_spans(src, "ACCOUNTS_MORE")
    if len(acc) > 1 or len(que) > 1 or len(more) > 1:
        return None, {"ok": False, "error": PAGE_DAMAGED, "line": PAGE_DAMAGED}
    if not acc or not que:
        return None, {"ok": False, "error": PAGE_TOO_OLD, "line": PAGE_TOO_OLD, "needs_page_update": True}
    a, q = acc[0], que[0]
    if not _balanced(src[a[1] + 1:a[2]], "[", "]"):
        return None, {"ok": False, "error": PAGE_DAMAGED, "line": PAGE_DAMAGED}
    qv = src[q[1] + 1:q[2]].strip()
    if not (qv == "null" or _balanced(qv, "{", "}")):
        return None, {"ok": False, "error": PAGE_DAMAGED, "line": PAGE_DAMAGED}
    if more and not re.fullmatch(r"\d+", src[more[0][1] + 1:more[0][2]].strip()):
        return None, {"ok": False, "error": PAGE_DAMAGED, "line": PAGE_DAMAGED}
    return src, None


def page_edits(home, signed_in, canvas, apply=False, now=None, show=""):
    try:
        return _page_edits(home, signed_in, canvas, apply, now, show)
    except Exception as e:  # never a traceback: one JSON line, and the Page file is left as it was
        return {"ok": False, "error": "The Page edits couldn't be made (%s). Nothing was changed." % e.__class__.__name__,
                "line": "The Page edits couldn't be made. Save the current Page again and retry. Nothing was changed."}


def _page_edits(home, signed_in, canvas, apply=False, now=None, show=""):
    """ACCOUNTS, ACCOUNTS_MORE and ACCOUNT_QUEUE edits for the Page, sized to one EditCanvas call (under 20,000 B old + new)
    for any number of accounts: full summaries while they fit, then pill-only rows for accounts that are not loaded,
    running or queued, then a +N more count."""
    import xpc_core as X
    src, bad = page_canvas_check(canvas)
    if bad:
        return bad
    rows = page_rows(home, signed_in, now)
    if not rows or auto_demo(X, src) or any(r.get("status") in ("Demo account", "Test account") for r in auto_rows(X, src)):
        auto, _more, _signed = auto_accounts(X, src, handle=signed_in or None, home=home)
        if auto:
            rows = [r for r in auto if _h(r.get("handle"))]
    q = page_queue(home, now)
    qv = q if (q["items"] or q["paused"]) else None
    has_more = bool(_decl_spans(src, "ACCOUNTS_MORE"))

    def one(base, rs, more):
        ed = X.page_state_edits(accounts=rs, src=base)
        if has_more:
            ed.append(X._const_edit(base, "ACCOUNTS_MORE", str(int(more))))
        ed.append(X.page_queue_edit(qv, X.apply_const_edits(base, ed)))
        return ed

    def build(rs, more):
        # One EditCanvas call when old + new fit; else two in order: clear ACCOUNTS, then write the new rows
        # (a large old list plus a large new one would not fit one call).
        ed = one(src, rs, more)
        size = len(json.dumps(ed, ensure_ascii=False))
        if size <= PAGE_EDIT_MAX:
            return [ed], size
        clear = X._const_edit(src, "ACCOUNTS", "[]")
        if clear["old_string"] == clear["new_string"]:
            return [ed], size
        ed2 = one(X.apply_const_edits(src, [clear]), rs, more)
        calls, cur = [[clear]], []
        for e in ed2:   # different consts, so each old_string stays valid whatever order the calls run in
            if cur and len(json.dumps(cur + [e], ensure_ascii=False)) > PAGE_EDIT_MAX:
                calls.append(cur)
                cur = []
            cur.append(e)
        if cur:
            calls.append(cur)
        return calls, max(len(json.dumps(c, ensure_ascii=False)) for c in calls)

    pri = {_hl(r["handle"]) for r in rows if r.get("active") or r.get("status") in ("Deleting now", "Queued")}
    core = {_hl(r["handle"]) for r in rows if r.get("active") or r.get("status") == "Deleting now" or (show and _hl(r["handle"]) == _hl(show))}
    if show:   # "show @handle": that account keeps its numbers on the Page whatever else has to slim down
        pri.add(_hl(show))
    tiers = [("full", {_hl(r["handle"]) for r in rows}), ("light", pri), ("lighter", core)]
    chosen = None
    for name, full in tiers:
        rs, more = _slim_rows(rows, full)
        ed, size = build(rs, more)
        if size <= PAGE_EDIT_MAX:
            chosen = (name, rs, more, ed, size)
            break
    if chosen is None and has_more:
        lo, hi, best = 0, len(rows), None
        while lo <= hi:
            mid = (lo + hi) // 2
            rs, more = _slim_rows(rows, core, mid)
            ed, size = build(rs, more)
            if size <= PAGE_EDIT_MAX:
                best, lo = ("trimmed", rs, more, ed, size), mid + 1
            else:
                hi = mid - 1
        chosen = best
    if chosen is None:
        return {"ok": False, "error": "The accounts don't fit one Page update; this Page needs the 1.2.50 Page first.", "accounts": len(rows)}
    name, rs, more, calls, size = chosen
    if apply:
        out = src
        for c in calls:
            out = X.apply_const_edits(out, c)
        X._atomic_write(canvas, out)
    return {"ok": True, "calls": calls, "edits": calls[0] if len(calls) == 1 else None, "bytes": size,
            "accounts": len(rows), "on_page": len(rs), "more": more, "fit": name, "queue": len(q["items"]) + q.get("more", 0),
            "how": "one EditCanvas call per item in calls, in order (each under 20,000 B)"}



# ---------------------------------------------------------------- automatic Page accounts (1.2.58)
DEMO_NOTE = "This is a demo account; nothing here will be deleted."


def auto_value(X, src, name):
    if not src:
        return ""
    d = X._const_decl(src, name)
    return src[d[1] + 1:d[2]].strip() if d else ""


def auto_parse(text):
    """Read the JSON-like object/array literals written by _ts_value."""
    if not text:
        return None
    token = re.compile(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|[A-Za-z_$][A-Za-z0-9_$]*|\s+|.', re.S)
    toks = token.findall(text)
    out = []
    for i, t in enumerate(toks):
        if t.startswith("'"):
            import ast
            try:
                out.append(json.dumps(ast.literal_eval(t)))
            except Exception:
                return None
            continue
        if re.fullmatch(r"[A-Za-z_$][A-Za-z0-9_$]*", t):
            j = i + 1
            while j < len(toks) and toks[j].isspace():
                j += 1
            if j < len(toks) and toks[j] == ":":
                out.append(json.dumps(t))
                continue
        if t in ("}", "]"):
            k = len(out) - 1
            while k >= 0 and out[k].isspace():
                k -= 1
            if k >= 0 and out[k] == ",":
                out[k] = ""
        out.append(t)
    try:
        return json.loads("".join(out))
    except (ValueError, TypeError):
        return None


def auto_rows(X, src):
    rows = auto_parse(auto_value(X, src, "ACCOUNTS"))
    return [r for r in rows if isinstance(r, dict)] if isinstance(rows, list) else []


def auto_handle(X, src):
    v = auto_parse(auto_value(X, src, "SIGNED_IN_HANDLE"))
    return _h(v) if isinstance(v, str) else ""


def auto_home(X, bundle_dir=None):
    if bundle_dir and os.path.abspath(bundle_dir) != os.path.abspath(X.BUNDLE_DIR):
        h = bundle_dir
    else:
        h = X.XPC_HOME
    h = os.path.abspath(h)
    parent = os.path.dirname(h)
    if os.path.basename(parent) == "accounts":
        root = os.path.dirname(parent)
        if os.path.isfile(reg_path(root)):
            return root
    return h


def auto_saved(home):
    acct = _rj(os.path.join(home, "state", "account.json"), {})
    primary = _h(acct.get("handle") or acct.get("username"))
    reg = load(home)
    return reg["accounts"], primary


def auto_basic(handle, signed="", status=None):
    active = _hl(handle) == _hl(signed)
    return {"handle": _h(handle), "status": status or ("This account" if active else "Ready"),
            "active": active, "color": PALETTE[0], "avatar": avatar_for(handle)}


def auto_demo(X, src):
    """Fictional demo handle carried by a demo Page, if any."""
    for name in ("LOADED_1255", "LOADED_1253"):
        v = auto_value(X, src, name)
        if DEMO_NOTE not in v:
            continue
        d = auto_parse(v)
        if isinstance(d, dict) and DEMO_NOTE in str(d.get("actingOn") or "") and d.get("accountHandle"):
            return _h(d["accountHandle"])
    return ""


def auto_accounts(X, src, handle=None, home=None, demo=False, test=False):
    """(rows, more, signed). Registry first; single-account installs fall back to state/account.json.
    Demo and test Pages keep their own fictional handles and never receive the owner's accounts."""
    home = home or auto_home(X)
    registered, primary = auto_saved(home)
    existing = auto_rows(X, src)
    page_signed = auto_handle(X, src)
    explicit = _h(handle)
    marked = [r for r in existing if _h(r.get("handle")) and r.get("status") in ("Demo account", "Test account")]
    demo_handle = auto_demo(X, src)
    if demo or test or demo_handle or marked:
        kind = "Test account" if test else "Demo account"
        if marked and not demo and not test:
            kind = marked[0]["status"]
        chosen = explicit or demo_handle or page_signed or (_h(marked[0]["handle"]) if marked else "") or "DemoCreator"
        rows = []
        if marked:
            rows = [dict(r) for r in existing if _h(r.get("handle"))]
            if not any(_hl(r["handle"]) == _hl(chosen) for r in rows):
                rows.insert(0, auto_basic(chosen, chosen, kind))
            for r in rows:
                r["active"] = _hl(r["handle"]) == _hl(chosen)
        else:
            rows = [auto_basic(chosen, chosen, kind)]
        return rows, max(0, auto_int(auto_value(X, src, "ACCOUNTS_MORE"))) if marked else 0, chosen

    names = [_h(a.get("handle")) for a in registered] if registered else ([primary] if primary else [])
    known = {_hl(n) for n in names}
    signed = explicit or page_signed or primary
    if not signed and registered:
        signed = _h(next((a["handle"] for a in registered if a.get("primary")), registered[0]["handle"]))

    pending = [dict(r) for r in existing if not _h(r.get("handle"))][:1]
    # A Page built for another handle (for example a test Page) keeps that handle only.
    if signed and names and _hl(signed) not in known and (explicit or page_signed):
        rows = [dict(r) for r in existing if _h(r.get("handle"))]
        if not rows:
            rows = [auto_basic(signed, signed, "Test account")]
        elif not any(_hl(r["handle"]) == _hl(signed) for r in rows):
            # The Page switched away from the saved accounts: don't keep exposing the previous list.
            if any(_hl(r.get("handle")) in known for r in rows):
                rows = [auto_basic(signed, signed, "Test account")]
            else:
                rows.insert(0, auto_basic(signed, signed, "Test account"))
        if not any(r.get("status") in ("Demo account", "Test account") for r in rows):
            for r in rows:
                if _hl(r.get("handle")) == _hl(signed):
                    r["status"] = "Test account"
        return rows + pending, 0, signed

    rows = []
    try:
        if registered:
            rows = page_rows(home, signed)
        elif primary:
            a = {"handle": primary, "home": ".", "color": PALETTE[0], "avatar": avatar_for(primary)}
            s = summary(home, a)
            rows = [{"handle": primary, "status": "This account", "active": True, "color": s["color"],
                     "avatar": s["avatar"], "sum": {k: v for k, v in s.items() if k not in ("handle", "color", "avatar")}}]
    except Exception:
        rows = [auto_basic(n, signed) for n in names]
    if not rows and signed:
        rows = [auto_basic(signed, signed)]
    if not rows:
        return existing, auto_int(auto_value(X, src, "ACCOUNTS_MORE")), signed

    rows = [X._acct_row(r) for r in rows]
    full = {_hl(r["handle"]) for r in rows}
    core = {_hl(r["handle"]) for r in rows if r.get("active") or r.get("status") == "Deleting now"}

    def fits(rs):
        return len(json.dumps(X._ts_value(rs + pending), ensure_ascii=False).encode("utf-8")) <= 9000

    chosen, more = _slim_rows(rows, full)
    if not fits(chosen):
        chosen, more = _slim_rows(rows, core)
    if not fits(chosen):
        # Keep the signed-in account visible even when there are many registered accounts.
        ordered = [r for r in chosen if r.get("active")] + [r for r in chosen if not r.get("active")]
        kept = []
        for r in ordered:
            if not fits(kept + [r]):
                break
            kept.append(r)
        chosen, more = kept, len(rows) - len(kept)
    return chosen + pending, more, signed


def auto_int(v):
    try:
        return int(v)
    except (TypeError, ValueError):
        return 0


def auto_edits(X, src, handle=None, home=None, demo=False, test=False, explicit=None):
    """Account edits for a Page. explicit is the list passed to page-state --accounts."""
    if not src or X._const_decl(src, "ACCOUNTS") is None:
        return [], ""
    base = src
    if explicit is not None:
        # A pending "add account" row is kept; an empty list is refilled from saved accounts.
        base = X._set_const_initializer(src, "ACCOUNTS", X._ts_value([X._acct_row(a) for a in explicit]))
    rows, more, signed = auto_accounts(X, base, handle=handle, home=home, demo=demo, test=test)
    if explicit is not None:
        given = [X._acct_row(a) for a in explicit if isinstance(a, dict)]
        named = [a for a in given if _h(a.get("handle"))]
        if named:
            # Keep caller-supplied rows, but never let them drop the signed-in account.
            if signed and not any(_hl(a["handle"]) == _hl(signed) for a in named):
                own = [r for r in rows if _hl(r.get("handle")) == _hl(signed)]
                given = (own or [auto_basic(signed, signed)]) + given
            rows = given
            more = auto_int(auto_value(X, src, "ACCOUNTS_MORE"))
    edits = []
    for name, expr in (("ACCOUNTS", X._ts_value([X._acct_row(r) for r in rows])), ("ACCOUNTS_MORE", str(int(more)))):
        if X._const_decl(src, name) is None:
            continue
        if explicit is None and name == "ACCOUNTS_MORE" and not rows:
            continue
        if auto_value(X, src, name) != expr:
            edits.append(X._const_edit(src, name, expr))
        elif explicit is not None and name == "ACCOUNTS":
            continue
    return edits, signed


def auto_fill(X, src, handle=None, home=None, demo=False, test=False):
    edits, signed = auto_edits(X, src, handle=handle, home=home, demo=demo, test=test)
    for e in edits:
        src = X._set_const_initializer(src, e["name"], auto_value(X, e["new_string"], e["name"]))
    if signed and not auto_handle(X, src) and X._const_decl(src, "SIGNED_IN_HANDLE") is not None:
        src = X._set_const_initializer(src, "SIGNED_IN_HANDLE", X._ts_string(X.mask_ssn(signed)))
    return src


def auto_carry(X, fresh, previous):
    """Carry previous Page data into a fresh build; accounts are then refilled from saved state."""
    previous = X._canvas_source(previous) or ""
    if X._const_decl(previous, "SIGNED_IN_HANDLE") is None:
        raise ValueError("--previous must be a saved X Post Cleaner Page")
    names = list(X.PAGE_DATA_CONSTS) + [n for n, _ in X.PAGE_BOOT_DEFAULTS]
    for n in names:
        if n in ("PAGE_ID", "PAGE_STATUS", "OPEN_STEP"):
            continue
        old = X._const_decl(previous, n)
        if old and X._const_decl(fresh, n):
            fresh = X._set_const_initializer(fresh, n, previous[old[1] + 1:old[2]])
    return fresh


def auto_missing(X, path, home=None):
    """Verification error when a signed-in install's Page has no account rows."""
    src = X._canvas_source(open(path, encoding="utf-8").read())
    if not src:
        return ""
    if auto_demo(X, src):
        return ""  # The Page renders this fictional handle even on an older demo Page.
    registered, primary = auto_saved(home or auto_home(X))
    signed = auto_handle(X, src)
    if (signed or registered or primary) and not any(_h(r.get("handle")) for r in auto_rows(X, src)):
        return "ACCOUNTS is empty for a signed-in Page; run page-boot --refill --out <file> on a saved copy, or accounts page-edit"
    if signed:
        rows = auto_rows(X, src)
        more = auto_int(auto_value(X, src, "ACCOUNTS_MORE"))
        if not more and not any(_hl(r.get("handle")) == _hl(signed) for r in rows):
            return "ACCOUNTS does not include the signed-in handle; run page-boot --refill --out <file> on a saved copy"
    return ""


def automatic_page_selftest(X):
    """1.2.58: every build and refresh of a signed-in install fills ACCOUNTS; demos keep fictional handles."""
    import contextlib, io, tempfile, subprocess
    me = os.path.abspath(X.__file__)
    with tempfile.TemporaryDirectory() as tmp:
        home = os.path.join(tmp, "home")
        os.makedirs(os.path.join(home, "state"))
        boot = os.path.join(tmp, "boot.tsx")
        posts = os.path.join(tmp, "posts.jsonl")
        with open(posts, "w", encoding="utf-8") as f:
            f.write(json.dumps({"id": "5", "type": "post", "created_at": "2026-12-01T10:00:00Z", "text": "hello"}) + "\n")

        def run(*args, ok=True):
            env = dict(os.environ, XPC_HOME=home, PYTHONDONTWRITEBYTECODE="1")
            r = subprocess.run([sys.executable, "-B", me, *args], capture_output=True, text=True, timeout=120, env=env)
            if ok:
                assert r.returncode == 0, (args, r.stdout[-1500:], r.stderr[-1500:])
            return r

        def read(path=boot):
            with open(path, encoding="utf-8") as f:
                return f.read()

        def handles(src):
            return [_h(r.get("handle")) for r in auto_rows(X, src) if _h(r.get("handle"))]

        def check(src, expected, what):
            got = handles(src)
            assert got, what + ": signed-in install's Page has empty ACCOUNTS"
            assert got == expected, (what, got, expected)

        def empty(path):
            src = X._set_const_initializer(read(path), "ACCOUNTS", "[]")
            with open(path, "w", encoding="utf-8") as f:
                f.write(src)

        run("page-boot", "--out", boot)
        assert handles(read()) == [], "an install before sign-in has no account to show"
        run("page-verify", boot)

        for mode in ("single", "registry", "multiple"):
            _wj(os.path.join(home, "state", "account.json"), {"handle": "Main_One", "id": "111"})
            expected = ["Main_One"]
            if mode != "single":
                accs = [{"handle": "Main_One", "id": "111", "home": ".", "primary": True}]
                if mode == "multiple":
                    accs.append({"handle": "Second_Acct", "id": "222", "home": "accounts/Second_Acct-12345678"})
                    expected.append("Second_Acct")
                save(home, {"v": 1, "accounts": accs, "global_cap": GLOBAL_CAP_DEFAULT})
            run("page-boot", "--out", boot)
            check(read(), expected, mode + " page-boot")
            assert auto_handle(X, read()) == "Main_One"
            run("page-verify", boot)

            previous = os.path.join(tmp, "previous.tsx")
            with open(previous, "w", encoding="utf-8") as f:
                f.write(X._set_const_initializer(read(), "LOADED_BOOKMARKS", "7"))
            empty(previous)
            bad = run("page-verify", previous, ok=False)
            assert bad.returncode != 0 and "ACCOUNTS is empty" in bad.stdout, "page-verify must reject empty ACCOUNTS"
            run("page-boot", "--previous", previous, "--out", boot)
            check(read(), expected, mode + " rebuild")
            assert auto_value(X, read(), "LOADED_BOOKMARKS") == "7"

            empty(boot)
            run("page-boot", "--refill", "--out", boot)
            check(read(), expected, mode + " refill")

            for args in (
                ["page-state", "--bookmarks", "9", "--canvas", boot, "--apply"],
                ["page-state", "--accounts", "[]", "--canvas", boot, "--apply"],
                ["page-pool", posts, "--handle", "Main_One", "--canvas", boot, "--apply"],
            ):
                empty(boot)
                run(*args)
                check(read(), expected, mode + " " + args[0])

            empty(boot)
            edits = json.loads(run("page-finish", posts, "--handle", "Main_One", "--canvas", boot).stdout)["edits"]
            finished = X.apply_const_edits(read(), edits)
            check(finished, expected, mode + " page-finish")

            run("page-state", "--accounts", json.dumps([
                {"handle": h, "status": "Ready", "active": h == "Main_One"} for h in expected
            ] + [{"handle": "", "status": "Sign in to your other X account in the chat window.", "active": False}]),
                "--canvas", boot, "--apply")
            run("page-state", "--bookmarks", "8", "--canvas", boot, "--apply")
            check(read(), expected, mode + " pending row")
            assert any(not _h(r.get("handle")) for r in auto_rows(X, read())), "pending add-account row must remain"

            demo = os.path.join(tmp, "demo.tsx")
            run("page-boot", "--demo", "--out", demo)
            check(read(demo), ["DemoCreator"], mode + " demo")
            run("page-state", "--bookmarks", "3", "--canvas", demo, "--apply")
            run("page-boot", "--previous", demo, "--out", demo)
            check(read(demo), ["DemoCreator"], mode + " demo refresh")
            run("page-verify", demo)

            test = os.path.join(tmp, "test.tsx")
            run("page-boot", "--handle", "testuser", "--out", test)
            check(read(test), ["testuser"], mode + " test handle")
            run("page-boot", "--previous", test, "--out", test)
            check(read(test), ["testuser"], mode + " test refresh")

            # Existing demo Pages keep the fictional handle only in LOADED_1255.
            legacy = open(X._page_paths()[0], encoding="utf-8").read()
            legacy = X._set_const_initializer(legacy, "LOADED_1255", X._ts_value({
                "accountHandle": "FictionalDemo", "actingOn": "Acting on @FictionalDemo. " + DEMO_NOTE}))
            with open(demo, "w", encoding="utf-8") as f:
                f.write(legacy)
            run("page-boot", "--previous", demo, "--out", demo)
            check(read(demo), ["FictionalDemo"], mode + " legacy demo")

        for name in ("page.canvas.tsx", "page.min.tsx"):
            path = os.path.join(X.BUNDLE_DIR, name)
            if os.path.exists(path):
                compact = re.sub(r"\s+", "", read(path))
                assert compact.count("pillRows.length>0&&<AccountPillsrows={pillRows}") == 2, name + ": show the pill for a single account too"
    return True


# ---------------------------------------------------------------- CLI
def cli(argv):
    import argparse
    ap = argparse.ArgumentParser(prog="xpc_core.py accounts|queue")
    ap.add_argument("group", choices=["accounts", "queue"])
    ap.add_argument("action")
    ap.add_argument("--home", default=None, help="this bot's XPC home (default: the folder these scripts live in)")
    ap.add_argument("--handle", default="")
    ap.add_argument("--id", default="")
    ap.add_argument("--signed-in", default="")
    ap.add_argument("--code-handle", default=None)
    ap.add_argument("--archive-id", default=None)
    ap.add_argument("--what", default="plan")
    ap.add_argument("--confirm", default="")
    ap.add_argument("--profile", default=None)
    ap.add_argument("--batch", default="approved_batch.json")
    ap.add_argument("--approved", action="store_true", help="enqueue: this account's Approve passed its batch check just now")
    ap.add_argument("--code", default="")
    ap.add_argument("--kind", default="", choices=["", "soft", "hard"])
    ap.add_argument("--to", type=int, default=0)
    ap.add_argument("--cap", type=int, default=0)
    ap.add_argument("--gap", type=int, default=0)
    ap.add_argument("--owner-said", action="store_true")
    ap.add_argument("--requested-at", default=None)
    ap.add_argument("--link-expires", default=None)
    ap.add_argument("--generated-at", default=None)
    ap.add_argument("--canvas", default=None, help="page-edit: the current canvas file")
    ap.add_argument("--apply", action="store_true", help="page-edit: write the edits into --canvas")
    ap.add_argument("--show", default="", help="page-edit: keep this account's numbers on the Page (the owner said show @handle)")
    ap.add_argument("--now", default=None, help="tests: ISO time")
    a = ap.parse_args(argv)
    home = os.path.abspath(a.home or default_home())
    now = datetime.fromisoformat(a.now) if a.now else None
    if now and now.tzinfo is None:
        now = now.replace(tzinfo=_tz())
    g, act = a.group, a.action
    if g == "accounts":
        if act == "list":
            r = load(home)
            out = {"accounts": [{k: x.get(k) for k in ("handle", "id", "home", "color", "avatar", "primary", "profile_dir")} for x in r["accounts"]], "global_cap": r["global_cap"]}
        elif act == "migrate":
            out = migrate(home, now)
        elif act == "add":
            out = add(home, a.handle, a.id, a.profile, now)
        elif act == "remove":
            out = remove(home, a.handle, a.confirm, now)
        elif act == "home":
            sd = state_dir(home, a.handle)
            out = {"ok": bool(sd), "state": sd, "error": "" if sd else "@%s isn't one of your accounts here." % _h(a.handle)}
        elif act == "guard":
            out = guard(home, a.handle, a.signed_in, a.what, a.code_handle, a.archive_id)
        elif act == "budget":
            out = budget(home, a.handle, now)
        elif act == "cap":
            out = set_global_cap(home, a.cap)
        elif act == "archive":
            out = set_archive(home, a.handle, a.requested_at, a.link_expires, a.generated_at)
        elif act == "expiry":
            out = expiry(home, now)
        elif act == "page-rows":
            out = {"accounts": page_rows(home, a.signed_in, now), "queue": page_queue(home, now)}
        elif act == "page-edit":
            out = page_edits(home, a.signed_in, a.canvas, a.apply, now, a.show)
        else:
            ap.error("accounts actions: list migrate add remove home guard budget cap archive expiry page-rows page-edit")
    else:
        if act == "status":
            q = load_queue(home)
            out = {"paused": pause_line(q) if q["paused"] else "", "etas": etas(home, now), "next": next_step(home, now, dry=True)}
        elif act == "start":
            out = try_start(home, a.handle, a.batch, a.signed_in, now)
        elif act == "add":
            out = enqueue(home, a.handle, a.batch, a.approved, a.signed_in, now)
        elif act == "finish":
            out = finish(home, a.handle, now)
        elif act == "stop":
            out = stop(home, a.handle, a.code, a.kind, now)
        elif act == "resume":
            out = resume(home, a.owner_said, now)
        elif act == "next":
            out = next_step(home, now)
        elif act == "move":
            out = move(home, a.handle, a.to)
        elif act == "remove":
            out = dequeue(home, a.handle, now)
        elif act == "apply":
            out = apply_code(home, a.code, now)
        elif act == "gap":
            q = load_queue(home)
            q["gap_min"] = max(5, min(240, a.gap or GAP_MIN_DEFAULT))
            save_queue(home, q)
            out = {"ok": True, "gap_min": q["gap_min"]}
        elif act == "busy":
            out = {"busy": busy(home)}
        elif act == "one-liner":
            out = one_liner(home, now)
        else:
            ap.error("queue actions: status start add finish stop resume next move remove apply gap busy one-liner")
    print(json.dumps(out, ensure_ascii=False))
    return 0 if out.get("ok", True) is not False else 1


def cli_safe(argv):
    """cli() that never ends in a traceback: an unexpected error prints one JSON line with ok false."""
    try:
        return cli(argv)
    except SystemExit:
        raise
    except Exception as e:
        print(json.dumps({"ok": False, "error": "That command couldn't finish (%s). Nothing was changed." % e.__class__.__name__}, ensure_ascii=False))
        return 1



def page_edit_file_selftest():
    """page-edit and every accounts/queue command answer with one JSON line, never a traceback, on an older Page
    (1.2.49: no ACCOUNTS_MORE / ACCOUNT_QUEUE), a missing, folder, empty, binary or damaged Page file, and damaged
    registry or queue files; a refused page-edit changes nothing."""
    import tempfile, subprocess
    here = os.path.dirname(os.path.abspath(__file__))
    root = os.path.join(here, "..")
    new = open(os.path.join(root, "page.min.tsx"), encoding="utf-8").read()
    old = re.sub(r"const ACCOUNT_QUEUE[^=]*=\s*null;", "", new)
    old = re.sub(r"const ACCOUNTS_MORE[^=]*=\s*0;", "", old)
    assert not _decl_spans(old, "ACCOUNT_QUEUE")

    def run(*args):
        r = subprocess.run([sys.executable, os.path.join(here, "xpc_core.py"), *args], capture_output=True, text=True, timeout=300)
        assert "Traceback" not in r.stderr, (args, r.stderr[-300:])
        lines = [l for l in r.stdout.strip().splitlines() if l.strip()]
        assert len(lines) == 1, (args, r.stdout[-200:], r.stderr[-200:])
        return r.returncode, json.loads(lines[0])

    with tempfile.TemporaryDirectory() as td:
        home = os.path.join(td, "home")
        os.makedirs(os.path.join(home, "state"))
        _wj(os.path.join(home, "state", "account.json"), {"handle": "Main_One", "id": "111"})
        migrate(home)
        files = {"old": old.encode(), "empty": b"", "garbage": b"not a page\n", "binary": bytes(range(256)) * 4,
                 "dup": new.replace("const SIGNED_IN_HANDLE", "const ACCOUNTS: XpcAccount[] = [];\nconst SIGNED_IN_HANDLE", 1).encode()
                 if "const SIGNED_IN_HANDLE" in new else ("const ACCOUNTS=[];" + new).encode(),
                 "cut": new[:new.index("const ACCOUNT_QUEUE")].encode()}
        for name, data in files.items():
            path = os.path.join(td, name + ".tsx")
            open(path, "wb").write(data)
            for extra in ([], ["--apply"]):
                rc, o = run("accounts", "page-edit", "--home", home, "--signed-in", "Main_One", "--canvas", path, *extra)
                assert rc == 1 and o["ok"] is False and o.get("line"), (name, o)
                if name in ("old", "empty", "garbage", "cut"):
                    assert "still on the older version" in o["line"] and "1.2.50 Page update first" in o["line"], (name, o)
                assert open(path, "rb").read() == data, (name, "changed")
        for path in (os.path.join(td, "nope.tsx"), td):
            rc, o = run("accounts", "page-edit", "--home", home, "--canvas", path, "--apply")
            assert rc == 1 and o["ok"] is False and "Nothing was changed" in o["line"], o
        rc, o = run("accounts", "page-edit", "--home", home)
        assert rc == 1 and o["ok"] is False, o
        good = os.path.join(td, "good.tsx")
        open(good, "w", encoding="utf-8").write(new)
        rc, o = run("accounts", "page-edit", "--home", home, "--signed-in", "Main_One", "--canvas", good, "--apply")
        assert rc == 0 and o["ok"] and o["calls"], o
        # damaged registry / queue files and a missing home: every command still prints one JSON line
        cmds = ["accounts list", "accounts migrate", "accounts add --handle Probe_Two --id 222", "accounts remove --handle Probe_Two",
                "accounts home --handle Probe_Two", "accounts guard --handle Main_One --signed-in Main_One", "accounts budget --handle Main_One",
                "accounts cap --cap 100", "accounts archive --handle Main_One", "accounts expiry", "accounts page-rows",
                "queue status", "queue start --handle Main_One", "queue add --handle Main_One --approved", "queue finish --handle Main_One",
                "queue stop --handle Main_One --code account_locked", "queue resume", "queue next", "queue move --handle Main_One --to 0",
                "queue remove --handle Main_One", "queue apply --code XPCQ1.e30", "queue gap --gap 20", "queue busy", "queue one-liner"]
        for kind in ("reg_garbage", "reg_dir", "reg_types", "queue_garbage", "queue_types", "no_home", "no_state"):
            h = os.path.join(td, kind)
            if kind != "no_home":
                shutil.copytree(home, h)
                rp, qp = os.path.join(h, "accounts", "registry.json"), os.path.join(h, "accounts", "queue.json")
                if kind == "reg_garbage":
                    open(rp, "w").write("[]garbage")
                elif kind == "reg_dir":
                    os.path.exists(rp) and os.remove(rp)
                    os.makedirs(rp, exist_ok=True)
                elif kind == "reg_types":
                    _wj(rp, {"accounts": [{"handle": "Main_One", "home": ".", "archive": "x"}, "s", {"handle": 5}], "global_cap": "abc"})
                elif kind == "queue_garbage":
                    open(qp, "w").write("{oops")
                elif kind == "queue_types":
                    _wj(qp, {"items": [{"handle": 3}, "x", {"handle": "A", "status": None, "remaining": "x"}], "paused": "yes", "gap_min": "x"})
                elif kind == "no_state":
                    shutil.rmtree(os.path.join(h, "state"))
            for c in cmds:
                run(*c.split(), "--home", h)
    return True


# ---------------------------------------------------------------- selftest
def _mk_batch(sd, handle, bid, n):
    _wj(os.path.join(sd, "approved_batch.json"), {"id": bid, "handle": handle, "lane": "free", "count": n,
                                                  "ids": [str(10 ** 18 + i) for i in range(n)], "rules_hash": "r" + bid})


def _mk_marker(sd, bid, day, actions, next_index=0, pace="steady", **kw):
    _wj(os.path.join(sd, "resume_marker.json"), {"approved_batch_id": bid, "day_key": day, "actions_today": actions,
                                                 "next_index": next_index, "pace": {"current": pace, "chosen": pace},
                                                 "updated_at": day + "T12:00:00", **kw})


def selftest():
    import tempfile
    tz = _tz()
    T0 = datetime(2026, 12, 16, 9, 0, tzinfo=tz)
    with tempfile.TemporaryDirectory() as home:
        # upgrade: a 1.2.49 single-account home becomes account #1 in place, nothing moved
        os.makedirs(os.path.join(home, "state"))
        _wj(os.path.join(home, "state", "account.json"), {"handle": "Main_One", "id": "111"})
        _wj(os.path.join(home, "state", "import_meta.json"), {"own_id": "111", "parsed_at": "2026-12-10T10:00:00"})
        with open(os.path.join(home, "state", "posts.jsonl"), "w") as f:
            f.write(json.dumps({"id": "1", "type": "post", "created_at": "2026-12-01T10:00:00Z", "text": "hello"}) + "\n")
        before = sorted(os.listdir(os.path.join(home, "state")))
        m = migrate(home, T0)
        assert m["changed"] and m["accounts"] == ["Main_One"], m
        assert sorted(os.listdir(os.path.join(home, "state"))) == before, "migrate must not touch state/"
        assert migrate(home, T0)["changed"] is False
        r = load(home)
        assert r["accounts"][0]["home"] == "." and r["accounts"][0]["primary"]
        # add 14 more (15 total), distinct colors and folders, no cap
        hs = ["Acct%02d" % i for i in range(2, 16)]
        for i, h in enumerate(hs):
            a = add(home, h, str(200 + i), now=T0)
            assert a["ok"], a
            assert os.path.isdir(a["state"]) and os.path.isdir(a["archive"]) and os.path.isdir(a["profile"])
            assert _inside(a["profile"], os.path.join(home, "accounts"))
        r = load(home)
        assert len(r["accounts"]) == 15
        cols = [a["color"] for a in r["accounts"]]
        assert len(set(cols)) == 15, cols
        assert len({a["home"] for a in r["accounts"]}) == 15
        assert add(home, "acct02", "999")["already"]
        assert "already listed as @Acct03" in add(home, "Renamed", "201")["error"]
        assert not add(home, "bad handle!", "")["ok"]
        # guards
        sd2 = state_dir(home, "Acct02")
        assert guard(home, "Acct02", "Acct02")["ok"]
        assert "made for @Acct02, but @Acct03 is signed in" in guard(home, "Acct02", "Acct03", "Approve")["line"]
        assert "doesn't say which X account" in guard(home, "", "Acct03")["line"]
        assert "doesn't say which X account" in guard(home, "Acct02", "Acct02", code_handle="")["line"]
        assert "made for @Acct04" in guard(home, "Acct02", "Acct02", code_handle="Acct04")["line"]
        assert "isn't one of your accounts" in guard(home, "Stranger", "Stranger")["line"]
        _wj(os.path.join(sd2, "import_meta.json"), {"own_id": "777"})
        assert "belongs to a different X account" in guard(home, "Acct02", "Acct02")["line"]
        _wj(os.path.join(sd2, "import_meta.json"), {"own_id": "200"})
        assert guard(home, "Acct02", "Acct02")["ok"]
        assert "holds @Acct03's data" in guard(home, "Acct02", "Acct02", state=state_dir(home, "Acct03"))["line"]
        # 1.2.55: fail closed when signed_in is unknown, Acting on @handle, delegate access, handle rename by user_id, org account, concurrent check
        g_unk = guard(home, "Acct02", signed_in="")
        assert not g_unk["ok"] and "Could not confirm" in g_unk["line"], g_unk
        g_ok = guard(home, "Acct02", signed_in="Acct02", delegate_handle="AgencyDelegate", verified_type="Business")
        assert g_ok["ok"] and "Acting on @Acct02 (account ID 200)" in g_ok["acting_on"]
        assert g_ok["delegate"] and "@AgencyDelegate with team access to @Acct02" in g_ok["delegate_note"]
        assert g_ok["organization_account"] and "gold check" in g_ok["org_note"]
        g_ren = guard(home, "Acct02", signed_in="Acct02_New", signed_in_id="200")
        assert not g_ren["ok"] and g_ren.get("renamed") is True and "Handle appears renamed" in g_ren["line"]
        cc = check_concurrent_activity(sd2, [{"at": (T0 - timedelta(seconds=60)).isoformat(), "kind": "delete"}], now=T0)
        assert not cc["ok"] and cc["concurrent"] is True
        # queue: A (Main_One) runs; B can't start in parallel; B queued with its own Approve; auto-start after a gap
        A, B, C = "Main_One", "Acct02", "Acct03"
        day = T0.date().isoformat()
        for h, n in ((A, 120), (B, 60), (C, 30)):
            _mk_batch(state_dir(home, h), h, "b_" + h, n)
        s1 = try_start(home, A, signed_in=A, now=T0)
        assert s1["start"], s1
        s2 = try_start(home, B, signed_in=B, now=T0)
        assert not s2["start"] and s2["notice"] == PARALLEL_NOTICE and s2["offer_queue"], s2
        assert not enqueue(home, B, now=T0)["ok"], "queue needs B's own Approve"
        _wj(os.path.join(state_dir(home, C), "approved_batch.json"), {"id": "x", "handle": B, "count": 3})
        assert "made for @Acct02, but @Acct03" in enqueue(home, C, approved=True, now=T0)["line"]
        _mk_batch(state_dir(home, C), C, "b_" + C, 30)
        e = enqueue(home, B, approved=True, now=T0)
        assert e["queued"] and e["position"] == 2, e
        assert enqueue(home, C, approved=True, now=T0)["position"] == 3
        assert enqueue(home, C, approved=True, now=T0)["already"]
        assert try_start(home, C, signed_in=C, now=T0).get("notice") == PARALLEL_NOTICE
        assert next_step(home, T0)["action"] == "continue"
        # restart mid-queue: everything is read from disk
        q = json.load(open(queue_path(home)))
        assert [i["handle"] for i in q["items"]] == [A, B, C]
        # A's day: 100 actions (steady cap), global 350
        _mk_marker(state_dir(home, A), "b_" + A, day, 100, next_index=100)
        assert budget(home, A, T0)["left"] == 0 and budget(home, B, T0)["left"] == 100
        T1 = T0 + timedelta(hours=8)
        f = finish(home, A, T1)
        assert f["ok"] and f["next"]["action"] == "wait", f
        assert next_step(home, T1 + timedelta(minutes=5))["action"] == "wait"
        st = next_step(home, T1 + timedelta(minutes=GAP_MIN_DEFAULT + 1))
        assert st["action"] == "start" and st["handle"] == B and st["auto"], st
        assert running(load_queue(home))["handle"] == B
        # lock on B pauses the WHOLE queue (C waits too); nothing starts until the owner's Resume
        p = stop(home, B, "account_locked", now=T1)
        assert p["paused"] and "whole queue is paused" in p["line"] and "@Acct03 wait too" in p["line"], p
        assert next_step(home, T1 + timedelta(hours=3))["action"] == "paused"
        assert try_start(home, C, signed_in=C, now=T1)["paused"]
        assert not resume(home, owner_said=False)["ok"]
        assert resume(home, owner_said=True, now=T1)["resumed"]
        assert next_step(home, T1)["action"] == "continue" and next_step(home, T1)["handle"] == B
        # soft codes never pause the queue
        assert stop(home, B, "http_429", now=T1)["paused"] is False
        assert stop(home, B, "verify_phone_id", now=T1)["paused"] is True
        resume(home, owner_said=True, now=T1)
        # reorder and remove
        for h in ("Acct04", "Acct05"):
            _mk_batch(state_dir(home, h), h, "b_" + h, 10)
            enqueue(home, h, approved=True, now=T1)
        assert move(home, "Acct05", 0)["order"] == ["Acct05", C, "Acct04"]
        assert "deleting now" in dequeue(home, B)["line"]
        assert dequeue(home, "Acct04")["ok"]
        assert [i["handle"] for i in etas(home, T1)["items"]] == [B, "Acct05", C]
        import base64
        code = "XPCQ1." + base64.b64encode(json.dumps({"o": [C, "Acct05"], "r": []}).encode()).decode().rstrip("=")
        assert apply_code(home, code)["order"] == [C, "Acct05"]
        assert not apply_code(home, "XPCQ1.%%%")["ok"]
        # global cap holds across accounts: B used 200 of a 250 cap at fastest, others have 50 left at most
        set_global_cap(home, 250)
        _mk_marker(state_dir(home, B), "b_" + B, (T1).date().isoformat(), 200, next_index=40, pace="fastest")
        _mk_marker(state_dir(home, A), "b_" + A, (T1).date().isoformat(), 0, next_index=120)
        bb = budget(home, B, T1)
        assert bb["left"] == 50 and bb["own_left"] == 150 and bb["global_left"] == 50, bb
        assert budget(home, C, T1)["left"] == 50
        _mk_marker(state_dir(home, C), "x", (T1).date().isoformat(), 50)
        assert budget(home, "Acct05", T1)["left"] == 0 and "All accounts together" in budget(home, "Acct05", T1)["line"]
        assert not set_global_cap(home, 1000)["ok"]
        # ETAs in order and never before today; one combined line
        ee = etas(home, T1)["items"]
        assert all(x["finish"] >= T1.date().isoformat() for x in ee) and ee[0]["finish"] <= ee[-1]["finish"], ee
        ol = one_liner(home, T1)["line"]
        assert "@Acct02 200 today" in ol and "actions used across accounts" in ol, ol
        assert busy(home) == "running"
        # remove: first account refused; queued refused; confirm phrase; folder and profile wiped
        assert "first account" in remove(home, A, "REMOVE @Main_One")["error"]
        assert "in the delete queue" in remove(home, C, "REMOVE @Acct03")["error"]
        rr = remove(home, "Acct09")
        assert rr["needs_confirm"] and rr["confirm_phrase"] == "REMOVE @Acct09"
        d9 = os.path.join(home, load(home)["accounts"][8]["home"])
        rr = remove(home, "Acct09", "REMOVE @Acct09")
        assert rr["ok"] and not os.path.exists(d9) and len(load(home)["accounts"]) == 14, rr
        reg = load(home)
        saved_home, th = reg["accounts"][9]["home"], reg["accounts"][9]["handle"]
        reg["accounts"][9]["home"] = "../outside"
        save(home, reg)
        assert "outside" in remove(home, th, "REMOVE @" + th)["error"]
        assert find(load(home), th) is None and state_dir(home, th) is None
        raw = _rj(reg_path(home), {})
        assert any(x.get("home") == "../outside" for x in raw["accounts"])   # kept in the file, never used
        for x in raw["accounts"]:
            if x.get("home") == "../outside":
                x["home"] = saved_home
        _wj(reg_path(home), raw)
        assert find(load(home), th)
        # expiry reminders per account
        set_archive(home, "Acct10", link_expires=(T1 + timedelta(hours=20)).isoformat())
        set_archive(home, "Acct11", link_expires=(T1 - timedelta(hours=1)).isoformat())
        ex = {x["handle"]: x for x in expiry(home, T1)["items"]}
        assert ex["Acct10"]["level"] == "soon" and ex["Acct11"]["level"] == "expired" and ex["Acct12"]["level"] == "none"
        assert ex["Main_One"]["level"] in ("", "stale")
        # Page rows: one per account with its own summary only
        rows = page_rows(home, signed_in=A, now=T1)
        assert len(rows) == 14 and rows[0]["active"] and rows[0]["sum"]["posts"] == 1
        assert all(r["sum"].get("posts", 0) == 0 for r in rows[1:])
        assert len(json.dumps(rows)) < 19000
    return True


def page_baseline_regression_selftest():
    """1.2.58 permanent Page regression guard: fail selftest if any approved Page feature,
    header/title style, account indicator, tab, or component is silently dropped."""
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    src_path = os.path.join(root, "page.canvas.tsx")
    min_path = os.path.join(root, "page.min.tsx")
    assert os.path.exists(src_path), f"missing {src_path}"
    src = open(src_path, encoding="utf-8").read()
    required_src = [
        'title="X Post Cleaner"',
        'palette={["#6EC1FF", "#4AA3E0", "#B8DFFF"]}',
        'h1 { color: #8BE9FF !important;',
        # 1.2.7 approved light-mode title: cyan #8BE9FF with a dark 1.4px #0b1f33 outline, on the rendered h1 too.
        'theme.kind === "light" && <style>{`h1[data-canvas-page-title], h1, [data-canvas-page-title] { color: #8BE9FF !important; -webkit-text-fill-color: #8BE9FF !important; -webkit-text-stroke: 1.4px #0b1f33; paint-order: stroke fill; }`}</style>',
        'pillRows.length > 0 && <AccountPills',
        'id="acct-pills"',
        'id="for-approve"',
        'phraseBox("xpc-copy-acct", "add account")',
        'phraseBox("xpc-copy-switch", "switch to @")',
        'SettingsControlCenter',
        'Expand reading view',
        'HealthGlance',
        'OutsideCard',
        'GuardCopycats',
        'GuardShield',
        'GuardReach',
        'GuardPayout',
        'SpamFollowersPicker',
        'ListsPicker',
        'ReplySpamPicker',
        'FeedMixCard',
        'V1254OriginalityCard',
        'V1255Health',
        'AnalyticsTab',
        'XpcDivergingBaseline',
        'XpcStackedBar',
        'XpcCurveSvg',
        'Pass9QualifiedCard',
        'XpcPayoutColumns',
        'Pass9GoalsV2',
        'Pass9ExperimentsV2',
        'Pass9HelpWrite',
        'Pass9FeedV2',
        'XpcRangeBarSvg',
        'XpcAttributionLineSvg',
        'V1253VideoExpansion',
        'V1253AudienceSafety',
        'V1253AnalyticsDeep',
        'V1257FormatExperiments',
        'Plain-English rule summary',
        'XpcYearBarsSvg',
        'V1253RulesLanes',
        'V1254ProtectionNotes',
        'V1254ReviewSummary',
        'V1255Panel',
        'QueueBox',
        'AccountView',
        'PHONE_FORTRESS_URL',
        'xpc-nextbar',
    ]
    missing = [needle for needle in required_src if needle not in src]
    assert not missing, f"Approved Page baseline items dropped from page.canvas.tsx: {missing}"
    assert "acctRows.length >= 2 && <AccountPills" not in src, "AccountPills must show for 1+ accounts"
    # 1.2.52 approved header declutter: pills are the single account indicator.
    assert 'accountsBoxRows(ACCOUNTS, SIGNED_IN_HANDLE).map' not in src, "Right-rail Accounts handle list was removed in the approved 1.2.52 declutter"
    assert 'id="for-review"' not in src, "Review-top For @handle banner was moved in the approved 1.2.52 declutter"
    assert re.search(r'\{acctRows\.length\s*>=\s*2\s*&&\s*SIGNED_IN_HANDLE\s*!==\s*""\s*&&\s*\(\s*<div id="for-approve"', src), "#for-approve must show only with 2+ accounts (approved 1.2.52 declutter)"
    assert '-webkit-text-stroke: 0 !important' not in src and 'color: #0b1f33 !important; -webkit-text-fill-color: #0b1f33' not in src, "Light-mode title must keep the approved outlined cyan look, not solid dark"
    if os.path.exists(min_path):
        msrc = open(min_path, encoding="utf-8").read()
        assert ('title:"X Post Cleaner"' in msrc or 'title="X Post Cleaner"' in msrc), "page.min.tsx missing title"
        for tok in ('acct-pills', 'for-approve', '-webkit-text-stroke: 1.4px #0b1f33', 'h1[data-canvas-page-title], h1, [data-canvas-page-title]', '#8BE9FF', 'SettingsControlCenter', 'V1257FormatExperiments'):
            assert tok in msrc, f"page.min.tsx missing approved baseline token: {tok}"
        for tok in ('for-review', 'accountsBoxRows(ACCOUNTS,SIGNED_IN_HANDLE).map'):
            assert tok not in msrc, f"page.min.tsx has item removed by the approved 1.2.52 declutter: {tok}"
        assert re.search(r'acctRows\.length>=2&&SIGNED_IN_HANDLE!==""&&', msrc), "page.min.tsx #for-approve must be gated on 2+ accounts"
    return True
