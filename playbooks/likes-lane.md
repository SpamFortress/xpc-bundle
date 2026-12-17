# Likes lane (opt-in, off by default)

Loaded by the Likes lane stub in XPC filter rules (moved there in 1.2.42). Sha-pinned with the bundle; the gates in the skill stub always win.

## Lane rules
- OFF by default. Turn on only on an explicit ask; never bundled into a post cleanup or nuke.
- Its own preview, Approve, daily cap, and log. Free.

## Source
`data/like.js` from the archive (fast path extracts it). Gives tweetId (and sometimes text/URL), not dates of liking. Order as listed (roughly newest first). Word or account filters work only when like.js has the text.

## Preview
Count, sample, the shared daily budget, and a finish date. Be blunt when huge (200,000 likes at 200 a day is about 2.7 years); offer filters (words, recent-first, a total cap) rather than pretending it's quick.

## Speed
Unlikes use the shared daily budget, batches and Slowdown policy of XPC paced delete: posts first, no separate likes cap; a lock or verification check stops, with a one-line reason and a new finish date.

## Per like
Open `https://x.com/i/web/status/{tweetId}` signed in → filled heart: Unlike → reload-verify. Not liked: log "already clear". Deleted / protected / account gone: log "not reachable", skip.

## Warn up front
- Likes on deleted or protected posts may not be reachable by anyone.
- X sometimes re-shows likes after an unlike (ghost likes); we re-check, but some are X's problem.
- The count under History → Likes (https://x.com/i/history/likes) can lag like the post count.

## After
Proof check now / 2d / 7d (the Proof pass section of XPC paced delete) on a sample or all, per size. Still-liked → XPC failed deletes with link and one retry. Daily one-liner: `Unliked N. F failed. L left. Done by <date>.`

## Bookmark before unlike (1.2.51, optional, off by default)
- Page: Review > More options > Remove my likes > "Bookmark them first" (picks code `lb`). In chat: "bookmark them first".
- It needs its own Approve, separate from the unlike Approve: `guard likes-bookmark-preview --items <likes>` shows the count and the extra time (one more action per like on the same daily limit). Then the owner says "Approve bookmark before unlike", and `guard likes-bookmark-plan --signed-in @h` (lane likes-bookmark) runs.
- Per like: open the post, then Bookmark, then reload-verify the bookmark. Only after that, Unlike. `guard likes-unlike-filter` passes only bookmarked or already-bookmarked ids. A failed bookmark holds that like (it is not unliked) and it goes to the failure tray.

## Never
API/MCP unlike without its own Approve (a 403 drops back to Free) · raise the budget to go faster · touch posts in this lane · click a filled-heart toggle without reading its state
- 1.2.49: likes-topic-preview skips likes on contest and giveaway posts (protected_skipped); never unlike them.
