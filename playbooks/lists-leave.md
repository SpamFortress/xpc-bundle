# Remove me from unwanted lists (opt-in, off by default, 1.2.45)

Loaded by the Lists you're on stub in XPC filter rules. Sha-pinned with the bundle; the gates in the skill stub always win.

## How removal really works (say this first, in plain words)
- X has **no "leave list" button**. The API's remove-member call only works on lists **you own** (docs.x.com, Manage List Members: "A List that you own").
- The only way off someone else's list is to **block the list's owner**. X's Lists help: "To remove yourself from a List you will need to block the creator of that List."
- A block takes you off **every list that owner made**, and removes any follow between you **in both directions**. Unblocking does **not** restore the follow, and does not put you back on their lists.
- This lane always **blocks, then unblocks right away** (a soft block), so nobody is left blocked.
- Blocking runs in the **signed-in browser only**: X's API block endpoint is Enterprise-only. Never use the Fast-lane key for this.
- Private lists other people made are never shown to you.

## Lane rules
- OFF by default. Offer only on an explicit ask ("get me off lists", "remove me from lists"). Never bundled into a cleanup, Likes, Unfollow, Follower or nuke.
- Its own review, own doomed list, **its own separate Approve** (one Approve covers block-then-unblock for every planned owner), own log (`lists_leave_log.jsonl`), own pending file (`lists_leave_pending.jsonl`). No other Approve opens it.
- Keep always wins. Unpicked lists are kept. Nothing is blocked without the Approve.

## Read (no clicks)
Same read as Lists you're on: Free lane `x.com/<owner>/lists/memberships` (scroll only); or the owned read `GET /2/users/{id}/list_memberships` with `list.fields=owner_id,member_count` and `expansions=owner_id` when the Fast-lane key already exists (read only). Save `<home>/state/lists_leave_in.json`: `{"owner_handle", "owner_id", "lists": [rows list_id, name, owner_handle, owner_id, member_count], "following": [...], "followers": [...], "following_known": bool, "followers_known": bool, "already_blocked": [...], "protected": bool}`. `following` / `followers` are handles or ids from the owner's own Following and Followers lists (browser scroll, or the archive's following.js / follower.js plus handles). A list not read, or not read to the end, is `*_known: false`.

## Review (pick to keep or remove)
`python3 <home>/scripts/xpc_core.py lists-leave-preview <home>/state/lists_leave_in.json [--picks <home>/state/lists_leave_picks.json] [--protected] --items-out <home>/state/lists_leave_items.json`
- Picks file: `{"remove": [list ids], "keep": [list ids], "block_anyway": [owners]}`. Show every list (name, owner, members; spam-looking names marked worth a look, signals not proof) and ask which to leave.
- Show `how`, then each owner in `owners` with its `text`, in this order: **no-follow owners first** ("No follows affected."), then owners where a follow is lost, then "Follow status unknown".
- Follow warning only when a follow exists: both directions are checked. Neither → "No follows affected." You follow them → "You follow @x: that follow is removed and doesn't come back after the unblock." They follow you → "@x follows you: …". Both → "You follow each other: both follows are removed …". A direction that couldn't be read → "Follow status unknown … Treated as possibly affected".
- Every owner line says it takes you off all of that owner's lists, and that the owner is not left blocked.
- **Held back:** an owner who also made a list the owner kept (`held_keep_conflict`), unless the owner says "block anyway" for that owner. Unknown owner = kept (`unresolved`). Already blocked = already off.
- No lists found → "No public lists made by other people include you." Protected account → note that private lists aren't shown. Read failed → "Can't tell". In all these, no Approve card.

## Approve (separate)
Only when `items` is not empty: one tap card with `approve_card` ("Approve block-then-unblock for N list owners to leave M lists") · Not yet. Only the owner's chat reply counts. Declined or Not yet → nothing happens.
After that reply write `<home>/state/approved_lists_leave_free.json`: `lane: "lists_leave"`, `mode: "free"`, `kind: "run"`, `count`, `ids_sha256` (from the preview), `source: "owner_chat"`, `approved_at`.
Before every batch: `python3 <home>/scripts/xpc_core.py lists-leave-plan --items <home>/state/lists_leave_items.json --approval <home>/state/approved_lists_leave_free.json --log <home>/state/lists_leave_log.jsonl --pending <home>/state/lists_leave_pending.jsonl --pace <pace> --actions-today N`. Exit 3 = refused: stop and say why in one line. Picks changed → new review and a new Approve.

## Run (paced, check first, click once)
- **Pending unblocks first:** on every start, Resume, stop, crash, soft stop or next run, run `lists-leave-recover --pending <home>/state/lists_leave_pending.jsonl` first. If `pending` > 0, finish every pending unblock before anything else (even before the plan), then check again.
- Shared daily budget, **2 actions per owner** (block + unblock); never start a block if fewer than 2 actions are left today. Batches of 25, gaps 15–25 s, Slowdown policy of XPC paced delete. Last in the day's order.
- Per owner, in order: write the pending-unblock record (owner, owner_id, key, at; fsync) → open the profile → already Blocked = `already_off`, clear the record → Block → confirm → reload shows Blocked → right away Unblock → confirm → reload shows not Blocked → only then clear the pending record → log `blocked_unblocked`. Unblock fails → keep the record, log `unblock_failed`, and keep trying the recovery before anything else; if it still fails, tell the owner plainly with the profile link.
- Write `in_flight` before each click. Owner gone or suspended → `not_reachable`; still finish the unblock check.

## Status, daily one-liner, proof
- While pending records exist, status says `lists-leave-recover`'s `status_line`: "N accounts still blocked, finishing unblocks". Add `one_liner_add` to the daily one-liner.
- Proof pass (now, +2 days, +7 days): `lists-leave-proof --items <items> --observed <json>` from a read-only look at each planned owner's profile button. Each owner must be unblocked; still blocked → finish the unblock; can't read = can't tell, never fine.

## Never
Block without this lane's own Approve · leave an owner blocked on purpose · block an owner who made a kept list without "block anyway" · use the API to block · follow or unfollow anyone · promise you can leave a list without blocking its owner
