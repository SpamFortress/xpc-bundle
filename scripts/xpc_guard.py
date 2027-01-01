#!/usr/bin/env python3
"""X Post Cleaner 1.2.51 guard tools (scripts/xpc_guard.py), run as: python3 xpc_core.py guard <command> ...

- payout: progress toward X's Original Content Rewards thresholds plus old posts that match X's published reasons content
  doesn't earn. Always "likely causes", never a verdict.
- reach: before/after a cleanup on the owner's own numbers. Their own result, never a promise.
- copycat-queries / copycat-clones / copycat-thieves: lookalike (clone) accounts and accounts posting the owner's writing as
  their own. Review only; links to X's own report forms; never acts.
- shield-preview / shield-plan: reply-spam shield (hide, mute or block) with its own preview and Approve; no automatic actions.
- likes-bookmark-preview / likes-bookmark-plan / likes-unlike-filter: optional bookmark-before-unlike step (off by default,
  its own Approve; a post whose bookmark didn't verify is never unliked).
- page-edit: the LOADED_GUARD Page data for one account.

Local only: nothing here calls X. Reads come from files the bot saved from read-only X lookups. Never prints a secret."""
import os, re, sys, json, math, hashlib, unicodedata, difflib, html
from urllib.parse import urljoin
from datetime import datetime, timedelta, timezone, date

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import xpc_core as X  # noqa: E402

GUARD_VERSION = "1.2.52"
ORC_URL = "https://help.x.com/en/using-x/original-content-rewards"
MON_STD_URL = "https://help.x.com/en/rules-and-policies/content-monetization-standards"
PP_URL = "https://help.x.com/en/rules-and-policies/paid-partnerships-policy"
CN_URL = "https://help.x.com/en/using-x/community-notes"
SENS_URL = "https://help.x.com/en/rules-and-policies/media-policy"
IMPERSONATION_FORM = "https://help.x.com/en/forms/authenticity/impersonation"
IMPERSONATION_HELP = "https://help.x.com/en/safety-and-security/report-x-impersonation"
COPYRIGHT_FORM = "https://help.x.com/en/forms/ipi/dmca/copyright-owner"
ORC_NEEDS = (("verified_followers", 500, "Verified followers"),
             ("verified_imp_90d", 500000, "Home Timeline impressions from verified users, last 90 days (replies excluded)"))
ORC_PLANS_OK = ("premium", "premium_plus", "business", "plus", "super", "ultra")
ORC_PLAN_LABEL = {"premium": "Premium", "premium_plus": "Premium+", "business": "Premium Business", "plus": "Plus", "super": "Super",
                  "ultra": "Ultra", "basic": "Basic", "none": "No plan", "unknown": "Not checked yet"}
LIKELY = "Likely cause, not a verdict"
PAYOUT_NOTE = ("X decides who qualifies, in Creator Studio > Original Content Rewards. These are posts that match X's published "
               "reasons content doesn't earn. Each is a likely cause, never a verdict, and deleting posts isn't shown to change it.")
REACH_NOTE = ("Your own result from your own numbers. Not a promise: other accounts get different results, and what you post, "
              "the news and X's own changes move reach too.")
COPYCAT_NOTE = ("Review only. Nothing is reported, blocked or muted for you. If one is really copying you, report it with X's "
                "own form.")


def _h(s):
    return str(s or "").strip().lstrip("@")


def _hl(s):
    return _h(s).lower()


def _rj(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _rows(path):
    """A JSON list, an X API page ({data, includes}) or JSONL; returns (rows, users_by_id)."""
    if not path or not os.path.exists(path):
        return [], {}
    raw = open(path, encoding="utf-8").read()
    try:
        d = json.loads(raw)
    except ValueError:
        d = [json.loads(l) for l in raw.splitlines() if l.strip()]
    users = {}
    pages = d if isinstance(d, list) and d and isinstance(d[0], dict) and "data" in d[0] else [d]
    rows = []
    for pg in pages:
        if isinstance(pg, dict) and ("data" in pg or "includes" in pg):
            for u in ((pg.get("includes") or {}).get("users") or []):
                if isinstance(u, dict) and u.get("id"):
                    users[str(u["id"])] = u
            rows += [r for r in (pg.get("data") or []) if isinstance(r, dict)]
        elif isinstance(pg, list):
            rows += [r for r in pg if isinstance(r, dict)]
        elif isinstance(pg, dict):
            rows.append(pg)
    return [_norm_post(r) for r in rows], users


def _norm_post(r):
    """X sends a few fields under two names (note_tweet/note_post, referenced_tweets/referenced_posts): one shape here."""
    r = dict(r)
    full = _post_text(r)
    if full and full != r.get("text"):
        r["text"] = full
    if not r.get("referenced_tweets") and isinstance(r.get("referenced_posts"), list):
        r["referenced_tweets"] = r["referenced_posts"]
    return r


def _post_text(p):
    """Full text of a post. Long posts (over 280 characters) come back from X with `text` cut short and the whole text in
    note_tweet.text (some connectors call it note_post); full_text is the older name. Use the longest non-empty one."""
    if not isinstance(p, dict):
        return str(p or "")
    base = p.get("text")
    best = base if isinstance(base, str) else ("" if base is None else str(base))
    for key in ("note_tweet", "note_post"):
        nt = p.get(key)
        t = nt.get("text") if isinstance(nt, dict) else nt
        if isinstance(t, str) and t.strip() and len(t) > len(best):
            best = t
    ft = p.get("full_text")
    if isinstance(ft, str) and ft.strip() and len(ft) > len(best):
        best = ft
    return best


def _wj(path, obj):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def _now(now=None):
    return now or datetime.now(timezone.utc)


def _post_ms(p):
    ms = X.snowflake_ms(p.get("id"))
    if ms is None and p.get("created_at"):
        ms = X._iso_ms(p.get("created_at"))
    return ms


def _snip(t, n=140):
    t = X.mask_ssn(re.sub(r"\s+", " ", html.unescape(str(t or ""))).strip())
    return t if len(t) <= n else t[: n - 1].rstrip() + "…"


# ------------------------------------------------------------------ 1. payout readiness (Original Content Rewards)
PROMO_RE = re.compile(r"(?i)\b(use (my )?code|promo code|discount code|coupon code|affiliate|sponsored by|in partnership with|"
                      r"gifted by|#?ambassador|link in (my )?bio to (buy|shop)|shop (my|the) link|% off with|commission)\b|"
                      r"amzn\.to/|[?&](tag|ref|aff|affiliate|utm_source=affiliate)=")
DISCLOSE_RE = re.compile(r"(?i)(#ad\b|#ads\b|#sponsored\b|#paidpartnership\b|#partner\b|paid partnership|\bsponsored\b|\bad:|"
                         r"\(ad\)|#gifted\b|#affiliate\b|affiliate link)")
BAIT_RE = re.compile(r"(?i)\b(like (this|if)|rt if|retweet if|repost (this|if)|like (and|&|\+) (rt|retweet|repost)|"
                     r"(rt|retweet|repost) (and|&|\+) like|follow (me|for follow|back)|f4f|follow4follow|followback|"
                     r"bookmark (this|it)|smash (that|the) like|drop a (like|comment|follow|❤️|🔥)|comment below|tag (a friend|\d+)|"
                     r"reply with|turn on (post )?notifications)\b")
MONEY_TALK_RE = re.compile(r"(?i)\b(creator (payout|revenue)|revenue shar\w*|ad revenue|get(ting)? monetized|monetization tips?|"
                           r"impressions? (farm\w*|goal)|how (to|i) (get|got) paid on (x|twitter)|payout (screenshot|proof))\b")
ADULT_RE = re.compile(r"(?i)(\bnsfw\b|\bonlyfans\b|\bporn\w*|\bnudes?\b|\bxxx\b|18\+ only|\bfansly\b)")
XPLAT_RE = re.compile(r"(?i)(tiktok\.com/|instagram\.com/(reel|p)/|youtube\.com/shorts/|youtu\.be/|facebook\.com/reel)")


SUB_TYPE = {"basic": "basic", "premium": "premium", "premiumplus": "premium_plus", "premium_plus": "premium_plus", "business": "business",
            "premiumbusiness": "business", "none": "none", "plus": "plus", "super": "super", "ultra": "ultra"}


def me_inputs(me):
    """Plan and verified followers from the owner's own X connection (get_users_me with user.fields subscription_type,
    verified_followers_count). Public lookups can't read these. Returns {} when the read didn't include them."""
    d = me.get("data", me) if isinstance(me, dict) else {}
    out = {}
    st = str(d.get("subscription_type") or "").strip().lower().replace(" ", "").replace("+", "plus")
    if st in SUB_TYPE:
        out["plan"] = SUB_TYPE[st]
    try:
        v = int(str(d.get("verified_followers_count")).replace(",", ""))
        if 0 <= v <= 10 ** 10:
            out["verified_followers"] = v
    except (TypeError, ValueError):
        pass
    pm = d.get("public_metrics") if isinstance(d.get("public_metrics"), dict) else {}
    for dst, raw in (("active_followers", d.get("active_follower_count")),
                     ("followers", pm.get("followers_count", d.get("followers_count")))):
        try:
            v = int(str(raw).replace(",", ""))
            if 0 <= v <= 10 ** 10:
                out[dst] = v
        except (TypeError, ValueError):
            pass
    return out


def _payout_inputs(sd, plan=None, vf=None, vimp=None, now=None, me=None, typed=True):
    """Saved readiness inputs per account (<state>/guard/payout_inputs.json): plan and what Creator Studio showed, with as_of."""
    p = os.path.join(sd, "guard", "payout_inputs.json")
    cur = _rj(p, {})
    cur = cur if isinstance(cur, dict) else {}
    changed = False
    srcs = cur.get("src") if isinstance(cur.get("src"), dict) else {}
    if me:
        for k, v in me_inputs(me).items():
            cur[k], srcs[k], changed = v, "x", True
    if plan is not None:
        plan = str(plan).strip().lower().replace("+", "_plus").replace(" ", "_")
        if plan not in ORC_PLAN_LABEL:
            raise ValueError("plan must be one of " + ", ".join(sorted(ORC_PLAN_LABEL)))
        cur["plan"], changed = plan, True
        srcs["plan"] = "typed"
    for k, v in (("verified_followers", vf), ("verified_imp_90d", vimp)):
        if v is not None:
            v = int(v)
            if v < 0 or v > 10 ** 12:
                raise ValueError(k + " out of range")
            cur[k], changed = v, True
            srcs[k] = "typed"
    if changed:
        cur["src"] = srcs
        cur["as_of"] = _now(now).astimezone(X.TZ).date().isoformat()
        _wj(p, cur)
    return cur


def _upper_bound_imp(sd, now):
    """Total views on the owner's non-reply posts in the last 90 days from X's own analytics (an upper bound of the verified-only
    number, which X's export doesn't split). None when there are no per-post views."""
    st = X._an_load(os.path.join(sd, "analytics"))
    arch = {}
    pp = os.path.join(sd, "posts.jsonl")
    if os.path.exists(pp):
        for p in X._read_posts(pp):
            arch[str(p.get("id"))] = p.get("type")
    cut = int((_now(now) - timedelta(days=90)).timestamp() * 1000)
    tot, n = 0, 0
    for pid, p in st["posts"].items():
        if p.get("imp") is None:
            continue
        ms = X.snowflake_ms(pid)
        if ms is None or ms < cut or arch.get(pid) in ("reply", "repost"):
            continue
        tot += int(p.get("imp") or 0)
        n += 1
    aud = st.get("audience") or {}
    return (tot if n else None), n, aud


def payout_causes(posts, notes=None, handle="", live=None):
    """Old posts matching X's published reasons content doesn't earn. notes: ids the bot saw with a Community Note (read-only
    check) or None when not checked. Returns (rows, counts)."""
    rows = []
    noted = {str(i) for i in (notes or [])}
    live = live or {}
    for p in posts:
        typ = p.get("type")
        if typ == "repost":
            continue
        t = str(p.get("text") or "")
        ul = " ".join(str(u) for u in (p.get("urls") or []))
        kinds = []
        if str(p.get("id")) in noted:
            kinds.append(("community_note", "A Community Note was shown on it. X's rules: content with a helpful Community Note doesn't earn.", ORC_URL))
        lv = live.get(str(p.get("id"))) or {}
        if PROMO_RE.search(t + " " + ul) and not DISCLOSE_RE.search(t) and not lv.get("paid_partnership"):
            kinds.append(("paid_partnership", "Looks like a promotion (code, affiliate link or sponsor) without a Paid partnership disclosure.", PP_URL))
        if p.get("sensitive") or lv.get("possibly_sensitive") or ADULT_RE.search(t + " " + ul):
            kinds.append(("sensitive", "Marked sensitive or reads as adult content. X's rules: sexually explicit or potentially harmful content doesn't earn.", ORC_URL))
        if _has_slur(t):
            kinds.append(("standards", "Uses a slur. X's monetization standards exclude abusive content.", MON_STD_URL))
        if BAIT_RE.search(t):
            kinds.append(("engagement_bait", "Asks people to like, repost, follow, reply or bookmark. X's rules name repeatedly asking for engagement.", ORC_URL))
        if MONEY_TALK_RE.search(t):
            kinds.append(("monetization_talk", "About payouts or monetization. X excludes content focused only on monetization coaching or payouts.", ORC_URL))
        if typ in ("post", "quote") and XPLAT_RE.search(ul + " " + t) and len(_toks(t)) < 6:
            kinds.append(("copied", "Mostly a link to a video from another site with little of your own words. X excludes reposts of other platforms' content.", ORC_URL))
        if typ in ("post", "quote") and re.match(r"(?i)^\s*(rt|via)\s+@\w+", t):
            kinds.append(("copied", "Starts like a copied post (RT @ or via @). X excludes copied content with no original contribution.", ORC_URL))
        for k, why, src in kinds:
            ms = _post_ms(p)
            rows.append({"id": str(p.get("id")), "d": datetime.fromtimestamp(ms / 1000, X.TZ).date().isoformat() if ms else "",
                         "k": k, "type": typ, "why": why, "src": src, "text": _snip(t, 120)})
    rows.sort(key=lambda r: (r["d"] or "9999", r["id"]))
    counts = {}
    for r in rows:
        counts[r["k"]] = counts.get(r["k"], 0) + 1
    return rows, counts


_SLURS = None


def _has_slur(t):
    global _SLURS
    if _SLURS is None:
        try:
            _SLURS = list(json.load(open(os.path.join(X.DATA_DIR, "wordlists.json"), encoding="utf-8")).get("slurs") or [])
        except (OSError, ValueError):
            _SLURS = []
    return bool(_SLURS) and bool(X.find_words(t, _SLURS))


PAYOUT_KIND_LABEL = {"community_note": "Community Note shown", "paid_partnership": "Promotion without disclosure",
                     "sensitive": "Sensitive or adult", "standards": "Abusive words", "engagement_bait": "Asks for engagement",
                     "monetization_talk": "About payouts", "copied": "Copied or reposted content"}


def payout(sd, plan=None, vf=None, vimp=None, notes_path=None, now=None, handle="", me=None, live=None):
    now = _now(now)
    inp = _payout_inputs(sd, plan, vf, vimp, now, me)
    srcs = inp.get("src") or {}
    ub, ub_n, aud = _upper_bound_imp(sd, now)
    have = {"verified_followers": inp.get("verified_followers"), "verified_imp_90d": inp.get("verified_imp_90d")}
    for k in have:
        if have[k] is None and isinstance(aud.get(k), (int, float)) and not isinstance(aud.get(k), bool):
            have[k] = int(aud[k])
    pl = inp.get("plan") or "unknown"
    rows = []
    if pl in ORC_PLANS_OK:
        rows.append(["Premium, Premium+ or Premium Business", ORC_PLAN_LABEL[pl], 1, 1.0])
    elif pl in ("basic", "none"):
        rows.append(["Premium, Premium+ or Premium Business", ORC_PLAN_LABEL[pl] + " (Basic doesn't qualify)" if pl == "basic" else "No paid plan", 0, 0.0])
    else:
        rows.append(["Premium, Premium+ or Premium Business", "Not read yet. The bot reads your plan from your X connection; you can also type it in.", None, None])
    for k, need, label in ORC_NEEDS:
        h = have.get(k)
        if isinstance(h, int):
            how = {"x": " (from your X account)", "typed": " (you typed this)"}.get(srcs.get(k), "")
            rows.append([label, f"{h:,} of {need:,}" + how, 1 if h >= need else 0, round(min(1.0, h / need), 4)])
        elif k == "verified_imp_90d":
            extra = (f" Your posts (not replies) had {ub:,} views in the last 90 days in X's analytics; only part of that is from "
                     f"verified users, so it's an upper bound, not X's number.") if ub is not None else ""
            rows.append([label, "The bot can't read this number: X shows it only in Creator Studio > Original Content Rewards. "
                                "You can type it in (optional) to fill this bar: say \"my verified impressions are\" and the number." + extra, None, None])
        else:
            rows.append([label, "Not read yet. The bot reads it from your X connection; you can also type it in.", None, None])
    posts = X._read_posts(os.path.join(sd, "posts.jsonl")) if os.path.exists(os.path.join(sd, "posts.jsonl")) else []
    notes = None
    if notes_path:
        nd = _rj(notes_path, None)
        if isinstance(nd, dict):
            notes = [str(i) for i in nd.get("noted") or []]
            notes_checked = int(nd.get("checked") or 0)
        elif isinstance(nd, list):
            notes, notes_checked = [str(i) for i in nd], len(nd)
    causes, counts = payout_causes(posts, notes, handle, live)
    met = sum(1 for r in rows if r[2] == 1)
    known = sum(1 for r in rows if r[2] is not None)
    checks = [["Community Notes", (f"Checked {notes_checked:,} of your top posts read-only." if notes is not None else
                                   "Not checked yet: the archive doesn't list notes. Say \"check my posts for Community Notes\" (read-only).")],
              ["Not checkable here", "18+, a supported country, good standing, account type, misleading content and automation. X checks those itself."]]
    out = {"ok": True, "v": GUARD_VERSION, "as_of": inp.get("as_of") or "", "plan": ORC_PLAN_LABEL.get(pl, pl),
           "rows": rows, "met": met, "known": known, "of": len(rows),
           "line": (f"{met} of {len(rows)} requirements met" + ("" if known == len(rows) else f" ({len(rows) - known} not shown yet)")),
           "causes": causes, "counts": counts, "labels": PAYOUT_KIND_LABEL, "checks": checks, "posts_checked": len([p for p in posts if p.get("type") != "repost"]),
           "note": PAYOUT_NOTE, "likely": LIKELY, "url": ORC_URL, "std": MON_STD_URL}
    return out


# ------------------------------------------------------------------ 2. before/after reach (the owner's own result)
def _median(v):
    v = sorted(x for x in v if x is not None)
    if not v:
        return None
    m = len(v) // 2
    return v[m] if len(v) % 2 else (v[m - 1] + v[m]) / 2


def _chg(a, b):
    if a in (None, 0) or b is None:
        return None
    return round((b - a) / a * 100, 1)


def reach(sd, window=28, now=None, run_log=None):
    """Before vs after the newest cleanup (10+ deletes) on the owner's own X analytics numbers."""
    now = _now(now)
    today = now.astimezone(X.TZ).date()
    st = X._an_load(os.path.join(sd, "analytics"))
    if run_log is None:
        rl = os.path.join(sd, "run_log.jsonl")
        run_log = []
        if os.path.exists(rl):
            for l in open(rl, encoding="utf-8"):
                try:
                    run_log.append(json.loads(l))
                except ValueError:
                    pass
    runs = X.an_cleanup_runs(run_log)
    base = {"ok": True, "v": GUARD_VERSION, "note": REACH_NOTE, "window": window, "ready": False, "rows": [], "also": [], "runs": len(runs)}
    if not runs:
        base["wait"] = "After a cleanup of 10 or more posts, this compares your numbers before and after it."
        return base
    run = runs[-1]
    s, e = run["start"], run["end"]
    a0, a1 = s - timedelta(days=window), s - timedelta(days=1)
    b0, b1 = e + timedelta(days=2), e + timedelta(days=1 + window)
    base["run"] = {"start": s.isoformat(), "end": e.isoformat(), "n": run["n"]}
    base["before"], base["after"] = [a0.isoformat(), a1.isoformat()], [b0.isoformat(), min(b1, today).isoformat()]
    items = X._an_items(st, {}, now)
    A = [x for x in items if a0 <= x["d"] <= a1 and x["age"] >= 2]
    B = [x for x in items if b0 <= x["d"] <= b1 and x["age"] >= 2]
    dA = [v.get("imp") for d, v in st["daily"].items() if a0.isoformat() <= d <= a1.isoformat()]
    dB = [v.get("imp") for d, v in st["daily"].items() if b0.isoformat() <= d <= min(b1, today).isoformat()]
    days_after = max(0, (min(b1, today) - b0).days + 1)
    def er(rows):
        num = sum(x["eng"] for x in rows if x["imp"] and x.get("eng") is not None)
        den = sum(x["imp"] for x in rows if x["imp"] and x.get("eng") is not None)
        return round(num / den * 100, 2) if den else None
    def fmt(v, pct=False):
        return "—" if v is None else (f"{v:.2f}%" if pct else f"{int(round(v)):,}")
    rows = []
    for name, va, vb, n_a, n_b, pct in (("Views per post (typical)", _median([x["imp"] for x in A]), _median([x["imp"] for x in B]), len(A), len(B), False),
                                        ("Engagement rate", er(A), er(B), len(A), len(B), True),
                                        ("Views per day (typical)", _median(dA), _median(dB), len([x for x in dA if x is not None]), len([x for x in dB if x is not None]), False)):
        c = _chg(va, vb)
        small = min(n_a, n_b) < (5 if "day" not in name else 7)
        word = "Too few to tell" if small or c is None else "About the same" if abs(c) < 15 else ("Up" if c > 0 else "Down")
        rows.append([name, fmt(va, pct), fmt(vb, pct), ("—" if c is None else f"{c:+.0f}%"), word, n_a, n_b])
    base["rows"] = rows
    base["posts"] = [len(A), len(B)]
    base["also"] = [[d, w] for d, w in X.AN_X_UPDATES if a0.isoformat() <= d <= b1.isoformat()]
    base["ready"] = days_after >= 7 and len(B) >= 3
    if not base["ready"]:
        base["wait"] = f"Check back after {(b0 + timedelta(days=7)).isoformat()}: the after side needs 7 days and 3 posts with views."
    return base


# ------------------------------------------------------------------ 3. copycat finder
_CONFUSE = {"а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x", "і": "i", "ј": "j", "ԁ": "d", "ѕ": "s", "ɡ": "g",
            "ⅼ": "l", "ı": "i", "ο": "o", "α": "a", "ν": "v", "κ": "k", "τ": "t", "ρ": "p", "ɩ": "i", "ʟ": "l", "ᴏ": "o", "ꮪ": "s",
            "Α": "a", "Β": "b", "Ε": "e", "Η": "h", "Ι": "i", "Κ": "k", "Μ": "m", "Ν": "n", "Ο": "o", "Ρ": "p", "Τ": "t", "Χ": "x",
            "А": "a", "В": "b", "Е": "e", "К": "k", "М": "m", "Н": "h", "О": "o", "Р": "p", "С": "c", "Т": "t", "Х": "x"}
_LEET = {"0": "o", "1": "l", "i": "l", "|": "l", "!": "l", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "$": "s", "@": "a"}
_AFFIX = ("real", "the", "official", "its", "iam", "im", "backup", "bkup", "alt", "2", "fan", "fans", "news", "support", "help", "team", "x")


def fold(s):
    s = unicodedata.normalize("NFKC", str(s or ""))
    return "".join(_CONFUSE.get(ch, ch) for ch in s).lower()


def skeleton(handle):
    """Handle skeleton: lowercase, lookalike letters and digits folded (0->o, 1/i/I->l, rn->m, vv->w), _ and . dropped."""
    s = fold(_h(handle))
    s = s.replace("rn", "m").replace("vv", "w").replace("cl", "d")
    s = "".join(_LEET.get(ch, ch) for ch in s)
    return re.sub(r"[_.\-]", "", s)


def dl_distance(a, b):
    """Damerau-Levenshtein (optimal string alignment)."""
    a, b = str(a), str(b)
    d = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(len(a) + 1):
        d[i][0] = i
    for j in range(len(b) + 1):
        d[0][j] = j
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            c = 0 if a[i - 1] == b[j - 1] else 1
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c)
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                d[i][j] = min(d[i][j], d[i - 2][j - 2] + 1)
    return d[-1][-1]


def _strip_affix(sk, owner_sk):
    """True when the candidate is the owner's skeleton plus a common add-on (real, official, _2, trailing digits...)."""
    if owner_sk and owner_sk in sk and sk != owner_sk:
        rest = sk.replace(owner_sk, "", 1)
        rest = re.sub(r"\d+", "", rest)
        return rest == "" or rest in _AFFIX
    return False


def _name_norm(s):
    s = fold(s)
    s = re.sub(r"[^\w\s]", " ", s, flags=re.UNICODE)
    return re.sub(r"\s+", " ", s).strip()


def _ratio(a, b):
    if not a or not b:
        return 0.0
    return difflib.SequenceMatcher(None, a, b, autojunk=False).ratio()


def name_sim(a, b):
    a, b = _name_norm(a), _name_norm(b)
    if not a or not b:
        return 0.0
    if sorted(a.split()) == sorted(b.split()):
        return 1.0
    return round(_ratio(a, b), 3)


def bio_sim(a, b):
    ta, tb = set(_toks(a)), set(_toks(b))
    if len(ta) < 3 or len(tb) < 3:
        return 0.0
    j = len(ta & tb) / len(ta | tb)
    return round(max(j, _ratio(" ".join(_toks(a)), " ".join(_toks(b)))), 3)


def avatar_hash(path):
    """64-bit difference hash (hex) of an image file the bot saved from a profile (read-only). Needs Pillow."""
    from PIL import Image
    im = Image.open(path).convert("L").resize((9, 8))
    px = list(im.getdata())
    bits = 0
    for r in range(8):
        for c in range(8):
            bits = (bits << 1) | (1 if px[r * 9 + c] > px[r * 9 + c + 1] else 0)
    return f"{bits:016x}"


def avatar_sim(a, b):
    """1.0 for the same image file; else 1 - hamming/64 on avatar_hash; None when unknown. The default profile image never counts."""
    ua, ub = str(a.get("profile_image_url") or ""), str(b.get("profile_image_url") or "")
    if "default_profile" in ua or "default_profile" in ub:
        return None
    if ua and ua == ub:
        return 1.0
    ha, hb = a.get("avatar_hash"), b.get("avatar_hash")
    if not ha or not hb:
        return None
    try:
        return round(1 - bin(int(ha, 16) ^ int(hb, 16)).count("1") / 64, 3)
    except ValueError:
        return None


PARODY_RE = re.compile(r"(?i)\b(parody|fan ?account|fan ?page|commentary|not affiliated|satire)\b")


def clone_score(owner, cand, own_handles=()):
    """Points and reasons for one lookalike account. Never a verdict."""
    oh, ch = _h(owner.get("username") or owner.get("handle")), _h(cand.get("username") or cand.get("handle"))
    if not ch or _hl(ch) == _hl(oh) or str(cand.get("id") or "") == str(owner.get("id") or "-") or _hl(ch) in {_hl(x) for x in own_handles}:
        return None
    osk, csk = skeleton(oh), skeleton(ch)
    ed = dl_distance(oh.lower(), ch.lower())
    skd = dl_distance(osk, csk)
    hpts, why = 0, []
    if csk == osk:
        hpts, w = 3, "handle looks the same (" + ("lookalike letters" if ed else "same letters") + ")"
        why.append(w)
    elif _strip_affix(csk, osk):
        hpts = 3
        why.append("your handle plus an add-on")
    elif len(osk) >= 5 and skd <= (1 if len(osk) < 9 else 2):
        hpts = 3
        why.append(f"handle {skd} letter{'s' if skd != 1 else ''} off")
    elif len(osk) >= 5 and 1 - skd / max(len(osk), len(csk)) >= 0.75:
        hpts = 2
        why.append("similar handle")
    ns = name_sim(owner.get("name"), cand.get("name"))
    bs = bio_sim(owner.get("description") or owner.get("bio"), cand.get("description") or cand.get("bio"))
    av = avatar_sim(owner, cand)
    pts = hpts
    if ns >= 0.9:
        pts += 2; why.append("same display name" if ns == 1.0 else "near-same display name")
    elif ns >= 0.75:
        pts += 1; why.append("similar display name")
    if bs >= 0.6:
        pts += 2; why.append("copied bio")
    elif bs >= 0.4:
        pts += 1; why.append("similar bio")
    if av is not None and av >= 0.9:
        pts += 3; why.append("same profile photo")
    elif av is not None and av >= 0.82:
        pts += 1; why.append("similar profile photo")
    ov = cand.get("posts_overlap")
    if isinstance(ov, (int, float)) and ov >= 0.3:
        pts += 2; why.append(f"{int(ov * 100)}% of its recent posts match yours")
    # A same-name account with a similar handle is usually a namesake: it needs a copied photo or bio, or a lookalike handle
    # that reads exactly like the owner's, to be flagged at all.
    same_skel = csk == osk
    strong_id = (av is not None and av >= 0.9) or bs >= 0.6 or (same_skel and ns >= 0.9)
    if hpts >= 2 and pts >= 6 and strong_id:
        lvl = "Strong"
    elif (hpts >= 2 and pts >= 4 and (bs >= 0.4 or (av is not None and av >= 0.82) or (same_skel and ns >= 0.9))) or (ns >= 0.9 and av is not None and av >= 0.9):
        lvl = "Possible"
    else:
        return None
    parody = bool(PARODY_RE.search(str(cand.get("description") or "") + " " + str(cand.get("name") or "")))
    if parody:
        lvl = "Possible"
        why.append("says it's a parody, fan or commentary account (X allows clearly labeled ones)")
    return {"id": str(cand.get("id") or ""), "h": ch, "name": _snip(cand.get("name"), 50), "lvl": lvl, "score": pts,
            "why": why, "name_sim": ns, "bio_sim": bs, "avatar_sim": av, "handle_edit": ed, "skeleton_edit": skd,
            "url": "https://x.com/" + ch, "verified": bool(cand.get("verified")), "parody": parody,
            "created_at": str(cand.get("created_at") or "")[:10]}


def copycat_clones(owner, cands, own_handles=(), allow=()):
    allow = {_hl(a) for a in allow or ()}
    seen, rows = set(), []
    for c in cands:
        h = _hl(c.get("username") or c.get("handle"))
        if not h or h in seen:
            continue
        seen.add(h)
        if h in allow:
            continue
        r = clone_score(owner, c, own_handles)
        if r:
            rows.append(r)
    rows.sort(key=lambda r: (r["lvl"] != "Strong", -r["score"], r["h"]))
    return {"ok": True, "v": GUARD_VERSION, "checked": len(seen), "rows": rows, "strong": sum(1 for r in rows if r["lvl"] == "Strong"),
            "possible": sum(1 for r in rows if r["lvl"] == "Possible"), "form": _report_form("impersonation"), "help": (report_links().get("impersonation") or {}).get("help") or IMPERSONATION_HELP, "note": COPYCAT_NOTE}


_STOP = set("a an the and or but if then so of to in on at by for with from as is are was were be been being it its it's this that these those "
            "i me my we our you your he she they them his her their what who how why when where which not no yes do does did done have has had "
            "just like get got go going can will would should could all any some more most very really about up out over into than too also only "
            "there here one two im i'm dont don't cant can't".split())


def _toks(t):
    t = html.unescape(str(t or ""))
    t = re.sub(r"https?://\S+", " ", t)
    t = re.sub(r"(?<!\w)@\w{1,15}", " ", t)
    t = fold(t).replace("’", "'")
    return re.findall(r"[a-z0-9']+", t)


def _common(toks):
    content = [w for w in toks if w not in _STOP and len(w) > 2]
    return len(content) < 4 or len(set(content)) < 4


def top_posts(posts, n=15, min_words=8, now=None, recent_days=14):
    """The owner's own posts worth checking: originals, quotes and thread posts with 8+ words and 4+ distinctive words, not
    giveaway entries, not a quote of someone else's words. Recent posts first (copies usually show up within a day or two of a
    post doing well), most liked first within each group."""
    gw = []
    try:
        gw = list(json.load(open(os.path.join(X.DATA_DIR, "wordlists.json"), encoding="utf-8")).get("giveaway") or [])
    except (OSError, ValueError):
        pass
    out, skipped = [], {"short": 0, "common": 0, "giveaway": 0, "quoting": 0}
    for p in posts:
        if p.get("type") not in ("post", "quote", "self_reply"):
            continue
        t = _post_text(p)
        tk = _toks(t)
        if len(tk) < min_words or len(" ".join(tk)) < 40:
            skipped["short"] += 1; continue
        if _common(tk):
            skipped["common"] += 1; continue
        if gw and X.find_words(t, gw) or re.search(r"(?i)#(giveaway|sweepstakes|contest|win)\b", t):
            skipped["giveaway"] += 1; continue
        if re.match(r'^\s*["“].{20,}["”]\s*(—|-|~)\s*\S', html.unescape(t)):
            skipped["quoting"] += 1; continue
        out.append(p)
    cut = int((_now(now) - timedelta(days=recent_days)).timestamp() * 1000)
    def key(p):
        ms = _post_ms(p) or 0
        return (0 if ms >= cut else 1, -(int(p.get("favorite_count") or 0) + int(p.get("reposts") or 0)), -ms)
    out.sort(key=key)
    return out[:n], skipped


# Word frequency ranks for "rare" scoring: the most common English words score 0. Short list on purpose (no data file needed).
_COMMON_EN = set("""people time year day way thing man woman child world life hand part place case week company system program question work
government number night point home water room mother area money story fact month lot right study book eye job word business issue side
kind head house service friend father power hour game line end member law car city community name president team minute idea kid body
information back parent face others level office door health person art war history party result change morning reason research girl guy
moment air teacher force education good new first last long great little own other old big high different small large next early young
important few public bad same able know think make take see come want look use find give tell call try ask need feel become leave put mean
keep let begin seem help talk turn start show hear play run move live believe hold bring happen write provide sit stand lose pay meet
include continue set learn lead understand watch follow stop create speak read allow add spend grow open walk win offer remember love
consider appear buy wait serve die send expect build stay fall cut reach kill remain today love said says say going gonna really still
even never always every much many well back made make thing things today tonight tomorrow yesterday""".split())


def _rarity(w):
    w = w.lower().strip("'’")
    if w in _STOP or w in _COMMON_EN or len(w) <= 3:
        return 0.0
    return min(3.0, 1.0 + (len(w) - 4) * 0.25) + (0.5 if re.search(r"\d", w) else 0)


def phrases(text, n=7, k=2, min_words=5):
    """Up to k non-overlapping runs of about n plain words (no links, mentions, hashtags or emoji), the rarest first, from
    anywhere in the post (not just the opening). A lightly edited copy usually keeps at least one run word for word."""
    raw = html.unescape(str(text or ""))
    raw = re.sub(r"https?://\S+", " | ", raw)
    raw = re.sub(r"(?<!\w)[@#]\w+", " | ", raw)
    cands = []
    for si, seg in enumerate(re.split(r"[|\n]|(?<=[.!?;:])\s", raw)):
        words = re.findall(r"[A-Za-z0-9\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F'’]*", seg)
        if len(words) < min_words:
            continue
        m = min(n, len(words))
        for i in range(0, len(words) - m + 1):
            w = words[i:i + m]
            cands.append((sum(_rarity(x) for x in w) + m / 100, si, i, i + m, " ".join(w)))
    cands.sort(key=lambda c: -c[0])
    picked = []
    for c in cands:
        if len(picked) >= k:
            break
        if any(c[1] == p[1] and not (c[3] <= p[2] or c[2] >= p[3]) for p in picked):
            continue
        if c[0] < 2.0 and picked:
            break
        picked.append(c)
    return [p[4] for p in picked]


def best_phrase(text, n=8):
    ps = phrases(text, n=n, k=1)
    return ps[0] if ps else ""


TRANSLATE_LANGS = ("es", "pt", "fr", "de", "ja", "hi")


def copycat_queries(posts, handle, name="", n=15, budget=20, translate=(), now=None):
    """Search plan within a read budget: one search per post (its two rarest phrases joined with OR), recent posts first.
    translate: optional language codes (off by default); each adds one more read per post and the bot fills in the
    translated phrases before running. Returns the cost first so the owner can say yes."""
    tp, skipped = top_posts(posts, n, now=now)
    h = _h(handle)
    q = []
    for p in tp:
        ps = [x for x in phrases(_post_text(p)) if len(x.split()) >= 5]
        if not ps:
            continue
        body = " OR ".join(f'"{x}"' for x in ps)
        q.append({"id": str(p.get("id")), "phrases": ps, "phrase": ps[0],
                  "query": (f"({body}) -from:{h} -is:retweet" if len(ps) > 1 else f"{body} -from:{h} -is:retweet")[:1024]})
    langs = [l for l in dict.fromkeys(str(x).strip().lower() for x in translate or ()) if l in TRANSLATE_LANGS]
    users = [x for x in dict.fromkeys([h, str(name or "").strip()[:50]]) if x]
    base = min(len(q), max(0, budget - len(users)))
    extra = min(base, max(0, budget - len(users) - base) // max(1, len(langs))) * len(langs) if langs else 0
    cap_posts = q[:base]
    tq = []
    if langs:
        for x in q[: (extra // len(langs)) if langs else 0]:
            for l in langs:
                tq.append({"id": x["id"], "lang": l, "translate": x["phrases"], "query": f"lang:{l} -from:{h} -is:retweet (<translated phrases>)"})
    return {"ok": True, "v": GUARD_VERSION, "posts": cap_posts, "translated": tq, "users": users, "skipped": skipped,
            "reads": {"posts": len(cap_posts), "translated": len(tq), "users": len(users), "total": len(cap_posts) + len(tq) + len(users),
                      "budget": budget, "left_out": max(0, len(q) - len(cap_posts))},
            "cost_line": (f"This check uses about {len(cap_posts) + len(tq) + len(users)} X reads"
                          + (f", {len(tq)} of them for translated copies ({', '.join(langs)})" if tq else "") + "."),
            "limits": COVERAGE_NOTE,
            "how": ("Read-only: one search_posts_all per query (post.fields created_at,conversation_id,entities,lang,note_tweet; expansions "
                    "author_id,referenced_posts,in_reply_to_user_id; max 25 per call), search_users for each users term. Translated "
                    "queries run only after the owner says yes to the cost. Save results as JSON; never follow, report, block or mute.")}


COVERAGE_NOTE = ("Covers only public posts X search can see. Protected accounts, deleted posts and posts X search leaves out aren't "
                 "covered, and X search can't search by image.")


def _credits(text, owner_h, owner_id, row):
    t = html.unescape(str(text or "")).lower()
    oh = _hl(owner_h)
    if oh and re.search(r"(?<!\w)@" + re.escape(oh) + r"\b", t):
        return True
    if oh and ("x.com/" + oh + "/status" in t or "twitter.com/" + oh + "/status" in t):
        return True
    for m in (row.get("entities") or {}).get("mentions") or []:
        if _hl(m.get("username")) == oh or str(m.get("id") or "") == str(owner_id):
            return True
    for u in (row.get("entities") or {}).get("urls") or []:
        eu = str(u.get("expanded_url") or "").lower()
        if oh and ("/" + oh + "/status/") in eu:
            return True
    return False


def _word_spans(t):
    """(normalized word, start, end) over the shown text (links and @mentions kept as text but not compared)."""
    t = html.unescape(str(t or ""))
    out = []
    for m in re.finditer(r"https?://\S+|(?<!\w)@\w{1,15}|[^\s]+", t):
        w = m.group(0)
        if w.startswith("http") or w.startswith("@"):
            continue
        for sm in re.finditer(r"[A-Za-z0-9\u00C0-\u024F'’]+|[^\sA-Za-z0-9]", w):
            nw = re.findall(r"[a-z0-9']+", fold(sm.group(0)).replace("’", "'"))
            if nw:
                out.append((nw[0], m.start() + sm.start(), m.start() + sm.end()))
    return t, out


def _segments(t, spans, hit):
    """[[text, 1 if matched else 0], ...] covering the whole text, merging neighbours with the same flag."""
    segs, pos = [], 0
    for idx, (_w, a, b) in enumerate(spans):
        if a > pos:
            segs.append([t[pos:a], None])
        segs.append([t[a:b], 1 if idx in hit else 0])
        pos = b
    if pos < len(t):
        segs.append([t[pos:], None])
    out = []
    for txt, f in segs:
        if f is None:  # spacing joins the run it sits in when both sides match
            f = -1
        if out and (out[-1][1] == f or f == -1 or out[-1][1] == -1):
            prev = out[-1]
            prev[0] += txt
            if prev[1] == -1:
                prev[1] = f
            continue
        out.append([txt, f])
    return [[s, 1 if f == 1 else 0] for s, f in out if s]


def _elapsed(h):
    """Hours -> a plain gap: 5 hours, 3 days, 2.4 years."""
    h = float(h)
    if h < 48:
        return f"{h:g} hours"
    if h < 24 * 730:
        return f"{round(h / 24):,} days"
    return f"{h / 8766:.1f} years"


TRUNC_MIN, TRUNC_MAX = 220, 285  # cleaned length of a hit X cut at its ~280-character limit
_TRAIL_LINK = re.compile(r"\s*https://t\.co/[A-Za-z0-9]+\s*$")


def _hit_has_full(r):
    """True when the hit carries its own full long-post text (note_tweet/note_post/full_text longer than text)."""
    if not isinstance(r, dict):
        return False
    raw = r.get("text") if isinstance(r.get("text"), str) else ""
    return len(_post_text(r)) > len(raw)


def _trunc_body(r):
    """The hit's text without X's cut-off marker (trailing .../ellipsis and the t.co link to the full post), or None when the
    hit doesn't look cut by X: needs no full-text field, a trailing t.co link or ellipsis, and a cleaned length of 220-285."""
    if not isinstance(r, dict) or _hit_has_full(r):
        return None
    raw = html.unescape(str(r.get("text") or "")).rstrip()
    body, marked = raw, False
    m = _TRAIL_LINK.search(body)
    if m:
        body, marked = body[:m.start()].rstrip(), True
    if body.endswith("\u2026") or body.endswith("..."):
        body, marked = re.sub(r"(?:\u2026|\.\.\.)$", "", body).rstrip(), True
    if not marked:
        return None
    n = len(re.sub(r"\s+", " ", re.sub(r"https?://\S+", " ", body)).strip())
    return body if TRUNC_MIN <= n <= TRUNC_MAX else None


def _opening_detail(mine, body):
    """Score a cut-off hit against the opening of the owner's long post (about the hit's length), so X's cut isn't counted
    as missing words. Returns None unless the opening shares one long unbroken run with the hit (guards false positives)."""
    if len(_clean_len_text(mine)) <= 280 or len(_clean_len_text(mine)) < len(body) + 40:
        return None
    n = len(body) + 24
    win = mine[:n]
    m = re.match(r"\S*", mine[n:])
    win = mine[:n + (m.end() if m else 0)]
    d = match_detail(win, body)
    hw = len(_word_spans(body)[1])
    if hw < 20 or d["run"] < max(12, int(0.6 * hw)) or d["matched"] < 0.75 * hw:
        return None
    full = match_detail(mine, body)  # highlights over the owner's whole post
    d["hl_mine"], d["window"] = full["hl_mine"], True
    return d


def _clean_len_text(t):
    return re.sub(r"\s+", " ", re.sub(r"https?://\S+", " ", html.unescape(str(t or "")))).strip()


def match_detail(mine, theirs):
    """Plagiarism-checker style: match %, the matched words on both sides as highlight segments, and the longest shared run."""
    ta, sa = _word_spans(mine)
    tb, sb = _word_spans(theirs)
    a, b = [w for w, _x, _y in sa], [w for w, _x, _y in sb]
    if not a or not b:
        return {"pct": 0, "matched": 0, "hl_mine": [[ta, 0]], "hl_theirs": [[tb, 0]], "run": 0}
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
    blocks = [bl for bl in sm.get_matching_blocks() if bl.size]
    hit_a, hit_b = set(), set()
    for bl in blocks:
        if bl.size >= 2 or len(a) <= 3:  # single stray words don't light up
            hit_a.update(range(bl.a, bl.a + bl.size)); hit_b.update(range(bl.b, bl.b + bl.size))
    matched = sum(bl.size for bl in blocks)
    cont = matched / len(a)
    if len(b) > 1.6 * len(a):
        cont *= 0.85
    pct = int(round(100 * max(sm.ratio(), cont)))
    return {"pct": pct, "matched": matched, "run": max((bl.size for bl in blocks), default=0),
            "hl_mine": _segments(ta, sa, hit_a), "hl_theirs": _segments(tb, sb, hit_b)}


def match_pct(mine, theirs):
    d = match_detail(mine, theirs)
    return d["pct"], d["matched"]


WIDE_MIN_PCT = 85  # when 10+ accounts post close matches, only near-exact ones count (the rest is usually a meme format)
IMAGE_SAME = 0.82  # 128-bit (difference + DCT) hash, best over mirror, flip, crop and small-rotation variants
IMAGE_NOTE = ("Image check (optional, off by default): X search can't search by image, so this only compares photos on copies the "
              "text search already found. It catches the same photo mirrored or flipped, cropped to about 60%, turned a few degrees, "
              "or recolored or filtered. Heavy edits, collages and crops tighter than that can be missed.")


def _hash128(im):
    """Difference hash (64 bits) + DCT hash (64 bits) of a grayscale image, as 32 hex digits."""
    import numpy as np
    from PIL import Image
    g = np.asarray(im.convert("L").resize((9, 8), Image.LANCZOS), dtype=float)
    d = (g[:, :-1] > g[:, 1:]).flatten()
    g2 = np.asarray(im.convert("L").resize((32, 32), Image.LANCZOS), dtype=float)
    k = np.arange(32)
    C = np.cos(np.pi * (2 * k[None, :] + 1) * k[:, None] / 64)
    low = (C @ g2 @ C.T)[:8, :8].flatten()[1:]
    p = np.concatenate([[False], low > np.median(low)])
    bits = 0
    for b in list(d) + list(p):
        bits = (bits << 1) | (1 if b else 0)
    return f"{bits:032x}"


def _img_open(src):
    from PIL import Image
    im = src if hasattr(src, "convert") else Image.open(src)
    im = im.convert("L")
    im.thumbnail((256, 256))
    return im


def image_hash(src):
    """The plain hash of a copy's photo (a file path the bot saved, or a PIL image)."""
    return _hash128(_img_open(src))


def image_variants(src):
    """The owner's photo hashed as is, mirrored, flipped, cropped (95% to 55%, 5x5 positions) and turned 3-6 degrees.
    [[kind, hash], ...]; kind is 'same', 'mirrored' or 'flipped', with '~crop' or '~rot' when that's what matched."""
    from PIL import Image, ImageOps
    im = _img_open(src)
    out = []
    for name, base in (("same", im), ("mirrored", ImageOps.mirror(im)), ("flipped", ImageOps.flip(im))):
        out.append([name, _hash128(base)])
        w, h = base.size
        for f in (0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55):
            cw, ch = max(1, int(w * f)), max(1, int(h * f))
            for fx in (0, 0.25, 0.5, 0.75, 1):
                for fy in (0, 0.25, 0.5, 0.75, 1):
                    x, y = int((w - cw) * fx), int((h - ch) * fy)
                    out.append([name + "~crop", _hash128(base.crop((x, y, x + cw, y + ch)))])
        for deg in (-6, -3, 3, 6):
            r_ = base.rotate(deg, resample=Image.BICUBIC)
            out.append([name + "~rot", _hash128(r_)])
            cw, ch = int(w * 0.85), int(h * 0.85)
            out.append([name + "~rot", _hash128(r_.crop(((w - cw) // 2, (h - ch) // 2, (w - cw) // 2 + cw, (h - ch) // 2 + ch)))])
    return out


IMAGE_HOW = {"same": "same photo", "mirrored": "mirrored copy", "flipped": "flipped copy (upside down)"}


def image_match(owner, theirs):
    """(similarity 0-1, label) for the owner's photo (variants list, or one plain hash) and a copy's plain hash; (None, '') when
    unknown. Label: same photo / mirrored copy / flipped copy, plus 'cropped' or 'turned' when that's what matched."""
    if not owner or not theirs:
        return None, ""
    th = str(theirs).strip().lower()
    vs = [["same", owner]] if isinstance(owner, str) else [v for v in owner if isinstance(v, (list, tuple)) and len(v) == 2]
    best, how = None, ""
    for kind, hx in vs:
        hx = str(hx).strip().lower()
        try:
            if len(hx) == len(th):
                sim = 1 - bin(int(hx, 16) ^ int(th, 16)).count("1") / (4 * len(hx))
            elif len(hx) == 32 and len(th) == 16 or len(hx) == 16 and len(th) == 32:  # an older 64-bit hash: compare the difference part
                sim = 1 - bin(int(hx[:16], 16) ^ int(th[:16], 16)).count("1") / 64
            else:
                continue
        except ValueError:
            continue
        if best is None or sim > best + 1e-9 or (abs(sim - best) < 1e-9 and kind == "same"):
            best, how = sim, kind
    if best is None:
        return None, ""
    base, _, mod = how.partition("~")
    label = IMAGE_HOW.get(base, "same photo") + {"crop": ", cropped", "rot": ", turned slightly"}.get(mod, "")
    return round(best, 3), label


def _iso_pt(ms):
    return datetime.fromtimestamp(ms / 1000, X.TZ).strftime("%Y-%m-%d %H:%M %Z") if ms else ""


def copycat_thieves(owner_posts, results, owner_h, owner_id, users=None, own_handles=(), allow=(), min_pct=70, common_authors=10,
                    translations=None, images=None):
    """owner_posts: the owner's checked posts (id, text). results: {post_id: [search result rows]} (X API post objects, author
    handle via users map or row['username']). translations: optional {post_id: {lang: owner text in that language}} (the
    translated-copies option). images: optional {"owner": {post_id: hash}, "theirs": {copy_id: hash}} (the image option).
    Returns review rows with match %, highlights, both times and whose came first, plus repeat offenders. Never acts."""
    users = users or {}
    translations = translations or {}
    images = images or {}
    by_id = {str(p.get("id")): p for p in owner_posts}
    own = {_hl(owner_h)} | {_hl(x) for x in own_handles}
    allow = {_hl(a) for a in allow or ()}
    excl = {"yours": 0, "repost": 0, "quote": 0, "reply_to_you": 0, "credits_you": 0, "too_short": 0, "not_close": 0, "allowed": 0, "duplicate": 0}
    rows, checked, seen = [], 0, set()
    for pid, res in (results or {}).items():
        mine = by_id.get(str(pid))
        if not mine:
            continue
        res = [r for r in res if isinstance(r, dict)]
        checked += len(res)
        authors = {str(r.get("author_id") or r.get("username") or "") for r in res}
        wide = len(authors) >= common_authors
        m_ms = _post_ms(mine)
        for r in res:
            rid = str(r.get("id") or "")
            if rid and rid in seen:
                excl["duplicate"] += 1; continue
            seen.add(rid)
            u = users.get(str(r.get("author_id") or "")) or {}
            h = _h(r.get("username") or u.get("username") or "")
            refs = {str(x.get("type")): str(x.get("id")) for x in (r.get("referenced_tweets") or r.get("referenced_posts") or []) if isinstance(x, dict)}
            t = _post_text(r)
            if (h and _hl(h) in own) or str(r.get("author_id") or "") == str(owner_id):
                excl["yours"] += 1; continue
            if _hl(h) in allow:
                excl["allowed"] += 1; continue
            if "retweeted" in refs or re.match(r"^RT @\w+", t):
                excl["repost"] += 1; continue
            if refs.get("quoted") in by_id:
                excl["quote"] += 1; continue
            if str(r.get("in_reply_to_user_id") or "") == str(owner_id) or str(r.get("conversation_id") or "") == str(pid) or refs.get("replied_to") == str(pid):
                excl["reply_to_you"] += 1; continue
            if _credits(t, owner_h, owner_id, r):
                excl["credits_you"] += 1; continue
            mt, lang = _post_text(mine), ""
            md = match_detail(mt, t)
            cut = _trunc_body(r)
            if cut is not None:  # X cut this long hit at ~280 characters and sent no note_tweet
                dw = _opening_detail(mt, cut)
                if dw and dw["pct"] > md["pct"]:
                    md = dw
            tr = translations.get(str(pid)) or {}
            rl = str(r.get("lang") or "")
            if rl and rl in tr and tr[rl]:
                md2 = match_detail(tr[rl], t)
                if cut is not None:
                    dw2 = _opening_detail(tr[rl], cut)
                    if dw2 and dw2["pct"] > md2["pct"]:
                        md2 = dw2
                if md2["pct"] > md["pct"]:
                    md, lang = md2, rl
            img, img_how = image_match((images.get("owner") or {}).get(str(pid)), (images.get("theirs") or {}).get(rid))
            same_img = img is not None and img >= IMAGE_SAME
            if md["matched"] < 8 and not (same_img and md["matched"] >= 3):
                excl["too_short"] += 1; continue
            if md["pct"] < min_pct and not same_img:
                excl["not_close"] += 1; continue
            t_ms = _post_ms(r)
            first = "you" if (m_ms and t_ms and m_ms < t_ms) else ("them" if (m_ms and t_ms) else "unknown")
            pct = md["pct"]
            row = {"mine_id": str(pid), "mine": _snip(mt, 280), "id": rid, "theirs": _snip(t, 280), "h": h,
                   "pct": pct, "lvl": "Near-exact" if pct >= 85 else ((img_how or "same photo").capitalize() if pct < min_pct else "A few words changed"),
                   "first": first, "mine_d": _iso_pt(m_ms)[:10], "theirs_d": _iso_pt(t_ms)[:10], "mine_t": _iso_pt(m_ms), "theirs_t": _iso_pt(t_ms),
                   "hours_after": round((t_ms - m_ms) / 3600000, 1) if (m_ms and t_ms) else None,
                   "hl_mine": md["hl_mine"], "hl_theirs": md["hl_theirs"], "run": md["run"], "lang": lang, "cut": bool(md.get("window")), "img": img, "img_how": img_how if img is not None and img >= IMAGE_SAME else "",
                   "url": ("https://x.com/" + h + "/status/" + rid) if h else "https://x.com/i/web/status/" + rid,
                   "my_url": "https://x.com/" + _h(owner_h) + "/status/" + str(pid), "wide": wide}
            n_mine = len([w for w, _x, _y in _word_spans(mt)[1] if w])
            n_theirs = len([w for w, _x, _y in _word_spans(t)[1] if w])
            added = n_theirs > 1.3 * max(1, n_mine)  # their own words added around yours
            row["counted"] = first == "you" and (pct >= (WIDE_MIN_PCT if wide else min_pct) or (same_img and not wide)) and not (wide and added)
            # 1.2.51 "Worth a look": your whole post repeated word for word (plus their own words) on a line many accounts
            # use. Not counted as a copy, but shown in its own group so nothing is silently hidden.
            row["look"] = (not row["counted"]) and first == "you" and wide and n_mine >= 6 and md["run"] >= max(6, int(0.9 * n_mine))
            row["why_not"] = "" if row["counted"] else ("theirs is older" if first == "them" else "date unknown" if first == "unknown" else "many accounts repeat this; may be a saying or meme format")
            rows.append(row)
    rows.sort(key=lambda r: (not r["counted"], not r.get("look"), -r["pct"], r["h"].lower()))
    thieves = [r for r in rows if r["counted"]]
    off = {}
    for r in thieves:
        o = off.setdefault(r["h"].lower(), {"h": r["h"], "n": 0, "best": 0, "copies": []})
        o["n"] += 1; o["best"] = max(o["best"], r["pct"]); o["copies"].append(r["id"])
    offenders = sorted(off.values(), key=lambda o: (-o["n"], -o["best"], o["h"].lower()))
    return {"ok": True, "v": GUARD_VERSION, "checked": checked, "posts": len(results or {}), "rows": rows,
            "thieves": len(thieves), "accounts": len(off), "repeat": [o for o in offenders if o["n"] > 1], "offenders": offenders,
            "older": sum(1 for r in rows if r["first"] == "them"), "not_counted": len(rows) - len(thieves),
            "excluded": excl, "form": _report_form("copyright"), "note": COPYCAT_NOTE, "limits": COVERAGE_NOTE,
            "first_note": "When theirs is older, it may be the source or a shared quote, so it isn't counted as copying you.",
            "wide_note": "Many accounts repeat this one, so it may have become a saying. Look before you report."}


def evidence_text(r, owner_h):
    """One copy's evidence, ready to paste into X's copyright report form (the owner files it; the bot never does)."""
    mark = lambda segs: "".join(("[" + s + "]") if f else s for s, f in segs)
    return "\n".join([
        f"My original post: {r['my_url']}",
        f"Posted: {r.get('mine_t') or r.get('mine_d')}",
        f"The copy: {r['url']} (by @{r['h']})" if r.get("h") else f"The copy: {r['url']}",
        f"Posted: {r.get('theirs_t') or r.get('theirs_d')}" + (f" ({_elapsed(r['hours_after'])} after mine)" if isinstance(r.get("hours_after"), (int, float)) and r["hours_after"] >= 0 else ""),
        f"Match: {r['pct']}% of my words" + (f" (translated, {r['lang']})" if r.get("lang") else "") + ((", " + (r.get("img_how") or "same photo")) if (r.get("img") or 0) >= IMAGE_SAME else ""),
        "My words (matching words in [brackets]): " + mark(r.get("hl_mine") or [[r.get("mine", ""), 0]]),
        "Their words: " + mark(r.get("hl_theirs") or [[r.get("theirs", ""), 0]]),
        "Original work link goes in: " + ((report_links().get("copyright") or {}).get("field_map") or {}).get("original_links", "Please provide direct link(s) to the original work if available"),
        "Copy link goes in: " + ((report_links().get("copyright") or {}).get("field_map") or {}).get("copy_links", "Please provide URL(s) to the infringing material (e.g., post URL)"),
        "Type of copyrighted work: " + work_type(r),
        "Report form: " + _report_form("copyright"),
    ])


SUBMIT_NOTE = ("You press Submit yourself. X's copyright form is a sworn legal statement (you sign it with your name, and X shares "
               "your complaint, including your contact details, with the account you report). The bot fills nothing in for you and never submits it.")
REPORT_YOU_FILL = "(you fill this in)"


def report_fields(rows, owner_name=""):
    """Copy-ready answers for X's copyright form, one form per copying account (its copies are listed together), using
    the form's own labels from data/report_links.json. The owner's contact details, the statements and the signature are
    left for the owner."""
    by = {}
    for r in rows:
        by.setdefault(r.get("h") or r.get("url"), []).append(r)
    out = []
    for h, rs in by.items():
        rs = sorted(rs, key=lambda r: r.get("theirs_t") or "")
        photo = any((r.get("img") or 0) >= IMAGE_SAME for r in rs)
        mine = list(dict.fromkeys(r["my_url"] for r in rs))
        orig = "; ".join(f"\"{_snip(r.get('mine') or '', 200)}\" (posted {r.get('mine_t') or r.get('mine_d')})" for r in {x["my_url"]: x for x in rs}.values())
        desc = " ".join(
            f"{r['url']} copies my post {r['my_url']} ({r['pct']}% of my words match" + (f", translated to {r['lang']}" if r.get("lang") else "")
            + (f", {r.get('img_how') or 'same photo'}" if (r.get("img") or 0) >= IMAGE_SAME else "") + "), posted "
            + (_elapsed(r["hours_after"]) + " after mine" if isinstance(r.get("hours_after"), (int, float)) else "later") + ", with no credit."
            for r in rs)
        L = report_links().get("copyright") or {}
        fm = L.get("field_map") or {}
        kinds = list(dict.fromkeys(work_type(r) for r in rs))
        wtype = kinds[0] if len(kinds) == 1 else "Other"
        ch = L.get("choices") or ["I need to report possible copyright infringement", "I am the copyright owner"]
        fields = [
            ["What issue are you having?", ch[0] + " (already selected on the form)"],
            ["Who is affected?", (ch[1] if len(ch) > 1 else "I am the copyright owner") + " (already selected on the form)"],
            [fm.get("platform", "Where is this infringement happening?"), "X"],
            [fm.get("work_type", "Type of copyrighted work"), wtype + (" (text and photo: " + ", ".join(kinds) + ")" if len(kinds) > 1 else "")],
            [fm.get("original_description", "Please provide a detailed description of the original work"),
             ("Text and photo" if photo else "Text") + " I wrote and first published on my X account: " + orig],
            [fm.get("original_links", "Please provide direct link(s) to the original work if available"), "\n".join(mine)],
            [fm.get("copy_links", "Please provide URL(s) to the infringing material (e.g., post URL)"), "\n".join(r["url"] for r in rs)],
            [fm.get("infringement_description", "Please provide a detailed description of the infringement"), desc],
            ["Owner only (never filled by the bot)", "Copyright owner's full name" + (" (" + owner_name + ")" if owner_name else "") +
             ", your full name, company, job title, email, address, city, state, postal code, country, phone, fax; tick the three statements "
             "(512(f) Acknowledgment, good-faith belief, accuracy/penalty of perjury) and the consent statement; Signature."],
        ]
        out.append({"h": h, "n": len(rs), "fields": fields,
                    "text": "\n\n".join(f"{k}:\n{v}" for k, v in fields) + "\n\nForm: " + _report_form("copyright") + "\n" + SUBMIT_NOTE})
    return out


WORK_TYPES = ("Text", "Image/Photograph", "Audio Recording", "Video/Audiovisual Recording", "Other")


def work_type(r):
    """X's "Type of copyrighted work" for one copy: a photo copy is Image/Photograph, otherwise Text (posts)."""
    if (r.get("img") or 0) >= IMAGE_SAME and (r.get("pct") or 0) < 70:
        return "Image/Photograph"
    return "Text"


IMP_NOTE = ("X asks you to verify with a government ID through Persona (Government ID Verification) and to confirm your email with a code. "
            "You do those yourself, check the form, and press Submit. The bot never does the ID check, never fills your details and never submits.")


def clone_report_fields(clones, owner_h):
    """Copy-ready answers for X's impersonation form ("Authenticity on X"), one per flagged clone account."""
    L = report_links().get("impersonation") or {}
    ch = L.get("choices") or []
    out = []
    for c in clones or []:
        h = c.get("h") or ""
        why = c.get("why") if isinstance(c.get("why"), list) else [str(c.get("why") or "")]
        fields = [
            ["Form choices", "; ".join(ch) if ch else REPORT_YOU_FILL],
            ["Your X username", "@" + _h(owner_h) if owner_h else REPORT_YOU_FILL],
            ["Username of the account you are reporting", "@" + h],
            ["Links to posts where the account you're reporting is claiming to be you", "https://x.com/" + h + " (the account's profile)"],
            ["Provide more details about what's happening", "@" + h + " looks like my account @" + _h(owner_h) + ": " + "; ".join(w for w in why if w) +
             ". Match level: " + str(c.get("lvl") or "") + ". I did not make this account."],
            ["Owner only (never filled by the bot)", "Government ID Verification (through Persona), Your email address (Send Code), Additional documentation (upload), Submit."],
        ]
        out.append({"h": h, "lvl": c.get("lvl", ""), "fields": fields,
                    "text": "\n\n".join(f"{k}:\n{v}" for k, v in fields) + "\n\nForm: " + _report_form("impersonation") + "\n" + IMP_NOTE})
    return out


def evidence_pack(t, owner_h, only_counted=True, owner_name=""):
    rows = [r for r in t.get("rows") or [] if r.get("counted") or not only_counted]
    return {"ok": True, "n": len(rows), "form": _report_form("copyright"), "note": "Review only. You file the report yourself; nothing is reported for you.",
            "submit": SUBMIT_NOTE, "items": [{"id": r["id"], "h": r["h"], "pct": r["pct"], "text": evidence_text(r, owner_h)} for r in rows],
            "forms": report_fields(rows, owner_name)}



# ------------------------------------------------------------------ 1.2.51 report links: data file + pre-report check
REPORT_LINKS_PATH = os.path.join(X.DATA_DIR, "report_links.json")


def report_links(path=None):
    """data/report_links.json (report form URLs, expected form choices and field labels, last_verified). The constants below
    are only a fallback when the file is missing or unreadable."""
    d = _rj(path or REPORT_LINKS_PATH, None)
    if not isinstance(d, dict) or not isinstance(d.get("copyright"), dict) or not d["copyright"].get("url"):
        d = {"last_verified": "", "copyright": {"url": COPYRIGHT_FORM, "choices": [], "labels": []},
             "impersonation": {"url": IMPERSONATION_FORM, "help": IMPERSONATION_HELP}, "help_home": ["https://help.x.com/", "https://help.x.com/en"],
             "fallback": True}
    d.setdefault("impersonation", {"url": IMPERSONATION_FORM})
    return d


def _report_form(kind="copyright"):
    return str((report_links().get(kind) or {}).get("url") or (COPYRIGHT_FORM if kind == "copyright" else IMPERSONATION_FORM))


def _today_pt(now=None):
    return (now or datetime.now(timezone.utc)).astimezone(X.TZ).date().isoformat()


def _fetch_url(url, timeout=8, max_hops=6):
    """GET with redirects followed by hand, so the chain is known. -> {status, final_url, chain, body, error}."""
    import urllib.request, urllib.error
    chain, cur = [], url
    for _ in range(max_hops):
        req = urllib.request.Request(cur, headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) X Post Cleaner link check"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                body = resp.read(400000).decode("utf-8", "replace")
                chain.append([resp.status, cur])
                return {"status": resp.status, "final_url": cur, "chain": chain, "body": body, "error": ""}
        except urllib.error.HTTPError as e:
            loc = e.headers.get("Location") if e.headers else None
            chain.append([e.code, cur])
            if e.code in (301, 302, 303, 307, 308) and loc:
                cur = urljoin(cur, loc)
                continue
            body = ""
            try:
                body = e.read(200000).decode("utf-8", "replace")
            except Exception:
                pass
            return {"status": e.code, "final_url": cur, "chain": chain, "body": body, "error": ""}
        except Exception as e:
            return {"status": None, "final_url": cur, "chain": chain, "body": "", "error": type(e).__name__}
    return {"status": None, "final_url": cur, "chain": chain, "body": "", "error": "too many redirects"}


def _norm_label(s):
    """Lowercase words only: trailing punctuation (":", "?"), curly quotes and extra explanatory text after a label
    don't matter, because a label matches when its words appear in order anywhere in the page text."""
    s = html.unescape(str(s or "")).lower().replace("\u0026", "&")
    for a_, b_ in (("\u2019", "'"), ("\u2018", "'"), ("\u201c", '"'), ("\u201d", '"')):
        s = s.replace(a_, b_)
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def _form_key(u):
    return re.sub(r"\.html?$", "", str(u or "").split("?")[0].split("#")[0].rstrip("/").lower())


def _same_form_url(a, b):
    """Same page, ignoring a trailing slash, '.html' and a query/fragment."""
    return _form_key(a) == _form_key(b)


def _form_subpath(final, base):
    """The same form after its choices were picked, e.g. .../impersonation/me-or-someone-i-represent/i-am-being-impersonated."""
    return _form_key(final).startswith(_form_key(base) + "/")


def classify_link(fetch, entry, homes=()):
    """-> (status, detail). status: live / dead / changed / unsure.
    dead: 404, 410, or it ended on the help center home or a page that isn't a form.
    unsure: 403 or another block, errors, no readable form text. A 403 alone is never dead.
    changed: the page loaded but expected choices or field labels are missing."""
    st, final, body = fetch.get("status"), str(fetch.get("final_url") or ""), str(fetch.get("body") or "")
    url = str(entry.get("url") or "")
    if fetch.get("error") and st is None:
        return "unsure", "couldn't fetch it (" + fetch["error"] + ")"
    if st in (404, 410):
        return "dead", "HTTP %d" % st
    home = {str(h).rstrip("/").lower() for h in homes} | {"https://x.com", "https://help.x.com"}
    if final.rstrip("/").lower() in home and url.rstrip("/").lower() != final.rstrip("/").lower():
        return "dead", "redirects to the help center home"
    if st is not None and 300 <= st < 400:
        return "unsure", "redirect not followed"
    if st == 200 and "/forms/" in url and "/forms/" not in final:
        return "dead", "redirects to a page that isn't a form (" + final[:120] + ")"
    if st == 200 and "/forms/" in final and not any(_same_form_url(final, u) or _form_subpath(final, u) for u in [url] + list(entry.get("aliases") or [])):
        return "dead", "redirects to a different form (" + final[:120] + ")"
    if st != 200:
        return "unsure", "HTTP %s" % st + (" (X often blocks scripts with 403; not proof it's gone)" if st in (403, 429) else "")
    want = [x for x in list(entry.get("choices") or []) + list(entry.get("labels") or []) if str(x).strip()]
    text = _norm_label(body)
    if want:
        missing = [x for x in want if _norm_label(x) not in text]
        if len(missing) == len(want) and ("form" not in text[:20000] and len(text) < 400):
            return "unsure", "the page loaded without readable form text"
        if missing:
            return "changed", "missing from the form: " + "; ".join(missing[:5])
    return "live", "HTTP 200" + (", expected choices and labels present" if want else "")


def report_link_check(sd=None, kinds=("copyright", "impersonation"), fetch=None, observed=None, now=None, confirmed_url="", weekly=False, browser_result=""):
    """Pre-report check (and the weekly check). Never returns a link it hasn't confirmed.
    observed: optional saved page ({kind: {status, final_url, body}}), e.g. one saved from the bot's browser."""
    fetch = fetch or _fetch_url
    L = report_links()
    today = _today_pt(now)
    prev = _rj(os.path.join(sd, "guard", "report_links_check.json"), {}) if sd else {}
    out = {"ok": True, "checked": today, "last_verified": L.get("last_verified", ""), "forms": {}}
    for kind in kinds:
        entry = L.get(kind) or {}
        url = str(entry.get("url") or "")
        if observed and kind in observed:
            o = observed[kind] or {}
            f = {"status": o.get("status"), "final_url": o.get("final_url") or url, "body": o.get("body") or "", "error": o.get("error", ""), "chain": o.get("chain") or []}
        else:
            f = fetch(url)
        st, why = classify_link(f, entry, L.get("help_home") or [])
        if browser_result in ("live", "dead", "changed") and st == "unsure":
            st, why = browser_result, "confirmed in the bot's browser: " + browser_result
        r = {"url": url, "status": st, "why": why, "http": f.get("status"), "final_url": f.get("final_url")}
        if st == "live":
            r["use"] = url
            r["line"] = "Form link checked %s PT: live." % today
        elif st == "unsure":
            r["use"] = ""
            r["next"] = ("Open %s in the bot's own browser. It counts as live only if it shows the form with these: " % url) + \
                        "; ".join(list(entry.get("choices") or []) + list(entry.get("labels") or [])) + ". Then rerun with --browser-result live|dead|changed."
            r["line"] = "Form link checked %s PT: unsure (%s). Not confirmed, so not sent yet." % (today, why)
        else:
            r["use"] = ""
            keys = ", ".join('"%s"' % k for k in (entry.get("find_in_help") or [kind]))
            r["next"] = ("Find the current form from X's help center (links to %s forms), check it the same way, then rerun with "
                         "--confirmed-url <url> once it is confirmed live. Tell the owner the link changed, in one line. Note it for the next "
                         "release's data/report_links.json.") % keys
            r["line"] = "Form link checked %s PT: %s (%s). Don't send this link." % (today, st, why)
        if confirmed_url and st != "live" and confirmed_url == url:
            pass
        if confirmed_url and confirmed_url != url:
            cf = (observed or {}).get("confirmed") if observed else None
            cf = cf or fetch(confirmed_url)
            cs, cw = classify_link(cf, dict(entry, url=confirmed_url), L.get("help_home") or [])
            if browser_result == "live" and cs == "unsure" and confirmed_url.startswith("https://help.x.com/"):
                cs, cw = "live", "confirmed in the bot's browser"
            r["replacement"] = {"url": confirmed_url, "status": cs, "why": cw}
            if cs == "live":
                r["use"] = confirmed_url
                r["changed"] = confirmed_url != url
                r["line"] = "Form link checked %s PT: the saved link is %s; the current form %s is confirmed live. Tell the owner." % (today, st, confirmed_url)
                r.pop("next", None)
        old = ((prev.get("forms") or {}).get(kind) or {}).get("use") if isinstance(prev, dict) else ""
        r["changed_since_last"] = bool(old and r["use"] and old != r["use"])
        out["forms"][kind] = r
    cp = out["forms"].get("copyright") or {}
    out["line"] = cp.get("line", "")
    if weekly:
        p = prev if isinstance(prev, dict) else {}
        last = p.get("weekly_last", "")
        try:
            due = not last or (datetime.fromisoformat(today) - datetime.fromisoformat(last)).days >= 7
        except ValueError:
            due = True
        out["weekly_due"] = due
        if due:
            out["weekly_last"] = today
    if sd:
        save = dict(out)
        if weekly:
            save["weekly_last"] = out.get("weekly_last") or (prev or {}).get("weekly_last", "")
        else:
            save["weekly_last"] = (prev or {}).get("weekly_last", "") if isinstance(prev, dict) else ""
        if weekly and not out.get("weekly_due"):
            save = dict(prev, weekly_due=False)
            out["note"] = "Weekly check not due (last %s)." % (prev or {}).get("weekly_last", "")
        _wj(os.path.join(sd, "guard", "report_links_check.json"), save)
        if any(x.get("changed_since_last") or x.get("changed") for x in out["forms"].values()):
            try:
                with open(os.path.join(sd, "guard", "report_links_changes.txt"), "a", encoding="utf-8") as fh:
                    for k, x in out["forms"].items():
                        if x.get("changed_since_last") or x.get("changed"):
                            fh.write("%s PT %s: now %s (was %s)\n" % (today, k, x.get("use"), x.get("url")))
            except OSError:
                pass
        _evidence_link_line(sd, out)
    return out


def _evidence_link_line(sd, chk):
    """Write the check line (and the confirmed link, only if confirmed) into this account's evidence pack."""
    p = os.path.join(sd, "guard", "evidence.json")
    ev = _rj(p, None)
    if not isinstance(ev, dict):
        return
    cp = (chk.get("forms") or {}).get("copyright") or {}
    line = cp.get("line") or ""
    ev["link_check"] = {"line": line, "status": cp.get("status"), "use": cp.get("use", ""), "checked": chk.get("checked")}
    use = cp.get("use") or ""
    for it in ev.get("items") or []:
        t = str(it.get("text") or "")
        t = re.sub(r"\nForm link checked [^\n]*", "", t)
        if use:
            t = re.sub(r"Report form: \S+", "Report form: " + use, t)
        else:
            t = re.sub(r"Report form: (\S+)", "Report form: not confirmed yet (run the link check)", t)
        it["text"] = t + "\n" + line
    for f in ev.get("forms") or []:
        t = str(f.get("text") or "")
        t = re.sub(r"\nForm link checked [^\n]*", "", t)
        t = re.sub(r"Form: \S+", ("Form: " + use) if use else "Form: not confirmed yet (run the link check)", t)
        f["text"] = t + "\n" + line
    ev["form"] = use or ""
    _wj(p, ev)

# ------------------------------------------------------------------ 4. reply-spam shield (preview + Approve; no automatic actions)
SHIELD_LANE = "reply_shield"
SHIELD_MIN_SCORE = 4
SHIELD_BLOCK_MIN = 6
SHIELD_SPAM_RE = re.compile(r"(?i)(\bdm me\b|\bcheck (my|the) (bio|pinned)\b|\blink in (my )?bio\b|whats\s?app|telegram|t\.me/|wa\.me/|"
                            r"\bforex\b|\binvest(ment|ing)? (plan|opportunit\w*)\b|\brecover (your|ur) (account|funds|crypto)\b|"
                            r"\bhacked (account|acct)\b|\bairdrop\b|\bclaim (your|now)\b|congratulations,? you('ve)? won|\bonlyfans\b|"
                            r"\bnsfw\b|\bsugar (daddy|mommy|baby)\b|\bpromot(e|ion) (your|ur) (music|page|account|song)\b|\bdm for promo\b|"
                            r"\bcash ?app\b|\bfree (followers|crypto|money)\b|\bsee (my|the) profile\b|\bnudes?\b|18\+)")
SHIELD_LINK_RE = re.compile(r"(?i)(bit\.ly/|tinyurl\.com/|t\.me/|wa\.me/|linktr\.ee/|cutt\.ly/|rb\.gy/|shorturl\.at/|is\.gd/)")
SHIELD_STEPS = {
    "hide": "open the reply -> More (...) -> Hide reply -> confirm; reload: it's under Hidden replies = done; already hidden = already_clear (no click). Only on replies in your own posts' conversations.",
    "mute": "open the author's profile -> More (...) -> Mute @handle; reload shows Unmute = done; already muted = already_clear (no click).",
    "block": "only when the owner explicitly chose Block for these: profile -> More (...) -> Block @handle -> confirm; reload shows Blocked; already blocked = already_clear.",
}


def _shield_norm(t):
    return " ".join(_toks(t))


def shield_preview(replies, owner_id, owner_h, users=None, following_ids=None, rules=None, today_ms=None):
    r = dict(rules or {})
    users = users or {}
    act_pref = r.get("action") or "hide"
    if act_pref not in ("hide", "mute", "block"):
        act_pref = "hide"
    min_score = int(r.get("min_score") or SHIELD_MIN_SCORE)
    block_min = int(r.get("block_min_score") or SHIELD_BLOCK_MIN)
    keep_h = {_hl(h) for h in r.get("keep_handles") or []}
    keep_i = {str(i) for i in r.get("keep_ids") or []}
    fol = {str(i) for i in following_ids} if following_ids is not None else None
    texts = {}
    for x in replies:
        k = _shield_norm(x.get("text"))
        if len(k) >= 12:
            texts.setdefault(k, set()).add(str(x.get("author_id") or ""))
    kept = {"keep_list": 0, "you_follow": 0, "yours": 0, "low_score": 0, "not_reply": 0}
    items = []
    for x in replies:
        i = str(x.get("id") or "")
        if not X.ID_RE.match(i):
            continue
        aid = str(x.get("author_id") or "")
        u = users.get(aid) or {}
        h = _h(x.get("username") or u.get("username"))
        if aid == str(owner_id) or _hl(h) == _hl(owner_h):
            kept["yours"] += 1; continue
        if str(x.get("in_reply_to_user_id") or "") not in ("", str(owner_id)) and not x.get("mentions_owner"):
            kept["not_reply"] += 1; continue
        if aid in keep_i or _hl(h) in keep_h:
            kept["keep_list"] += 1; continue
        if fol is not None and aid in fol:
            kept["you_follow"] += 1; continue
        t = str(x.get("text") or "")
        pts, why = 0, []
        if SHIELD_SPAM_RE.search(t):
            pts += 3; why.append("spam wording")
        if SHIELD_LINK_RE.search(t + " " + " ".join(str(u2.get("expanded_url") or "") for u2 in ((x.get("entities") or {}).get("urls") or []))):
            pts += 2; why.append("short or chat link")
        k = _shield_norm(t)
        if len(k) >= 12 and len(texts.get(k, ())) >= 2:
            pts += 2; why.append("same text from other accounts")
        if len(re.findall(r"(?<!\w)@\w+", t)) >= 4:
            pts += 1; why.append("tags many accounts")
        if not _toks(t) and t.strip():
            pts += 1; why.append("emoji only")
        acct = {"posts": (u.get("public_metrics") or {}).get("tweet_count"), "followers": (u.get("public_metrics") or {}).get("followers_count"),
                "following": (u.get("public_metrics") or {}).get("following_count"), "created_at": u.get("created_at"),
                "most_recent_tweet_id": u.get("most_recent_tweet_id")}
        if "description" in u:
            acct["bio"] = u.get("description")
        acct = X._merge_activity({"handle": h}, {k2: v for k2, v in acct.items() if v is not None})
        sg = X.bot_signals(acct, today_ms=today_ms)
        if sg["score"] >= 4:
            pts += 2; why.append("account looks like a bot")
        elif sg["score"] >= 2:
            pts += 1; why.append("thin account")
        if pts < min_score:
            kept["low_score"] += 1; continue
        own_conv = bool(x.get("own_conversation")) or str(x.get("in_reply_to_user_id") or "") == str(owner_id)
        act = act_pref
        if act == "block" and pts < block_min:
            act = "hide" if own_conv else "mute"
        if act == "hide" and not own_conv:
            act = "mute"
        items.append({"id": i, "author_id": aid, "h": h, "text": _snip(t, 100), "score": pts, "why": why, "action": act,
                      "url": ("https://x.com/" + h + "/status/" + i) if h else "https://x.com/i/web/status/" + i})
    items.sort(key=lambda z: (-z["score"], z["id"]))
    if r.get("cap"):
        items = items[: int(r["cap"])]
    keys = [f"{z['id']}:{z['action']}:{z['author_id']}" for z in items]
    n = {a: sum(1 for z in items if z["action"] == a) for a in ("hide", "mute", "block")}
    return {"ok": True, "v": GUARD_VERSION, "lane": SHIELD_LANE, "mode": "free", "total": len(replies), "doomed": len(items),
            "hide": n["hide"], "mute": n["mute"], "block": n["block"], "kept": kept, "sample": items[:50], "items": items,
            "rules": {"action": act_pref, "min_score": min_score, "block_min_score": block_min},
            "note": "Signals, not proof. Real people can match some, so look over the list and Keep anyone you know. Nothing happens without your Approve.",
            "ids_sha256": X.lane_ids_sha256(keys)}


def _plan_gate(a, lane, keys, signed_in, extra_counts=(), allow_fixture=False):
    if not a:
        return "no_approval"
    if a.get("lane") != lane:
        return "wrong_lane"
    if a.get("mode") != "free":
        return "free_lane_only"
    if a.get("fixture") and not allow_fixture:
        return "fixture_only"
    if a.get("source") != "owner_chat":
        return "not_owner_chat"
    if signed_in is not None and _hl(a.get("handle")) != _hl(signed_in):
        return "wrong_account"
    if a.get("ids_sha256") != X.lane_ids_sha256(keys):
        return "list_changed"
    if int(a.get("count") if a.get("count") is not None else -1) != len(keys):
        return "count_mismatch"
    for name, n in extra_counts:
        if int(a.get(name) or 0) != n:
            return name.replace("_count", "") + "_not_approved"
    if a.get("kind") != "run":
        return "bad_kind"
    return "ok"



RING_SLOP_RE = re.compile(r"(?i)\b(great point|so true|this is huge|couldn't agree more|spot on|well said|100% agree|underrated take|facts|this right here|game changer|love this perspective)\b")


def _ring_tokens(t):
    t = re.sub(r"https?://\S+|@\w+", " ", str(t or "").lower())
    return set(re.findall(r"[a-z0-9']{3,}", t))


def reply_rings(replies, owner_id, owner_h, users=None, following_ids=None, window_sec=180, today_ms=None):
    """1.2.52 opt-in coordinated AI reply-ring detector (~10-15 X reads across recent threads).
    Clusters non-followed accounts showing tight-window co-replies, high text/template similarity,
    mutual-reply links, or newly-active/verified-low-follower overlap. Strictly labeled as signals, not proof."""
    users = users or {}
    fol = set(str(x) for x in (following_ids or ()))
    oid = str(owner_id or "")
    oh = _hl(owner_h)
    now_ms = today_ms or int(_now().timestamp() * 1000)

    by_thread = {}
    by_user = {}
    kept = []
    for r in (replies or []):
        aid = str(r.get("author_id") or "")
        u = users.get(aid) or r.get("author") or {}
        h = _h(u.get("username") or r.get("author_username") or "")
        if not aid or aid == oid or (oh and _hl(h) == oh) or aid in fol:
            continue
        cid = str(r.get("conversation_id") or r.get("in_reply_to_status_id") or "thread")
        ms = _post_ms(r)
        text = _post_text(r)
        rec = {
            "id": str(r.get("id") or ""),
            "aid": aid,
            "h": h or aid,
            "cid": cid,
            "ms": ms,
            "text": text,
            "toks": _ring_tokens(text),
            "in_reply_to_user_id": str(r.get("in_reply_to_user_id") or ""),
            "url": f"https://x.com/{h}/status/{r.get('id')}" if (h and r.get("id")) else "",
            "u": u,
        }
        kept.append(rec)
        by_thread.setdefault(cid, []).append(rec)
        by_user.setdefault(aid, []).append(rec)

    pair_reasons = {}
    pair_threads = {}
    def add_edge(a, b, reason, cid):
        if a == b:
            return
        k = (a, b) if a < b else (b, a)
        pair_reasons.setdefault(k, set()).add(reason)
        pair_threads.setdefault(k, set()).add(cid)

    for cid, lst in by_thread.items():
        lst.sort(key=lambda x: x["ms"] or 0)
        for i in range(len(lst)):
            a = lst[i]
            for j in range(i + 1, len(lst)):
                b = lst[j]
                if a["aid"] == b["aid"]:
                    continue
                if a["ms"] and b["ms"] and abs(b["ms"] - a["ms"]) <= window_sec * 1000:
                    add_edge(a["aid"], b["aid"], "tight-window co-replies", cid)
                if a["toks"] and b["toks"]:
                    inter = len(a["toks"] & b["toks"])
                    union = len(a["toks"] | b["toks"])
                    if union >= 3 and (inter / union) >= 0.55:
                        add_edge(a["aid"], b["aid"], "high text/template similarity", cid)
                if RING_SLOP_RE.search(a["text"]) and RING_SLOP_RE.search(b["text"]):
                    add_edge(a["aid"], b["aid"], "generic AI-slop praise templates", cid)
                if a["in_reply_to_user_id"] == b["aid"] or b["in_reply_to_user_id"] == a["aid"]:
                    add_edge(a["aid"], b["aid"], "mutual reply amplification", cid)

    all_aids = sorted(by_user.keys())
    for i in range(len(all_aids)):
        for j in range(i + 1, len(all_aids)):
            a_id, b_id = all_aids[i], all_aids[j]
            k = (a_id, b_id)
            if len(pair_threads.get(k, ())) >= 2:
                pair_reasons.setdefault(k, set()).add("repeated across multiple threads")

    acct_flags = {}
    for aid, recs in by_user.items():
        u = recs[0]["u"] or {}
        pm = u.get("public_metrics") if isinstance(u.get("public_metrics"), dict) else {}
        f_cnt = pm.get("followers_count")
        fl_cnt = pm.get("following_count")
        verified = bool(u.get("verified") or (u.get("verified_type") and str(u.get("verified_type")).lower() != "none"))
        created_ms = _post_ms({"created_at": u.get("created_at")}) if u.get("created_at") else 0
        flags = set()
        if verified and isinstance(f_cnt, int) and f_cnt < 500:
            flags.add("verified low-follower accounts")
        if created_ms and (now_ms - created_ms) < 180 * 86400 * 1000:
            flags.add("newly active accounts")
        if isinstance(f_cnt, int) and isinstance(fl_cnt, int) and fl_cnt > max(200, f_cnt * 4):
            flags.add("high following-to-follower ratio")
        acct_flags[aid] = flags

    parent = {}
    def find(x):
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    active_edges = []
    for (a, b), reasons in pair_reasons.items():
        thr = pair_threads.get((a, b), set())
        shared_flags = acct_flags.get(a, set()) & acct_flags.get(b, set())
        all_sig = set(reasons) | shared_flags
        if len(all_sig) >= 2 or len(thr) >= 2:
            union(a, b)
            active_edges.append((a, b, all_sig, thr))

    comps = {}
    for a, b, sigs, thr in active_edges:
        r = find(a)
        c = comps.setdefault(r, {"aids": set(), "signals": set(), "threads": set()})
        c["aids"].update((a, b))
        c["signals"].update(sigs)
        c["threads"].update(thr)

    clusters = []
    for idx, c in enumerate(sorted(comps.values(), key=lambda x: (-len(x["aids"]), -len(x["threads"]))), 1):
        if len(c["aids"]) < 2:
            continue
        handles = sorted({by_user[aid][0]["h"] for aid in c["aids"] if aid in by_user})
        samples = []
        for aid in sorted(c["aids"]):
            if aid in by_user and by_user[aid]:
                rec = by_user[aid][0]
                samples.append([rec["h"], _snip(rec["text"], 110), rec["url"]])
            if len(samples) >= 4:
                break
        clusters.append({
            "id": f"ring-{idx}",
            "label": f"Cluster {idx} ({len(handles)} accounts)",
            "accounts": handles[:12],
            "threads": len(c["threads"]),
            "signals": sorted(c["signals"])[:5],
            "samples": samples,
        })

    return {
        "ok": True,
        "v": GUARD_VERSION,
        "checkedThreads": len(by_thread),
        "checkedReplies": len(kept),
        "note": "Signals, not proof—nothing is hidden or muted until you approve.",
        "clusters": clusters[:5],
    }


def shield_plan(items, approval, done=(), pace="steady", actions_today=0, signed_in=None, allow_fixture=False):
    items = [it for it in items or [] if isinstance(it, dict)]
    keys = [f"{it.get('id')}:{it.get('action')}:{it.get('author_id') or ''}" for it in items]
    out = {"ok": False, "dry_run": True, "lane": SHIELD_LANE, "mode": "free", "planned": [], "skipped_done": 0, "stopped": None,
           "batch": X.LANE_BATCH, "gap_s": list(X.LANE_GAP_S)}
    if any(it.get("action") not in ("hide", "mute", "block") for it in items):
        gate = "bad_action"
    elif not items:
        gate = "nothing_planned"
    else:
        gate = _plan_gate(approval if isinstance(approval, dict) else None, SHIELD_LANE, keys, signed_in,
                          (("block_count", sum(1 for it in items if it["action"] == "block")),
                           ("mute_count", sum(1 for it in items if it["action"] == "mute"))), allow_fixture)
    out["gate"] = gate
    if gate != "ok":
        out["stopped"] = "refused"
        return out
    out["ok"] = True
    budget = max(0, X.DAILY_ACTIONS.get(pace, X.DAILY_ACTIONS["steady"]) - int(actions_today or 0))
    out["daily_budget_left"] = budget
    done = set(done or ())
    for it, key in zip(items, keys):
        if key in done or str(it.get("id")) in done:
            out["skipped_done"] += 1; continue
        if len(out["planned"]) >= budget:
            out["stopped"] = "daily_budget"; break
        out["planned"].append({"key": key, "id": str(it["id"]), "h": it.get("h"), "action": it["action"], "check_first": SHIELD_STEPS[it["action"]]})
    out["planned_count"] = len(out["planned"])
    return out


# ------------------------------------------------------------------ 5. bookmark before unlike (likes lane, off by default)
LIKES_BOOKMARK_LANE = "likes_bookmark"
BOOKMARK_STEP = ("open https://x.com/i/web/status/{id} -> the Bookmark icon is not filled: tap Bookmark -> reload: filled = bookmarked; "
                 "already filled = already_bookmarked (no click); post gone = not_reachable (it can't be bookmarked; keep the like, no unlike)")


def _like_ids(items):
    out = []
    for it in items or []:
        i = str(it.get("id") or it.get("tweetId") or "") if isinstance(it, dict) else str(it)
        if X.ID_RE.match(i):
            out.append(i)
    return list(dict.fromkeys(out))


def likes_bookmark_preview(items, pace="steady"):
    ids = _like_ids(items)
    per_day = X.DAILY_ACTIONS.get(pace, X.DAILY_ACTIONS["steady"])
    return {"ok": True, "v": GUARD_VERSION, "lane": LIKES_BOOKMARK_LANE, "count": len(ids), "ids_sha256": X.lane_ids_sha256(ids),
            "days": math.ceil(len(ids) / per_day) if ids else 0, "per_day": per_day, "default": "off",
            "note": ("Optional and off by default. Each chosen liked post is bookmarked first; it is unliked only after its bookmark is "
                     "confirmed. Bookmarking uses the same daily budget as unliking, so this doubles the time. Its own Approve, "
                     "separate from the likes Approve.")}


def likes_bookmark_plan(items, approval, done=(), pace="steady", actions_today=0, signed_in=None, allow_fixture=False):
    ids = _like_ids(items)
    out = {"ok": False, "dry_run": True, "lane": LIKES_BOOKMARK_LANE, "mode": "free", "planned": [], "skipped_done": 0, "stopped": None,
           "batch": X.LANE_BATCH, "gap_s": list(X.LANE_GAP_S)}
    gate = "nothing_planned" if not ids else _plan_gate(approval if isinstance(approval, dict) else None, LIKES_BOOKMARK_LANE, ids, signed_in, (), allow_fixture)
    out["gate"] = gate
    if gate != "ok":
        out["stopped"] = "refused"
        return out
    out["ok"] = True
    budget = max(0, X.DAILY_ACTIONS.get(pace, X.DAILY_ACTIONS["steady"]) - int(actions_today or 0))
    out["daily_budget_left"] = budget
    done = set(done or ())
    for i in ids:
        if i in done:
            out["skipped_done"] += 1; continue
        if len(out["planned"]) >= budget:
            out["stopped"] = "daily_budget"; break
        out["planned"].append({"key": i + ":bookmark", "id": i, "action": "bookmark", "check_first": BOOKMARK_STEP.format(id=i)})
    out["planned_count"] = len(out["planned"])
    return out


def likes_unlike_filter(ids, bookmark_log_rows, bookmark_on=True):
    """Which likes may be unliked now. With bookmark-first on, only ids whose bookmark is confirmed (bookmarked or
    already_bookmarked); anything else is held (never unliked in this run) and goes to the failure tray."""
    ids = _like_ids(ids)
    if not bookmark_on:
        return {"ok": True, "unlike": ids, "held": [], "held_reason": {}}
    st = {}
    for r in bookmark_log_rows or []:
        if isinstance(r, dict) and r.get("id"):
            st[str(r["id"])] = r.get("result")
    ok = [i for i in ids if st.get(i) in ("bookmarked", "already_bookmarked")]
    held = [i for i in ids if i not in ok]
    return {"ok": True, "unlike": ok, "held": held, "held_reason": {i: (st.get(i) or "not_bookmarked_yet") for i in held}}


# ------------------------------------------------------------------ Page data (LOADED_GUARD) per account
GUARD_PAGE_MAX = 17500


def _as_of(path, v):
    """The saved check date, else the file's own date (box-local, the owner's zone)."""
    if v:
        return str(v)[:16]
    try:
        return datetime.fromtimestamp(os.path.getmtime(path)).strftime("%Y-%m-%d")
    except OSError:
        return ""


def page_data(sd):
    g = os.path.join(sd, "guard")
    d = {"v": GUARD_VERSION}
    p = _rj(os.path.join(g, "payout.json"), None)
    if isinstance(p, dict) and p.get("rows"):
        d["payout"] = {"line": p.get("line", ""), "plan": p.get("plan", ""), "asOf": p.get("as_of", ""),
                       "rows": [[str(r[0]), str(r[1]), r[2], r[3]] for r in p["rows"]][:6],
                       "counts": [[PAYOUT_KIND_LABEL.get(k, k), n] for k, n in sorted((p.get("counts") or {}).items(), key=lambda kv: -kv[1])],
                       "causes": [[c["id"], c["d"], PAYOUT_KIND_LABEL.get(c["k"], c["k"]), c["why"], c["text"], c["src"]] for c in (p.get("causes") or [])[:40]],
                       "more": max(0, len(p.get("causes") or []) - 40), "checks": p.get("checks") or [], "checked": int(p.get("posts_checked") or 0)}
    r = _rj(os.path.join(g, "reach.json"), None)
    if isinstance(r, dict):
        d["reach"] = {"ready": bool(r.get("ready")), "wait": r.get("wait", ""), "run": r.get("run"), "before": r.get("before"), "after": r.get("after"),
                      "rows": r.get("rows") or [], "also": r.get("also") or [], "window": int(r.get("window") or 28)}
    c = _rj(os.path.join(g, "clones.json"), None)
    if isinstance(c, dict):
        d["clones"] = {"checked": int(c.get("checked") or 0), "asOf": _as_of(os.path.join(g, "clones.json"), c.get("as_of")),
                       "rows": [[x["h"], x["name"], x["lvl"], "; ".join(x["why"]), x["url"]] for x in (c.get("rows") or [])[:25]]}
        oh_ = (_rj(os.path.join(sd, "account.json"), {}) or {}).get("handle") or ""
        d["clones"]["forms"] = [{"h": f["h"], "n": i + 1, "f": [[str(k), X.mask_ssn(str(v))[:700]] for k, v in f["fields"]]}
                                for i, f in enumerate(clone_report_fields((c.get("rows") or [])[:6], oh_))]
    t = _rj(os.path.join(g, "thieves.json"), None)
    if isinstance(t, dict):
        def segs(v, n=320):
            out, used = [], 0
            for x in v or []:
                if used >= n:
                    break
                txt = X.mask_ssn(str(x[0]))[: n - used]
                used += len(txt)
                out.append([txt, 1 if x[1] else 0])
            return out
        d["thieves"] = {"checked": int(t.get("checked") or 0), "posts": int(t.get("posts") or 0), "asOf": _as_of(os.path.join(g, "thieves.json"), t.get("as_of")),
                        "excluded": sum(int(v) for v in (t.get("excluded") or {}).values()),
                        "thieves": int(t.get("thieves") or 0), "accounts": int(t.get("accounts") or 0),
                        "repeat": [[o["h"], o["n"], o["best"]] for o in (t.get("repeat") or [])[:10]],
                        "rows": [{"h": x["h"], "pct": x["pct"], "lvl": x["lvl"], "first": x["first"], "u": x["url"], "mu": x["my_url"],
                                  "mt": x.get("mine_t") or x.get("mine_d", ""), "tt": x.get("theirs_t") or x.get("theirs_d", ""),
                                  "hm": segs(x.get("hl_mine") or [[x.get("mine", ""), 0]]), "ht": segs(x.get("hl_theirs") or [[x.get("theirs", ""), 0]]),
                                  "c": 1 if x.get("counted") else 0, "lk": 1 if x.get("look") else 0, "w": x.get("why_not", ""), "lang": x.get("lang", ""),
                                  "img": x.get("img"), "ih": x.get("img_how", ""), "ev": evidence_text(x, "")[:1200] if x.get("counted") else ""}
                                 for x in sorted(t.get("rows") or [], key=lambda x: (not x.get("counted"), not x.get("look")))[:12]]}
    if "thieves" in d:  # 1.2.51: copy-ready answers for X's copyright form, one per copying account (the owner submits)
        ev = _rj(os.path.join(g, "evidence.json"), None)
        forms = ev.get("forms") if isinstance(ev, dict) and isinstance(ev.get("forms"), list) else report_fields([x for x in (t.get("rows") or []) if x.get("counted")])
        d["thieves"]["forms"] = [{"h": f["h"], "n": f["n"], "f": [[str(k), X.mask_ssn(str(v))[:700]] for k, v in f["fields"]]} for f in forms[:8]]
    L = report_links()
    lc = _rj(os.path.join(g, "report_links_check.json"), None)
    clf = (lc.get("forms") or {}) if isinstance(lc, dict) else {}
    def link(kind):
        c = clf.get(kind) or {}
        return {"url": c.get("use") or "", "status": c.get("status") or "unchecked", "line": c.get("line") or "Form link not checked yet"}
    d["links"] = {"copyright": link("copyright"), "impersonation": link("impersonation"), "lastVerified": L.get("last_verified", ""),
                  "verifiedHow": "browser-verified" if "browser-verified" in str(L.get("verified_how") or "") else ""}
    s = _rj(os.path.join(g, "shield.json"), None)
    if isinstance(s, dict):
        d["shield"] = {"checked": int(s.get("total") or 0), "hide": int(s.get("hide") or 0), "mute": int(s.get("mute") or 0), "block": int(s.get("block") or 0),
                       "asOf": _as_of(os.path.join(g, "shield.json"), s.get("as_of")), "rows": [[x["h"], x["score"], ", ".join(x["why"]), x["action"], x["url"], x["text"]] for x in (s.get("sample") or [])[:15]]}
    rr = _rj(os.path.join(g, "reply_rings.json"), None)
    if isinstance(rr, dict) and rr.get("ok"):
        d.setdefault("shield", {"checked": 0, "hide": 0, "mute": 0, "block": 0, "asOf": "", "rows": []})
        d["shield"]["rings"] = {
            "checkedThreads": int(rr.get("checkedThreads") or 0),
            "checkedReplies": int(rr.get("checkedReplies") or 0),
            "asOf": _as_of(os.path.join(g, "reply_rings.json"), rr.get("as_of")),
            "clusters": (rr.get("clusters") or [])[:3],
        }
    # keep under one small EditCanvas: trim the longest lists first
    def size():
        return len(json.dumps(d, ensure_ascii=False))
    if size() > GUARD_PAGE_MAX and "clones" in d and len(d["clones"].get("forms") or []) > 3:
        d["clones"]["forms"] = d["clones"]["forms"][:3]
    for key, sub, keep in (("payout", "causes", 20), ("thieves", "rows", 8), ("thieves", "forms", 4), ("shield", "rows", 8), ("clones", "rows", 12), ("payout", "causes", 8), ("thieves", "rows", 5),
                           ("thieves", "forms", 2), ("thieves", "rows", 3), ("payout", "causes", 4), ("thieves", "forms", 1)):
        if size() <= GUARD_PAGE_MAX:
            break
        if key in d and len(d[key].get(sub) or []) > keep:
            if key == "payout":
                d[key]["more"] = d[key].get("more", 0) + len(d[key][sub]) - keep
            if key == "thieves" and sub == "rows":  # drop plain "not counted" rows before counted ones and "Worth a look"
                rows_ = d[key][sub]
                drop = [i for i in range(len(rows_) - 1, -1, -1) if not rows_[i].get("c") and not rows_[i].get("lk")]
                drop += [i for i in range(len(rows_) - 1, -1, -1) if i not in drop and rows_[i].get("c")]
                drop += [i for i in range(len(rows_) - 1, -1, -1) if i not in drop]  # "Worth a look" rows go last
                gone = set(drop[:max(0, len(rows_) - keep)])
                d[key][sub] = [x for i, x in enumerate(rows_) if i not in gone]
            else:
                d[key][sub] = d[key][sub][:keep]
    for key, sub in (("clones", "forms"), ("thieves", "forms"), ("shield", "rows"), ("clones", "rows"), ("thieves", "rows"), ("payout", "causes")):  # hard cap
        while size() > GUARD_PAGE_MAX and key in d and d[key].get(sub):
            rows_ = d[key][sub]
            if key == "thieves" and sub == "rows":
                idx = next((i for i in range(len(rows_) - 1, -1, -1) if not rows_[i].get("c") and not rows_[i].get("lk")),
                           next((i for i in range(len(rows_) - 1, -1, -1) if rows_[i].get("c")), len(rows_) - 1))
                d[key][sub] = rows_[:idx] + rows_[idx + 1:]
            else:
                d[key][sub] = rows_[:-1]
    return d


def summary(sd):
    """Light counts for the account pill view (no text)."""
    d = page_data(sd)
    o = {}
    if "clones" in d:
        o["clones"] = len([r for r in d["clones"]["rows"] if r[2] == "Strong"])
    if "thieves" in d:
        o["thieves"] = int(d["thieves"].get("thieves") or 0)
    if "payout" in d:
        o["payout"] = d["payout"]["line"][:60]
    return o


def page_edit(sd, canvas_src):
    d = page_data(sd)
    expr = X._ts_value(d)
    e = X._const_edit(canvas_src, "LOADED_GUARD", expr)
    return {"ok": True, "edits": [{"old_string": e["old_string"], "new_string": e["new_string"]}], "bytes": len(json.dumps(e, ensure_ascii=False))}


# ------------------------------------------------------------------ CLI
def _state(a):
    sd = a.state
    if not sd and getattr(a, "home", None) and getattr(a, "handle", None):
        import xpc_accounts as XA
        sd = XA.state_dir(a.home, a.handle)
        if not sd:
            raise ValueError("no account @" + _h(a.handle) + " on this computer")
    if not sd:
        sd = X.DEFAULT_STATE_DIR
    return sd


def _stamp(d, now=None):
    d["as_of"] = _now(now).astimezone(X.TZ).date().isoformat()
    return d


def cli(argv):
    import argparse
    ap = argparse.ArgumentParser(prog="xpc_core.py guard")
    sub = ap.add_subparsers(dest="cmd", required=True)
    def st(p):
        p.add_argument("--state", help="this account's state folder (default: account #1)")
        p.add_argument("--home"); p.add_argument("--handle", help="with --home: use this account's folder")
    p = sub.add_parser("payout"); st(p)
    p.add_argument("--plan"); p.add_argument("--verified-followers", type=int); p.add_argument("--verified-imp", type=int)
    p.add_argument("--notes", help="JSON {checked, noted:[ids]} from a read-only Community Notes check")
    p.add_argument("--me", help="get_users_me JSON from the owner's own X connection (subscription_type, verified_followers_count)")
    p.add_argument("--live", help="get_users_posts JSON with post.fields paid_partnership,possibly_sensitive (optional)")
    p = sub.add_parser("reach"); st(p); p.add_argument("--window", type=int, default=28)
    p = sub.add_parser("copycat-queries"); st(p); p.add_argument("--name", default=""); p.add_argument("--top", type=int, default=15)
    p.add_argument("--budget", type=int, default=20, help="most X reads this check may use (default 20)")
    p.add_argument("--translate", nargs="*", default=[], help="optional, off by default: language codes for translated copies (es pt fr de ja hi)")
    p = sub.add_parser("copycat-clones"); st(p)
    p.add_argument("--owner", required=True, help="owner's user object JSON"); p.add_argument("--candidates", nargs="+", required=True)
    p.add_argument("--allow", nargs="*", default=[])
    p = sub.add_parser("copycat-thieves"); st(p)
    p.add_argument("--owner-id", required=True); p.add_argument("--results", required=True, help="JSON {post_id: X search page or rows}, or a folder of <post_id>.json pages")
    p.add_argument("--owner-name", default="", help="the owner's full name for the report fields (else left for them)")
    p.add_argument("--allow", nargs="*", default=[]); p.add_argument("--min-pct", type=int, default=70)
    p.add_argument("--translations", help="optional: JSON {post_id: {lang: owner text in that language}}")
    p.add_argument("--images", help="optional, off by default: JSON {owner: {post_id: hash}, theirs: {copy_id: hash}} from guard image-hash")
    p.add_argument("--evidence-out", help="write the evidence pack (one block per counted copy) here")
    p = sub.add_parser("avatar-hash"); p.add_argument("image")
    p = sub.add_parser("image-hash", help="hash a post photo the bot saved (image check option); --variants for the owner's own photo")
    p.add_argument("image"); p.add_argument("--variants", action="store_true")
    p = sub.add_parser("report-link-check", help="check the report form links (right before Prepare report or the browser pre-fill; weekly with --weekly)")
    p.add_argument("--state"); p.add_argument("--home"); p.add_argument("--handle")
    p.add_argument("--kind", nargs="*", default=["copyright", "impersonation"])
    p.add_argument("--observed", help="optional: page(s) saved from the bot's browser, JSON {kind: {status, final_url, body}}")
    p.add_argument("--browser-result", default="", choices=["", "live", "dead", "changed"], help="what the bot saw in its own browser when the script got 'unsure'")
    p.add_argument("--confirmed-url", default="", help="a replacement form URL found in X's help center, used only if it checks out live")
    p.add_argument("--weekly", action="store_true", help="the once-a-week check: skipped unless 7 days passed since the last weekly run")
    p = sub.add_parser("report-links", help="the report links data file (URLs, expected choices and labels, last_verified)")
    p = sub.add_parser("shield-preview"); st(p)
    p.add_argument("--replies", required=True); p.add_argument("--owner-id", required=True)
    p.add_argument("--following"); p.add_argument("--rules"); p.add_argument("--reply-rings", action="store_true", help="also run opt-in coordinated reply-ring check")
    p = sub.add_parser("reply-rings", help="1.2.52 opt-in coordinated AI reply-ring detector (signals, not proof)"); st(p)
    p.add_argument("--replies", required=True); p.add_argument("--owner-id", required=True)
    p.add_argument("--following"); p.add_argument("--window-sec", type=int, default=180)
    p = sub.add_parser("shield-plan"); st(p)
    p.add_argument("--signed-in", required=True); p.add_argument("--log"); p.add_argument("--pace", default="steady"); p.add_argument("--actions-today", type=int, default=0)
    p = sub.add_parser("likes-bookmark-preview"); st(p); p.add_argument("--items", required=True); p.add_argument("--pace", default="steady")
    p = sub.add_parser("likes-bookmark-plan"); st(p)
    p.add_argument("--items", required=True); p.add_argument("--signed-in", required=True); p.add_argument("--log")
    p.add_argument("--pace", default="steady"); p.add_argument("--actions-today", type=int, default=0)
    p = sub.add_parser("likes-unlike-filter"); st(p); p.add_argument("--items", required=True); p.add_argument("--off", action="store_true")
    p = sub.add_parser("page-edit"); st(p); p.add_argument("--canvas", required=True); p.add_argument("--apply", action="store_true")
    p = sub.add_parser("summary"); st(p)
    p = sub.add_parser("selftest")
    a = ap.parse_args(argv)
    if a.cmd == "selftest":
        selftest(); print(json.dumps({"ok": True, "guard": GUARD_VERSION, "selftest": "ok"})); return 0
    if a.cmd == "report-links":
        print(json.dumps(report_links(), ensure_ascii=False)); return 0
    if a.cmd == "report-link-check":
        sd_ = _state(a) if (a.state or a.home or a.handle) else None
        obs = _rj(a.observed, None) if a.observed else None
        r = report_link_check(sd_, tuple(a.kind), observed=obs, confirmed_url=a.confirmed_url, weekly=a.weekly, browser_result=a.browser_result)
        print(json.dumps(r, ensure_ascii=False)); return 0
    if a.cmd == "avatar-hash":
        print(json.dumps({"ok": True, "avatar_hash": avatar_hash(a.image)})); return 0
    if a.cmd == "image-hash":
        print(json.dumps({"ok": True, "variants": image_variants(a.image)} if a.variants else {"ok": True, "hash": image_hash(a.image)})); return 0
    sd = _state(a)
    gd = os.path.join(sd, "guard")
    def logrows(path):
        out = []
        if path and os.path.exists(path):
            for l in open(path, encoding="utf-8"):
                try:
                    out.append(json.loads(l))
                except ValueError:
                    pass
        return out
    if a.cmd == "payout":
        me = _rj(a.me, None) if a.me else None
        if me is not None and getattr(a, "handle", None):
            md = me.get("data", me) if isinstance(me, dict) else {}
            if _hl(md.get("username")) and _hl(md.get("username")) != _hl(a.handle):
                raise ValueError("that X read is for @" + _h(md.get("username")) + ", not @" + _h(a.handle))
        live = None
        if a.live:
            lr, _u = _rows(a.live)
            live = {str(x.get("id")): x for x in lr if x.get("id")}
        r = _stamp(payout(sd, a.plan, a.verified_followers, a.verified_imp, a.notes, handle=a.handle or "", me=me, live=live))
        _wj(os.path.join(gd, "payout.json"), r)
        print(json.dumps({k: r[k] for k in ("ok", "line", "plan", "counts", "posts_checked")} | {"causes": len(r["causes"])})); return 0
    if a.cmd == "reach":
        r = _stamp(reach(sd, a.window))
        _wj(os.path.join(gd, "reach.json"), r)
        print(json.dumps({k: r.get(k) for k in ("ok", "ready", "wait", "run", "rows")})); return 0
    if a.cmd == "copycat-queries":
        posts = X._read_posts(os.path.join(sd, "posts.jsonl")) if os.path.exists(os.path.join(sd, "posts.jsonl")) else []
        h = a.handle or (_rj(os.path.join(sd, "account.json"), {}) or {}).get("handle") or ""
        q = copycat_queries(posts, h, a.name, a.top, a.budget, a.translate)
        _wj(os.path.join(gd, "queries.json"), q)  # the one-click "Check for copies" runs these, then copycat-thieves
        print(json.dumps(q, ensure_ascii=False)); return 0
    if a.cmd == "copycat-clones":
        owner = _rj(a.owner, {})
        owner = owner.get("data", owner) if isinstance(owner, dict) else {}
        cands = []
        for f in a.candidates:
            rows, users = _rows(f)
            cands += rows + list(users.values())
        own = _own_handles(a)
        r = _stamp(copycat_clones(owner, cands, own, a.allow))
        _wj(os.path.join(gd, "clones.json"), r)
        _wj(os.path.join(gd, "clone_forms.json"), {"forms": clone_report_fields(r["rows"], owner.get("username") or a.handle or ""), "note": IMP_NOTE})
        print(json.dumps({k: r[k] for k in ("ok", "checked", "strong", "possible")} | {"top": [[x["h"], x["lvl"], x["score"]] for x in r["rows"][:10]]})); return 0
    if a.cmd == "copycat-thieves":
        posts = X._read_posts(os.path.join(sd, "posts.jsonl")) if os.path.exists(os.path.join(sd, "posts.jsonl")) else []
        if os.path.isdir(a.results):  # one file per checked post: <post_id>.json
            raw = {os.path.splitext(f)[0]: _rj(os.path.join(a.results, f), {}) for f in sorted(os.listdir(a.results)) if f.endswith(".json")}
        else:
            raw = _rj(a.results, {})
        results, users = {}, {}
        for pid, pg in (raw.items() if isinstance(raw, dict) else []):
            pages = pg if isinstance(pg, list) and pg and isinstance(pg[0], dict) and "data" in pg[0] else [pg]
            rows = []
            for one in pages:
                if isinstance(one, dict):
                    for u in ((one.get("includes") or {}).get("users") or []):
                        users[str(u.get("id"))] = u
                    rows += [x for x in one.get("data") or [] if isinstance(x, dict)]
                elif isinstance(one, list):
                    rows += [x for x in one if isinstance(x, dict)]
            results[str(pid)] = [_norm_post(x) for x in rows]
        h = a.handle or (_rj(os.path.join(sd, "account.json"), {}) or {}).get("handle") or ""
        tr = _rj(a.translations, {}) if a.translations else None
        im = _rj(a.images, {}) if a.images else None
        r = _stamp(copycat_thieves(posts, results, h, a.owner_id, users, _own_handles(a), a.allow, a.min_pct, translations=tr, images=im))
        _wj(os.path.join(gd, "thieves.json"), r)
        ev = evidence_pack(r, h, owner_name=a.owner_name)
        _wj(a.evidence_out or os.path.join(gd, "evidence.json"), ev)
        print(json.dumps({k: r[k] for k in ("ok", "checked", "posts", "thieves", "accounts", "older", "excluded")} | {"repeat": [[o["h"], o["n"]] for o in r["repeat"]], "evidence": ev["n"]})); return 0
    if a.cmd == "reply-rings":
        reps, us = _rows(a.replies)
        fol = _rj(a.following, []) if a.following else []
        h = a.handle or (_rj(os.path.join(sd, "account.json"), {}) or {}).get("handle") or ""
        r = _stamp(reply_rings(reps, a.owner_id, h, users=us, following_ids=fol, window_sec=a.window_sec))
        _wj(os.path.join(gd, "reply_rings.json"), r)
        print(json.dumps({k: r[k] for k in ("ok", "checkedThreads", "checkedReplies", "note")} | {"clusters": len(r["clusters"])})); return 0
    if a.cmd == "shield-preview":
        rows, users = _rows(a.replies)
        fol = None
        if a.following:
            fr, fu = _rows(a.following)
            fol = [str(x.get("id")) for x in fr + list(fu.values()) if x.get("id")]
        rules = _rj(a.rules, {}) if a.rules else {}
        h = a.handle or (_rj(os.path.join(sd, "account.json"), {}) or {}).get("handle") or ""
        r = _stamp(shield_preview(rows, a.owner_id, h, users, fol, rules))
        _wj(os.path.join(gd, "shield.json"), r)
        _wj(os.path.join(gd, "shield_items.json"), {"items": r["items"], "ids_sha256": r["ids_sha256"]})
        print(json.dumps({k: r[k] for k in ("ok", "total", "doomed", "hide", "mute", "block", "kept", "ids_sha256")})); return 0
    if a.cmd == "shield-plan":
        items = (_rj(os.path.join(gd, "shield_items.json"), {}) or {}).get("items") or []
        appr = _rj(os.path.join(gd, "approved_shield.json"), None)
        done = {str(r.get("key")) for r in logrows(a.log or os.path.join(gd, "shield_log.jsonl")) if r.get("result") in ("done", "already_clear", "not_reachable")}
        r = shield_plan(items, appr, done, a.pace, a.actions_today, a.signed_in)
        print(json.dumps(r)); return 0 if r["ok"] else 3
    if a.cmd == "likes-bookmark-preview":
        items = _rows(a.items)[0] if not a.items.endswith(".txt") else [{"id": l.strip()} for l in open(a.items) if l.strip()]
        r = likes_bookmark_preview(items, a.pace)
        _wj(os.path.join(gd, "likes_bookmark_items.json"), {"ids": _like_ids(items), "ids_sha256": r["ids_sha256"]})
        print(json.dumps(r)); return 0
    if a.cmd == "likes-bookmark-plan":
        items = _rows(a.items)[0]
        appr = _rj(os.path.join(gd, "approved_likes_bookmark.json"), None)
        done = {str(r.get("id")) for r in logrows(a.log or os.path.join(gd, "likes_bookmark_log.jsonl")) if r.get("result") in ("bookmarked", "already_bookmarked", "not_reachable")}
        r = likes_bookmark_plan(items, appr, done, a.pace, a.actions_today, a.signed_in)
        print(json.dumps(r)); return 0 if r["ok"] else 3
    if a.cmd == "likes-unlike-filter":
        items = _rows(a.items)[0]
        r = likes_unlike_filter(items, logrows(os.path.join(gd, "likes_bookmark_log.jsonl")), not a.off)
        print(json.dumps(r)); return 0
    if a.cmd == "summary":
        print(json.dumps(summary(sd))); return 0
    if a.cmd == "page-edit":
        src = open(a.canvas, encoding="utf-8").read()
        r = page_edit(sd, src)
        if a.apply:
            s2 = src
            for e in r["edits"]:
                assert s2.count(e["old_string"]) == 1
                s2 = s2.replace(e["old_string"], e["new_string"], 1)
            open(a.canvas, "w", encoding="utf-8").write(s2)
        print(json.dumps(r, ensure_ascii=False)); return 0
    return 2


def _own_handles(a):
    if not getattr(a, "home", None):
        return ()
    try:
        import xpc_accounts as XA
        return tuple(x.get("handle") for x in XA.load(a.home).get("accounts") or [] if isinstance(x, dict))
    except Exception:
        return ()


def cli_safe(argv):
    try:
        return cli(argv)
    except SystemExit as e:
        return int(e.code or 0) if isinstance(e.code, int) else 2
    except Exception as e:  # never a traceback for the owner; one JSON line
        print(json.dumps({"ok": False, "error": type(e).__name__, "note": X.mask_ssn(str(e))[:200]}))
        return 1


def _synth_thief_set():
    """Labeled synthetic set: (owner posts, results, expected counted ids). Used by selftest and the precision/recall report."""
    base = 1900000000000000000
    def sid(k):
        return str(base + k * (1 << 22) * 1000 * 3600)
    own = [{"id": sid(10), "type": "post", "text": "Took the old truck up the mountain road at dawn and the fog was sitting in the valley like milk in a bowl"},
           {"id": sid(20), "type": "post", "text": "Nobody tells you that fixing a fence with your dad is mostly standing around holding a post while he thinks out loud"},
           {"id": sid(30), "type": "post", "text": "The best part of a snow day is the quiet. No trucks, no dogs, just the furnace clicking on and off all afternoon"}]
    oh, oid = "Owner_Acct", "111"
    def r(k, t, a="900", **kw):
        d = {"id": sid(k), "text": t, "author_id": a, "username": "user" + a}
        d.update(kw)
        return d
    t0, t1, t2 = own[0]["text"], own[1]["text"], own[2]["text"]
    res = {own[0]["id"]: [
        r(11, t0, "901"),                                                     # exact copy           -> counted
        r(12, t0.replace("truck", "jeep"), "902"),                          # 1 word changed       -> counted
        r(13, t0.replace("old truck", "old ford").replace("dawn", "sunrise") + " 🔥", "903"),  # 2-3 words changed -> counted
        r(14, "lol " + t0.lower() + " #mountains", "904"),                    # prefix/hashtag       -> counted
        r(15, t0 + " (via @Owner_Acct)", "905"),                              # credited             -> excluded
        r(16, "RT @Owner_Acct: " + t0, "906", referenced_tweets=[{"type": "retweeted", "id": own[0]["id"]}]),  # repost -> excluded
        r(17, t0, "907", referenced_tweets=[{"type": "quoted", "id": own[0]["id"]}]),  # quote of the owner's post -> excluded
        r(18, "Drove up the mountain this morning, fog everywhere in the valley, beautiful", "908"),  # paraphrase -> not close
        r(5, t0, "909"),                                                      # older than the owner's -> not counted
    ], own[1]["id"]: [
        r(21, t1.upper() + "!!!", "911"),                                     # case and punctuation -> counted
        r(22, "Nobody tells you that fixing a fence", "912"),                 # short fragment       -> too short
        r(23, t1, "913", in_reply_to_user_id=oid),                            # reply to the owner   -> excluded
        r(24, t1.replace("your dad", "your old man"), "914"),               # few words changed    -> counted
        r(25, t1, oid),                                                       # the owner's own      -> excluded
    ], own[2]["id"]: [
        r(31, "The best part of a snow day is the quiet. Then the kids wake up and it is chaos until bedtime, every single time", "921"),  # half copy -> not counted
        r(32, t2.replace("furnace", "heater").replace("afternoon", "day"), "922"),  # 2 words -> counted
    ]}
    expect = {sid(11), sid(12), sid(13), sid(14), sid(21), sid(24), sid(32)}
    return own, res, oh, oid, expect


def _synth_clone_set():
    owner = {"id": "111", "username": "John_wintersIV", "name": "John Winters", "description": "Dad, fence fixer, snow day fan. Bonners Ferry. Posts about trucks and weather.",
             "profile_image_url": "https://pbs.twimg.com/profile_images/1/abc_normal.jpg", "avatar_hash": "f0f0f0f00f0f0f0f"}
    def c(i, h, name, bio, img=None, ah=None, **kw):
        d = {"id": str(i), "username": h, "name": name, "description": bio, "profile_image_url": img or "https://pbs.twimg.com/profile_images/%d/x_normal.jpg" % i}
        if ah:
            d["avatar_hash"] = ah
        d.update(kw)
        return d
    b, n = owner["description"], owner["name"]
    cands = [
        c(1, "John_wlntersIV", n, b, ah="f0f0f0f00f0f0f0e"),       # i -> l lookalike, same photo     -> Strong
        c(2, "John_wintersIV_", n, b, ah="f0f0f0f00f0f0f0f"),      # trailing underscore, same photo -> Strong
        c(3, "J0hn_wintersIV", n, "", ah="f0f0f0f00f0f0f0f"),      # 0 for o, same photo, no bio    -> Strong
        c(4, "JohnwintersIV2", n, b),                              # add-on digit, copied bio       -> Strong
        c(5, "RealJohn_wintersIV", "John Winters", b[:40] + " more words here"),  # real- prefix, similar bio -> flagged
        c(6, "John_WintersII", "John Winters", "Angry owner of a 2012 Ford Mustang"),  # another real person -> not flagged
        c(7, "johnwinter53", "JohnWinters", ""),                   # another real person            -> not flagged
        c(8, "winters_weather", "Winters Weather", "Snow and ice reports for the panhandle."),  # unrelated -> not flagged
        c(9, "John_wintersIV_fan", "John Winters fan account", b, ah="f0f0f0f00f0f0f0f"),  # labeled fan -> Possible
    ]
    expect = {"1", "2", "3", "4", "5", "9"}
    return owner, cands, expect


def pr_report():
    own, res, oh, oid, expect = _synth_thief_set()
    r = copycat_thieves(own, res, oh, oid)
    got = {x["id"] for x in r["rows"] if x["counted"]}
    tp = len(got & expect)
    t = {"tp": tp, "fp": len(got - expect), "fn": len(expect - got), "precision": round(tp / len(got), 3) if got else None, "recall": round(tp / len(expect), 3)}
    owner, cands, ce = _synth_clone_set()
    rc = copycat_clones(owner, cands)
    g2 = {x["id"] for x in rc["rows"]}
    tp2 = len(g2 & ce)
    c = {"tp": tp2, "fp": len(g2 - ce), "fn": len(ce - g2), "precision": round(tp2 / len(g2), 3) if g2 else None, "recall": round(tp2 / len(ce), 3),
         "levels": {x["h"]: x["lvl"] for x in rc["rows"]}}
    return {"thieves": t, "clones": c, "thief_misses": sorted(expect - got), "thief_extra": sorted(got - expect), "clone_misses": sorted(ce - g2), "clone_extra": sorted(g2 - ce)}


def _synth_img(seed, size=(640, 480)):
    """A busy test picture (shapes on a colored ground) for the image-check tests."""
    import random
    from PIL import Image, ImageDraw
    rnd = random.Random(seed)
    im = Image.new("RGB", size, tuple(rnd.randint(0, 255) for _ in range(3)))
    dr = ImageDraw.Draw(im)
    for _ in range(25):
        x0, y0 = rnd.randint(0, size[0]), rnd.randint(0, size[1])
        box = [x0, y0, x0 + rnd.randint(20, 250), y0 + rnd.randint(20, 200)]
        (dr.ellipse if rnd.random() < 0.5 else dr.rectangle)(box, fill=tuple(rnd.randint(0, 255) for _ in range(3)))
    return im


def image_selftest():
    """Mirrored, flipped, cropped, turned and recolored copies match (and say how); different photos don't."""
    from PIL import Image, ImageEnhance, ImageFilter, ImageOps
    def crop(im, f, fx=0.5, fy=0.5):
        w, h = im.size; cw, ch = int(w * f), int(h * f); x, y = int((w - cw) * fx), int((h - ch) * fy)
        return im.crop((x, y, x + cw, y + ch))
    res = {"pos": {}, "neg_max": 0.0}
    for seed in (1, 7, 21):
        o = _synth_img(seed)
        vs = image_variants(o)
        cases = {"exact": (o, "same photo"), "mirrored": (ImageOps.mirror(o), "mirrored copy"), "flipped": (ImageOps.flip(o), "flipped copy"),
                 "mirrored+cropped": (crop(ImageOps.mirror(o), 0.8, 0.6, 0.1), "mirrored copy"), "cropped 75% corner": (crop(o, 0.75, 0, 0), "same photo"),
                 "cropped 65%": (crop(o, 0.65, 1, 1), "same photo"), "turned 4 degrees": (o.rotate(4, resample=Image.BICUBIC), "same photo"),
                 "sepia filter": (ImageOps.colorize(o.convert("L"), "#402010", "#ffe0b0"), "same photo"),
                 "brighter+contrast": (ImageEnhance.Contrast(ImageEnhance.Brightness(o).enhance(1.3)).enhance(0.7), "same photo"),
                 "blur+small": (o.filter(ImageFilter.GaussianBlur(2)).resize((200, 150)), "same photo"),
                 "mirrored+filter": (ImageEnhance.Color(ImageOps.mirror(o)).enhance(0.2), "mirrored copy")}
        for k, (im, want) in cases.items():
            sim, how = image_match(vs, image_hash(im))
            res["pos"].setdefault(k, []).append(sim)
            assert sim is not None and sim >= IMAGE_SAME and how.startswith(want), (seed, k, sim, how)
        for n in range(100, 160):
            sim, _ = image_match(vs, image_hash(_synth_img(n)))
            res["neg_max"] = max(res["neg_max"], sim)
    assert res["neg_max"] < IMAGE_SAME, res["neg_max"]
    assert image_match(None, "ab") == (None, "") and image_match([["same", "zz"]], "ab") == (None, "")
    return res


def report_link_selftest():
    """Live link, 404, redirect to the help home, 403 (unsure, not dead), changed labels; evidence pack line; weekly gate."""
    import tempfile, shutil
    L = report_links()
    assert not L.get("fallback") and L["copyright"]["url"] == COPYRIGHT_FORM and L["last_verified"], L.get("fallback")
    cp = L["copyright"]
    full = "<html><body>" + " ".join(cp["choices"] + cp["labels"]) + " form</body></html>"
    U = cp["url"]
    fake = lambda st, final=U, body="", err="": (lambda url: {"status": st, "final_url": final, "body": body, "error": err, "chain": []})
    sd = tempfile.mkdtemp()
    try:
        os.makedirs(os.path.join(sd, "guard"))
        _wj(os.path.join(sd, "guard", "evidence.json"), {"items": [{"id": "1", "text": "The copy: x\nReport form: " + U}], "forms": [{"text": "a\n\nForm: " + U + "\nb"}]})
        c = lambda **k: report_link_check(sd, ("copyright",), **k)["forms"]["copyright"]
        r = c(fetch=fake(200, body=full))
        assert r["status"] == "live" and r["use"] == U and r["line"].startswith("Form link checked ") and r["line"].endswith(" PT: live."), r
        ev = _rj(os.path.join(sd, "guard", "evidence.json"), {})
        assert "Report form: " + U in ev["items"][0]["text"] and "Form link checked" in ev["items"][0]["text"] and ev["link_check"]["status"] == "live"
        assert page_data(sd)["links"]["copyright"]["url"] == U
        for st in (404, 410):
            r = c(fetch=fake(st))
            assert r["status"] == "dead" and r["use"] == "", r
        ev = _rj(os.path.join(sd, "guard", "evidence.json"), {})
        assert "not confirmed yet" in ev["items"][0]["text"] and ": dead" in ev["items"][0]["text"] and page_data(sd)["links"]["copyright"]["url"] == ""
        r = c(fetch=fake(200, final="https://help.x.com/en", body="<html>help home</html>"))
        assert r["status"] == "dead" and "home" in r["why"], r
        r = c(fetch=fake(200, final="https://help.x.com/en/using-x/x-support", body="<html>x</html>"))
        assert r["status"] == "dead", r
        r = c(fetch=fake(403, body="blocked"))
        assert r["status"] == "unsure" and r["use"] == "" and "browser" in r["next"], r
        r = c(fetch=fake(None, err="URLError"))
        assert r["status"] == "unsure", r
        r = c(fetch=fake(403), browser_result="live")
        assert r["status"] == "live" and r["use"] == U, r
        part = "<html>" + " ".join(cp["choices"] + cp["labels"][:3]) + "</html>"
        r = c(fetch=fake(200, body=part))
        assert r["status"] == "changed" and r["use"] == "" and "missing" in r["why"], r
        # a replacement is used only once it is confirmed live
        new = "https://help.x.com/en/forms/ipi/dmca/copyright-owner-v2"
        r = c(fetch=lambda url: {"status": 200, "final_url": url, "body": full if url == new else part, "error": "", "chain": []}, confirmed_url=new)
        assert r["use"] == new and r["changed"] and "Tell the owner" in r["line"], r
        r = c(fetch=lambda url: {"status": 404, "final_url": url, "body": "", "error": "", "chain": []}, confirmed_url=new)
        assert r["use"] == "" and r["replacement"]["status"] == "dead", r
        # weekly: due once, then not for 7 days
        w1 = report_link_check(sd, ("copyright",), fetch=fake(403), weekly=True, now=datetime(2026, 12, 16, 20, tzinfo=timezone.utc))
        w2 = report_link_check(sd, ("copyright",), fetch=fake(403), weekly=True, now=datetime(2026, 12, 19, 20, tzinfo=timezone.utc))
        w3 = report_link_check(sd, ("copyright",), fetch=fake(403), weekly=True, now=datetime(2026, 12, 24, 20, tzinfo=timezone.utc))
        assert w1["weekly_due"] and w2["weekly_due"] is False and w3["weekly_due"], (w1.get("weekly_due"), w2.get("weekly_due"), w3.get("weekly_due"))
        # impersonation: expected choices and labels from the browser-verified data file
        imp = L["impersonation"]
        IU = imp["url"]
        ifull = "<html><title>" + imp["title"] + "</title>" + " ".join(imp["choices"] + [x for g in imp["choice_groups"].values() for x in g] + imp["labels"]) + " form</body></html>"
        ci = lambda **k: report_link_check(None, ("impersonation",), **k)["forms"]["impersonation"]
        ri = ci(fetch=fake(200, final=IU, body=ifull))
        assert ri["status"] == "live", ri
        assert ci(fetch=fake(200, final=IU, body="<html>form</html>"))["status"] == "changed"
        for alias in imp["aliases"] + [imp["final_url_after_picks"], IU + ".html"]:
            assert ci(fetch=fake(200, final=alias, body=ifull))["status"] == "live", alias
        assert ci(fetch=fake(200, final="https://help.x.com/en/forms/ipi/dmca/copyright-owner", body=ifull))["status"] == "dead"
        # copyright: labels with extra explanatory text, trailing colons, curly apostrophes
        seen_page = ("<html>I need to report possible copyright infringement I am the copyright owner Where is this infringement happening? "
                     "Type of copyrighted work Please provide a detailed description of the original work (e.g., \u201cphotograph of a dog in a bathtub I\u2019ve taken\u201d). "
                     "Limit your notice to one specific work. Please provide direct link(s) to the original work if available. Enter one link per line. "
                     "Please provide URL(s) to the infringing material (e.g., post URL) Please provide a detailed description of the infringement. "
                     "Please electronically sign this notice by typing your full name here: Signature</html>")
        r = c(fetch=fake(200, body=seen_page))
        assert r["status"] == "live", r
        assert c(fetch=fake(200, body=seen_page.replace("Please provide URL(s) to the infringing material", "Links")))["status"] == "changed"
        assert "browser-verified" in str(L.get("verified_how")) and L["last_verified"] == "2026-12-16"
        assert len(cp["labels"]) == 7 and cp["work_types"] == list(WORK_TYPES) and "Signature" in cp["owner_only"]
        # clone report prep: impersonation form answers
        cf = clone_report_fields([{"h": "John_wlntersIV", "lvl": "Strong", "why": ["same display name", "copied bio"]}], "John_wintersIV")[0]
        fd2 = dict(cf["fields"])
        assert fd2["Username of the account you are reporting"] == "@John_wlntersIV" and fd2["Your X username"] == "@John_wintersIV"
        assert "copied bio" in fd2["Provide more details about what's happening"] and "Persona" in cf["text"] and "press Submit" in cf["text"]
        assert "I'd like to report impersonation on X" in fd2["Form choices"]
    finally:
        shutil.rmtree(sd, ignore_errors=True)
    return True


def selftest():
    import tempfile
    # lookalike handles
    assert skeleton("John_wlntersIV") == skeleton("John_wintersIV") == skeleton("J0hn_wintersIV") == skeleton("Jоhn_wintersIV")
    assert skeleton("rnike") == skeleton("mike") and dl_distance("abcd", "abdc") == 1 and dl_distance("", "ab") == 2
    assert name_sim("John Winters", "Winters John") == 1.0 and bio_sim("a b", "a b") == 0.0
    # synthetic precision/recall (must stay perfect on the labeled set)
    pr = pr_report()
    assert pr["thieves"]["fp"] == 0 and pr["thieves"]["fn"] == 0, pr
    assert pr["clones"]["fp"] == 0 and pr["clones"]["fn"] == 0, pr
    assert pr["clones"]["levels"]["John_wlntersIV"] == "Strong" and pr["clones"]["levels"]["John_wintersIV_fan"] == "Possible"
    own, res, oh, oid, expect = _synth_thief_set()
    r = copycat_thieves(own, res, oh, oid)
    ex = r["excluded"]
    assert ex["credits_you"] == 1 and ex["repost"] == 1 and ex["quote"] == 1 and ex["reply_to_you"] == 1 and ex["yours"] == 1, ex
    older = [x for x in r["rows"] if x["first"] == "them"]
    assert older and not older[0]["counted"] and older[0]["why_not"] == "theirs is older"
    # a widely repeated line counts only near-exact matches
    many = {own[0]["id"]: [{"id": str(int(own[0]["id"]) + 1000 + k), "author_id": str(5000 + k), "username": "u%d" % k,
                            "text": own[0]["text"].replace("truck", "car%d" % k).replace("dawn", "noon")} for k in range(11)]}
    rw = copycat_thieves(own, many, oh, oid)
    assert rw["thieves"] == 0 and all(x["wide"] for x in rw["rows"]) and rw["rows"], rw["thieves"]
    assert not any(x["look"] for x in rw["rows"])  # edited variants of a common line: not "worth a look"
    # verbatim copy + their commentary on a widely repeated line: not flagged, but in "Worth a look" with its match %
    b0 = (1700000000000 - X.SNOWFLAKE_EPOCH_MS) << 22
    ow = [{"id": str(b0), "type": "post", "text": "im not giving up im not giving up i keep saying as i slowly turn into a garden gnome"}]
    vr = [{"id": str(b0 + (k + 1) * (1 << 30)), "author_id": str(7000 + k), "username": "v%d" % k,
           "text": "im not tired im not tired i keep saying as i slowly turn into a garden gnome %d" % k} for k in range(11)]
    vb = {"id": str(b0 + 99 * (1 << 30)), "author_id": "6001", "username": "quoter",
          "text": "\"" + ow[0]["text"] + "\" lol this is every single monday at work honestly cannot believe how true it still is today and my boss keeps asking why I laugh at my phone during the morning meeting every week"}
    rv = copycat_thieves(ow, {ow[0]["id"]: vr + [vb]}, oh, oid)
    lk = [x for x in rv["rows"] if x["look"]]
    assert rv["thieves"] == 0 and len(lk) == 1 and lk[0]["h"] == "quoter" and rv["rows"][0]["h"] == "quoter", [(x["h"], x["pct"], x["look"], x["first"]) for x in rv["rows"]]
    assert all(not x["look"] for x in rv["rows"] if x["h"] != "quoter")
    # own accounts and allow list never count
    assert copycat_thieves(own, {own[0]["id"]: [dict(res[own[0]["id"]][0], username="Second_Acct")]}, oh, oid, own_handles=("Second_Acct",))["thieves"] == 0
    owner, cands, _e = _synth_clone_set()
    assert not copycat_clones(owner, cands, own_handles=("John_wlntersIV",), allow=("John_wintersIV_",))["rows"][0]["h"] in ("John_wlntersIV", "John_wintersIV_")
    assert clone_score(owner, dict(owner)) is None
    # default profile image never counts as the same photo
    assert avatar_sim({"profile_image_url": "x/default_profile_normal.png"}, {"profile_image_url": "x/default_profile_normal.png"}) is None
    # queries skip giveaway and short posts
    qs = copycat_queries([{"id": "1", "type": "post", "text": "Enter the #giveaway to win a truck, follow and retweet to enter now please friends"},
                          {"id": "2", "type": "post", "text": "short one"}] + own, "Owner_Acct", "Owner")
    assert sorted(x["id"] for x in qs["posts"]) == sorted(p["id"] for p in own) and qs["skipped"]["giveaway"] == 1 and qs["skipped"]["short"] == 1
    assert all(len(x["query"]) <= 1024 and "-from:Owner_Acct" in x["query"] for x in qs["posts"])
    # 1.2.51 extra scope: rarest phrases from anywhere, recent first, read budget, translations cost, highlights, repeat
    # offenders, evidence pack, image check, coverage note
    long_t = ("Morning all. Took the old truck up the switchback past Kootenai junction where the tamaracks turn copper "
              "and the fog sits in the valley")
    ph = phrases(long_t)
    assert ph and "Morning all" not in ph[0] and any(w in ph[0] for w in ("Kootenai", "tamaracks", "switchback")), ph
    edited = long_t.replace("Morning all.", "Hey guys!").replace("old truck", "jeep")
    assert any(x in edited for x in ph), (ph, edited)
    nowx = datetime(2026, 12, 16, tzinfo=timezone.utc)
    def sidt(days):
        return str(((int((nowx - timedelta(days=days)).timestamp() * 1000) - X.SNOWFLAKE_EPOCH_MS) << 22))
    pp = [{"id": sidt(300), "type": "post", "text": long_t, "favorite_count": 900},
          {"id": sidt(2), "type": "post", "text": own[1]["text"], "favorite_count": 3},
          {"id": sidt(5), "type": "post", "text": own[2]["text"], "favorite_count": 40}]
    tp_, _sk = top_posts(pp, now=nowx)
    assert [x["id"] for x in tp_] == [sidt(5), sidt(2), sidt(300)], "recent posts come first"
    cq = copycat_queries(pp, "Owner_Acct", "Owner", budget=4, now=nowx)
    assert cq["reads"]["posts"] == 2 and cq["reads"]["left_out"] == 1 and cq["reads"]["total"] == 4 and " OR " in cq["posts"][0]["query"]
    cq2 = copycat_queries(pp, "Owner_Acct", budget=10, translate=["es", "xx", "pt"], now=nowx)
    assert cq2["reads"]["translated"] == 6 and {x["lang"] for x in cq2["translated"]} == {"es", "pt"} and "translated copies" in cq2["cost_line"]
    assert copycat_queries(pp, "Owner_Acct", now=nowx)["translated"] == [] and "can't search by image" in COVERAGE_NOTE
    md = match_detail("the fog was sitting in the valley like milk", "wow the fog was sitting in the valley like soup")
    assert "".join(x[0] for x in md["hl_mine"]) == "the fog was sitting in the valley like milk"
    assert [x for x in md["hl_theirs"] if x[1]][0][0].startswith("the fog was sitting in the valley like") and md["hl_mine"][-1] == [" milk", 0] or md["hl_mine"][-1][0].endswith("milk")
    rep_res = {own[0]["id"]: [dict(res[own[0]["id"]][0], author_id="950", username="copier"), dict(res[own[0]["id"]][1], author_id="950", username="copier")],
               own[1]["id"]: [dict(res[own[1]["id"]][0], author_id="950", username="copier")], own[2]["id"]: [dict(res[own[2]["id"]][1], author_id="951", username="once")]}
    rr2 = copycat_thieves(own, rep_res, oh, oid)
    assert rr2["repeat"] and rr2["repeat"][0]["h"] == "copier" and rr2["repeat"][0]["n"] == 3 and rr2["offenders"][-1]["n"] == 1
    ev = evidence_pack(rr2, oh)
    assert ev["n"] == 4 and all(x in ev["items"][0]["text"] for x in ("My original post: https://x.com/Owner_Acct/status/", "The copy: https://x.com/", "Match: ", "[", COPYRIGHT_FORM))
    assert "nothing is reported for you" in ev["note"]
    # translated copy: only found with the owner's translation supplied
    es = {"id": str(int(own[0]["id"]) + 77 * (1 << 22)), "author_id": "960", "username": "traductor", "lang": "es",
          "text": "Subí la vieja camioneta por el camino de la montaña al amanecer y la niebla estaba en el valle como leche en un tazón"}
    assert copycat_thieves(own, {own[0]["id"]: [es]}, oh, oid)["thieves"] == 0
    rt = copycat_thieves(own, {own[0]["id"]: [es]}, oh, oid, translations={own[0]["id"]: {"es": "Subí la vieja camioneta por el camino de la montaña al amanecer y la niebla estaba en el valle como leche en un tazón"}})
    assert rt["thieves"] == 1 and rt["rows"][0]["lang"] == "es" and "(translated, es)" in evidence_text(rt["rows"][0], oh)
    # image check (off unless hashes are given): same photo + a short caption counts; a different photo doesn't
    ph_row = {"id": str(int(own[0]["id"]) + 88 * (1 << 22)), "author_id": "970", "username": "pic", "text": "fog in the valley this morning wow so pretty"}
    assert copycat_thieves(own, {own[0]["id"]: [ph_row]}, oh, oid)["thieves"] == 0
    ri = copycat_thieves(own, {own[0]["id"]: [ph_row]}, oh, oid, images={"owner": {own[0]["id"]: "ffff0000ffff0000"}, "theirs": {ph_row["id"]: "ffff0000ffff0001"}})
    assert ri["thieves"] == 1 and ri["rows"][0]["img"] >= IMAGE_SAME and "same photo" in evidence_text(ri["rows"][0], oh)
    assert copycat_thieves(own, {own[0]["id"]: [ph_row]}, oh, oid, images={"owner": {own[0]["id"]: "ffff0000ffff0000"}, "theirs": {ph_row["id"]: "0000ffff0000ffff"}})["thieves"] == 0
    # the same copy found by two searches counts once
    assert copycat_thieves(own, {own[0]["id"]: [res[own[0]["id"]][0]] * 2}, oh, oid)["excluded"]["duplicate"] == 1
    mm = match_detail("alpha beta gamma delta", "x alpha beta gamma delta y")
    assert mm["hl_mine"] == [["alpha beta gamma delta", 1]] and sum(1 for x in mm["hl_theirs"] if x[1]) == 1, mm
    assert _elapsed(5) == "5 hours" and _elapsed(72) == "3 days" and _elapsed(115722) == "13.2 years"
    try:
        import numpy, PIL  # noqa: F401  (Pillow and numpy ship on the box; the image check is optional)
        have_img = True
    except ImportError:
        have_img = False
    if have_img:
        image_selftest()
        o = _synth_img(3)
        from PIL import ImageOps
        im_rows = {own[0]["id"]: [ph_row]}
        rim = copycat_thieves(own, im_rows, oh, oid, images={"owner": {own[0]["id"]: image_variants(o)}, "theirs": {ph_row["id"]: image_hash(ImageOps.mirror(o))}})
        assert rim["thieves"] == 1 and rim["rows"][0]["img_how"] == "mirrored copy" and rim["rows"][0]["lvl"] == "Mirrored copy"
        assert "mirrored copy" in evidence_text(rim["rows"][0], oh)
        assert copycat_thieves(own, im_rows, oh, oid, images={"owner": {own[0]["id"]: image_variants(o)}, "theirs": {ph_row["id"]: image_hash(_synth_img(4))}})["thieves"] == 0
    # report prep: copy-ready form answers per account; the owner signs and submits
    rf = report_fields([x for x in rr2["rows"] if x["counted"]], "John Winters")
    cp = [f for f in rf if f["h"] == "copier"][0]
    fd = dict(cp["fields"])
    CP_COPY = "Please provide URL(s) to the infringing material (e.g., post URL)"
    CP_ORIG = "Please provide direct link(s) to the original work if available"
    assert cp["n"] == 3 and "Owner only" in " ".join(fd) and "Signature" in fd["Owner only (never filled by the bot)"]
    assert fd[CP_COPY].count("https://x.com/copier/status/") == 3 and fd[CP_ORIG].count("https://x.com/Owner_Acct/status/") >= 1
    assert "copier/status" not in fd[CP_ORIG] and fd["Type of copyrighted work"] in WORK_TYPES
    assert "Submit yourself" in cp["text"] and COPYRIGHT_FORM in cp["text"] and "never submits" in SUBMIT_NOTE
    assert evidence_pack(rr2, oh)["forms"]
    et = evidence_pack(rr2, oh)["items"][0]["text"]
    assert "Copy link goes in: " + CP_COPY in et and "Original work link goes in: " + CP_ORIG in et and "Type of copyrighted work: Text" in et
    assert work_type({"img": 0.95, "pct": 20}) == "Image/Photograph" and work_type({"img": 0.95, "pct": 90}) == "Text"
    report_link_selftest()
    # payout: me read, typed numbers, causes worded as likely
    assert me_inputs({"data": {"subscription_type": "PremiumPlus", "verified_followers_count": "815"}}) == {"plan": "premium_plus", "verified_followers": 815}
    assert me_inputs({"data": {"subscription_type": "Basic"}}) == {"plan": "basic"} and me_inputs({}) == {}
    td = tempfile.mkdtemp()
    sd = os.path.join(td, "state")
    os.makedirs(sd)
    with open(os.path.join(sd, "posts.jsonl"), "w") as f:
        for p in [{"id": "1900000000000000001", "type": "post", "text": "Use my code WINTER20 for 20% off https://amzn.to/x"},
                  {"id": "1900000000000000002", "type": "post", "text": "Like and retweet if you agree"},
                  {"id": "1900000000000000003", "type": "post", "text": "Use my code WINTER20 #ad"},
                  {"id": "1900000000000000004", "type": "repost", "text": "RT @a: like if you agree"},
                  {"id": "1900000000000000005", "type": "post", "text": "sunset", "sensitive": True}]:
            f.write(json.dumps(p) + "\n")
    po = payout(sd, me={"data": {"subscription_type": "PremiumPlus", "verified_followers_count": "815"}})
    assert po["rows"][0][2] == 1 and po["rows"][1][2] == 1 and "(from your X account)" in po["rows"][1][1]
    assert po["rows"][2][2] is None and "Creator Studio > Original Content Rewards" in po["rows"][2][1] and "type it in" in po["rows"][2][1]
    assert po["counts"] == {"paid_partnership": 1, "engagement_bait": 1, "sensitive": 1}, po["counts"]
    assert "never a verdict" in po["note"] and po["likely"] == LIKELY
    po2 = payout(sd, vimp=120000)
    assert po2["rows"][2][2] == 0 and "(you typed this)" in po2["rows"][2][1] and po2["rows"][2][3] == 0.24
    po3 = payout(sd, live={"1900000000000000001": {"paid_partnership": True}})
    assert "paid_partnership" not in po3["counts"]
    try:
        payout(sd, plan="gold"); raise AssertionError("bad plan accepted")
    except ValueError:
        pass
    # reach: no cleanup -> wait line; a cleanup with numbers -> rows, never a promise
    assert reach(sd)["ready"] is False and "promise" in REACH_NOTE
    now = datetime(2026, 12, 16, 12, tzinfo=timezone.utc)
    an = os.path.join(sd, "analytics")
    os.makedirs(an)
    posts, daily = {}, {}
    for k in range(60):
        d = (now - timedelta(days=60 - k)).astimezone(X.TZ)
        pid = str(((int(d.timestamp() * 1000) - X.SNOWFLAKE_EPOCH_MS) << 22) + k)
        posts[pid] = {"imp": 100 if k < 30 else 160, "eng": 5, "src": "csv"}
        daily[d.date().isoformat()] = {"imp": 300 if k < 30 else 480, "src": "csv"}
    json.dump(posts, open(os.path.join(an, "posts.json"), "w")); json.dump(daily, open(os.path.join(an, "daily.json"), "w"))
    cl = (now - timedelta(days=30)).astimezone(X.TZ).date()
    log = [{"result": "deleted", "at": (datetime.combine(cl, datetime.min.time()).replace(tzinfo=X.TZ)).isoformat()}] * 12
    rr = reach(sd, now=now, run_log=log)
    assert rr["ready"] and rr["rows"][0][4] == "Up" and rr["rows"][0][3] == "+60%", rr["rows"]
    # shield
    rep = [{"id": "1900000000000000101", "author_id": "7", "username": "spam1", "text": "DM me for crypto recovery on telegram t.me/x", "in_reply_to_user_id": "111"},
           {"id": "1900000000000000102", "author_id": "8", "username": "friend", "text": "great point, see you saturday", "in_reply_to_user_id": "111"},
           {"id": "1900000000000000103", "author_id": "9", "username": "spam2", "text": "DM me for crypto recovery on telegram t.me/x", "in_reply_to_user_id": "111"},
           {"id": "1900000000000000104", "author_id": "10", "username": "pal", "text": "check my bio for promo", "in_reply_to_user_id": "111"},
           {"id": "1900000000000000105", "author_id": "111", "username": "Owner_Acct", "text": "DM me", "in_reply_to_user_id": "111"}]
    sp = shield_preview(rep, "111", "Owner_Acct", following_ids=["10"])
    assert sp["doomed"] == 2 and sp["hide"] == 2 and sp["kept"]["you_follow"] == 1 and sp["kept"]["yours"] == 1, sp
    sb = shield_preview(rep, "111", "Owner_Acct", rules={"action": "block"})
    assert sb["block"] == 2 and all(i["score"] >= SHIELD_BLOCK_MIN for i in sb["items"] if i["action"] == "block")
    appr = {"lane": SHIELD_LANE, "mode": "free", "source": "owner_chat", "handle": "Owner_Acct", "ids_sha256": sp["ids_sha256"], "count": 2, "kind": "run"}
    assert shield_plan(sp["items"], appr, signed_in="Owner_Acct")["ok"]
    assert shield_plan(sp["items"], appr, signed_in="Other")["gate"] == "wrong_account"
    assert shield_plan(sp["items"], None, signed_in="Owner_Acct")["gate"] == "no_approval"
    assert shield_plan(sp["items"], dict(appr, source="page"), signed_in="Owner_Acct")["gate"] == "not_owner_chat"
    assert shield_plan(sb["items"], dict(appr, ids_sha256=sb["ids_sha256"], count=sb["doomed"]), signed_in="Owner_Acct")["gate"] == "block_not_approved"
    assert shield_plan(sp["items"][:1], appr, signed_in="Owner_Acct")["gate"] == "list_changed"
    assert shield_plan([dict(sp["items"][0], action="report")], appr, signed_in="Owner_Acct")["gate"] == "bad_action"
    # bookmark before unlike: own Approve; unliked only after a confirmed bookmark
    lp = likes_bookmark_preview([{"id": "1900000000000000201"}, {"id": "1900000000000000202"}, {"id": "bad"}])
    assert lp["count"] == 2 and lp["default"] == "off"
    la = {"lane": LIKES_BOOKMARK_LANE, "mode": "free", "source": "owner_chat", "handle": "Owner_Acct", "ids_sha256": lp["ids_sha256"], "count": 2, "kind": "run"}
    assert likes_bookmark_plan(["1900000000000000201", "1900000000000000202"], la, signed_in="Owner_Acct")["planned_count"] == 2
    assert likes_bookmark_plan(["1900000000000000201", "1900000000000000202"], dict(la, lane="likes"), signed_in="Owner_Acct")["gate"] == "wrong_lane"
    uf = likes_unlike_filter(["1900000000000000201", "1900000000000000202"], [{"id": "1900000000000000201", "result": "bookmarked"}, {"id": "1900000000000000202", "result": "failed"}])
    assert uf["unlike"] == ["1900000000000000201"] and uf["held"] == ["1900000000000000202"]
    assert likes_unlike_filter(["1900000000000000201"], [], bookmark_on=False)["unlike"] == ["1900000000000000201"]
    # page data stays small and per account
    gd = os.path.join(sd, "guard")
    _wj(os.path.join(gd, "payout.json"), dict(po, causes=po["causes"] * 400))
    _wj(os.path.join(gd, "thieves.json"), dict(r, rows=r["rows"] * 50))
    pdx = page_data(sd)
    assert len(json.dumps(pdx, ensure_ascii=False)) <= GUARD_PAGE_MAX and pdx["payout"]["more"] > 0
    big = dict(r, rows=[dict(x, theirs="w " * 400, hl_theirs=[["w " * 400, 1]]) for x in r["rows"]] * 50)
    _wj(os.path.join(gd, "thieves.json"), big)
    _wj(os.path.join(gd, "clones.json"), {"checked": 9, "rows": [{"h": "x%d" % i, "name": "n" * 50, "lvl": "Strong", "why": ["w" * 200], "url": "https://x.com/x"} for i in range(40)]})
    assert len(json.dumps(page_data(sd), ensure_ascii=False)) <= GUARD_PAGE_MAX
    assert len(json.dumps(page_edit(sd, "const LOADED_GUARD: GuardData | null = null;\n")["edits"][0], ensure_ascii=False)) < 19500
    src = "const LOADED_GUARD: GuardData | null = null;\n"
    pe = page_edit(sd, src)
    assert pe["edits"][0]["old_string"] == src.strip() and pe["edits"][0]["new_string"].replace(" ", "").startswith("constLOADED_GUARD:GuardData|null={")
    # 1.2.52: long posts (over 280 characters). X may send the full text in note_tweet, or cut `text` at ~280 and add a t.co link.
    lsid = lambda d, k: str((d * 86400000 + 1288834974657) << 22 | k)
    l360 = ("Jared grew up in a country that had been to the Moon, and he wants our kids to grow up in a country that goes back again and again. "
            "Jared has made the case, and I'm backing him. It passed the House 413-10, and Congress should finish this for NASA before the year is out.\n\n"
            "I want my small children to live in a United States that chases huge dreams and achieves them")
    l850 = "\n\n".join(["The county fair opened on a Friday and the line for the Ferris wheel wrapped twice around the barn before noon.",
                          "My grandfather ran the ticket booth for thirty one summers and never once charged the kids from the church bus.",
                          "This year the blue ribbon for apple pie went to a teenager who learned the recipe from a library book.",
                          "Rain came in the afternoon and turned the midway into a river of mud, but nobody left before the tractor pull.",
                          "I drove home with a goldfish in a plastic bag on the seat beside me and a sunburn across my nose.",
                          "Some traditions survive because people keep showing up, even when the weather and the parking lot fight them.",
                          "Next summer I want to bring my own kids and let them ride the wheel until the lights come on over the valley.",
                          "The fair board says the old wooden grandstand will be rebuilt before the next season starts, and volunteers signed up."])
    assert 330 < len(l360) < 400 and 800 < len(l850) < 950, (len(l360), len(l850))
    lcut = lambda t: t[:262].rsplit(" ", 1)[0] + "\u2026 https://t.co/AbCdEfGh12"
    def lrun(owner_text, hit, k):
        o = [{"id": lsid(20000, 1), "type": "post", "text": owner_text}]
        rr = copycat_thieves(o, {o[0]["id"]: [dict(hit, id=lsid(20001, k), author_id="98%d" % k, username="longcopy%d" % k)]}, "Owner_Acct", "1")
        return rr
    # 1: full text in note_tweet -> 100%, second paragraph highlighted
    r1 = lrun(l360, {"text": lcut(l360), "note_tweet": {"text": l360}}, 1)
    assert r1["thieves"] == 1 and r1["rows"][0]["pct"] == 100 and r1["rows"][0]["lvl"] == "Near-exact", r1["rows"]
    assert "small children" in "".join(sg for sg, f in r1["rows"][0]["hl_mine"] if f)
    assert "small children" in "".join(sg for sg, f in r1["rows"][0]["hl_theirs"] if f)
    assert lrun(l360, {"text": lcut(l360), "note_post": {"text": l360}}, 2)["rows"][0]["pct"] == 100
    assert _post_text({"text": lcut(l850), "full_text": l850}) == l850 and _post_text({"text": "short", "note_tweet": {"text": ""}}) == "short"
    # 2: only the ~280-character cut text, no note_tweet -> still caught at 90%+
    for lt, k in ((l360, 3), (l850, 4)):
        assert match_detail(lt, lcut(lt))["pct"] < 90  # the plain comparison is hurt by X's cut
        r2 = lrun(lt, {"text": lcut(lt)}, k)
        assert r2["thieves"] == 1 and r2["rows"][0]["pct"] >= 90 and r2["rows"][0].get("cut") is True, (len(lt), r2["rows"], r2["excluded"])
    r2e = lrun(l850, {"text": l850[:262].rsplit(" ", 1)[0] + "\u2026"}, 5)
    assert r2e["thieves"] == 1 and r2e["rows"][0]["pct"] >= 90, r2e["rows"]
    # owner post saved with only the cut text plus note_tweet: queries and matching use the full text
    oq = copycat_queries([{"id": lsid(20000, 1), "type": "post", "text": lcut(l850), "note_tweet": {"text": l850}}], "Owner_Acct")
    assert "note_tweet" in oq["how"] and any(ph not in lcut(l850) for ph in oq["posts"][0]["phrases"]), oq["posts"]
    # 3: short unrelated posts that only share an opening phrase are not promoted
    for k, st in enumerate(("The county fair opened on a Friday and I bought a funnel cake and went home early.",
                            "The county fair opened on a Friday and I bought a funnel cake. https://t.co/zz99yy88",
                            "The county fair opened on a Friday and we spent the whole weekend painting the garage, fixing the lawn mower, and arguing about "
                            "which pizza place delivers the fastest on a Saturday night when everyone is hungry. Then we watched a movie. https://t.co/zz99yy88",
                            l850[:130] + " but honestly I think county fairs are overrated and I would rather spend the day at the lake fishing with my brother and "
                            "his old dog, which is what we did instead of going this year at all. https://t.co/aa22bb33"), 6):
        r3 = lrun(l850, {"text": st}, k)
        assert r3["thieves"] == 0 and not r3["rows"], (st, r3["rows"])
    assert _trunc_body({"text": "The county fair opened on a Friday and I bought a funnel cake. https://t.co/zz99yy88"}) is None
    assert _trunc_body({"text": lcut(l850), "note_tweet": {"text": l850}}) is None
    return True
