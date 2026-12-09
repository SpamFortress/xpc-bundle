#!/usr/bin/env python3
"""X Post Cleaner after-cleanup kit helpers (1.2.18; opt-in older Wayback copies review 1.2.22; next batch and Retry-After 1.2.23).

Local URL lists, Wayback CDX queries, and the public oEmbed gone-check.
No X writes, no email send, no Google submit. The bot (or this CLI) may
fetch CDX and oEmbed with curl; selftest is offline.

CLI:
  python3 xpc_kit.py kit-urls --handle HANDLE --ids-file FILE --out urls.json
  python3 xpc_kit.py kit-gone --ids-file FILE [--fetch] --out gone.json
  python3 xpc_kit.py kit-cdx --urls-file FILE [--fetch] --out cdx.json
  python3 xpc_kit.py kit-email --handle HANDLE --cdx FILE --gone FILE --out draft.json
  python3 xpc_kit.py kit-log --log FILE --ids ID [ID ...] [--src proof]
  python3 xpc_kit.py kit-wayback-optin --file FILE (--on | --off)
  python3 xpc_kit.py kit-wayback-review --handle HANDLE --ids-file FILE --optin FILE [--receipts FILE] [--cap 200] [--fetch] --out review.json
  python3 xpc_kit.py kit-wayback-request --handle HANDLE --review review.json --out request.json
  python3 xpc_kit.py selftest
"""
from __future__ import annotations
import json, os, re, subprocess, sys, time
from urllib.parse import urlencode

ID_RE = re.compile(r"^\d{1,20}$")
OEMBED = "https://publish.x.com/oembed"  # 1.2.28: publish.twitter.com now answers 301 to publish.x.com
CDX = "https://web.archive.org/cdx/search/cdx"
GOOGLE_REMOVE = "https://search.google.com/search-console/remove-outdated-content"
RESULTS_ABOUT_YOU = "https://myactivity.google.com/results-about-you"
RETRY_STATUS = {429, 502, 503, 504}
RETRY_DELAYS = (2, 6, 18)
RETRY_AFTER_PAD_S, RETRY_AFTER_MAX_S = 5, 300  # 1.2.23: honor Retry-After (+5 s); longer than 5 min = give up for now
USER_AGENT = "XPostCleaner/1.2.28 (kit; +https://github.com/SpamFortress/xpc-bundle)"


def handle_of(handle: str) -> str:
    return (handle or "").lstrip("@").strip()


def status_urls(handle: str, post_id: str) -> list[str]:
    h, i = handle_of(handle), str(post_id)
    return [f"https://x.com/{h}/status/{i}", f"https://twitter.com/{h}/status/{i}"]


def profile_urls(handle: str) -> list[str]:
    h = handle_of(handle)
    return [f"https://x.com/{h}", f"https://twitter.com/{h}"]


def oembed_url(post_id: str) -> str:
    return OEMBED + "?" + urlencode({"url": f"https://x.com/i/status/{post_id}"})


def cdx_query_url(url: str) -> str:
    """Exact URL only. Never a wildcard (url=x.com/handle*)."""
    if "*" in (url or ""):
        raise ValueError("CDX url must be exact, not a wildcard")
    return CDX + "?" + urlencode({
        "url": url,
        "output": "json",
        "fl": "original,timestamp,statuscode,mimetype,length,digest",
        "collapse": "digest",
    })


def kit_urls(handle: str, ids: list[str]) -> dict:
    """Status URLs for both hosts, plus the exact profile URLs (no wildcard)."""
    posts = []
    for i in ids:
        i = str(i).strip()
        if not ID_RE.match(i):
            continue
        posts.append({"id": i, "urls": status_urls(handle, i)})
    return {
        "handle": handle_of(handle),
        "profile": profile_urls(handle),
        "posts": posts,
        "all_urls": [u for p in posts for u in p["urls"]] + profile_urls(handle),
    }


def classify_oembed(status: int, body, content_type: str = "") -> str:
    """'gone' only on the known 404 dog page; 'live' on 200 with author_name; else 'error'."""
    raw = body if isinstance(body, (bytes, bytearray)) else str(body or "").encode("utf-8", "replace")
    text = raw.decode("utf-8", "replace")
    if int(status) == 404 and ('class="dog"' in text or "class='dog'" in text):
        return "gone"
    if int(status) == 200 and "author_name" in text:
        return "live"
    return "error"


def classify_cdx_row(row) -> str:
    """'snapshot' for an HTML page, 'index' for JSON / '-' / non-page rows, else 'other'."""
    if not isinstance(row, (list, tuple)) or len(row) < 4:
        return "other"
    original, timestamp, status, mime = (str(row[0] or ""), str(row[1] or ""), str(row[2] or ""), str(row[3] or "").lower())
    length = str(row[4] or "") if len(row) > 4 else ""
    if mime in {"application/json", "application/xml", "text/plain"} or length == "-" or mime in {"", "-"}:
        return "index"
    if "html" in mime and status.startswith("2"):
        return "snapshot"
    if "warc/revisit" in mime or "revisit" in mime:
        return "index"
    return "other"


def snapshot_url(original: str, timestamp: str) -> str:
    ts = re.sub(r"\D", "", timestamp or "")
    return f"https://web.archive.org/web/{ts}/{original}" if ts and original else ""


def google_handoff(handle: str, gone_ids: list[str]) -> dict:
    """Full deleted-URL list plus a sign-in handoff. No site: search."""
    urls = []
    for i in gone_ids:
        i = str(i).strip()
        if ID_RE.match(i):
            urls.append(status_urls(handle, i)[0])
    return {
        "tool_url": GOOGLE_REMOVE,
        "results_about_you": RESULTS_ABOUT_YOU,
        "sign_in_first": True,
        "urls": urls,
        "note": "Sign in to Google, then paste each confirmed-gone URL. Do not use a site: search.",
    }


def wayback_email(handle: str, confirmed_snapshots: list[str], status_urls_all: list[str], unconfirmed: list[str] | None = None) -> dict:
    h = handle_of(handle)
    subject = f"Request to exclude archived pages of my X account @{h}"
    snaps = [s for s in confirmed_snapshots if s]
    body = "\n".join([
        f"Please exclude the following archived pages of my X account @{h}.",
        "",
        "Confirmed snapshot URLs:",
        *(snaps or ["(none confirmed yet)"]),
        "",
        "Period to exclude: [start] to [end]",
        "Period I controlled the account: [start] to [end]",
        "",
        "These posts have been deleted from X. I am the account owner.",
        "",
        "A full list of status URLs and any unconfirmed CDX rows is attached.",
    ])
    unconfirmed = unconfirmed or []
    attach = "\n".join([
        f"Account: @{h}",
        "",
        "Status URLs:",
        *status_urls_all,
        "",
        "Unconfirmed or index CDX rows (not requested as exclusions):",
        *(unconfirmed or ["(none)"]),
    ]) + "\n"
    return {
        "to": "info@archive.org",
        "subject": subject,
        "body": body,
        "attachment_name": f"xpc-wayback-@{h}.txt",
        "attachment": attach,
        "help": "https://help.archive.org/help/how-do-i-request-to-remove-something-from-archive-org/",
    }


def load_ids(path: str) -> list[str]:
    ids, seen = [], set()
    for line in open(path, encoding="utf-8"):
        line = line.strip()
        if not line:
            continue
        rec = None
        try:
            rec = json.loads(line)
        except Exception:
            rec = None
        val = ""
        if isinstance(rec, dict):
            val = str(rec.get("id") or "")
        elif isinstance(rec, (str, int)):
            val = str(rec)
        else:
            val = line
        val = val.strip()
        if ID_RE.match(val) and val not in seen:
            seen.add(val)
            ids.append(val)
    return ids


def append_ids(path: str, ids, src: str = "proof") -> int:
    have = set()
    if os.path.isfile(path):
        have = set(load_ids(path))
    parent = os.path.dirname(path)
    if parent:
        os.makedirs(parent, exist_ok=True)
    added = 0
    with open(path, "a", encoding="utf-8") as f:
        for i in ids:
            i = str(i).strip()
            if not ID_RE.match(i) or i in have:
                continue
            f.write(json.dumps({"id": i, "src": src}, separators=(",", ":")) + "\n")
            have.add(i)
            added += 1
    return added


_HEADER_SEP = b"\r\n\r\n"
_STATUS_LINE = re.compile(br"HTTP/\d(?:\.\d)? \d{3}(?: |\r|$)")


def split_curl_output(raw: bytes) -> tuple[bytes, bytes]:
    """1.2.28: split curl -L -D - stdout into (final response's header block, body).
    curl writes one header block per response (a redirect's 301 block first), each ending in a blank line.
    Only blocks that start with a real status line count, so a body that happens to start with "HTTP/" stays body."""
    pos, header = 0, b""
    while _STATUS_LINE.match(raw, pos):
        end = raw.find(_HEADER_SEP, pos)
        if end < 0:
            break  # unterminated header block: leave it as body (status 0)
        header = raw[pos:end]
        pos = end + len(_HEADER_SEP)
    return header, raw[pos:]


def _curl(url: str, timeout: int = 20) -> tuple[int, bytes, str]:
    p = subprocess.run(
        ["curl", "-sS", "-L", "--max-time", str(timeout), "-D", "-", "-A", USER_AGENT, url],
        capture_output=True,
    )
    # 1.2.28: use the LAST header block (the final response), so a 301 (e.g. publish.twitter.com -> publish.x.com)
    # is never mistaken for the answer.
    header, body = split_curl_output(p.stdout)
    status, ctype, retry_after = 0, "", ""
    m = re.match(br"HTTP/\S+\s+(\d+)", header)
    if m:
        status = int(m.group(1))
    cm = re.search(br"(?im)^content-type:\s*([^\r\n]+)", header)
    if cm:
        ctype = cm.group(1).decode("ascii", "replace")
    ra = re.findall(br"(?im)^retry-after:\s*([^\r\n]+)", header)
    if ra:
        retry_after = ra[-1].decode("ascii", "replace").strip()
    if status == 0 and p.returncode != 0:
        raise OSError(p.stderr.decode("utf-8", "replace") or "curl failed")
    return (status, body, ctype, retry_after) if retry_after else (status, body, ctype)


def _retry_after_s(v) -> int | None:
    """Seconds from a Retry-After value (seconds or an HTTP date). None when absent or unreadable."""
    if v in (None, ""):
        return None
    try:
        return max(int(float(v)), 0)
    except (TypeError, ValueError):
        pass
    try:
        from email.utils import parsedate_to_datetime
        return max(int(parsedate_to_datetime(str(v)).timestamp() - time.time()), 0)
    except (TypeError, ValueError, IndexError, OverflowError):
        return None


def fetch_with_retry(url: str, curl_fn=_curl, sleep=time.sleep) -> tuple[int, bytes, str] | None:
    last, extra = None, 0
    for i, delay in enumerate((0,) + RETRY_DELAYS):
        if delay:
            sleep(max(delay, extra))
        try:
            got = curl_fn(url)
            status, body, ctype = got[0], got[1], got[2]
            ra = _retry_after_s(got[3]) if len(got) > 3 else None
            extra = ra + RETRY_AFTER_PAD_S if ra is not None else 0
        except (OSError, TimeoutError, ConnectionError) as exc:
            last = exc
            if i == len(RETRY_DELAYS):
                return None
            continue
        if int(status) in RETRY_STATUS and i < len(RETRY_DELAYS):
            last = status
            if extra > RETRY_AFTER_MAX_S:
                return status, body, ctype  # the server asks for a long wait: stop now, resume later from the receipts
            continue
        return status, body, ctype
    return None


def check_gone(ids, fetch=False, curl_fn=_curl, sleep=time.sleep) -> list[dict]:
    rows = []
    for i in ids:
        i = str(i).strip()
        if not ID_RE.match(i):
            continue
        url = oembed_url(i)
        rec = {"id": i, "url": url, "result": "skipped"}
        if fetch:
            got = fetch_with_retry(url, curl_fn=curl_fn, sleep=sleep)
            if got is None:
                rec["result"] = "error"
            else:
                status, body, ctype = got
                rec["status"] = status
                rec["result"] = classify_oembed(status, body, ctype)
        rows.append(rec)
    return rows


def parse_cdx_json(raw) -> list[dict]:
    if isinstance(raw, (bytes, bytearray)):
        raw = raw.decode("utf-8", "replace")
    try:
        data = json.loads(raw)
    except Exception:
        return []
    if not isinstance(data, list) or not data:
        return []
    rows = data[1:] if data and data[0] and str(data[0][0]).lower() in {"original", "urlkey"} else data
    out = []
    for r in rows:
        kind = classify_cdx_row(r)
        original = str(r[0]) if r else ""
        ts = str(r[1]) if len(r) > 1 else ""
        item = {"original": original, "timestamp": ts, "kind": kind,
                "statuscode": str(r[2]) if len(r) > 2 else "",
                "mimetype": str(r[3]) if len(r) > 3 else ""}
        if kind == "snapshot":
            item["snapshot"] = snapshot_url(original, ts)
        out.append(item)
    return out


# ---------------------------------------------------------------- 1.2.22 opt-in older Wayback copies review
# Off by default (the owner's go 2026-12-05 11:37 PM PT). Only on the owner's own ask after a cleanup. Read-only GET lookups of
# the Wayback CDX API (fallback: the availability API) for the exact status URLs of posts logged as deleted in
# deleted_ids.jsonl; lists the copies found, oldest first, with the archive.org removal-request path; prepares request
# text the owner sends. Never sends, never posts a form, never calls Save Page Now, never a wildcard. Ids stay text.
WAYBACK_REVIEW_DEFAULT_ON = False
AVAILABLE = "https://archive.org/wayback/available"
REVIEW_HOSTS = (CDX + "?", AVAILABLE + "?")
REVIEW_CAP = 200              # deleted posts per review (two status URLs each)
REVIEW_MAX = 1000             # hard ceiling, even if the owner asks for more
REVIEW_GAP_S = 3              # polite gap between lookups
REVIEW_PAUSE_AFTER = 3        # failed lookups in a row -> pause; resume later from the receipts
ARCHIVE_TO = "info@archive.org"
ARCHIVE_HELP = "https://help.archive.org/help/how-do-i-request-to-remove-something-from-archive-org/"
REVIEW_NOTE = ("A request can help. The Internet Archive reviews each request and makes no promise about the outcome; "
               "copies elsewhere need their own requests.")
NO_PROMISE_RES = tuple(re.compile(p, re.I) for p in (
    r"\bguarantee", r"\bwill (?:be )?(?:removed|remove|deleted|excluded|gone)", r"\bpermanent(?:ly)?\b", r"\b(?:erase|erased|wipe|wiped)\b",
    r"\b100 ?%", r"\bfor good\b", r"\bwe (?:remove|removed|delete|deleted)\b", r"\bfully removed\b", r"\bpromise (?:to|that|removal)\b", r"\bensure\b"))


def no_promise_hits(text: str) -> list[str]:
    return [m.group(0) for rx in NO_PROMISE_RES for m in rx.finditer(text or "")]


def review_opted_in(path) -> bool:
    """True only when the owner turned the review on in chat (kit-wayback-optin). Missing file = off."""
    try:
        rec = json.load(open(path, encoding="utf-8"))
    except (OSError, ValueError, TypeError):
        return False
    return isinstance(rec, dict) and rec.get("on") is True and rec.get("source") == "owner_chat"


def available_url(url: str) -> str:
    """Availability API, oldest capture first (closest to 1996). Exact URL only."""
    if "*" in (url or ""):
        raise ValueError("availability url must be exact, not a wildcard")
    return AVAILABLE + "?" + urlencode({"url": url, "timestamp": "19960101"})


def parse_available(raw, original: str) -> list[dict]:
    if isinstance(raw, (bytes, bytearray)):
        raw = raw.decode("utf-8", "replace")
    try:
        c = ((json.loads(raw) or {}).get("archived_snapshots") or {}).get("closest") or {}
    except (ValueError, AttributeError):
        return []
    ts = re.sub(r"\D", "", str(c.get("timestamp") or ""))
    if c.get("available") is True and str(c.get("status") or "").startswith("2") and ts:
        return [{"original": original, "timestamp": ts, "kind": "snapshot", "snapshot": snapshot_url(original, ts)}]
    return []


def _snap_ts(u: str) -> str:
    m = re.search(r"/web/(\d+)/", u or "")
    return m.group(1) if m else ""


def _review_ids(ids):
    good, bad, seen = [], [], set()
    for i in ids or []:
        # ids stay text: a JSON number past 2^53 loses digits in JavaScript, so numbers are refused, never converted
        if isinstance(i, str) and ID_RE.match(i.strip()):
            if i.strip() not in seen:
                seen.add(i.strip()); good.append(i.strip())
        else:
            bad.append(repr(i)[:40])
    return good, bad


def load_review_receipts(path) -> dict:
    done = {}
    if path and os.path.isfile(path):
        for line in open(path, encoding="utf-8"):
            try:
                r = json.loads(line)
            except ValueError:
                continue
            if isinstance(r, dict) and r.get("result") in ("found", "none") and r.get("url"):
                done[str(r["url"])] = list(r.get("snapshot_urls") or [])
    return done


def wayback_review(handle, ids, opted_in=False, fetch=False, cap=REVIEW_CAP, done=None, curl_fn=_curl, sleep=time.sleep, now=None) -> dict:
    """Read-only review of older Wayback copies of deleted posts. Off unless opted_in. GET lookups only."""
    if not opted_in:
        return {"ok": False, "reason": "off_by_default", "lookups": 0, "read_only": True}
    cap = max(1, min(int(cap or REVIEW_CAP), REVIEW_MAX))
    good, bad = _review_ids(ids)
    done = dict(done or {})
    # 1.2.23: ids whose two status URLs are both in the receipts are already checked: they come back from the receipts
    # (no lookups) and do not count toward the cap, so each capped run moves on to the next batch.
    checked = [i for i in good if all(u in done for u in status_urls(handle, i))]
    fresh = [i for i in good if i not in set(checked)]
    todo = checked + fresh[:cap]
    stamp = now or time.strftime("%Y-%m-%dT%H:%M:%S%z")
    posts, receipts, lookups, fails, paused = [], [], 0, 0, False

    def get(q):
        nonlocal lookups
        if lookups:
            sleep(REVIEW_GAP_S)
        lookups += 1
        return fetch_with_retry(q, curl_fn=curl_fn, sleep=sleep)
    for i in todo:
        rec = {"id": i, "urls": status_urls(handle, i), "snapshots": [], "index_rows": 0}
        for u in rec["urls"]:
            if u in done:
                rec["snapshots"] += [{"url": s, "timestamp": _snap_ts(s)} for s in done[u]]
                continue
            row = {"at": stamp, "id": i, "url": u, "via": "cdx", "query": cdx_query_url(u), "result": "planned"}
            if fetch and paused:
                row["result"] = "paused"
            elif fetch:
                rows, got = None, get(row["query"])
                if got is not None and int(got[0]) == 200:
                    rows, row["http"] = parse_cdx_json(got[1]), 200
                else:
                    # CDX drops TLS connections at times (seen 2026-12-05): one availability lookup instead
                    row.update(via="available", query=available_url(u))
                    got = get(row["query"])
                    row["http"] = int(got[0]) if got is not None else None
                    if got is not None and int(got[0]) == 200:
                        rows = parse_available(got[1], u)
                if rows is None:
                    row["result"], fails = "error", fails + 1
                    paused = fails >= REVIEW_PAUSE_AFTER
                else:
                    fails = 0
                    snaps = sorted({r["snapshot"] for r in rows if r.get("kind") == "snapshot" and r.get("snapshot")}, key=_snap_ts)
                    rec["snapshots"] += [{"url": s, "timestamp": _snap_ts(s)} for s in snaps]
                    rec["index_rows"] += sum(1 for r in rows if r.get("kind") == "index")
                    row.update(result="found" if snaps else "none", snapshots=len(snaps), snapshot_urls=snaps)
            receipts.append(row)
        rec["snapshots"].sort(key=lambda s: s["timestamp"])
        posts.append(rec)
    found = [p for p in posts if p["snapshots"]]
    return {"ok": True, "read_only": True, "handle": handle_of(handle), "reviewed_ids": len(todo), "cap": cap,
            "capped": len(fresh) > cap, "already_checked": len(checked), "new_ids": min(len(fresh), cap), "left_after": max(len(fresh) - cap, 0), "skipped_not_text": bad, "lookups": lookups, "paused": paused,
            "found_posts": len(found), "snapshots": sum(len(p["snapshots"]) for p in posts), "posts": posts,
            "receipts": receipts, "path": {"to": ARCHIVE_TO, "help": ARCHIVE_HELP}, "note": REVIEW_NOTE}


def wayback_review_request(handle: str, review: dict) -> dict:
    """Request text for the owner to send (draft only; the bot never sends it)."""
    h = handle_of(handle)
    snaps = [s["url"] for p in (review or {}).get("posts", []) for s in p.get("snapshots", []) if s.get("url")]
    body = "\n".join([
        "Hello,",
        "",
        f"I own the X account @{h}. I deleted the posts below from X. Could these archived copies of them be excluded from the Wayback Machine?",
        "",
        "Archived copies (oldest first):",
        *(snaps or ["(none found)"]),
        "",
        "Period to exclude: [start] to [end]",
        "Period I controlled the account: [start] to [end]",
        "",
        "I am writing from the email address on the account where I can, to show that I control it.",
        "",
        "Thank you for considering this request.",
    ])
    return {"draft_only": True, "send": False, "sent_by": "owner", "to": ARCHIVE_TO,
            "subject": f"Request to exclude archived copies of deleted posts from my X account @{h}",
            "body": body, "count": len(snaps), "help": ARCHIVE_HELP, "note": REVIEW_NOTE}


def _cli(argv=None):
    import argparse
    ap = argparse.ArgumentParser(prog="xpc_kit.py")
    sub = ap.add_subparsers(dest="cmd", required=True)
    pu = sub.add_parser("kit-urls")
    pu.add_argument("--handle", required=True)
    pu.add_argument("--ids-file", required=True)
    pu.add_argument("--out", required=True)
    pg = sub.add_parser("kit-gone")
    pg.add_argument("--ids-file", required=True)
    pg.add_argument("--fetch", action="store_true")
    pg.add_argument("--out", required=True)
    pc = sub.add_parser("kit-cdx")
    pc.add_argument("--urls-file", required=True)
    pc.add_argument("--fetch", action="store_true")
    pc.add_argument("--out", required=True)
    pe = sub.add_parser("kit-email")
    pe.add_argument("--handle", required=True)
    pe.add_argument("--cdx", required=True)
    pe.add_argument("--gone", required=True)
    pe.add_argument("--out", required=True)
    pl = sub.add_parser("kit-log")
    pl.add_argument("--log", required=True)
    pl.add_argument("--ids", nargs="+", required=True)
    pl.add_argument("--src", default="proof")
    po = sub.add_parser("kit-wayback-optin")
    po.add_argument("--file", required=True)
    g = po.add_mutually_exclusive_group(required=True)
    g.add_argument("--on", action="store_true")
    g.add_argument("--off", action="store_true")
    pw = sub.add_parser("kit-wayback-review")
    pw.add_argument("--handle", required=True)
    pw.add_argument("--ids-file", required=True)
    pw.add_argument("--optin", required=True)
    pw.add_argument("--receipts")
    pw.add_argument("--cap", type=int, default=REVIEW_CAP)
    pw.add_argument("--fetch", action="store_true")
    pw.add_argument("--out", required=True)
    pq = sub.add_parser("kit-wayback-request")
    pq.add_argument("--handle", required=True)
    pq.add_argument("--review", required=True)
    pq.add_argument("--out", required=True)
    sub.add_parser("selftest")
    a = ap.parse_args(argv)
    if a.cmd == "selftest":
        selftest()
        print("xpc_kit selftest ok")
        return 0
    if a.cmd == "kit-urls":
        payload = kit_urls(a.handle, load_ids(a.ids_file))
        open(a.out, "w", encoding="utf-8").write(json.dumps(payload, indent=1) + "\n")
        print(json.dumps({"ok": True, "posts": len(payload["posts"]), "out": a.out}))
        return 0
    if a.cmd == "kit-gone":
        rows = check_gone(load_ids(a.ids_file), fetch=a.fetch)
        open(a.out, "w", encoding="utf-8").write(json.dumps(rows, indent=1) + "\n")
        print(json.dumps({"ok": True, "checked": len(rows), "fetch": a.fetch, "out": a.out}))
        return 0
    if a.cmd == "kit-cdx":
        urls_doc = json.load(open(a.urls_file, encoding="utf-8"))
        urls = urls_doc.get("all_urls") or urls_doc.get("urls") or []
        results = []
        for u in urls:
            rec = {"url": u, "query": cdx_query_url(u), "rows": []}
            if a.fetch:
                got = fetch_with_retry(rec["query"])
                if got is None:
                    rec["error"] = True
                else:
                    rec["rows"] = parse_cdx_json(got[1])
            results.append(rec)
        open(a.out, "w", encoding="utf-8").write(json.dumps(results, indent=1) + "\n")
        print(json.dumps({"ok": True, "urls": len(results), "fetch": a.fetch, "out": a.out}))
        return 0
    if a.cmd == "kit-email":
        cdx = json.load(open(a.cdx, encoding="utf-8"))
        gone = json.load(open(a.gone, encoding="utf-8"))
        gone_ids = [r["id"] for r in gone if r.get("result") == "gone"]
        live = [r["id"] for r in gone if r.get("result") == "live"]
        snaps, unconf, status = [], [], []
        for block in cdx:
            for row in block.get("rows") or []:
                if row.get("kind") == "snapshot" and row.get("snapshot"):
                    snaps.append(row["snapshot"])
                elif row.get("kind") == "index":
                    unconf.append(row.get("original") or "")
            if block.get("url") and "/status/" in block.get("url"):
                status.append(block["url"])
        # Only request confirmed-gone posts; drop snapshots of still-live ids.
        live_set = set(live)
        if live_set:
            snaps = [s for s in snaps if not any(i in s for i in live_set)]
        draft = wayback_email(a.handle, snaps, status or [u for i in gone_ids for u in status_urls(a.handle, i)], unconf)
        draft["google"] = google_handoff(a.handle, gone_ids)
        draft["skipped_live_ids"] = live
        open(a.out, "w", encoding="utf-8").write(json.dumps(draft, indent=1) + "\n")
        print(json.dumps({"ok": True, "confirmed_snapshots": len(snaps), "google_urls": len(draft["google"]["urls"]), "out": a.out}))
        return 0
    if a.cmd == "kit-wayback-optin":
        rec = {"on": bool(a.on), "source": "owner_chat", "at": time.strftime("%Y-%m-%dT%H:%M:%S%z")}
        if os.path.dirname(a.file):
            os.makedirs(os.path.dirname(a.file), exist_ok=True)
        open(a.file, "w", encoding="utf-8").write(json.dumps(rec) + "\n")
        print(json.dumps(dict(rec, ok=True, file=a.file)))
        return 0
    if a.cmd == "kit-wayback-review":
        if not review_opted_in(a.optin):
            print(json.dumps({"ok": False, "reason": "off_by_default", "lookups": 0}))
            return 3
        res = wayback_review(a.handle, load_ids(a.ids_file), opted_in=True, fetch=a.fetch, cap=a.cap, done=load_review_receipts(a.receipts))
        if a.fetch and a.receipts:
            if os.path.dirname(a.receipts):
                os.makedirs(os.path.dirname(a.receipts), exist_ok=True)
            with open(a.receipts, "a", encoding="utf-8") as f:
                for r in res["receipts"]:
                    if r["result"] in ("found", "none", "error"):
                        f.write(json.dumps(r, ensure_ascii=False) + "\n")
        open(a.out, "w", encoding="utf-8").write(json.dumps(res, indent=1, ensure_ascii=False) + "\n")
        print(json.dumps({k: res[k] for k in ("ok", "reviewed_ids", "capped", "lookups", "paused", "found_posts", "snapshots")} | {"out": a.out}))
        return 0
    if a.cmd == "kit-wayback-request":
        draft = wayback_review_request(a.handle, json.load(open(a.review, encoding="utf-8")))
        open(a.out, "w", encoding="utf-8").write(json.dumps(draft, indent=1, ensure_ascii=False) + "\n")
        print(json.dumps({"ok": True, "snapshots": draft["count"], "send": False, "out": a.out}))
        return 0
    if a.cmd == "kit-log":
        n = append_ids(a.log, a.ids, src=a.src)
        print(json.dumps({"ok": True, "added": n, "log": a.log}))
        return 0
    return 1


def selftest():
    # oEmbed classifier
    dog = b'<html><body><div class="dog">404</div></body></html>'
    live = b'{"url":"https://twitter.com/x/status/1","author_name":"Ada"}'
    assert classify_oembed(404, dog) == "gone"
    assert classify_oembed(200, live) == "live"
    assert classify_oembed(404, b"not found") == "error"  # a bare 404 is not proof
    assert classify_oembed(500, dog) == "error"
    # CDX: exact profile, never a wildcard
    q = cdx_query_url("https://x.com/Ada")
    assert "url=https%3A%2F%2Fx.com%2FAda" in q and "*" not in q
    try:
        cdx_query_url("https://x.com/Ada*")
        raise AssertionError("wildcard should fail")
    except ValueError:
        pass
    # CDX row kinds
    assert classify_cdx_row(["https://x.com/Ada/status/1", "20200101000000", "200", "text/html", "1200"]) == "snapshot"
    assert classify_cdx_row(["https://x.com/Ada", "20200101000000", "200", "application/json", "-"]) == "index"
    assert classify_cdx_row(["https://x.com/Ada", "20200101000000", "200", "warc/revisit", "0"]) == "index"
    snap = snapshot_url("https://x.com/Ada/status/1", "20200101000000")
    assert snap == "https://web.archive.org/web/20200101000000/https://x.com/Ada/status/1"
    # Google handoff: full list, no site: query built
    h = google_handoff("Ada", ["11", "22"])
    assert h["urls"] == ["https://x.com/Ada/status/11", "https://x.com/Ada/status/22"]
    assert h["sign_in_first"] and h["tool_url"] == GOOGLE_REMOVE
    assert "site:x.com" not in json.dumps(h)
    # Email: confirmed in body, rest in the attachment
    mail = wayback_email("Ada", [snap], ["https://x.com/Ada/status/1"], ["index-row"])
    assert mail["to"] == "info@archive.org"
    assert "@Ada" in mail["subject"] and snap in mail["body"]
    assert "https://x.com/Ada/status/1" in mail["attachment"] and "index-row" in mail["attachment"]
    # kit-urls never wildcards the profile
    u = kit_urls("Ada", ["11", "bad", "11"])
    assert u["profile"] == ["https://x.com/Ada", "https://twitter.com/Ada"]
    assert "*" not in json.dumps(u)
    # retries: 429 then 200
    calls = {"n": 0}
    def fake(url):
        calls["n"] += 1
        if calls["n"] == 1:
            return 429, b"", "text/plain"
        return 200, live, "application/json"
    slept = []
    rows = check_gone(["99"], fetch=True, curl_fn=fake, sleep=slept.append)
    assert rows[0]["result"] == "live" and calls["n"] == 2 and slept == [2]
    # 1.2.28: redirects: the status comes from the FINAL response's header block, not the 301 in front of it
    assert OEMBED == "https://publish.x.com/oembed"
    _r301 = b"HTTP/2 301 \r\nlocation: https://publish.x.com/oembed?url=x\r\ncontent-length: 0\r\nretry-after: 99\r\n\r\n"
    _h200 = b"HTTP/2 200 \r\ncontent-type: application/json; charset=utf-8\r\n\r\n"
    _h404 = b"HTTP/1.1 404 Not Found\r\ncontent-type: text/html;charset=utf-8\r\n\r\n"
    _dog = b'<!DOCTYPE html>\n<html><body>\n\n<div class="dog">404</div>\n\n</body></html>'
    assert split_curl_output(_r301 + _h200 + live) == (_h200[:-4], live)
    assert split_curl_output(_h200 + live) == (_h200[:-4], live)  # no redirect: unchanged
    assert split_curl_output(_r301 + _r301 + _h404 + _dog) == (_h404[:-4], _dog)  # two redirects, blank lines in body
    assert split_curl_output(b"HTTP/1.1 200 Connection established\r\n\r\n" + _h200 + live)[0].startswith(b"HTTP/2 200")
    assert split_curl_output(b"HTTP/1.1 200 text that is a body, not headers")[0] == b""  # no blank line: nothing split
    _dumps = {"20": _r301 + _h200 + live, "1": _r301 + _h404 + _dog, "2": _r301 + _h404 + b"not found"}
    _real_run = subprocess.run
    class _P:
        def __init__(self, out): self.stdout, self.stderr, self.returncode = out, b"", 0
    def _fake_run(cmd, capture_output=False):
        return _P(_dumps[cmd[-1].rsplit("%2F", 1)[-1]])
    subprocess.run = _fake_run
    try:
        rows = check_gone(["20", "1", "2"], fetch=True, sleep=lambda s: None)
    finally:
        subprocess.run = _real_run
    assert [r["result"] for r in rows] == ["live", "gone", "error"], rows  # 301->200 live, 301->404 dog gone, bare 404 not proof
    assert [r["status"] for r in rows] == [200, 404, 404], rows
    assert all(r["url"].startswith("https://publish.x.com/oembed?") for r in rows)
    # log: ids only, no post text, no dups
    import tempfile, shutil
    d = tempfile.mkdtemp(prefix="xpc-kit-")
    try:
        p = os.path.join(d, "deleted_ids.jsonl")
        assert append_ids(p, ["11", "12"], src="archive") == 2
        assert append_ids(p, ["11", "13"], src="proof") == 1
        assert load_ids(p) == ["11", "12", "13"]
        assert "hello" not in open(p, encoding="utf-8").read()
    finally:
        shutil.rmtree(d, ignore_errors=True)
    _selftest_wayback_review()


def _selftest_wayback_review():
    """1.2.22: off by default, read-only (GET only, never a send), polite pace and caps, receipts, ids as text, no promise words."""
    import inspect, io, contextlib, tempfile, shutil
    assert WAYBACK_REVIEW_DEFAULT_ON is False
    big = "1000000000000001000"
    calls = []
    def boom(url):
        calls.append(url); raise AssertionError("no lookup while off")
    off = wayback_review("Ada", [big], opted_in=False, fetch=True, curl_fn=boom, sleep=lambda s: None)
    assert off == {"ok": False, "reason": "off_by_default", "lookups": 0, "read_only": True} and calls == []
    d = tempfile.mkdtemp(prefix="xpc-wb-")
    try:
        assert not review_opted_in(os.path.join(d, "missing.json"))
        p = os.path.join(d, "optin.json")
        json.dump({"on": True, "source": "page_tap"}, open(p, "w")); assert not review_opted_in(p)
        json.dump({"on": "yes", "source": "owner_chat"}, open(p, "w")); assert not review_opted_in(p)
        ids = os.path.join(d, "deleted_ids.jsonl")
        open(ids, "w").write('{"id":"%s","src":"proof"}\n{"id":%s,"src":"archive"}\n{"id":1.2345678901234568e18}\n' % (big, int(big) + 1))
        assert load_ids(ids) == [big, str(int(big) + 1)]  # JSON numbers that kept every digit read back as text; floats dropped
        out = os.path.join(d, "review.json")
        with contextlib.redirect_stdout(io.StringIO()):
            assert _cli(["kit-wayback-review", "--handle", "Ada", "--ids-file", ids, "--optin", p, "--out", out]) == 3
        assert not os.path.exists(out)
        with contextlib.redirect_stdout(io.StringIO()):
            assert _cli(["kit-wayback-optin", "--file", p, "--on"]) == 0
        assert review_opted_in(p)
        with contextlib.redirect_stdout(io.StringIO()):
            assert _cli(["kit-wayback-review", "--handle", "Ada", "--ids-file", ids, "--optin", p, "--out", out]) == 0
        rv = json.load(open(out))
        assert rv["lookups"] == 0 and rv["receipts"][0]["result"] == "planned" and rv["posts"][0]["id"] == big
        assert ('"id": "%s"' % big) in open(out).read()
        with contextlib.redirect_stdout(io.StringIO()):
            assert _cli(["kit-wayback-optin", "--file", p, "--off"]) == 0
        assert not review_opted_in(p)
    finally:
        shutil.rmtree(d, ignore_errors=True)
    # read-only lookups, polite gap, oldest first, availability fallback, pause, resume, caps
    cdx_body = json.dumps([["original", "timestamp", "statuscode", "mimetype", "length", "digest"],
                           [f"https://x.com/Ada/status/{big}", "20230101000000", "200", "text/html", "900", "B"],
                           [f"https://x.com/Ada/status/{big}", "20190101000000", "200", "text/html", "900", "A"],
                           [f"https://x.com/Ada/status/{big}", "20200101000000", "200", "application/json", "-", "C"]]).encode()
    seen, slept = [], []
    def fake(url):
        seen.append(url)
        if url.startswith(CDX) and "twitter.com" in url:
            raise OSError("TLS connect error")
        if url.startswith(AVAILABLE):
            return 200, json.dumps({"archived_snapshots": {"closest": {"available": True, "status": "200", "timestamp": "20150505050505",
                                                                       "url": "http://web.archive.org/web/20150505050505/https://twitter.com/Ada/status/" + big}}}).encode(), "application/json"
        return 200, cdx_body, "application/json"
    rv = wayback_review("@Ada", [big, 7, "bad", big], opted_in=True, fetch=True, curl_fn=fake, sleep=slept.append, now="2026-12-05T23:50:00-0800")
    assert rv["ok"] and rv["read_only"] and rv["reviewed_ids"] == 1 and rv["skipped_not_text"] == ["7", "'bad'"]
    assert all(u.startswith(REVIEW_HOSTS) for u in seen) and not [u for u in seen if "/save" in u or "*" in u]
    snaps = rv["posts"][0]["snapshots"]
    assert [s["timestamp"] for s in snaps] == ["20150505050505", "20190101000000", "20230101000000"]  # oldest first
    assert snaps[0]["url"] == f"https://web.archive.org/web/20150505050505/https://twitter.com/Ada/status/{big}"
    assert rv["posts"][0]["index_rows"] == 1 and rv["found_posts"] == 1 and rv["snapshots"] == 3
    assert REVIEW_GAP_S in slept and slept.count(REVIEW_GAP_S) == rv["lookups"] - 1
    assert {r["via"] for r in rv["receipts"]} == {"cdx", "available"} and all(r["result"] == "found" for r in rv["receipts"])
    assert rv["path"] == {"to": "info@archive.org", "help": ARCHIVE_HELP}
    # resume: URLs already in the receipts are not looked up again
    done = {r["url"]: r["snapshot_urls"] for r in rv["receipts"]}
    seen.clear()
    rv2 = wayback_review("Ada", [big], opted_in=True, fetch=True, curl_fn=fake, sleep=slept.append, done=done)
    assert seen == [] and rv2["lookups"] == 0 and rv2["snapshots"] == 3
    # caps: default 200, hard ceiling 1,000
    many = [str(10 ** 18 + n) for n in range(1500)]
    assert wayback_review("Ada", many, opted_in=True)["reviewed_ids"] == REVIEW_CAP == 200
    r = wayback_review("Ada", many, opted_in=True, cap=5000)
    assert r["reviewed_ids"] == REVIEW_MAX == 1000 and r["capped"] and r["lookups"] == 0
    # pause after 3 failed lookups in a row (archive busy), resume later
    def down(url):
        raise OSError("down")
    rp = wayback_review("Ada", many[:5], opted_in=True, fetch=True, curl_fn=down, sleep=lambda s: None)
    assert rp["paused"] and [x["result"] for x in rp["receipts"]].count("error") == REVIEW_PAUSE_AFTER and rp["receipts"][-1]["result"] == "paused"
    # 1.2.23: a capped review moves on to the next batch (ids already in the receipts skip first, then the cap)
    ids135 = [str(2 * 10 ** 18 + n) for n in range(135)]
    def cdx_none(url):
        return 200, b"[]", "application/json"
    r1 = wayback_review("Ada", ids135, opted_in=True, fetch=True, cap=50, curl_fn=cdx_none, sleep=lambda s: None)
    assert r1["lookups"] == 100 and r1["new_ids"] == 50 and r1["left_after"] == 85 and r1["capped"]
    d1 = {r["url"]: r.get("snapshot_urls") or [] for r in r1["receipts"] if r["result"] in ("found", "none")}
    r2 = wayback_review("Ada", ids135, opted_in=True, fetch=True, cap=50, done=d1, curl_fn=cdx_none, sleep=lambda s: None)
    assert r2["lookups"] == 100 and r2["already_checked"] == 50 and r2["left_after"] == 35
    assert not {x["id"] for x in r2["receipts"]} & {x["id"] for x in r1["receipts"]}
    d1.update({r["url"]: [] for r in r2["receipts"]})
    r3 = wayback_review("Ada", ids135, opted_in=True, fetch=True, cap=50, done=d1, curl_fn=cdx_none, sleep=lambda s: None)
    assert r3["lookups"] == 70 and r3["left_after"] == 0 and not r3["capped"]
    # 1.2.23: Retry-After is honored (+5 s) on a retry; a long Retry-After stops instead of waiting
    calls, naps = [], []
    def busy(url):
        calls.append(url)
        return (429, b"", "text/plain", "20") if len(calls) == 1 else (200, b"[]", "application/json")
    assert fetch_with_retry("u", curl_fn=busy, sleep=naps.append)[0] == 200 and naps == [25]
    naps.clear()
    assert fetch_with_retry("u", curl_fn=lambda u: (429, b"", "text/plain", "3600"), sleep=naps.append)[0] == 429 and naps == []
    assert _retry_after_s("Wed, 21 Oct 2015 07:28:00 GMT") == 0 and _retry_after_s("x") is None and _retry_after_s("7") == 7
    # request text: draft only, the owner sends it, no promise words
    req = wayback_review_request("Ada", rv)
    assert req["draft_only"] is True and req["send"] is False and req["sent_by"] == "owner" and req["to"] == "info@archive.org"
    assert snaps[0]["url"] in req["body"] and req["count"] == 3 and "can help" in req["note"] and "no promise" in req["note"]
    for t in (req["subject"], req["body"], req["note"], REVIEW_NOTE):
        assert not no_promise_hits(t), no_promise_hits(t)
    for t in ("Your copies will be removed.", "Guaranteed removal", "We remove them for good", "permanently deleted"):
        assert no_promise_hits(t), t
    pb = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "playbooks", "after-cleanup-kit.md")
    if os.path.isfile(pb):
        t = open(pb, encoding="utf-8").read()
        k = t.index("## Older Wayback copies review (opt-in, off by default)")
        sec = t[k:].split("\n## ", 1)[0]
        assert not no_promise_hits(sec), no_promise_hits(sec)
        for need in ("Off by default", "Read-only", "kit-wayback-optin", "info@archive.org", "can help", "no promise", "never sends"):
            assert need in sec, need
    # read-only: the review path builds GET URLs only; no POST, no form, no mail, no Save Page Now
    src = "".join(inspect.getsource(f) for f in (_curl, fetch_with_retry, wayback_review, wayback_review_request, available_url, parse_available, review_opted_in))
    for bad in ("POST", "--data", '"-X"', "-d ", "smtplib", "sendmail", "urlopen", "requests.", "/save", "http.client"):
        assert bad not in src, bad


if __name__ == "__main__":
    raise SystemExit(_cli())
