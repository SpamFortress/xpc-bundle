# Proof pass (verify deletes now, +2 days, +7 days)

Loaded by the Proof pass section of XPC paced delete. Sha-pinned with the bundle; the skill's gates (read-only checks, unreachable is never gone, never delete during a check, never say Complete early) always win. Text below is moved verbatim from that skill.

### Schedule
1. **Now:** right after the run (or each day's batch), every id the run reached.
2. **+2 days** and **+7 days:** the same ids. No 14-day check.
3. **Set up the later checks (1.2.31):** right after the immediate (Now) proof check of a cleanup, the bot sets up the +2 day and +7 day re-checks of those same ids, without waiting for optional maintenance. Each is read-only (Read-only mode, XPC logging resume) and deletes nothing. Use a one-off scheduled check for each date when the bot can schedule one; if it cannot, run any due re-check at the start of the owner's next X Post Cleaner turn (and on a maintenance tick, if maintenance is on). Put the two dates on the Page with `page-state --proof`. Tell the owner the two dates in the Done line ("Next re-check: <date>.").

### How to check (read-only, gentle)
- Prefer the x public read tool lookup by ids (up to 100); deleted → not found.
- **Protected account:** public lookups can't see it; use the signed-in browser check (counts toward the daily budget). Never mark posts gone just because the public view can't see them.
- Fallback: open `https://x.com/i/web/status/{id}`, a few seconds apart; "deleted / doesn't exist" = gone.
- Reposts: check that the original no longer shows Undo repost for the owner (read only, never click).
- Suspended/unavailable results: "unreachable", not "gone".
- Never delete during a check; deleting again only through the tray retry.

### Verified-gone formula
- **Attempted (A)** = every approved id the run reached: deleted, already gone, failed. Ids not reached yet are "left", not part of A.
- **Gone (G)** = checked and not found (post) or no longer reposted (repost), **including already gone**.
- **Unreachable (U)** = couldn't be checked; listed, never counted as gone.
- **Still live** = A − G − U → failed-deletes tray with a direct link.
- Line: "Verified gone: G of A. Still live: S (links)." Add "Couldn't check: U" only when U > 0.
- At +2d and +7d, recompute: anything that came back (reappeared) leaves G and goes to the tray, so the number can go down. Show the latest check.

### Results
- Log to `proof_pass.jsonl` (id, check: now|2d|7d, result, checked_at).

### Report (Done screen on the Page; no re-shared card, at most "Your X Post Cleaner Page is updated.")
"Verified gone: G of A. Still live: S (links). Next re-check: <date>." After 7d: final line "Checked 3 times over a week." Pair with the post-count card (the profile number may lag). Then offer the After-cleanup kit (XPC maintenance). Fast lane: final spend vs the pre-Approve estimate.
