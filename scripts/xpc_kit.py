#!/usr/bin/env python3
"""X Post Cleaner after-cleanup kit helpers (1.2.18).

Local URL lists, Wayback CDX queries, and the public oEmbed gone-check.
No X writes, no email send, no Google submit. The bot (or this CLI) may
fetch CDX and oEmbed with curl; selftest is offline.

CLI:
  python3 xpc_kit.py kit-urls --handle HANDLE --ids-file FILE --out urls.json
  python3 xpc_kit.py kit-gone --ids-file FILE [--fetch] --out gone.json
  python3 xpc_kit.py kit-cdx --urls-file FILE [--fetch] --out cdx.json
  python3 xpc_kit.py kit-email --handle HANDLE --cdx FILE --gone FILE --out draft.json
  python3 xpc_kit.py kit-log --log FILE --ids ID [ID ...] [--src proof]
  python3 xpc_kit.py selftest
"""
from __future__ import annotations
import json, os, re, subprocess, sys, time
from urllib.parse import urlencode

ID_RE = re.compile(r"^\d{1,20}$")
OEMBED = "https://publish.twitter.com/oembed"
CDX = "https://web.archive.org/cdx/search/cdx"
GOOGLE_REMOVE = "https://search.google.com/search-console/remove-outdated-content"
RESULTS_ABOUT_YOU = "https://myactivity.google.com/results-about-you"
RETRY_STATUS = {429, 502, 503, 504}
RETRY_DELAYS = (2, 6, 18)
USER_AGENT = "XPostCleaner/1.2.18 (kit; +https://github.com/SpamFortress/xpc-bundle)"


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


def _curl(url: str, timeout: int = 20) -> tuple[int, bytes, str]:
    p = subprocess.run(
        ["curl", "-sS", "-L", "--max-time", str(timeout), "-D", "-", "-A", USER_AGENT, url],
        capture_output=True,
    )
    raw = p.stdout
    # headers then body: last HTTP header block before a blank line, then body
    status, ctype, body = 0, "", raw
    text = raw
    # curl -D - writes headers to stdout in front of the body when mixed; use -w instead if needed.
    # Split on the last HTTP header block.
    if b"\r\n\r\n" in raw:
        header, body = raw.rsplit(b"\r\n\r\n", 1)
        m = re.search(br"HTTP/\S+\s+(\d+)", header)
        if m:
            status = int(m.group(1))
        cm = re.search(br"(?im)^content-type:\s*([^\r\n]+)", header)
        if cm:
            ctype = cm.group(1).decode("ascii", "replace")
    if status == 0 and p.returncode != 0:
        raise OSError(p.stderr.decode("utf-8", "replace") or "curl failed")
    return status, body, ctype


def fetch_with_retry(url: str, curl_fn=_curl, sleep=time.sleep) -> tuple[int, bytes, str] | None:
    last = None
    for i, delay in enumerate((0,) + RETRY_DELAYS):
        if delay:
            sleep(delay)
        try:
            status, body, ctype = curl_fn(url)
        except (OSError, TimeoutError, ConnectionError) as exc:
            last = exc
            if i == len(RETRY_DELAYS):
                return None
            continue
        if int(status) in RETRY_STATUS and i < len(RETRY_DELAYS):
            last = status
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


if __name__ == "__main__":
    raise SystemExit(_cli())
