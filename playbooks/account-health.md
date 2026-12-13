# Account health signals (read-only, after a cleanup)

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

## Never
Claim an official or verified verdict · call it a shadowban test · delete, unfollow or block from this check · send post text anywhere
