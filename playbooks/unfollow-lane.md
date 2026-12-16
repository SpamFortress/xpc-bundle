# Unfollow lane (opt-in, off by default)

Loaded by the Unfollow lane stub in XPC filter rules. Sha-pinned with the bundle; the gates in the skill stub always win.

## Lane rules
- OFF by default. Turn on only on an explicit ask ("unfollow", "clean up who I follow"); never bundled into a post cleanup, the Likes lane or nuke.
- Its own preview, doomed export, own Approve, daily budget share, log and proof pass. A post-cleanup Approve, a Page tap, an Approve code or any other lane's Approve never opens this lane.
- **Keep always wins.** A keep rule that needs data we don't have keeps the account (counted as "unresolved"), never unfollows it.
- Never "unfollow everyone" as a default or a one-tap card. If the owner asks for it, show the full count and sample like any other preview.

## Source of the list
1. **Archive first:** `following.js` (and `follower.js` for mutuals) when the archive has them: `python3 <home>/scripts/xpc_core.py follow-load --archive <zip> --out <home>/state/following.jsonl`. These files hold account ids only: no handles, no verified flag, no follow dates. X lists newest first (observed, not documented).
2. **Free lane:** read `x.com/<handle>/following` in the bot's own signed-in browser (scroll only, no clicks) to fill handles and blue checks; save rows `id, username, verified` and pass them with `--live`. Reads count toward the shared daily budget only when they open a page per account.
3. **Fast lane:** `GET /2/users/{id}/following` with the owner's own token (`max_results` 1000, `user.fields=verified,verified_type`; Owned Reads $0.001 per account; 300 per 15 min). Followers for mutuals: `GET /2/users/{id}/followers` (owned read).
4. No archive file and no live read yet: say so in one line and offer the live read; never guess.

## Keep rules (where the data allows)
- **Keep-list of handles** (and ids): handles need step 2 or 3 first; rows without a handle stay unresolved (kept).
- **Mutuals:** from `follower.js` or the live followers read.
- **Verified:** from the live read only (the archive has no verified flag).
- **Most recent N follows** (`keep_recent_n`): keeps the first N accounts in list order (newest first, observed, not documented). **Approximate: X gives no follow dates** (neither the archive nor the API), so say so wherever it is shown: the Page, the preview line (`recent_note`) and the Approve card. A "followed within N days" rule is not offered (`unfollow-preview` blocks it).
- Optional total cap.

## Inactive and bot-signal filters (optional, 1.2.42)
Narrow the list to accounts that look dead or automated. Keep rules above are checked first and always win.
- **Inactive 90 / 180 / 365 days** (`inactive_days`): the date comes from each account's latest post id (X ids carry their own date), zero extra reads. Fill it from the live read: Fast `GET /2/users/{id}/following` with `user.fields=most_recent_tweet_id,description,public_metrics,created_at,verified` (same owned read), Free the profile rows you already read (save `most_recent_tweet_id` or `latest_post_id` when shown). 0 posts = never posted (counts as inactive). No activity data = kept as unresolved, never guessed.
- **Bot signals** (`min_bot_score`): points, shown per account: never posted 2 · fewer than 10 posts 1 · empty bio 1 · follows 20x more than follow it (500+ following) 2 · account under 30 days 1 · handle ends in a long number 1 · no posts in a year 2 (6 months 1). Missing fields add nothing. Say: "Signals, not proof."
- With a filter on, the sample is worst first (score, then inactivity) and shows each account's score, reasons and "N days since last post" / "never posted". Accounts that don't meet the filter are counted as `not_matched`.

## Preview
`python3 <home>/scripts/xpc_core.py unfollow-preview <home>/state/following.jsonl --rules <home>/state/unfollow_rules.json --pace <pace> --export <home>/state/unfollow_export.csv`: total, kept by reason (keep list, mutual, verified, recent, unresolved), the count to unfollow, a **sample of 50** (Worst-50 style, oldest-listed first, handles shown), the `recent_note` line when most-recent-N is on ("approximate: X gives no follow dates"), the finish date at the chosen pace, and (Fast lane) the cost estimate. Be blunt when it is big (3,000 at 100 a day is a month). Say up front: unfollowing is visible to nobody, but you can't bulk-undo it; re-following is manual.

## Doomed export and Approve
1. Write the **doomed export** (`--export`) and run `export-check` on it; record its sha256.
2. Post one tap card **Approve unfollowing N accounts** (with Not yet). Only the owner's chat reply counts.
3. After that reply, write `<home>/state/approved_unfollow_<free|fast>.json`: `lane`, `mode`, `kind` (`test` for the first Fast-lane item, else `run`), `count`, `ids_sha256` (from `unfollow-preview`), `source: "owner_chat"`, `approved_at`. Never write it for any other reason.
4. Before every batch: `python3 <home>/scripts/xpc_core.py lane-plan --lane unfollow --mode <free|fast> --items <frozen list> --approval <file> --log <home>/state/unfollow_log.jsonl --tests <home>/state/lane_tests.json --pace <pace> --actions-today N [--limit-cents C --spent-mills S --owner-id ID]`. Exit 3 = refused: stop and say the reason in one line. Rules or list changed → new preview and a new Approve.

## Run (paced, check first, click once)
- Shared daily budget, batches of 25, gaps 15–25 s, ≥10 min between batches and the Slowdown policy of XPC paced delete. Posts go first, then likes, then unfollows.
- Before any click or call, write `in_flight` (id, action `unfollow`, started_at) to the resume marker.
- **Free lane:** open `x.com/i/user/<id>` (or the handle). Button reads **Following** → Unfollow → confirm → reload → button reads **Follow** → log `unfollowed`. Button already reads Follow → log `already_clear` and never click Follow (that would follow again). Account gone or suspended → `not_reachable`.
- **Fast lane:** `DELETE /2/users/{source_user_id}/following/{target_user_id}` with the owner's own token (scope `follows.write`). The token never goes on a command line (`curl -H @file`, see `<home>/playbooks/fast-lane-setup.md`). Live-tested 2026-12-05: HTTP 200 `{"following":false}`, 50 per 15 min; pace stays Free. `following: false` = `unfollowed`. Live-tested 2026-12-05 on a self-serve Pay Per Use app: works (HTTP 200). X can change this; a 403 means it's blocked again and the lane falls back to Free. The first Fast-lane unfollow is still a one-item test behind its own Approve (Fast-lane extras playbook); a 403 is a Hard stop.
- Log one line per account to `unfollow_log.jsonl` (key, result, at); clear `in_flight` after the line.

## Proof pass
Now, +2 days and +7 days (Proof pass in XPC paced delete): Free lane reads the profile button (never click); Fast lane re-reads `GET /2/users/{id}/following` once (owned read). Still following → XPC failed deletes with a link and one retry. Daily one-liner: `Unfollowed N. F failed. L left. Done by <date>.`

## Never
Follow anyone · click a Follow button · unfollow outside an approved frozen list · use a post or likes Approve · raise the budget to go faster · run in Read-only mode
- 1.2.49: add --feed-store state/analytics to unfollow-preview; the My feed protect list (contest and giveaway accounts) is always kept (feed_protect).
