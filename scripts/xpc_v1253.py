#!/usr/bin/env python3
"""X Post Cleaner 1.2.53 — Pillars 1-3 backend helpers (Payout Pace, Analytics CSV join,
Video editing export, Fast-lane 50k/day & rate-limit guards, Resumable scans, Proof pack,
Interests interactive HTML/CSV, Bot-ratio & Reply-pattern checks, Bookmarks topic grouping,
CSV header-drift detection, and Dec 31 safety fixes). Zero network calls."""
import csv, gzip, html, io, json, math, os, re, statistics
from datetime import datetime, timedelta, timezone

__version__ = "1.2.58"
OCR_CUTOVER = "2026-09-25"
OAUTH1A_RETIRE_DATE = "2027-03-31"
XCHAT_ENCRYPTED_DATE = "2027-01-01"
PUBLIC_BALLPARK_PER_1K = (0.52, 1.24)  # USD per 1k verified impressions (rough public ballpark)
FAST_LANE_FOLLOWER_DAILY_GOAL = 50000
FOLLOWER_READ_USD = 0.001
LIKES_HARD_CAP_24H = 1000
DEFAULT_UNFOLLOW_SAFETY_CAP = 800

# ---------------- Pillar 1: Payout Pace ----------------
def _wed_tue_window(paid_at_iso):
    """Map a UTC Friday paidAt date to its Wed-Tue cycle with 1-day tolerance."""
    dt = datetime.fromisoformat(str(paid_at_iso).replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    wd = dt.weekday()  # Mon=0 .. Fri=4
    aligned = wd in (3, 4, 5)  # Fri +/- 1 day tolerance
    end_tue = (dt - timedelta(days=(wd - 1) % 7)).date()
    start_wed = end_tue - timedelta(days=13)
    return {"start": start_wed.isoformat(), "end": end_tue.isoformat(), "aligned": aligned}

def payout_pace_estimate(payouts, verified_14d=None, verified_90d=None, original_share=None, flagged=False, region="US", tier_changed_mid_cycle=False, accrued_usd=0.0, paid_impressions_14d=0, paid_impressions_90d=0):
    """Tier 1 (2+ OCR payouts) personal median+IQR, Tier 2 (0-1 OCR payouts) rough ballpark, plus guardrails.
    1.2.55: excludes paid ad impressions from verified_14d / verified_90d because paid impressions do not earn OCR payouts."""
    paid14 = max(0, int(paid_impressions_14d or 0))
    paid90 = max(0, int(paid_impressions_90d or 0))
    eff_14d = max(0, int(verified_14d) - paid14) if verified_14d is not None else None
    eff_90d = max(0, int(verified_90d) - paid90) if verified_90d is not None else None
    paid_note = "Paid ad impressions don't earn payouts — excluded from this estimate." if (paid14 > 0 or paid90 > 0) else ""
    ocr = [p for p in (payouts or []) if str(p.get("paidAt", "")) >= OCR_CUTOVER and float(p.get("amountUsd", 0)) > 0]
    ocr.sort(key=lambda x: str(x.get("paidAt", "")))
    recent = ocr[-6:]
    windows = [_wed_tue_window(p["paidAt"]) for p in recent if p.get("paidAt")]
    rail_note = "X Money (US)" if str(region).upper() == "US" else "Stripe (non-US, +1–5 bank days)"
    rolloff_warn = (eff_90d is not None and eff_90d < 550000)

    if flagged or (original_share is not None and original_share < 0.40):
        reason = "account flagged" if flagged else f"heavy replier ({int(round(original_share * 100))}% original < 40%)"
        return {
            "tier": "suppressed", "confidence": "Pace only", "show_dollars": False,
            "reason": f"Dollar estimate suppressed ({reason}).",
            "rail_note": rail_note, "rolloff_warn": rolloff_warn, "organic_verified_14d": eff_14d, "organic_verified_90d": eff_90d, "paid_impressions_excluded": paid14, "paid_excluded_note": paid_note,
            "tier_change_note": "Mid-cycle Premium tier/status change can shift payout eligibility." if tier_changed_mid_cycle else "",
        }

    if len(recent) >= 2:
        vals = sorted(float(p["amountUsd"]) for p in recent)
        med = statistics.median(vals)
        q1 = vals[max(0, len(vals) // 4)]
        q3 = vals[min(len(vals) - 1, (3 * len(vals)) // 4)]
        iqr = max(1.0, q3 - q1)
        outliers = [p for p in recent if abs(float(p["amountUsd"]) - med) > 2.0 * iqr]
        low, typ, high = round(q1, 2), round(med, 2), round(q3, 2)
        rollover = (typ + float(accrued_usd)) < 30.0
        return {
            "tier": "personal", "confidence": f"Personal · {len(recent)} cycles",
            "show_dollars": not rollover, "low": low, "typical": typ, "high": high,
            "rollover": rollover, "accrued_usd": round(float(accrued_usd) + typ, 2) if rollover else 0.0,
            "outliers": len(outliers), "windows": windows,
            "disclaimer": f"Rough range based on your last {len(recent)} OCR payouts (pre-Sep 2026 Revenue Sharing excluded)—not an official X figure.",
            "rail_note": rail_note, "rolloff_warn": rolloff_warn, "organic_verified_14d": eff_14d, "organic_verified_90d": eff_90d, "paid_impressions_excluded": paid14, "paid_excluded_note": paid_note,
            "tier_change_note": "Mid-cycle Premium tier/status change noted." if tier_changed_mid_cycle else "",
        }

    if eff_14d is not None and eff_14d > 0:
        low = round((eff_14d / 1000.0) * PUBLIC_BALLPARK_PER_1K[0], 2)
        high = round((eff_14d / 1000.0) * PUBLIC_BALLPARK_PER_1K[1], 2)
        typ = round((low + high) / 2.0, 2)
        rollover = (typ + float(accrued_usd)) < 30.0
        return {
            "tier": "ballpark", "confidence": "Rough ballpark",
            "show_dollars": not rollover, "low": low, "typical": typ, "high": high,
            "rollover": rollover, "accrued_usd": round(float(accrued_usd) + typ, 2) if rollover else 0.0,
            "disclaimer": "Rough public ballpark ($0.52–$1.24/1k verified)—not your account's rate yet. Switches to your own history after 2 OCR payouts.",
            "rail_note": rail_note, "rolloff_warn": rolloff_warn, "organic_verified_14d": eff_14d, "organic_verified_90d": eff_90d, "paid_impressions_excluded": paid14, "paid_excluded_note": paid_note,
            "tier_change_note": "Mid-cycle Premium tier/status change noted." if tier_changed_mid_cycle else "",
        }

    return {
        "tier": "pace_only", "confidence": "Pace only", "show_dollars": False,
        "disclaimer": "Read your Creator Studio 90-day verified counter or add 2+ OCR payouts to see a range.",
        "rail_note": rail_note, "rolloff_warn": rolloff_warn, "organic_verified_14d": eff_14d, "organic_verified_90d": eff_90d, "paid_impressions_excluded": paid14, "paid_excluded_note": paid_note,
        "tier_change_note": "",
    }

# ---------------- Pillar 1: Analytics CSV join & Header-drift ----------------
def detect_header_drift(actual_headers, expected_headers):
    """Log added/missing columns gracefully so X CSV format shifts never break the Page."""
    act = [h.strip() for h in (actual_headers or []) if h and h.strip()]
    exp = [h.strip() for h in (expected_headers or []) if h and h.strip()]
    act_s, exp_s = set(act), set(exp)
    return {
        "ok": len(exp_s - act_s) == 0,
        "missing": sorted(exp_s - act_s),
        "added": sorted(act_s - exp_s),
    }

def analytics_csv_join(overview_rows, content_rows, posts):
    """Join Overview CSV + Content CSV + tweets.js/note-tweet.js."""
    by_id = {str(p.get("id", "")): p for p in (posts or [])}
    by_day = {}
    for p in (posts or []):
        d = str(p.get("date", ""))[:10]
        if d:
            by_day.setdefault(d, []).append(p)

    # Unfollow spikes
    unfollow_days = []
    tot_pv = tot_nf = tot_ov_imp = 0
    for r in (overview_rows or []):
        d = str(r.get("Date", ""))[:10]
        unf = int(float(r.get("Unfollows", 0) or 0))
        pv = int(float(r.get("Profile visits", 0) or 0))
        nf = int(float(r.get("New follows", 0) or 0))
        imp = int(float(r.get("Impressions", 0) or 0))
        tot_pv += pv; tot_nf += nf; tot_ov_imp += imp
        if unf > 0:
            unfollow_days.append({"date": d, "unfollows": unf, "posts": [x.get("text", "")[:100] for x in by_day.get(d, [])[:3]]})
    unfollow_days.sort(key=lambda x: -x["unfollows"])

    # Content join: original/quote/reply split + link impact + completeness
    split = {"original": 0, "quote": 0, "reply": 0}
    with_link, without_link = [], []
    tot_c_imp = 0
    for r in (content_rows or []):
        pid = str(r.get("Post id", r.get("id", "")))
        imp = int(float(r.get("Impressions", 0) or 0))
        tot_c_imp += imp
        p = by_id.get(pid, {})
        ptype = p.get("type", "post")
        if ptype == "reply":
            split["reply"] += imp
        elif ptype == "quote":
            split["quote"] += imp
        else:
            split["original"] += imp  # includes X Articles
        txt = str(p.get("text", r.get("Post text", "")))
        if "http://" in txt or "https://" in txt:
            with_link.append(imp)
        else:
            without_link.append(imp)

    completeness_ratio = round(tot_c_imp / tot_ov_imp, 3) if tot_ov_imp > 0 else None
    return {
        "unfollow_spikes": unfollow_days[:5],
        "profile_visit_rate": round(tot_pv / tot_ov_imp, 4) if tot_ov_imp > 0 else None,
        "follow_through_rate": round(tot_nf / tot_pv, 4) if tot_pv > 0 else None,
        "impression_split": split,
        "completeness_ratio": completeness_ratio,
        "hit_3000_csv_cap": len(content_rows or []) >= 3000,
        "link_impact": {
            "with_link_median": statistics.median(with_link) if with_link else None,
            "without_link_median": statistics.median(without_link) if without_link else None,
        },
        "community_notes": "not checked",
    }

def export_full_analytics_csv(rows):
    buf = io.StringIO()
    if not rows:
        return ""
    cols = list(rows[0].keys())
    w = csv.DictWriter(buf, fieldnames=cols)
    w.writeheader()
    for r in rows:
        w.writerow(r)
    return buf.getvalue()

# ---------------- Pillar 1: Fast-lane 50k/day, Rate-limit & Resumable scans ----------------
def fast_lane_calculator(deletes=0, follower_reads=0, delete_per_day=4800, follower_per_day=FAST_LANE_FOLLOWER_DAILY_GOAL):
    del_days = round(deletes / float(delete_per_day), 1) if deletes > 0 else 0.0
    fol_days = round(follower_reads / float(follower_per_day), 1) if follower_reads > 0 else 0.0
    fol_cost = round(follower_reads * FOLLOWER_READ_USD, 2)
    del_cost = round(deletes * 0.005, 2)
    return {
        "deletes": deletes, "delete_days": del_days, "delete_est_usd": del_cost,
        "follower_reads": follower_reads, "follower_days": fol_days, "follower_est_usd": fol_cost,
        "total_est_usd": round(fol_cost + del_cost, 2),
        "summary": f"{deletes:,} deletes ≈ {del_days}d · {follower_reads:,} follower reads ≈ {fol_days}d (est. ${fol_cost:,.2f})",
    }

def rate_limit_decision(status_code, headers, now_ts=None):
    """Run to X's real header limit; detect hidden account-level 429/403 caps -> 24h pause."""
    h = {k.lower(): v for k, v in (headers or {}).items()}
    now_ts = int(now_ts if now_ts is not None else datetime.now(timezone.utc).timestamp())
    rem = int(h["x-rate-limit-remaining"]) if "x-rate-limit-remaining" in h and str(h["x-rate-limit-remaining"]).isdigit() else None
    reset = int(h["x-rate-limit-reset"]) if "x-rate-limit-reset" in h and str(h["x-rate-limit-reset"]).isdigit() else None
    retry = int(h["retry-after"]) if "retry-after" in h and str(h["retry-after"]).isdigit() else None

    if status_code == 403 or (status_code == 429 and rem is not None and rem > 0):
        return {"action": "stop_action_24h", "wait_s": 86400, "reason": "hidden_account_limit_guard", "retry": False}
    if status_code == 429:
        wait_s = retry if retry is not None else (max(1, reset - now_ts) if reset else 900)
        return {"action": "wait_reset", "wait_s": wait_s, "reason": "endpoint_rate_limit", "retry": True}
    if rem == 0 and reset:
        return {"action": "wait_reset", "wait_s": max(1, reset - now_ts), "reason": "exhausted_window", "retry": True}
    return {"action": "continue", "wait_s": 0, "reason": "ok", "retry": True}

def save_scanned_ids_gz(path, id_date_map):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with gzip.open(path, "wt", encoding="utf-8") as f:
        json.dump(id_date_map, f, separators=(",", ":"))
    return len(id_date_map)

def diff_unscanned_ids(all_ids, scanned_map, today_iso, recheck_older_days=None):
    """Skip already-scanned IDs (no double-paid reads) unless older than recheck_older_days."""
    today = datetime.fromisoformat(today_iso).date()
    out = []
    for aid in all_ids:
        s = str(aid)
        prev = scanned_map.get(s)
        if not prev:
            out.append(s)
        elif recheck_older_days is not None:
            age = (today - datetime.fromisoformat(prev[:10]).date()).days
            if age >= recheck_older_days:
                out.append(s)
    return out

def order_likes_priority(likes, order=("deleted_suspended", "sensitive", "oldest")):
    """Prioritize likes cleanup and return honest finish days at 1,000/24h hard cap."""
    rank_map = {k: i for i, k in enumerate(order)}
    def key(row):
        if row.get("author_deleted") or row.get("author_suspended"):
            bucket = rank_map.get("deleted_suspended", 9)
        elif row.get("sensitive"):
            bucket = rank_map.get("sensitive", 9)
        else:
            bucket = rank_map.get("oldest", 9)
        return (bucket, str(row.get("created_at", "")))
    ordered = sorted(likes or [], key=key)
    days = math.ceil(len(ordered) / float(LIKES_HARD_CAP_24H)) if ordered else 0
    return {"ordered": ordered, "days_at_max": days, "daily_cap": LIKES_HARD_CAP_24H}

# ---------------- Dec 31 safety fixes + Pillar 3 OAuth/Bookmarks ----------------
def check_fast_lane_scopes(scopes, auth_mode="oauth2_pkce"):
    """Accept both media.write and media scopes; warn on legacy OAuth 1.0a retirement (2027-03-31)."""
    sc = set(scopes or [])
    has_media = ("media.write" in sc) or ("media" in sc)
    warnings = []
    if auth_mode == "oauth1a":
        warnings.append(f"Legacy OAuth 1.0a retires on {OAUTH1A_RETIRE_DATE}. Switch to OAuth 2.0 PKCE before then.")
    return {"ok": True, "has_media_scope": has_media, "warnings": warnings}

def validate_flop_counts_source(source):
    """Dec 31 rule: Flop rule & Worst 50 must use archive or X API counts, never page-read counts."""
    if source not in ("archive", "x_api"):
        raise ValueError(f"Flop/Worst 50 counts must come from archive or x_api, never {source!r}")
    return True

def dm_lane_precheck(today_iso="2027-01-01", xchat_verified=False):
    """Dec 31 rule: check new X Chat (encrypted DMs from 2027-01-01) before running DM cleanup."""
    if str(today_iso) >= XCHAT_ENCRYPTED_DATE and not xchat_verified:
        return {"ready": False, "reason": "Verify new X Chat encrypted DM behavior before running DM cleanup lane."}
    return {"ready": True, "reason": "ok"}

def group_bookmarks_by_topic(rows):
    """Pillar 3: group bookmarks by topic/domain/hashtag for opt-in export & cleanup lane."""
    groups = {}
    for r in (rows or []):
        txt = str(r.get("text", ""))
        tags = re.findall(r"#([A-Za-z0-9_]+)", txt)
        if tags:
            topic = "#" + tags[0].lower()
        elif "youtube.com" in txt or "youtu.be" in txt:
            topic = "Video / YouTube links"
        elif "github.com" in txt:
            topic = "Code / GitHub"
        elif "http://" in txt or "https://" in txt:
            topic = "Saved links"
        else:
            topic = "General notes"
        groups.setdefault(topic, []).append(r)
    return {k: groups[k] for k in sorted(groups, key=lambda x: -len(groups[x]))}

# ---------------- Pillar 2: Safety, Privacy & Copycats ----------------
def trace_stolen_quotes(original, copy_post, quote_posts=None):
    """1.2.54: Trace third-party quotes of a copycat's stolen post back to the owner's original post."""
    copy_id = str(copy_post.get("id") or "")
    copy_url = str(copy_post.get("url") or "").rstrip("/")
    if not copy_id and copy_url:
        m = re.search(r"/status/(\d+)", copy_url)
        if m:
            copy_id = m.group(1)
    traced = []
    for q in (quote_posts or []):
        qid = str(q.get("quoted_status_id") or "")
        qurl = str(q.get("quoted_url") or "").rstrip("/")
        if (copy_id and (qid == copy_id or (copy_id in qurl))) or (copy_url and qurl == copy_url):
            traced.append({
                "quoter_handle": str(q.get("handle") or ""),
                "quote_url": str(q.get("url") or ""),
                "quote_utc": str(q.get("created_at_utc") or ""),
                "quote_text": str(q.get("text") or ""),
                "quoted_copy_url": copy_url or qurl,
                "traced_to_original_url": str(original.get("url") or ""),
            })
    return traced

def build_proof_pack(original, copy_post, repeat_count=1, quote_posts=None):
    """One-click Save proof pack for Copycats -> Content thief cards (1.2.54: includes traced quotes)."""
    orig_ts = str(original.get("created_at_utc", ""))
    copy_ts = str(copy_post.get("created_at_utc", ""))
    traced = trace_stolen_quotes(original, copy_post, quote_posts) if quote_posts else []
    pack = {
        "original_url": original.get("url", ""),
        "original_utc": orig_ts,
        "original_text": original.get("text", ""),
        "copy_url": copy_post.get("url", ""),
        "copy_utc": copy_ts,
        "copy_text": copy_post.get("text", ""),
        "yours_came_first": bool(orig_ts and copy_ts and orig_ts < copy_ts),
        "repeat_offense_count": int(repeat_count),
    }
    if traced:
        pack["traced_quotes"] = traced
        pack["traced_quote_count"] = len(traced)
    return pack

_SPONSOR_TAG_RE = re.compile(r"(?:^|\s)#(?:ad|sponsored|partner)\b|\bpaid\s+partnership\b", re.I)

def is_sponsor_post(text, sponsor_ledger=None, post_id=None):
    """1.2.54: True if a post carries #ad/#sponsored/#partner/'paid partnership' or matches sponsor ledger."""
    t = str(text or "")
    if _SPONSOR_TAG_RE.search(t):
        return True
    if sponsor_ledger:
        pid = str(post_id or "")
        low = t.lower()
        for entry in sponsor_ledger:
            if isinstance(entry, dict):
                if pid and str(entry.get("post_id") or "") == pid:
                    return True
                brand = str(entry.get("brand") or "").strip().lower()
                if brand and len(brand) >= 3 and brand in low:
                    return True
            elif isinstance(entry, str) and entry.strip():
                e = entry.strip()
                if pid and e == pid:
                    return True
                if len(e) >= 3 and e.lower() in low:
                    return True
    return False

def _norm_repost_text(text):
    t = re.sub(r"https?://t\.co/\S+", "", str(text or "")).lower()
    t = re.sub(r"[^a-z0-9\s]", " ", t)
    return re.sub(r"\s+", " ", t).strip()

def detect_self_reposts(posts):
    """1.2.54: Group owner's deleted/re-posted near-same posts, count once, flag duplicates, suggest stronger one."""
    groups = {}
    for p in (posts or []):
        if p.get("type") == "repost":
            continue
        norm = _norm_repost_text(p.get("text") or "")
        if len(norm) < 20:
            continue
        groups.setdefault(norm, []).append(p)
    flagged = []
    dup_total = 0
    for norm, items in groups.items():
        if len(items) < 2:
            continue
        ranked = sorted(items, key=lambda x: (int(x.get("likes", 0)) + int(x.get("views", 0)) // 100, int(x.get("reposts", 0)), str(x.get("created_at", ""))), reverse=True)
        strongest = ranked[0]
        dups = ranked[1:]
        dup_total += len(dups)
        flagged.append({
            "keep_id": str(strongest.get("id", "")),
            "keep_likes": int(strongest.get("likes", 0)),
            "duplicate_ids": [str(d.get("id", "")) for d in dups],
            "count": len(items),
            "sample_text": str(strongest.get("text", ""))[:140],
            "suggestion": f"Counted once; keep stronger post {strongest.get('id', '')} ({strongest.get('likes', 0)} likes) and review {len(dups)} duplicate(s).",
        })
    return {
        "unique_posts": max(0, len(posts or []) - dup_total),
        "duplicate_count": dup_total,
        "groups": flagged,
    }

def originality_check(owner_posts, external_matches, min_overlap=0.6):
    """1.2.54: Reverse copycat check — flag owner posts that look copied from an earlier post by another account.
    Plain-English Original Content Rewards risk signal; makes no promises about X's payout decisions."""
    by_id = {str(p.get("id", "")): p for p in (owner_posts or [])}
    risks = []
    for m in (external_matches or []):
        oid = str(m.get("owner_post_id") or "")
        op = by_id.get(oid)
        if not op:
            continue
        orig_ts = str(op.get("created_at_utc") or op.get("created_at") or "")
        ext_ts = str(m.get("source_created_at_utc") or "")
        if not (orig_ts and ext_ts and ext_ts < orig_ts):
            continue
        otoks = set(_norm_repost_text(op.get("text", "")).split())
        etoks = set(_norm_repost_text(m.get("source_text", "")).split())
        if not otoks or not etoks:
            continue
        overlap = len(otoks & etoks) / max(1, min(len(otoks), len(etoks)))
        if overlap < min_overlap:
            continue
        src_h = str(m.get("source_handle") or "").lstrip("@")
        pct = int(round(overlap * 100))
        risks.append({
            "id": oid,
            "text": str(op.get("text", ""))[:160],
            "source_handle": src_h,
            "source_url": str(m.get("source_url") or ""),
            "source_date": ext_ts[:10],
            "owner_date": orig_ts[:10],
            "match_pct": pct,
            "yours_came_first": False,
            "reason": f"Looks copied from @{src_h} (posted {ext_ts[:10]}, earlier than yours on {orig_ts[:10]}; {pct}% text match). May affect Original Content Rewards eligibility.",
            "suggestion": "Keep out of payout risk",
            "add_to_cleanup_cmd": f"Add post {oid} to my cleanup list (originality risk)",
        })
    return {"flagged": len(risks), "risks": risks, "note": "Risk signal only; X decides payout eligibility."}

def flag_oauth_risks(apps, stale_days=365, today_iso="2026-12-31"):
    """Flag stale OAuth apps and DM permissions specifically."""
    today = datetime.fromisoformat(today_iso).date()
    flagged = []
    for a in (apps or []):
        perms = " ".join(a.get("permissions", []) if isinstance(a.get("permissions"), list) else [str(a.get("permissions", ""))]).lower()
        has_dm = ("dm" in perms) or ("direct message" in perms) or ("directmessages" in perms)
        auth_d = str(a.get("authorized_at") or a.get("approvedAt") or "")[:10]
        stale = False
        if len(auth_d) == 10:
            try:
                stale = (today - datetime.fromisoformat(auth_d).date()).days >= stale_days
            except ValueError:
                pass
        if has_dm or stale:
            flagged.append({"name": a.get("name", "Unknown app"), "has_dm": has_dm, "stale": stale, "authorized_at": auth_d})
    return flagged

def export_interests_html_csv(active_tags, off_tags, off_topic_set=None):
    """Self-contained interactive .html + .csv interests export (off-topic sorted to top, Select all off-topic, Copy selected)."""
    off_topic_set = set(t.lower() for t in (off_topic_set or []))
    rows = []
    for t in (active_tags or []):
        rows.append({"tag": t, "state": "active", "off_topic": t.lower() in off_topic_set})
    for t in (off_tags or []):
        rows.append({"tag": t, "state": "switched_off", "off_topic": t.lower() in off_topic_set})
    rows.sort(key=lambda r: (0 if r["off_topic"] else 1, 0 if r["state"] == "active" else 1, r["tag"].lower()))

    csv_buf = io.StringIO()
    w = csv.DictWriter(csv_buf, fieldnames=["tag", "state", "off_topic"])
    w.writeheader()
    for r in rows:
        w.writerow(r)

    items_html = "\n".join(
        f'<label class="row" data-ot="{1 if r["off_topic"] else 0}"><input type="checkbox" value="{html.escape(r["tag"])}"> '
        f'{html.escape(r["tag"])} <small>({r["state"]}{" · off-topic" if r["off_topic"] else ""})</small></label>'
        for r in rows
    )
    doc = f"""<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';"><title>X Inferred Interests</title><style>body{{font-family:system-ui;max-width:720px;margin:24px auto;padding:0 16px}}.row{{display:block;padding:4px 0}}</style></head><body><h1>X Inferred Interests</h1><input id="q" placeholder="Search interests..." oninput="f()"><button onclick="selOT()">Select all off-topic</button><button onclick="cp()">Copy selected to chat</button><div id="list">{items_html}</div><script>function f(){{var v=document.getElementById('q').value.toLowerCase();document.querySelectorAll('.row').forEach(r=>r.style.display=r.textContent.toLowerCase().includes(v)?'block':'none');}}function selOT(){{document.querySelectorAll('.row[data-ot=\"1\"] input').forEach(i=>i.checked=true);}}function cp(){{var s=[...document.querySelectorAll('input:checked')].map(i=>i.value);navigator.clipboard?.writeText('Untick these X interests: '+s.join(', '));}}</script></body></html>"""
    return {"html": doc, "csv": csv_buf.getvalue(), "count": len(rows)}

def observable_bot_ratio_signal(account, today_iso="2026-12-31"):
    """Observable facts only (never guessing AI): brand-new account with high followers & tiny posts/likes."""
    created = str(account.get("created_at", ""))[:10]
    age_days = (datetime.fromisoformat(today_iso).date() - datetime.fromisoformat(created).date()).days if len(created) == 10 else 999
    fol = int(account.get("followers_count", 0) or 0)
    posts = int(account.get("tweet_count", 0) or 0)
    likes = int(account.get("like_count", 0) or 0)
    flagged = (age_days <= 90) and (fol >= 1000) and (posts <= 10) and (likes <= 20)
    return {"flagged": flagged, "age_days": age_days, "followers": fol, "posts": posts, "likes": likes}

def observable_reply_patterns(replies):
    """Flag 24h reply-burst days and repeated near-identical replies (no guessed AI %)."""
    by_day = {}
    norm_counts = {}
    for r in (replies or []):
        d = str(r.get("created_at", ""))[:10]
        by_day[d] = by_day.get(d, 0) + 1
        norm = re.sub(r"\s+", " ", str(r.get("text", "")).strip().lower())
        if len(norm) >= 12:
            norm_counts[norm] = norm_counts.get(norm, 0) + 1
    burst_days = sorted([(d, n) for d, n in by_day.items() if n >= 50], key=lambda x: -x[1])
    repeated = sorted([(t, n) for t, n in norm_counts.items() if n >= 3], key=lambda x: -x[1])
    return {
        "burst_days": burst_days,
        "repeated_replies": repeated,
        "x_code_note": "Confirmed in X thread.py: Reply Was Pasted and Num Replies Last 24 Hours are tracked signals.",
    }

# ---------------- Video Tab Editing Export ----------------
def video_editing_export(video, last10_similar=None):
    """Generate .txt + .csv editing export with chapters cut suggestion & vs-last-10 similar."""
    chapters = video.get("chapters") or []
    biggest_drop = video.get("biggest_drop_range") or (f"{chapters[0]['start']}–{chapters[0]['end']}" if chapters else "n/a")
    sim = [float(x.get("completion_pct", 0)) for x in (last10_similar or []) if x.get("completion_pct") is not None]
    sim_med = round(statistics.median(sim), 1) if sim else None
    cur_comp = video.get("completion_pct")
    vs_line = f"{cur_comp}% vs {sim_med}% median (last {len(sim)} similar)" if (cur_comp is not None and sim_med is not None) else "not enough similar videos yet"
    txt = (
        f"Video: {video.get('title', 'Untitled')}\n"
        f"Length: {video.get('length', 'n/a')}\n"
        f"Suggested look: {biggest_drop} — biggest drop\n"
        f"Sponsor reads: {video.get('sponsor_reads', 0)} (ad load {video.get('ad_load_pct', 0)}%)\n"
        f"Vs last 10 similar: {vs_line}\n"
        f"Try next: {video.get('try_next', 'Tighten the opening 15 seconds and trim the biggest-drop segment.')}\n"
    )
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=["title", "length", "suggested_look", "sponsor_reads", "ad_load_pct", "vs_last_10", "try_next"])
    w.writeheader()
    w.writerow({
        "title": video.get("title", "Untitled"), "length": video.get("length", "n/a"),
        "suggested_look": biggest_drop, "sponsor_reads": video.get("sponsor_reads", 0),
        "ad_load_pct": video.get("ad_load_pct", 0), "vs_last_10": vs_line,
        "try_next": video.get("try_next", ""),
    })
    return {"txt": txt, "csv": buf.getvalue()}

# ---------------- 1.2.55: Big-Account Ads, Subscriptions, Money-at-Risk & Mid-Run Floor ----------------
def _read_csv_rows(source):
    if isinstance(source, list):
        return source
    text = str(source or "")
    if text and "\n" not in text and os.path.isfile(text):
        with open(text, encoding="utf-8-sig") as f:
            text = f.read()
    return list(csv.DictReader(io.StringIO(text)))


def parse_ads_campaigns_csv(source):
    """1.2.55: Parse Ads Manager campaigns CSV (active/paused/ended promoted posts, spend, impressions, CPA)."""
    rows = _read_csv_rows(source)
    campaigns = []
    active_ids = set()
    ended_ids = set()
    by_post = {}
    active_spend = 0.0
    total_spend = 0.0
    total_paid_imp = 0
    total_org_imp = 0
    total_clicks = 0
    cpas = []
    for row in rows:
        pid = str(row.get("post_id") or row.get("tweet_id") or row.get("promoted_tweet_id") or "").strip()
        status = str(row.get("status") or "").strip().upper()
        spend = float(row.get("spend_usd") or row.get("spend") or 0)
        paid_imp = int(float(row.get("paid_impressions") or row.get("promoted_impressions") or 0))
        org_imp = int(float(row.get("organic_impressions") or 0))
        clicks = int(float(row.get("clicks") or 0))
        cpa = float(row.get("cpa_usd") or row.get("cpa") or 0)
        rec = {
            "campaign_id": str(row.get("campaign_id") or "").strip(),
            "campaign_name": str(row.get("campaign_name") or "").strip(),
            "status": status or "UNKNOWN",
            "post_id": pid,
            "spend_usd": round(spend, 2),
            "paid_impressions": paid_imp,
            "organic_impressions": org_imp,
            "clicks": clicks,
            "cpa_usd": round(cpa, 2),
            "start_date": str(row.get("start_date") or "").strip(),
            "end_date": str(row.get("end_date") or "").strip(),
        }
        campaigns.append(rec)
        total_spend += spend
        total_paid_imp += paid_imp
        total_org_imp += org_imp
        total_clicks += clicks
        if cpa > 0:
            cpas.append(cpa)
        if pid:
            by_post[pid] = rec
            if status in ("ACTIVE", "RUNNING", "PAUSED", "SCHEDULED"):
                active_ids.add(pid)
                active_spend += spend
            else:
                ended_ids.add(pid)
    cpm = round((total_spend / (total_paid_imp / 1000.0)), 2) if total_paid_imp > 0 else 0.0
    cpe = round((total_spend / total_clicks), 2) if total_clicks > 0 else 0.0
    avg_cpa = round(statistics.mean(cpas), 2) if cpas else 0.0
    return {
        "campaigns": campaigns,
        "active_post_ids": sorted(active_ids),
        "ended_post_ids": sorted(ended_ids - active_ids),
        "active_count": len(active_ids),
        "ended_count": len(ended_ids - active_ids),
        "active_spend_usd": round(active_spend, 2),
        "total_spend_usd": round(total_spend, 2),
        "total_paid_impressions": total_paid_imp,
        "total_organic_impressions": total_org_imp,
        "total_clicks": total_clicks,
        "cpm_usd": cpm,
        "cpe_usd": cpe,
        "avg_cpa_usd": avg_cpa,
        "by_post": by_post,
    }


def parse_subscriptions_csv(source):
    """1.2.55: Parse Creator Subscriptions revenue CSV (monthly net payouts, subscriber count, churn, withheld payouts)."""
    rows = _read_csv_rows(source)
    months = []
    total_net = 0.0
    total_gross = 0.0
    withheld_usd = 0.0
    churns = []
    for row in rows:
        m = str(row.get("month") or row.get("period") or "").strip()
        subs = int(float(row.get("active_subscribers") or row.get("subscribers") or 0))
        price = float(row.get("price_usd") or row.get("price") or 0)
        gross = float(row.get("gross_usd") or row.get("gross") or 0)
        net = float(row.get("net_payout_usd") or row.get("net_usd") or row.get("net") or 0)
        churn = float(row.get("churn_pct") or row.get("churn") or 0)
        withheld = float(row.get("withheld_usd") or 0)
        status = str(row.get("status") or "paid").strip().lower()
        if status in ("withheld", "held", "paused") and withheld == 0:
            withheld = net
        months.append({
            "month": m, "active_subscribers": subs, "price_usd": round(price, 2),
            "gross_usd": round(gross, 2), "net_payout_usd": round(net, 2),
            "churn_pct": round(churn, 2), "withheld_usd": round(withheld, 2), "status": status,
        })
        total_net += net
        total_gross += gross
        withheld_usd += withheld
        churns.append(churn)
    months.sort(key=lambda x: x["month"])
    latest = months[-1] if months else {}
    avg_churn = round(statistics.mean(churns), 2) if churns else 0.0
    med_churn = statistics.median(churns) if churns else 0.0
    spikes = [x["month"] for x in months if x["churn_pct"] >= max(5.0, med_churn * 1.4)]
    return {
        "months": months,
        "month_count": len(months),
        "latest_month": latest.get("month", ""),
        "active_subscribers": latest.get("active_subscribers", 0),
        "price_usd": latest.get("price_usd", 0.0),
        "latest_gross_usd": latest.get("gross_usd", 0.0),
        "latest_net_usd": latest.get("net_payout_usd", 0.0),
        "avg_monthly_net_usd": round(total_net / len(months), 2) if months else 0.0,
        "total_net_usd": round(total_net, 2),
        "total_gross_usd": round(total_gross, 2),
        "latest_churn_pct": latest.get("churn_pct", 0.0),
        "avg_churn_pct": avg_churn,
        "churn_spike_months": spikes,
        "withheld_usd": round(withheld_usd, 2),
        "summary_line": (
            f"Subscriptions: {latest.get('active_subscribers', 0):,} paying subscribers · "
            f"${latest.get('net_payout_usd', 0.0):,.2f}/mo net (latest) · {latest.get('churn_pct', 0.0):.1f}% churn"
        ) if months else "No Subscriptions revenue file loaded.",
    }


def organic_vs_promoted_summary(posts, ads_campaigns=None):
    """1.2.55: Separate organic vs promoted impressions & engagement and compute ad CPM / CPE / CPA."""
    by_post = (ads_campaigns or {}).get("by_post") or {}
    org_imp = 0
    paid_imp = 0
    org_eng = 0
    paid_eng = 0
    ad_spend = 0.0
    promoted_posts = 0
    organic_only_posts = 0
    cpas = []
    for p in (posts or []):
        pid = str(p.get("id") or "")
        om = p.get("organic_metrics") or {}
        pm = p.get("promoted_metrics") or {}
        camp = by_post.get(pid)
        p_org = int(om.get("impression_count") or (camp["organic_impressions"] if camp else 0) or 0)
        p_paid = int(pm.get("impression_count") or (camp["paid_impressions"] if camp else 0) or 0)
        p_org_e = int(om.get("like_count") or 0) + int(om.get("reply_count") or 0) + int(om.get("retweet_count") or 0)
        p_paid_e = int(pm.get("like_count") or 0) + int(pm.get("reply_count") or 0) + int(pm.get("retweet_count") or 0) + (int(camp["clicks"]) if camp else 0)
        org_imp += p_org
        paid_imp += p_paid
        org_eng += p_org_e
        paid_eng += p_paid_e
        if p_paid > 0 or camp:
            promoted_posts += 1
            if camp:
                ad_spend += float(camp.get("spend_usd") or 0)
                if float(camp.get("cpa_usd") or 0) > 0:
                    cpas.append(float(camp["cpa_usd"]))
        else:
            organic_only_posts += 1
    if ad_spend == 0 and ads_campaigns:
        ad_spend = float(ads_campaigns.get("total_spend_usd") or 0)
        if paid_imp == 0:
            paid_imp = int(ads_campaigns.get("total_paid_impressions") or 0)
        if org_imp == 0:
            org_imp = int(ads_campaigns.get("total_organic_impressions") or 0)
    total_imp = org_imp + paid_imp
    cpm = round((ad_spend / (paid_imp / 1000.0)), 2) if paid_imp > 0 else 0.0
    cpe = round((ad_spend / paid_eng), 2) if paid_eng > 0 else 0.0
    avg_cpa = round(statistics.mean(cpas), 2) if cpas else float((ads_campaigns or {}).get("avg_cpa_usd") or 0.0)
    return {
        "organic_impressions": org_imp,
        "promoted_impressions": paid_imp,
        "total_impressions": total_imp,
        "paid_share_pct": round((paid_imp / total_imp) * 100.0, 1) if total_imp > 0 else 0.0,
        "organic_engagements": org_eng,
        "promoted_engagements": paid_eng,
        "promoted_posts": promoted_posts,
        "organic_only_posts": organic_only_posts,
        "ad_spend_usd": round(ad_spend, 2),
        "cpm_usd": cpm,
        "cpe_usd": cpe,
        "avg_cpa_usd": avg_cpa,
    }


def check_midrun_payout_floor(verified_90d, next_batch_posts, floor=500000):
    """1.2.55: Mid-run 90-day verified-impressions safety floor. Auto-pauses if deleting the next batch
    of recent (<90-day) posts would push 90-day verified impressions below 500,000."""
    cur = int(verified_90d or 0)
    batch_imp = 0
    recent_count = 0
    for p in (next_batch_posts or []):
        days = p.get("daysAgo")
        if days is None:
            days = 0
        if int(days) <= 90:
            recent_count += 1
            batch_imp += int(p.get("verified_impressions") or p.get("impressions") or p.get("views") or 0)
    remaining = max(0, cur - batch_imp)
    would_drop = cur >= floor and remaining < floor and recent_count > 0
    already_below = cur < floor and recent_count > 0 and batch_imp > 0
    pause = bool(would_drop or already_below)
    warning = ""
    if pause:
        warning = (
            f"Paused before deleting {recent_count} recent post(s): removing ~{batch_imp:,} impressions from the last 90 days "
            f"would leave {remaining:,} verified impressions (below X's {floor:,} payout threshold)."
        )
    return {
        "ok": not pause, "pause": pause, "current_90d": cur, "batch_recent_posts": recent_count,
        "batch_impressions": batch_imp, "remaining_90d": remaining, "floor": floor, "warning": warning,
    }


def money_at_risk_summary(doomed_posts, ads_campaigns=None, sponsor_ledger=None):
    """1.2.55: Plain-English money-at-risk summary for Review, doomed CSV, Maintenance, and Nuke pre-flight."""
    by_post_ad = (ads_campaigns or {}).get("by_post") or {}
    active_ad_ids = set((ads_campaigns or {}).get("active_post_ids") or [])
    ended_ad_ids = set((ads_campaigns or {}).get("ended_post_ids") or [])
    deals = (sponsor_ledger.get("deals") if isinstance(sponsor_ledger, dict) else sponsor_ledger) or []
    deals_by_post = {str(d.get("post_id") or ""): d for d in deals if isinstance(d, dict) and d.get("post_id")}
    active_ads = []
    ended_ads = []
    sponsor_posts = []
    subscriber_posts = []
    affiliate_posts = []
    legal_hold_posts = []
    space_replays = []
    active_ad_spend = 0.0
    sponsor_usd = 0.0
    for p in (doomed_posts or []):
        pid = str(p.get("id") or "")
        if pid in active_ad_ids or p.get("active_ad"):
            active_ads.append(pid)
            active_ad_spend += float((by_post_ad.get(pid) or {}).get("spend_usd") or p.get("ad_spend_usd") or 0)
        elif pid in ended_ad_ids or p.get("ended_ad"):
            ended_ads.append(pid)
        if pid in deals_by_post or p.get("paid_partnership") or p.get("paidPartnership") or is_sponsor_post(p.get("text") or ""):
            sponsor_posts.append(pid)
            sponsor_usd += float((deals_by_post.get(pid) or {}).get("deal_usd") or 0)
        if p.get("subscriber_only") or p.get("subscriberOnly"):
            subscriber_posts.append(pid)
        if p.get("affiliate"):
            affiliate_posts.append(pid)
        if p.get("legal_hold") or p.get("legalHold"):
            legal_hold_posts.append(pid)
        if p.get("space_replay") or p.get("spaceReplay"):
            space_replays.append(pid)
    warnings = []
    if legal_hold_posts:
        warnings.append(f"{len(legal_hold_posts)} post(s) on legal hold / DMCA dispute (locked — cannot be deleted).")
    if active_ads:
        spend_txt = f" (${active_ad_spend:,.0f} active spend)" if active_ad_spend > 0 else ""
        warnings.append(f"{len(active_ads)} active Ads Manager promoted post(s){spend_txt} would be deleted.")
    if sponsor_posts:
        deal_txt = f" (${sponsor_usd:,.0f} in sponsor contracts)" if sponsor_usd > 0 else ""
        warnings.append(f"{len(sponsor_posts)} sponsor / Paid Partnership post(s){deal_txt} would be deleted.")
    if subscriber_posts:
        warnings.append(f"{len(subscriber_posts)} subscriber-only post(s) that paying fans pay to see would be deleted.")
    if affiliate_posts:
        warnings.append(f"{len(affiliate_posts)} affiliate / Shopping post(s) would be deleted.")
    if space_replays:
        warnings.append(f"{len(space_replays)} Space replay / live broadcast post(s) would be deleted.")
    total_money = round(active_ad_spend + sponsor_usd, 2)
    return {
        "active_ads": len(active_ads), "active_ad_ids": active_ads, "active_ad_spend_usd": round(active_ad_spend, 2),
        "ended_ads": len(ended_ads), "sponsor_posts": len(sponsor_posts), "sponsor_contract_usd": round(sponsor_usd, 2),
        "subscriber_posts": len(subscriber_posts), "affiliate_posts": len(affiliate_posts),
        "legal_hold_posts": len(legal_hold_posts), "space_replays": len(space_replays),
        "total_money_at_risk_usd": total_money, "has_risk": bool(warnings), "warnings": warnings,
    }


def filter_sponsors_and_subscribers(rows, sponsor_handles=(), subscriber_handles=(), keep_sponsors_subscribers=True):
    """1.2.55: Default-ON keep-list toggle for Unfollow & Likes lanes to protect active brand sponsors and paying subscribers."""
    if not keep_sponsors_subscribers:
        return {"kept": [], "remaining": list(rows or []), "kept_count": 0}
    sp = {str(h or "").lstrip("@").strip().lower() for h in (sponsor_handles or []) if str(h or "").strip()}
    sub = {str(h or "").lstrip("@").strip().lower() for h in (subscriber_handles or []) if str(h or "").strip()}
    kept = []
    remaining = []
    for row in (rows or []):
        h = str((row.get("handle") or row.get("username") or row.get("author_handle") or "") if isinstance(row, dict) else row).lstrip("@").strip().lower()
        is_sp = (h in sp) or (isinstance(row, dict) and bool(row.get("is_sponsor") or row.get("sponsor")))
        is_sub = (h in sub) or (isinstance(row, dict) and bool(row.get("is_subscriber") or row.get("subscriber")))
        if is_sp or is_sub:
            reason = "Active brand sponsor" if is_sp else "Paying subscriber"
            kept.append({**(row if isinstance(row, dict) else {"handle": h}), "keep_reason": reason})
        else:
            remaining.append(row)
    return {"kept": kept, "remaining": remaining, "kept_count": len(kept)}


# ---------------- 1.2.57: Viral Post Formats, Format Experiments & Draft Originality Warning ----------------
VIRAL_FORMATS_SOURCE = {
    "handle": "@LoganTGott",
    "title": "Top 10 viral content formats on X right now",
    "url": "https://x.com/LoganTGott/status/2138766184216490367",
}

VIRAL_FORMATS = [
    {
        "id": "article_quotes",
        "title": "X Article + quote reposts",
        "template": "Publish one deep X Article on [Topic] with a clean cover image, then quote-repost your best takeaways in the first hour.",
        "tip": "Write one substantial, useful Article with a clear header, then share 2–3 quote reposts highlighting the sharpest points so readers see the payoff right in the feed.",
    },
    {
        "id": "flowchart_check",
        "title": '"How to tell if [X] is [Y]" flowchart',
        "template": "How to tell if your [subject] is [outcome] — follow the yes/no path.",
        "tip": "Sketch one playful, hand-drawn yes/no decision chart on a single page and post it with a short one-line hook.",
    },
    {
        "id": "tiered_ranking_grid",
        "title": '"The [things] making the most [metric]" tiered grid',
        "template": "The [group of items] leading in [real metric], ranked into tiers (No. 1, 2–5, 6–10…).",
        "tip": "Sort dozens of logos, accounts, or tools into clear ranked bands backed by one real, verifiable number on a single tall graphic.",
    },
    {
        "id": "top_cards_carousel",
        "title": '"Top [things] right now (copy these)" tall cards',
        "template": "Top [N] [tactics or examples] working right now in [niche] — 1 breakdown card per item.",
        "tip": "Build around 10 tall swipeable cards—one per item—each with a headline stat, a quick breakdown of why it works, and a real example.",
    },
    {
        "id": "two_by_two_matrix",
        "title": '"Who actually has [trait] in [niche]?" 2×2 chart',
        "template": "Where everyone in [niche] actually lands: [Axis A] vs. [Axis B].",
        "tip": "Place recognizable names or brands on a simple 2×2 quadrant with two sharp, opinionated axes that invite friendly debate in the replies.",
    },
    {
        "id": "meme_roast_cards",
        "title": '"How I see every [category]" meme cards',
        "template": "How I see every [brand, role, or tool] in [niche]: [one-line playful take].",
        "tip": "Pair a clean logo or caricature with a punchy one-line joke in that brand's or persona's voice; post 4 to 10 cards together.",
    },
    {
        "id": "founder_notes_lessons",
        "title": '"[Famous founder] on how to [outcome]" notes lessons',
        "template": "[Person or founder] on how to [desired outcome]: [N] lessons worth keeping.",
        "tip": "Distill one great talk or interview into phone-notes screenshots with a highlighted title, bold subheadings, and crisp one-line bullets.",
    },
    {
        "id": "bold_experiment_clip",
        "title": '"[Company] tried [bold experiment]" captioned clip',
        "template": "[Company or person] tried [unusual experiment]. Here is what happened:",
        "tip": "Cut a short podcast or interview video clip with large burned-in captions, and set up the tension in your post text so the clip delivers the payoff.",
    },
    {
        "id": "content_machine_teardown",
        "title": '"How [company] built a content machine" teardown',
        "template": "How [company or creator] built a [result] engine: [volume] per day, broken down on one page.",
        "tip": "Summarize a standout growth or content playbook onto one clean teardown sheet: logo, posting cadence, key numbers, channel split, and sources.",
    },
    {
        "id": "niche_bookshelf",
        "title": '"[Niche] bookshelf essentials"',
        "template": "The [niche] bookshelf: [N] books that actually changed how I think about [topic].",
        "tip": "Design a clean visual shelf of book spines side by side for one focused niche so readers bookmark it as a reading list.",
    },
]
VIRAL_FORMAT_BY_ID = {f["id"]: f for f in VIRAL_FORMATS}

def guess_post_format(post):
    """1.2.57: Auto-guess which of the 10 viral formats a post uses from text and media metadata."""
    p = post if isinstance(post, dict) else {"text": str(post or "")}
    text = str(p.get("text") or p.get("full_text") or "").strip()
    low = text.lower()
    is_article = bool(p.get("is_article") or p.get("isArticle") or p.get("article") or "x.com/i/article" in low)
    has_video = bool(p.get("has_video") or p.get("hasVideo") or "video" in str(p.get("media_type") or "").lower()
                     or any("video" in str(m).lower() for m in (p.get("media_types") or [])))
    is_quote = bool(p.get("is_quote") or p.get("isQuote") or p.get("quoted_status_id") or p.get("quoted_id"))
    img_n = int(p.get("image_count") or p.get("imageCount") or (p.get("media_count") if not has_video else 0) or 0)

    if is_article or (is_quote and "article" in low):
        return {"format_id": "article_quotes", "confidence": "high", "reason": "X Article or quote repost of an Article"}
    if "how to tell if" in low or "flowchart" in low or "decision tree" in low:
        return {"format_id": "flowchart_check", "confidence": "high", "reason": "Matches 'How to tell if' / flowchart cues"}
    if ("making the most" in low) or ("ranked into tiers" in low) or ("tier" in low and ("grid" in low or "top 100" in low or "no. 1" in low or "2-5" in low or "2–5" in low)):
        return {"format_id": "tiered_ranking_grid", "confidence": "high", "reason": "Matches tiered ranking grid cues"}
    if ("2x2" in low or "2×2" in low or "quadrant" in low or "who actually has" in low or ("axis" in low and "chart" in low)):
        return {"format_id": "two_by_two_matrix", "confidence": "high", "reason": "Matches 2×2 chart / quadrant cues"}
    if "how i see every" in low or ("meme card" in low) or ("roast" in low and img_n >= 2):
        return {"format_id": "meme_roast_cards", "confidence": "high", "reason": "Matches 'How I see every' meme card cues"}
    if "content machine" in low or "teardown" in low or ("built a " in low and ("posts a day" in low or "posts/day" in low or "engine" in low)):
        return {"format_id": "content_machine_teardown", "confidence": "high", "reason": "Matches one-page content machine teardown cues"}
    if "bookshelf" in low or ("books" in low and ("essentials" in low or "reading list" in low or "spines" in low)):
        return {"format_id": "niche_bookshelf", "confidence": "high", "reason": "Matches niche bookshelf cues"}
    if ("on how to" in low and ("lesson" in low or "notes" in low or "interview" in low or img_n >= 1)) or "notes screenshot" in low:
        return {"format_id": "founder_notes_lessons", "confidence": "medium", "reason": "Matches founder notes / interview lessons cues"}
    if (has_video and ("tried" in low or "experiment" in low or "podcast" in low or "clip" in low)) or ("tried " in low and "clip" in low):
        return {"format_id": "bold_experiment_clip", "confidence": "medium", "reason": "Matches bold-experiment captioned clip cues"}
    if (re.search(r"\btop\s+\d+", low) and ("right now" in low or "copy these" in low or "formats" in low or "card" in low or img_n >= 4)) or ("top " in low and "copy these" in low):
        return {"format_id": "top_cards_carousel", "confidence": "medium", "reason": "Matches 'Top [things] right now' tall cards cues"}
    return {"format_id": None, "confidence": "low", "reason": "No clear viral format pattern matched"}

def tag_posts_by_format(posts, overrides=None):
    """1.2.57: Tag owner posts by viral format (auto-guess from text/media; owner overrides win)."""
    ov = {str(k): (v if (v in VIRAL_FORMAT_BY_ID or v is None) else None) for k, v in (overrides or {}).items()}
    out = []
    for p in (posts or []):
        pid = str(p.get("id") or "")
        guess = guess_post_format(p)
        auto_fid = guess["format_id"]
        if pid in ov:
            fid = ov[pid]
            src = "owner"
        else:
            fid = auto_fid
            src = "auto" if fid else "untagged"
        out.append({
            "id": pid,
            "text": str(p.get("text") or p.get("full_text") or "")[:180],
            "format_id": fid,
            "auto_format_id": auto_fid,
            "source": src,
            "views": int(p.get("views") or p.get("impressions") or 0),
            "likes": int(p.get("likes") or 0),
            "bookmarks": int(p.get("bookmarks") or 0),
            "url": str(p.get("url") or ""),
            "date": str(p.get("date") or p.get("created_at") or "")[:10],
        })
    return out

def format_experiment_stats(posts, overrides=None, min_posts=3):
    """1.2.57: Per-format results strictly from the owner's own posts (median views/likes/bookmarks, count, best example)."""
    tagged = tag_posts_by_format(posts, overrides=overrides)
    buckets = {}
    for row in tagged:
        fid = row["format_id"]
        if not fid or fid not in VIRAL_FORMAT_BY_ID:
            continue
        buckets.setdefault(fid, []).append(row)
    rows = []
    for fid, items in buckets.items():
        views = sorted(x["views"] for x in items)
        likes = sorted(x["likes"] for x in items)
        bms = sorted(x["bookmarks"] for x in items)
        best = max(items, key=lambda x: (x["views"], x["likes"], x["bookmarks"]))
        rows.append({
            "format_id": fid,
            "title": VIRAL_FORMAT_BY_ID[fid]["title"],
            "count": len(items),
            "median_views": int(round(statistics.median(views))),
            "median_likes": int(round(statistics.median(likes))),
            "median_bookmarks": int(round(statistics.median(bms))),
            "enough_data": len(items) >= int(min_posts),
            "best_post": {
                "id": best["id"],
                "text": best["text"],
                "views": best["views"],
                "likes": best["likes"],
                "bookmarks": best["bookmarks"],
                "url": best["url"],
            },
        })
    rows.sort(key=lambda r: (-r["median_views"], -r["count"], r["format_id"]))
    total_tagged = sum(r["count"] for r in rows)
    has_enough = any(r["enough_data"] for r in rows)
    if total_tagged == 0:
        note = "Not enough posts yet — no posts are tagged with a format yet. Tag at least 3 posts in a format to compare your own medians."
    elif not has_enough:
        note = f"Not enough posts yet — you have {total_tagged} tagged post(s), but no format has at least {min_posts} posts yet for a reliable median."
    else:
        ready = sum(1 for r in rows if r["enough_data"])
        note = f"Comparing {total_tagged} of your own tagged posts across {len(rows)} format(s) ({ready} with {min_posts}+ posts)."
    return {
        "formats": rows,
        "tagged_posts": tagged,
        "total_tagged": total_tagged,
        "min_posts": int(min_posts),
        "has_enough_data": has_enough,
        "status_note": note,
        "source_credit": VIRAL_FORMATS_SOURCE,
    }

DRAFT_TEMPLATE_NOTE = "This is still the template. Fill in the [brackets] with your own topic, numbers, and examples before posting."

def _draft_words(text):
    t = str(text or "")
    clean = re.sub(r"https?://t\.co/\S+", lambda m: " " * len(m.group(0)), t)
    return [(m.group(0).lower(), m.start(), m.end()) for m in re.finditer(r"[A-Za-z0-9]+", clean)]

def _draft_link(value):
    v = str(value or "").strip()
    m = re.search(r"https?://(?:www\.|mobile\.)?(?:x\.com|twitter\.com)/([A-Za-z0-9_]{1,15})/status/([0-9]+)", v, re.I)
    if m:
        h = "" if m.group(1).lower() == "i" else m.group(1)
        return h, ("https://x.com/" + m.group(1) + "/status/" + m.group(2))
    return "", ""

def _draft_attribution(value):
    v = str(value or "").strip()
    h, u = _draft_link(v)
    if u:
        return h, u
    m = re.fullmatch(r"@?([A-Za-z0-9_]{1,15})", v)
    if m:
        return m.group(1), ""
    m = re.fullmatch(r"https?://(?:www\.|mobile\.)?(?:x\.com|twitter\.com)/([A-Za-z0-9_]{1,15})/?", v, re.I)
    return (m.group(1), "") if m else ("", "")

def check_draft_originality(draft_text, reference_examples=None, external_posts=None, min_overlap=0.6):
    """1.2.57: Tiered warning for drafts matching another creator's actual post. Own templates get a gentle note.
    Warning only; never blocks drafting or posts anything."""
    draft = str(draft_text or "")
    dw = _draft_words(draft)
    dl = [w[0] for w in dw]
    dtoks = set(dl)
    norm = " ".join(dl)
    own_template = False
    template_like = False
    for f in VIRAL_FORMATS:
        tl = [w[0] for w in _draft_words(f["template"])]
        ttoks = set(tl)
        if norm and norm == " ".join(tl):
            own_template = True
            template_like = True
        elif len(dtoks) >= 4 and len(ttoks) >= 4:
            if len(dtoks & ttoks) / max(1, min(len(dtoks), len(ttoks))) >= 0.6:
                template_like = True
    note = DRAFT_TEMPLATE_NOTE if template_like else ""

    def no_warning(pct=0):
        return {"warning": False, "blocks": False, "severity": "template" if note else "none", "match_pct": pct,
                "matched_label": "", "matched_source": "", "message": note, "template_note": note,
                "source_handle": "", "source_url": "", "source_link_kind": "", "segments": []}

    if len(dtoks) < 4 or own_template:
        return no_warning()
    candidates = []
    for kind, items in (("reference", reference_examples or []), ("external", external_posts or [])):
        for ex in items:
            if isinstance(ex, str) and ex.strip() and kind == "reference":
                ex = {"text": ex}
            if not isinstance(ex, dict) or not (ex.get("text") or ex.get("source_text")):
                continue
            text = str(ex.get("text") or ex.get("source_text") or "")
            h = str(ex.get("source_handle") or ex.get("handle") or ex.get("sourceHandle") or "").strip().lstrip("@")
            if not re.fullmatch(r"[A-Za-z0-9_]{1,15}", h):
                h = ""
            _, u = _draft_link(ex.get("source_url") or ex.get("sourceUrl") or ex.get("url") or "")
            uh, _ = _draft_link(u)
            if ex.get("attribution"):
                ah, au = _draft_attribution(ex.get("attribution"))
                h = ah or h
                u = au or u
                uh = ah if au else uh
            if not h and uh:
                h = uh
            if kind == "reference":
                lh, lu = _draft_link(text)
                if lu:
                    h = h or lh
                    u = u or lu
                prefix = re.match(r"^\s*@([A-Za-z0-9_]{1,15})\s*:\s*", text)
                if prefix:
                    h = h or prefix.group(1)
                    text = text[prefix.end():]
            text = re.sub(r"https?://(?:www\.|mobile\.)?(?:x\.com|twitter\.com)/[A-Za-z0-9_]{1,15}/status/[0-9]+(?:\?\S*)?", " ", text, flags=re.I)
            source = ("@" + h + "'s post") if h else ("your pasted example" if kind == "reference" else "another account's post")
            candidates.append({"label": ("@" + h) if h else ("Source example" if kind == "reference" else "Another account's post"),
                               "source": source, "text": text, "handle": h, "url": u, "kind": kind})

    def phrase_marks(dwords, cwords, n):
        grams = set(tuple(cwords[i:i+n]) for i in range(len(cwords)-n+1))
        marks = [False] * len(dwords)
        for i in range(len(dwords)-n+1):
            if tuple(dwords[i:i+n]) in grams:
                for j in range(i, i+n):
                    marks[j] = True
        return marks

    best = None
    for c in candidates:
        cl = [w[0] for w in _draft_words(c["text"])]
        ct = set(cl)
        if len(ct) < 4:
            continue
        shared_n = len(dtoks & ct)
        dc = shared_n / len(dtoks)
        sc = shared_n / len(ct)
        marks = phrase_marks(dl, cl, 4)
        phrase = any(marks)
        if sc >= 0.8 or (dc >= 0.8 and sc >= 0.6):
            severity = "full"
        elif phrase or (shared_n >= 4 and dc >= min(0.5, float(min_overlap)) and sc >= min(0.5, float(min_overlap))):
            severity = "partial"
        else:
            severity = "none"
        overlap = (dc + sc) / 2
        rank = ({"none": 0, "partial": 1, "full": 2}[severity], overlap, 1 if c["handle"] else 0)
        if best is None or rank > best[0]:
            best = (rank, c, severity, overlap, marks, cl, ct)
    if best is None:
        return no_warning()
    _, c, severity, overlap, marks, cl, ct = best
    pct = int(math.floor(overlap * 100 + 0.5))
    if severity == "none":
        return no_warning(pct)
    if severity == "full" or not any(marks):
        marks = [w in ct for w in dl] if severity == "full" else phrase_marks(dl, cl, 2)
        if not any(marks):
            marks = [w in ct and len(w) >= 4 for w in dl]
    segments = []
    pos = 0
    i = 0
    while i < len(dw):
        if not marks[i]:
            i += 1
            continue
        j = i
        while j + 1 < len(dw) and marks[j+1]:
            j += 1
        start, end = dw[i][1], dw[j][2]
        if start > pos:
            segments.append({"text": draft[pos:start], "match": False})
        segments.append({"text": draft[start:end], "match": True})
        pos = end
        i = j + 1
    if pos < len(draft):
        segments.append({"text": draft[pos:], "match": False})
    h = c["handle"]
    if severity == "full":
        subject = ("@" + h + "'s post") if h else ("the example you pasted" if c["kind"] == "reference" else "another creator's post")
        message = "This is a copy of " + subject + ". Posting it as your own can make it ineligible for creator payouts, can hurt your payout eligibility, and the original creator can report it."
    else:
        subject = ("a post by @" + h) if h else ("the example you pasted" if c["kind"] == "reference" else "another creator's post")
        message = "Parts of this match " + subject + ". Rewrite those parts in your own words."
    url = c["url"] or (("https://x.com/" + h) if h else "")
    return {"warning": True, "blocks": False, "severity": severity, "match_pct": pct,
            "matched_label": c["label"], "matched_source": c["source"], "message": message, "template_note": "",
            "source_handle": h, "source_url": url, "source_link_kind": "post" if c["url"] else ("profile" if h else ""),
            "segments": segments}

def selftest():
    # Payout Pace Tier 1, Tier 2, rollover, suppression
    p1 = payout_pace_estimate([
        {"paidAt": "2026-09-01", "amountUsd": 999},  # excluded pre-OCR
        {"paidAt": "2026-10-09", "amountUsd": 220},
        {"paidAt": "2026-10-23", "amountUsd": 310},
        {"paidAt": "2026-11-06", "amountUsd": 280},
    ])
    assert p1["tier"] == "personal" and p1["confidence"] == "Personal · 3 cycles" and p1["show_dollars"]
    p2 = payout_pace_estimate([], verified_14d=100000)
    assert p2["tier"] == "ballpark" and p2["low"] == 52.0 and p2["high"] == 124.0
    p_sup = payout_pace_estimate([{"paidAt": "2026-11-06", "amountUsd": 300}] * 3, original_share=0.25)
    assert p_sup["tier"] == "suppressed" and not p_sup["show_dollars"]
    p_roll = payout_pace_estimate([{"paidAt": "2026-11-06", "amountUsd": 12}, {"paidAt": "2026-11-20", "amountUsd": 14}])
    assert p_roll["rollover"] is True and not p_roll["show_dollars"]

    # CSV join + header drift
    hd = detect_header_drift(["Date", "Impressions", "NewCol"], ["Date", "Impressions", "Unfollows"])
    assert not hd["ok"] and hd["missing"] == ["Unfollows"] and hd["added"] == ["NewCol"]
    j = analytics_csv_join(
        [{"Date": "2026-12-01", "Unfollows": "18", "Profile visits": "200", "New follows": "20", "Impressions": "10000"}],
        [{"Post id": "1", "Impressions": "6000"}, {"Post id": "2", "Impressions": "4000"}],
        [{"id": "1", "type": "post", "date": "2026-12-01", "text": "hello https://x.com"}, {"id": "2", "type": "reply", "date": "2026-12-01", "text": "hi"}],
    )
    assert j["unfollow_spikes"][0]["unfollows"] == 18 and j["follow_through_rate"] == 0.1 and j["impression_split"]["original"] == 6000

    # Fast-lane calc + hidden limit guard + resumable diff + likes priority
    fc = fast_lane_calculator(deletes=12000, follower_reads=50000)
    assert fc["follower_days"] == 1.0 and fc["follower_est_usd"] == 50.0
    assert rate_limit_decision(429, {"x-rate-limit-remaining": "5"})["action"] == "stop_action_24h"
    assert rate_limit_decision(403, {})["action"] == "stop_action_24h"
    assert diff_unscanned_ids(["1", "2", "3"], {"1": "2026-12-30", "2": "2026-01-01"}, "2026-12-31", recheck_older_days=180) == ["2", "3"]
    lp = order_likes_priority([{"id": "a", "created_at": "2025-01-01"}, {"id": "b", "author_suspended": True, "created_at": "2026-01-01"}])
    assert lp["ordered"][0]["id"] == "b" and lp["days_at_max"] == 1

    # Dec 31 rules + OAuth 1.0a + Bookmarks + Proof pack + Interests + Bot ratio + Reply patterns + Video export
    sc = check_fast_lane_scopes(["tweet.read", "media"], auth_mode="oauth1a")
    assert sc["has_media_scope"] and "2027-03-31" in sc["warnings"][0]
    assert validate_flop_counts_source("archive")
    assert dm_lane_precheck("2027-01-01", xchat_verified=False)["ready"] is False
    bm = group_bookmarks_by_topic([{"text": "Great #python tip"}, {"text": "https://youtu.be/abc"}])
    assert "#python" in bm and "Video / YouTube links" in bm
    pp = build_proof_pack({"url": "u1", "created_at_utc": "2026-12-01T10:00:00Z", "text": "orig"}, {"url": "u2", "created_at_utc": "2026-12-01T12:00:00Z", "text": "copy"}, 3)
    assert pp["yours_came_first"] and pp["repeat_offense_count"] == 3
    fl = flag_oauth_risks([{"name": "OldApp", "permissions": ["Read", "DM"], "authorized_at": "2024-01-01"}])
    assert fl[0]["has_dm"] and fl[0]["stale"]
    ih = export_interests_html_csv(["Tech", "CryptoSpam"], ["OldTag"], {"cryptospam"})
    assert "Select all off-topic" in ih["html"] and "CryptoSpam,active,True" in ih["csv"]
    assert observable_bot_ratio_signal({"created_at": "2026-12-01", "followers_count": 5000, "tweet_count": 2, "like_count": 1})["flagged"]
    rp = observable_reply_patterns([{"created_at": "2026-12-10", "text": "same reply text here"}] * 52)
    assert len(rp["burst_days"]) == 1 and len(rp["repeated_replies"]) == 1
    ve = video_editing_export({"title": "Ep 1", "length": "48:00", "biggest_drop_range": "23:32–47:05 (chapters 4–6)", "completion_pct": 38.0, "sponsor_reads": 2, "ad_load_pct": 6.5}, [{"completion_pct": 31.0}])
    assert "23:32–47:05" in ve["txt"] and "38.0% vs 31.0%" in ve["txt"]
    _arch_oauth = flag_oauth_risks([{"name": "OldAutoDM", "approvedAt": "2019-06-15T00:00:00.000Z", "permissions": ["read", "directmessages"]}])
    assert len(_arch_oauth) == 1 and _arch_oauth[0]["has_dm"] and _arch_oauth[0]["stale"], _arch_oauth
    # 1.2.54 selftests: sponsor protection, self re-posts, stolen-quote tracing, originality check
    assert is_sponsor_post("Sponsored review #ad for AcmeLens") and is_sponsor_post("Paid partnership with Sony")
    assert is_sponsor_post("Trying the new 50mm lens", sponsor_ledger=[{"brand": "50mm"}])
    assert not is_sponsor_post("Just shooting landscapes at sunset")
    sr = detect_self_reposts([
        {"id": "p1", "type": "post", "text": "Exact same viral camera test breakdown in Idaho", "likes": 12000, "created_at": "2026-12-01"},
        {"id": "p2", "type": "post", "text": "Exact same viral camera test breakdown in Idaho!", "likes": 450, "created_at": "2026-12-05"},
    ])
    assert sr["duplicate_count"] == 1 and sr["unique_posts"] == 1 and sr["groups"][0]["keep_id"] == "p1"
    ppq = build_proof_pack(
        {"url": "https://x.com/DemoCreator/status/1", "created_at_utc": "2026-12-15T18:00:00Z", "text": "orig"},
        {"id": "999", "url": "https://x.com/DemoCreatorRipoff/status/999", "created_at_utc": "2026-12-16T04:00:00Z", "text": "orig"},
        repeat_count=2,
        quote_posts=[{"handle": "ThirdAcct", "url": "https://x.com/ThirdAcct/status/555", "quoted_status_id": "999", "text": "Whoa!", "created_at_utc": "2026-12-16T06:00:00Z"}],
    )
    assert ppq["traced_quote_count"] == 1 and ppq["traced_quotes"][0]["traced_to_original_url"] == "https://x.com/DemoCreator/status/1"
    oc = originality_check(
        [{"id": "o1", "created_at_utc": "2026-12-21T20:10:00Z", "text": "I built a 3D-printed magnetic ND filter holder for pocket cinema cameras for $4 in PLA"}],
        [{"owner_post_id": "o1", "source_handle": "SmallMakerDemo", "source_url": "https://x.com/SmallMakerDemo/status/888", "source_created_at_utc": "2026-12-19T14:00:00Z", "source_text": "I built a 3D-printed magnetic ND filter holder for pocket cinema cameras for $4 in PLA"}],
    )
    assert oc["flagged"] == 1 and oc["risks"][0]["yours_came_first"] is False and oc["risks"][0]["source_handle"] == "SmallMakerDemo"

    # 1.2.55 selftests: paid-vs-organic Payout Pace, Ads Manager CSV, Subscriptions CSV, organic vs promoted, mid-run floor, money-at-risk, sponsor/subscriber lane protection
    p_paid = payout_pace_estimate([], verified_14d=35000000, paid_impressions_14d=28500000)
    assert p_paid["organic_verified_14d"] == 6500000 and p_paid["paid_impressions_excluded"] == 28500000 and "Paid ad impressions" in p_paid["paid_excluded_note"]
    p_org = payout_pace_estimate([], verified_14d=6500000)
    assert p_paid["low"] == p_org["low"] and p_paid["high"] == p_org["high"]
    ads = parse_ads_campaigns_csv("campaign_id,campaign_name,status,post_id,spend_usd,paid_impressions,organic_impressions,clicks,cpa_usd\nC1,Launch,ACTIVE,101,42000,1850000,45000,22200,28.38\nC2,Old,ENDED,102,14000,560000,19000,28000,14.5\n")
    assert ads["active_post_ids"] == ["101"] and ads["ended_post_ids"] == ["102"] and ads["active_spend_usd"] == 42000.0
    subs = parse_subscriptions_csv("month,active_subscribers,price_usd,gross_usd,net_payout_usd,churn_pct\n2026-11,17950,4.99,89570.5,86883.38,7.8\n2026-12,18200,4.99,90818.0,88093.46,3.2\n")
    assert subs["active_subscribers"] == 18200 and subs["latest_net_usd"] == 88093.46 and "2026-11" in subs["churn_spike_months"]
    ovp = organic_vs_promoted_summary([{"id": "101", "organic_metrics": {"impression_count": 45000}, "promoted_metrics": {"impression_count": 1850000}}], ads)
    assert ovp["organic_impressions"] == 45000 and ovp["promoted_impressions"] == 1850000 and ovp["cpm_usd"] > 0
    flr = check_midrun_payout_floor(520000, [{"id": "1", "daysAgo": 12, "verified_impressions": 45000}])
    assert flr["pause"] is True and flr["remaining_90d"] == 475000
    mar = money_at_risk_summary([{"id": "101", "text": "Promo", "subscriber_only": True, "legal_hold": True}], ads_campaigns=ads)
    assert mar["active_ads"] == 1 and mar["active_ad_spend_usd"] == 42000.0 and mar["subscriber_posts"] == 1 and mar["legal_hold_posts"] == 1 and mar["has_risk"]
    fs = filter_sponsors_and_subscribers([{"handle": "ApexBrand"}, {"handle": "Fan42"}, {"handle": "RandomAcct"}], sponsor_handles=["@ApexBrand"], subscriber_handles=["fan42"])
    assert fs["kept_count"] == 2 and len(fs["remaining"]) == 1

    # 1.2.57 selftests: 10 viral formats, auto-guess & owner-override tagging, per-format stats, draft originality warning
    assert len(VIRAL_FORMATS) == 10 and VIRAL_FORMATS_SOURCE["handle"] == "@LoganTGott"
    assert guess_post_format({"text": "New deep guide", "is_article": True})["format_id"] == "article_quotes"
    assert guess_post_format({"text": "How to tell if your camera rig is overkill — follow the yes/no flowchart"})["format_id"] == "flowchart_check"
    assert guess_post_format({"text": "The newsletter tools making the most revenue this quarter, ranked into tiers"})["format_id"] == "tiered_ranking_grid"
    assert guess_post_format({"text": "Top 10 editing tricks right now (copy these)", "image_count": 10})["format_id"] == "top_cards_carousel"
    assert guess_post_format({"text": "Who actually has taste in camera gear? 2×2 chart"})["format_id"] == "two_by_two_matrix"
    assert guess_post_format({"text": "How I see every lens brand in 2026", "image_count": 6})["format_id"] == "meme_roast_cards"
    assert guess_post_format({"text": "Famous founder on how to ship faster: 7 lessons from the interview", "image_count": 2})["format_id"] == "founder_notes_lessons"
    assert guess_post_format({"text": "This studio tried a 4-day edit sprint — watch the clip", "has_video": True})["format_id"] == "bold_experiment_clip"
    assert guess_post_format({"text": "How Acme built a content machine: 15 posts a day teardown"})["format_id"] == "content_machine_teardown"
    assert guess_post_format({"text": "The indie filmmaker bookshelf essentials"})["format_id"] == "niche_bookshelf"
    assert guess_post_format({"text": "Good morning everyone, coffee is great today"})["format_id"] is None
    _fp = [
        {"id": "f1", "text": "How to tell if your lens is sharp", "views": 10000, "likes": 300, "bookmarks": 90, "url": "https://x.com/DemoCreator/status/f1"},
        {"id": "f2", "text": "How to tell if your audio is clipping", "views": 22000, "likes": 620, "bookmarks": 210, "url": "https://x.com/DemoCreator/status/f2"},
        {"id": "f3", "text": "How to tell if your lighting is flat", "views": 16000, "likes": 450, "bookmarks": 140, "url": "https://x.com/DemoCreator/status/f3"},
        {"id": "f4", "text": "Random morning post", "views": 5000, "likes": 80, "bookmarks": 12, "url": "https://x.com/DemoCreator/status/f4"},
    ]
    st_small = format_experiment_stats(_fp[:2], min_posts=3)
    assert st_small["has_enough_data"] is False and "Not enough posts yet" in st_small["status_note"]
    st_ok = format_experiment_stats(_fp, overrides={"f4": "niche_bookshelf"}, min_posts=3)
    assert st_ok["has_enough_data"] is True and st_ok["total_tagged"] == 4
    fc_row = [r for r in st_ok["formats"] if r["format_id"] == "flowchart_check"][0]
    assert fc_row["count"] == 3 and fc_row["median_views"] == 16000 and fc_row["median_likes"] == 450 and fc_row["median_bookmarks"] == 140 and fc_row["best_post"]["id"] == "f2"
    bk_row = [r for r in st_ok["formats"] if r["format_id"] == "niche_bookshelf"][0]
    assert bk_row["count"] == 1 and bk_row["enough_data"] is False
    # Draft originality: own template, partial overlap, and full copy. Warnings never block.
    _src57 = "I repaired my grandfather's walnut cabinet using steam and hide glue over one rainy weekend. The old hinges needed cleaning, and I replaced two broken wooden pegs before adding a final coat of wax."
    _ext57 = [{"source_handle": "SmallMakerDemo", "source_url": "https://x.com/SmallMakerDemo/status/888", "source_text": _src57}]
    for _f57 in VIRAL_FORMATS:
        _r57 = check_draft_originality(_f57["template"], external_posts=_ext57)
        assert _r57["severity"] == "template" and _r57["warning"] is False and _r57["blocks"] is False
        assert _r57["message"] == DRAFT_TEMPLATE_NOTE and _r57["source_handle"] == ""
    _partial57 = "Today I cleaned my own workbench and found a box of old tools. Then I repaired my grandfather's walnut cabinet using steam and hide glue, which was a new experience for me."
    _pr57 = check_draft_originality(_partial57, external_posts=_ext57)
    assert _pr57["severity"] == "partial" and _pr57["warning"] and not _pr57["blocks"]
    assert _pr57["message"] == "Parts of this match a post by @SmallMakerDemo. Rewrite those parts in your own words."
    assert _pr57["template_note"] == ""
    assert "".join(x["text"] for x in _pr57["segments"]) == _partial57
    assert any("repaired my grandfather's walnut cabinet" in x["text"] for x in _pr57["segments"] if x["match"])
    _near57 = _src57.replace("rainy weekend", "rainy Sunday")
    for _r57 in (
        check_draft_originality(_src57, external_posts=_ext57),
        check_draft_originality(_near57, external_posts=_ext57),
        check_draft_originality(_src57, reference_examples=[_src57 + " https://x.com/SmallMakerDemo/status/888"]),
        check_draft_originality(_src57 + " [topic]", external_posts=_ext57),
    ):
        assert _r57["severity"] == "full" and _r57["warning"] and not _r57["blocks"], _r57
        assert _r57["message"] == "This is a copy of @SmallMakerDemo's post. Posting it as your own can make it ineligible for creator payouts, can hurt your payout eligibility, and the original creator can report it."
        assert _r57["source_url"] == "https://x.com/SmallMakerDemo/status/888" and _r57["template_note"] == ""
    _anon57 = check_draft_originality(_src57, reference_examples=[_src57])
    assert _anon57["severity"] == "full" and "the example you pasted" in _anon57["message"] and _anon57["source_url"] == ""
    _bad57 = check_draft_originality(_src57, external_posts=[{"handle": "SmallMakerDemo", "url": "javascript:alert(1)", "text": _src57}])
    assert _bad57["source_url"] == "https://x.com/SmallMakerDemo" and _bad57["source_link_kind"] == "profile"
    for _d57 in ("[topic]", "Three winter camera tips I learned shooting in [your location]",
                 "After six winters shooting rural Idaho roads, here are three camera batteries that still work below zero."):
        _r57 = check_draft_originality(_d57, external_posts=_ext57)
        assert _r57["severity"] == "none" and not _r57["warning"] and not _r57["blocks"] and _r57["message"] == ""

    return {"ok": True, "version": __version__}

if __name__ == "__main__":
    print(json.dumps(selftest()))
