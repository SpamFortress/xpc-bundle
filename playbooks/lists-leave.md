# Remove me from unwanted lists (opt-in, off by default, 1.2.45)

Loaded by the Lists you're on stub in XPC filter rules. Sha-pinned with the bundle; the gates in the skill stub always win.

## How removal really works (say this first, in plain words)
- X has **no "leave list" button**. The API's remove-member call only works on lists **you own** (docs.x.com, Manage List Members: "A List that you own").
- The only way off someone else's list is to **block the list's owner**. X's Lists help: "To remove yourself from a List you will need to block the creator of that List."
- A block takes you off **every list that owner made**, removes any follow between you **in both directions**, and they can't follow or message you while blocked. Unblocking later does **not** restore the follow, and does not put you back on their lists. So "block, then unblock" still costs the follow.
- Blocking runs in the **signed-in browser only**: X's API block endpoint is Enterprise-only. Never use the Fast-lane key for this.
- Private lists other people made are never shown to you.

## Lane rules
- OFF by default. Offer only on an explicit ask ("get me off lists", "remove me from lists"). Never bundled into a cleanup, Likes, Unfollow, Follower or nuke.
- Its own review, own doomed list, **its own separate Approve**, own log (`lists_leave_log.jsonl`). No other Approve opens it.
- Keep always wins. Unpicked lists are kept. Nothing is blocked without the Approve.

## Read (no clicks)
Same read as Lists you're on: Free lane `x.com/<owner>/lists/memberships` (scroll only); or the owned read `GET /2/users/{id}/list_memberships` with `list.fields=owner_id,member_count` and `expansions=owner_id` when the Fast-lane key already exists (read only). Save rows `list_id, name, owner_handle, owner_id, member_count` to `<home>/state/lists_leave_in.json` as `{"owner_handle", "owner_id", "lists": [...], "following": [...], "followers": [...], "already_blocked": [...], "protected": bool}`. `following` / `followers` (handles or ids) let the preview say which follows a block would remove; unknown = the preview says "If either of you follows the other…".

## Review (pick to keep or remove)
`python3 <home>/scripts/xpc_core.py lists-leave-preview <home>/state/lists_leave_in.json [--picks <home>/state/lists_leave_picks.json] [--protected] --items-out <home>/state/lists_leave_items.json`
- Picks file: `{"remove": [list ids], "keep": [list ids], "block_anyway": [owners], "unblock_after": true|false}`. Show every list (name, owner, members; spam-looking names marked worth a look, signals not proof) and ask which to leave. The owner can use the Page's Keep on a list, or say it in chat.
- Show `how`, then each owner in `owners` with its `text`: what blocking that owner does (which lists, which follows). Show held-back owners too.
- **Held back:** an owner who also made a list the owner kept (`held_keep_conflict`), unless the owner says "block anyway" for that owner. Unknown owner = kept (`unresolved`). Already blocked = already off.
- `unblock_after: true` only if the owner asks to unblock right after; say the follow is still lost.
- No lists found → "No public lists made by other people include you." Protected account → note that private lists aren't shown. Read failed → "Can't tell". In all these, no Approve card.

## Approve (separate)
Only when `items` is not empty: one tap card with `approve_card` ("Approve blocking N list owners to leave M lists") · Not yet. Only the owner's chat reply counts. Declined or Not yet → nothing happens.
After that reply write `<home>/state/approved_lists_leave_free.json`: `lane: "lists_leave"`, `mode: "free"`, `kind: "run"`, `count`, `ids_sha256` (from the preview), `source: "owner_chat"`, `approved_at`.
Before every batch: `python3 <home>/scripts/xpc_core.py lists-leave-plan --items <home>/state/lists_leave_items.json --approval <home>/state/approved_lists_leave_free.json --log <home>/state/lists_leave_log.jsonl --pace <pace> --actions-today N`. Exit 3 = refused: stop and say why in one line. Picks changed → new review and a new Approve.

## Run (paced, check first, click once)
- Shared daily budget (a block and an unblock are two actions), batches of 25, gaps 15–25 s, Slowdown policy of XPC paced delete. Last in the day's order.
- Write `in_flight` before each click. Follow each planned item's `check_first` steps. Already Blocked → `already_off`. Owner gone or suspended → `not_reachable`.
- Log one line per owner (`key`, `result`, `action`, at); clear `in_flight` after it.
- Proof: re-read Lists you're on; a list still showing → XPC failed deletes with a link.

## Never
Block without this lane's own Approve · block an owner who made a kept list without "block anyway" · use the API to block · follow or unfollow anyone · promise you can leave a list without blocking its owner
