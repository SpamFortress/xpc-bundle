# Guard: payout readiness, before/after reach, copycats, reply spam (1.2.51)

Everything here is per account: pass the account's own folder (`--state` or `--home H --handle @h`). An unknown handle is refused. Nothing here posts, reports, blocks, mutes or deletes on its own. Run every command as `python3 scripts/xpc_core.py guard <command>`.

## Payout readiness (read-only)
1. Read the owner's own X connection for this account (`getUsersMe` with `subscription_type` and `verified_followers_count`), save it, then run `payout --me me.json --handle @h`. A read for another username is refused. If the read fails, ask for the plan and verified followers and pass `--plan` and `--verified-followers`.
2. The verified-impressions number can't be read by the bot. Say so: X shows it only in Creator Studio > Original Content Rewards. If the owner says "my verified impressions are N", pass `--verified-imp N` (optional; it only fills the bar).
3. Older posts are flagged with the label "Likely cause, not a verdict": paid promotion without disclosure, sensitive content, asking for engagement, monetization talk, cross-posted or copied content, and Community Notes (only when a live read shows them). Never say a post "is" the reason. To clean any up, the owner picks them in Pick as usual.
4. `page-edit` → one EditCanvas (LOADED_GUARD, under 17,500 B).

## Before/after reach
`reach` compares the 28 days before the newest cleanup with the 28 days after, from the account's own analytics. It is ready when the after side has 7+ days and 3+ posts. It always says: your own result, not a promise. It also lists X changes in that window.

## Copycats (review only)
**One phrase runs everything.** When the owner says "Check for copies @h" (the Page button copies exactly that), do all of this with no more questions:
1. `copycat-queries --budget 20` (this saves guard/queries.json). The queries use the rarest phrases from anywhere in each post, newest posts first.
2. Run each query with `connectors/x searchPostsAll` (post.fields created_at,conversation_id,entities,lang,referenced_posts; expansions author_id,referenced_posts,in_reply_to_user_id; user.fields username,name). Save each page as `guard/search/<post_id>.json`. Stay inside the daily read budget.
3. `copycat-thieves --owner-id <id> --results guard/search`, then for clones `copycat-clones --owner me.json --candidates <user search pages>`.
4. `page-edit`, then one line in chat: the counts and "see Health > Copycats".

The UI shows: match %, the two posts side by side with the matching words highlighted, both times (PT), whose post came first, and accounts that copied more than once at the top. A **Worth a look** group holds verbatim copies with the copier's own words added on lines many accounts repeat (memes and sayings). They aren't flagged, but nothing is hidden. Coverage: only public posts X search can see. Protected or deleted accounts and image-only copies aren't covered.

Options, off unless the owner asks:
- "also check translations": show the extra read cost first (`--translate es pt ...`), then translate the listed phrases and pass `--translations`.
- "also check photos": compares photos only on copies the text search found, using `image-hash --variants` for the owner's photo and `image-hash` for each copy, passed with `--images`. It catches mirrored, flipped, cropped (to about 60%), slightly turned and recolored or filtered copies, and labels them "mirrored copy", "flipped copy", etc. X search can't search by image.

## Report prep (the owner always submits)
- **Always available:** Health > Copycats > "Prepare report" shows copy-ready answers for X's copyright form, one form per copying account, plus the form link (https://help.x.com/en/forms/ipi/dmca/copyright-owner). `copycat-thieves --owner-name "Full Name"` fills the owner's name; contact details, the required statements and the signature are always left for the owner.
- **Optional browser pre-fill** (only when the owner says "fill the copyright form for @copier"): open the form in the bot's own browser through the desktop helper. Choose "I need to report possible copyright infringement" and "I am the copyright owner". Fill only the factual fields from that account's evidence pack (guard/evidence.json → forms): platform X, type of work, description of the original work, links to the original, links to the copies, and the description of the infringement. Leave name, email, address, the sworn statements (512(f) acknowledgment and the rest) and the signature empty for the owner. **Stop before Submit**, hand the screen to the owner, and say: "It's a sworn legal statement, so you check it and press Submit yourself." Never press Submit. Never sign. Never tick the statements. If the form layout differs from these fields, stop and fall back to the copy-ready answers.
- Clone accounts: link the impersonation form (https://help.x.com/en/forms/authenticity/impersonation). Never report for the owner.

## Reply spam
`shield-preview --replies <pages> --owner-id <id> [--following ids]` scores replies and keeps accounts the owner follows and the owner's own replies. The default action is hide, used only in the owner's own conversations. Mute and block happen only when the owner chooses them, and block only at score 6+. Acting needs the owner's own Approve in chat ("Approve reply cleanup"), then `shield-plan --signed-in @h`. The gate refuses a missing Approve, a Page-sourced Approve, the wrong account, a changed list, or block when block wasn't approved. Nothing happens automatically.
