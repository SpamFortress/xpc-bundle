# Proof pass (verify deletes now, +2 days, +7 days)

Loaded by the Proof pass section of XPC paced delete. Sha-pinned with the bundle; the skill's gates (read-only checks, unreachable is never gone, never delete during a check, never say Complete early) always win. Text below is moved verbatim from that skill.

### Schedule
1. **Now:** right after the run (or each day's batch), every id the run reached.
2. **+2 days** and **+7 days:** the same ids (one-off routine or maintenance tick). No 14-day check.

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
