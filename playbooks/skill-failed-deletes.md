# Reference moved from the xpc-failed-deletes skill (1.2.56; same rules, read and follow them)

The xpc-failed-deletes skill points here for the sections below. Everything here is binding exactly as it was in the skill. Safety gates that must stay in view (approval, typed confirm, money-at-risk, account checks, stop conditions, pacing limits) stay in the skill itself.

## Tray sources through Export

<!-- from xpc-failed-deletes, lines 4-17 -->
## Tray sources
Failed deletes · failed unlikes (the Likes lane section of XPC filter rules) · proof pass "still live" (XPC paced delete) · reposts that reappeared (maintenance sweep). Tag each with its source.
## What is not a failure
- "Already gone" is a success (XPC paced delete) and counts as verified gone.
- Soft failures (rate limit, try again later, network drop) are requeued by XPC paced delete, not put here, until the same item fails soft 3 times ("kept failing").
## Entry
`https://x.com/{username}/status/{id}` (for reposts, `https://x.com/i/web/status/{repost_id}`; for likes, the liked post URL) · date · type · reason when known (UI miss, kept failing, still visible, reappeared, not reachable). Run tab badge only when count > 0.
## Retry
Post the **One retry pass** tap card (Not now) once the tray has items after a run or proof check. One optional retry pass per item: check state first (never click a repost toggle that already shows plain Repost), attempt, re-verify, update tray, report cleared vs still-failed. Retries count toward the shared daily budget. Then hand off ("open these and delete by hand if you still want them gone").
## Done copy
Pair with the proof pass's Verified gone count and formula (XPC paced delete): "Verified gone: G of A. Still live: S (see list). L still to go." Never "Complete" while the tray has items.
## Profile count didn't drop
The Run card says why: X's profile number is a lifetime counter that lags and may never fully drop. Point to the proof pass: verified gone, still live (with links), couldn't check.
## Export
Copyable list and CSV of remaining URLs.
