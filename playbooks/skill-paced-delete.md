# Reference moved from the xpc-paced-delete skill (1.2.56; same rules, read and follow them)

The xpc-paced-delete skill points here for the sections below. Everything here is binding exactly as it was in the skill. Safety gates that must stay in view (approval, typed confirm, money-at-risk, account checks, stop conditions, pacing limits) stay in the skill itself.

<!-- from xpc-paced-delete, lines 30-37 -->
## Per item (Free lane) — check first, click once
Every step is safe to repeat. Before any click, write `in_flight` (id, action, started_at) to the resume marker. Then:
- **Post / reply / quote / community post:** open the status URL. "This post doesn't exist" or similar → log `already_gone`, no click; otherwise the owner's own article's More menu (not a parent's; brief) → Delete → confirm → reload-verify → log.
- **Repost:** open `https://x.com/i/web/status/{repost_id}` (shows the original) and read the button first.
 - **Undo repost** (highlighted) → click it → reload → confirm plain Repost → log repost id and original id (for the repost sweep).
 - Plain **Repost** → **never click it** (it would repost again); log `already_undone`.
 - Original deleted, protected or unavailable → log `already_gone`; the proof pass confirms it.
- Then clear `in_flight` and log (a Hard stop leaves it set, so Resume re-checks it first). Failures → Slowdown policy; no infinite retry.

## Fast lane Scope

<!-- from xpc-paced-delete, lines 44-48 -->
### Scope
- Posts, replies, community posts and quote posts: `DELETE /2/tweets/:id` with the owner's OAuth 2.0 user token (`OAuth2UserToken`; scopes `tweet.read`, `tweet.write`, `users.read`). Never the bot's app, never an app-only bearer, never a third-party deleter's credentials.
- **Reposts: Free lane only for now.** Two untested routes each need one owner-approved real test first: (a) `DELETE /2/tweets/:repost_id` on one repost, (b) a paid lookup that returns the original id. Until then Review says so in one line.
- Likes: not in this lane. Likes stay in the Free Likes lane unless the Fast-lane unlike test has passed; a 403 drops back to Free.
- Log each id (attempted, gone, already_gone, failed, skipped) as in the Free lane, tray included.

<!-- from xpc-paced-delete, lines 59-62 -->
## Daily one-liner
On the Page (Daily note), never as chat text (Silent bot in XPC getting started).
`Deleted N. Verified gone: G of A. F failed (links). L left. Done by <date>. Paused: none|<reason, resumes <time>>|Stopped: <reason>.`
Fast lane, add: `Spend so far: $X of $Y estimate (limit $Z).`

<!-- from xpc-paced-delete, lines 63-64 -->
## End of run
Hand off to the Proof pass below. After the immediate check, show **Verified gone** from that check on the Done area (no second check for the number).
