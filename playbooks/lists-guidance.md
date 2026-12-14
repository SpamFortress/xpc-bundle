# Lists you're on (read-only viewer + guidance)

Loaded by the Lists you're on stub in XPC filter rules. Sha-pinned with the bundle.

## Explain first (plain words)
A List is a custom feed someone makes to read a group of accounts without following them. Being on a public list is usually harmless ("News", "Giveaways"). Spam and scraper accounts sometimes add people to junk lists. X has **no "leave list" button**. The only way off someone else's list is to block the list's owner; you stay off even if you unblock them right after (X removes you when you block). Private lists are never shown to you.

## Read (no clicks)
- **Free lane:** in the bot's own signed-in browser open `x.com/<owner>/lists/memberships` (Lists → Lists you're on), scroll only. Save rows `list_id, name, owner_handle, member_count, follower_count, description`.
- **Fast lane (key already set up):** `GET /2/users/{id}/list_memberships` with `list.fields=owner_id,member_count,follower_count,description` and `expansions=owner_id` (owned read, $0.001 per list).
- Then `python3 <home>/scripts/xpc_core.py lists-on <home>/state/lists_on.jsonl`: count, lists sorted with spam-looking names first (`worth_a_look`, with the words that matched), and the guidance text.

## Show
Count, the worth-a-look lists first (name, owner, members), then the guidance. Offer only: "Want to block the owner of any of these? You tap Block yourself; you can unblock right after and you stay off the list."

## Never
Block, mute or report anyone for the owner · treat a list name as proof of spam · promise X will keep them off other lists

## Remove me from unwanted lists (1.2.45, opt-in)
On an explicit ask, offer the review in `<home>/playbooks/lists-leave.md`: pick lists to keep or leave, see per owner what blocking then unblocking does (every list that owner made; a follow lost only when one exists), then its own separate Approve for block-then-unblock. Nothing is blocked without it.
