# Bot/Spam Follower Cleaner lane (opt-in, off by default)

Loaded by the Follower lane stub in XPC filter rules and XPC paced delete. Sha-pinned with the bundle; the gates in the skill stubs always win.

## What it is (say this first, in plain words)
- It removes followers that look like bots, spam or long-dead accounts, using X's **Remove this follower** (web only). They are not blocked and are not told.
- Honest payoff: mostly a cleaner follower list and ratio, and a bit less reply-spam surface. There is no proof it raises reach. A removed account can follow again (the account is public); only Block stops that.
- **Free lane only.** X has no API for Remove this follower, so this lane never uses the Fast lane or the owner's key.

## Lane rules
- OFF by default. Turn on only on an explicit ask ("remove bot followers", "clean up my followers"); never bundled into a post cleanup, Likes, Unfollow or nuke.
- Its own preview, Worst-50 sample, doomed export, own Approve, log (`followers_log.jsonl`) and proof pass. No other Approve (post, unfollow, any extra, a Page tap or code) opens it.
- **Default action is Remove this follower.** Block only when the owner explicitly asks for Block, and then only for accounts at or above the block score (default 6). Never block anyone on the bot's own judgment.
- Keep always wins; missing data keeps the account (unresolved), never removes it.

## Source
The archive's `follower.js` has ids only (no bio, counts or activity). Read the owner's Followers list live in the bot's own signed-in browser (`x.com/<owner>/followers`, scroll only, no clicks). For each row save `id, username, verified, description, created_at` and, when the profile hover or page shows them, `public_metrics` (posts, followers, following) and `most_recent_tweet_id`. Opening a profile per account counts toward the shared daily budget; scrolling the list does not. Optional owned read when the Fast-lane key already exists: `GET /2/users/{id}/followers` with `user.fields=description,public_metrics,created_at,verified,most_recent_tweet_id` (Owned Reads $0.001 per account). Reads only; removal still runs in the browser.

## Scoring (transparent, shown per account)
`python3 <home>/scripts/xpc_core.py follower-preview <home>/state/followers.jsonl --following <home>/state/following.jsonl --rules <home>/state/follower_rules.json --pace <pace> --export <home>/state/followers_export.csv --items-out <home>/state/followers_items.json`
Points: never posted 2 · fewer than 10 posts 1 · empty bio 1 · follows 20x more accounts than follow it (500+ following) 2 · account under 30 days old 1 · handle ends in a long number 1 · no posts in a year or more 2 (6 months 1). Inactivity comes from the latest post id (X ids carry their own date), zero extra reads. Missing fields add nothing. An account goes only when it reaches `min_bot_score` (default 4) or the chosen `inactive_days` (90, 180 or 365).

## Keep rules (win over every score)
Keep list (handles or ids) · accounts the owner follows back (default on) · verified (default on) · most recent N followers by list order (approximate: X gives no follow dates) · optional total cap.

## Preview and Approve
1. Show total, kept by reason, how many Remove vs Block, the finish date at the shared pace, and the **Worst 50** (handle, score, reasons, inactivity). Say: "Signals, not proof. Real people can match some, so look over the list and Keep anyone you know."
2. Write the doomed export and run `export-check`; record its sha256.
3. One tap card: **Approve removing N followers** (and, only if the owner chose Block, "and blocking B") · Not yet. Only the owner's chat reply counts.
4. After that reply write `<home>/state/approved_followers_free.json`: `lane: "followers"`, `mode: "free"`, `kind: "run"`, `count`, `block_count`, `ids_sha256` (from `follower-preview`, it covers each account's action), `source: "owner_chat"`, `approved_at`.
5. Before every batch: `python3 <home>/scripts/xpc_core.py follower-plan --items <home>/state/followers_items.json --approval <home>/state/approved_followers_free.json --log <home>/state/followers_log.jsonl --pace <pace> --actions-today N`. Exit 3 = refused (no Approve, list or actions changed, Block not approved, Fast lane asked): stop and say why in one line.

## Run (paced, check first, click once)
- Shared daily budget, batches of 25, gaps 15–25 s, ≥10 min between batches, Slowdown policy of XPC paced delete. Order of the day: posts, likes, unfollows, then followers.
- Write `in_flight` (id, action, started_at) before each click.
- **Remove:** in `x.com/<owner>/followers` (or the account's profile) the account shows **Follows you** → More (⋯) → **Remove this follower** → confirm **Remove** → reload: "Follows you" is gone → log `removed`. No "Follows you" badge → `already_clear`, no click. Account gone or suspended → `not_reachable`.
- **Block (only approved ones):** profile → More (⋯) → **Block @handle** → confirm → reload shows Blocked → log `removed` with `action: "block"`. Already blocked → `already_clear`.
- Log one line per account to `followers_log.jsonl` (`key` = `id:action`, result, action, at); clear `in_flight` after it.

## Proof pass
Now, +2 days, +7 days (Proof pass in XPC paced delete): reload the profile and read the badge (never click). "Follows you" again → XPC failed deletes tagged "follows again" with a link; say that only Block stops a re-follow. Daily one-liner: `Removed N followers. F failed. L left. Done by <date>.`

## Never
Use the API to remove followers · block without the owner's explicit Block choice · click Follow · remove outside an approved frozen list · raise the budget · run in Read-only mode
- 1.2.49: add --feed-store state/analytics to follower-preview; the My feed protect list is always kept (feed_protect).

## 1.2.51 note
"Soft-remove" (bot and spam followers) is this lane's existing **Remove this follower** action, with the same preview and one Approve. There's no block-then-unblock fallback: when Remove this follower isn't offered, the follower is logged as skipped, never blocked.
