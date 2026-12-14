# Account health signals and investigator report (read-only)

Loaded by the Account health section of XPC maintenance. Sha-pinned with the bundle.

## What it is
A read-only look, after a cleanup (or on the owner's ask), for patterns worth reviewing. **Signals to review, never a verdict.** X has no public check for reduced reach, so never say an account is or isn't "limited", "shadowbanned", "flagged" or "safe". Use the words "signals to review".

## Run
`python3 <home>/scripts/xpc_core.py account-health <home>/state/posts.jsonl --log <home>/state/run_log.jsonl [--log <home>/state/unfollow_log.jsonl --log <home>/state/followers_log.jsonl] --gone <home>/state/deleted_ids.jsonl`
Local only: no X calls, nothing changes. Posts already deleted (`--gone`) are left out.

## Signals
| Code | What it checks | Plain line |
|---|---|---|
| `repeated_posts` | 3 or more live posts from the last year with the same text (links and @names ignored) | Repeated text is a common spam pattern |
| `action_burst` | Deletes, unfollows and removals per local day (over about 350) or per 15 minutes (over 45) | Bursts can trigger X's checks; keep the pace steady |
| `high_risk_terms` | Live posts with slurs or self-harm insults | The posts most likely to be reported |
| `reply_heavy` | Last 30 days: 50+ replies making up 80%+ of posts, or 10+ replies repeating the same text | Lots of near-identical replies can look automated |

## Show it
Page Daily note or one short Page status line (`page-status --tone info --lead "Account health" --text "<summary>"`), then the signal lines and the note: "These are signals to review, not a verdict." Nothing stood out → one line saying so. Offer next steps only as choices (Keep, a new cleanup preview, slowing the pace); never start a delete from this check.

## Never (both parts)
Claim an official or verified verdict · call it a shadowban test · delete, unfollow or block from this check · send post text anywhere

## Investigator report (1.2.43, on the owner's ask: "check my account health")
An outside look at the account, read-only. Outside checks use Grok Bot's shared X read tools (`x` namespace), which read as Grok Bot, never the owner's login. **Signals to review, never a verdict.** Never say shadowbanned, limited or safe.

### Gather (stay under 30 reads a minute; about 60 reads for one report)
1. `get_users_by_username` (withheld, protected, followers).
2. Posts and replies, last 65 days, reposts left out: `search_posts_all` `from:HANDLE -is:retweet` with `start_time` 65 days back, 25 per page (`get_users_posts` with `exclude` can stop early). Keep id, created_at, text (note_tweet.text when present), public_metrics.impression_count, withheld, possibly_sensitive.
3. **Outsider search**: compare that list with the owner's own list (archive or `get_users_posts` pages) for the same window: found / total. Run it **3 times, at least 5 minutes apart**; record each run.
4. **Reply threads**: 10 newest replies, each `search_posts_all` `conversation_id:<id> from:HANDLE` (1 read each): found / total, 3 runs. Relevancy order is not X's in-app reply order: never use it.
5. Optional, any browser signed out: open each of those replies' own permalink (x.com/HANDLE/status/<id>) and note whether it loads → `reply_permalinks[{id, loads}]`. Context only: it shows a direct link works, not reach. Do **not** try to judge "Show more replies" / "probable spam" signed out: X shows only the top 2-3 replies, then a login wall, so collapse is "can't tell from outside".
6. Browser lane where the owner is signed in, read-only: Under the Hood (x.com/i/jf/under_the_hood) is X's own answer. Record the period, post count, generated date, label names (account or post), counts and listed posts → `browser.under_the_hood{checked, period, posts, generated, labels[{name, scope, count}], post_ids}`. Limits: it needs 10+ posts in the prior month and an account at least 1 year old, and it covers **only the previous month**, so say "for <period>". X's old Account status page (x.com/settings/account_status) no longer exists; don't send the owner there or ask for a password.
Write the probe json (`handle, checked_at, account, posts[type: post|reply|quote], search_runs[{found,total,at}], reply_runs[...], reply_permalinks?, browser?`) to `<home>/state/health_probe.json`.

### Run
`python3 <home>/scripts/xpc_core.py health-report <home>/state/health_probe.json [--baseline <home>/state/health_report_prev.json] > <home>/state/health_report.json`
Signals come from `data/algo_signals.json` (refresh: `playbooks/algo-signals-refresh.md`).

### Confidence (every check shows one)
| Check | Confidence | Why |
|---|---|---|
| Under the Hood (previous month only) | confirmed_by_x | X's own word |
| Withheld flag (API) | confirmed_by_x | X's own field |
| Reply links open signed out | weak (context) | a direct link works; says nothing about reach |
| Collapsed replies | cant_tell | hidden behind X's login wall when signed out |
| Follow-for-follow posts | strong | confirmed by an X post |
| Outsider search, reply threads | weak | API search index, not the app's ranking; agreed with Under the Hood for 1 account (Nov 2026) |
| Views trend, repeated text, short replies | weak | a hint, triggers aren't public |
| Not run | cant_tell | |
A check whose result flips between runs shows as unreliable and is never a signal.

### Show it
Lead with the summary. Nothing fired → exactly "No problem found." and no advice. Each signal: its plain line, confidence, and fixes **with their source link** (an xai-org/x-algorithm file or a post from @XOpenSource, @kcoleman or @michaelo). Independent claims appear only as "Unconfirmed tip:", never as an instruction. Save the report as the baseline for the next run (`compare` shows before/now).
