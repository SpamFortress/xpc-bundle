# Guard: payout readiness, before/after reach, copycats, reply spam (1.2.51)

Everything here is per account: pass the account's own folder (`--state` or `--home H --handle @h`). An unknown handle is refused. Nothing here posts, reports, blocks, mutes or deletes on its own. Run every command as `python3 scripts/xpc_core.py guard <command>`.

## Payout readiness (read-only)
1. Read the owner's own X connection for this account (`getUsersMe` with `subscription_type`, `verified_followers_count`, and `active_follower_count`), save it, then run `payout --me me.json --handle @h`. A read for another username is refused. If the read fails, ask for the plan and verified followers and pass `--plan` and `--verified-followers`.
2. The verified-impressions number can't be read by the bot. Say so: X shows it only in Creator Studio > Original Content Rewards. If the owner says "my verified impressions are N", pass `--verified-imp N` (optional; it only fills the bar).
3. Older posts are flagged with the label "Likely cause, not a verdict": paid promotion without disclosure, sensitive content, asking for engagement, monetization talk, cross-posted or copied content, and Community Notes (only when a live read shows them). Never say a post "is" the reason. To clean any up, the owner picks them in Pick as usual.
4. `page-edit` → one EditCanvas (LOADED_GUARD, under 17,500 B).

## Before/after reach
`reach` compares the 28 days before the newest cleanup with the 28 days after, from the account's own analytics. It is ready when the after side has 7+ days and 3+ posts. It always says: your own result, not a promise. It also lists X changes in that window.

## Copycats (review only)
**One phrase runs everything.** When the owner says "Check for copies @h" (the Page button copies exactly that), do all of this with no more questions:
1. `copycat-queries --budget 20` (this saves guard/queries.json). The queries use the rarest phrases from anywhere in each post, newest posts first.
2. Run each query with `connectors/x searchPostsAll` (post.fields created_at,conversation_id,entities,lang,note_tweet,referenced_posts; expansions author_id,referenced_posts,in_reply_to_user_id; user.fields username,name). Save each page as `guard/search/<post_id>.json`. Stay inside the daily read budget.
3. `copycat-thieves --owner-id <id> --results guard/search`, then for clones `copycat-clones --owner me.json --candidates <user search pages>`.
4. `page-edit`, then one line in chat: the counts and "see Health > Copycats".

The UI shows: match %, the two posts side by side with the matching words highlighted, both times (PT), whose post came first, and accounts that copied more than once at the top. A **Worth a look** group holds verbatim copies with the copier's own words added on lines many accounts repeat (memes and sayings). They aren't flagged, but nothing is hidden. Coverage: only public posts X search can see. Protected or deleted accounts and image-only copies aren't covered.

Options, off unless the owner asks:
- "also check translations": show the extra read cost first (`--translate es pt ...`), then translate the listed phrases and pass `--translations`.
- "also check photos": compares photos only on copies the text search found, using `image-hash --variants` for the owner's photo and `image-hash` for each copy, passed with `--images`. It catches mirrored, flipped, cropped (to about 60%), slightly turned and recolored or filtered copies, and labels them "mirrored copy", "flipped copy", etc. X search can't search by image.

## Report link check (right before "Prepare report" or the browser pre-fill)
1. `guard report-link-check --state <account state>`. It reads the URLs and expected choices and labels from `data/report_links.json` and fetches each form.
   - `live`: use it. `dead`: 404, 410, or a redirect to the help center home or a page that isn't a form. `changed`: the form loaded but expected choices or labels are missing. `unsure`: a 403 or another block, or a fetch error. A 403 alone is not dead, because help.x.com often blocks scripts.
2. `unsure`: open the form in the bot's own browser through the desktop helper. It is live only if it shows the form with the expected choices and labels listed in `next`. Then rerun with `--browser-result live|dead|changed`.
3. `dead` or `changed`: find the current form from X's help center (links to "copyright" or "DMCA" forms; "impersonation" for clones). Check it the same way, then rerun with `--confirmed-url <url>`. It is used only if it checks out live. Tell the owner in one line that the form link changed, and note the new URL for the next release's `data/report_links.json`.
4. Never send the owner a report link that isn't confirmed. The check writes "Form link checked <date> PT: ..." into the evidence pack and the Page data, and the Page shows a form link only when it's confirmed.
5. The report answers show X's form choices to pick (from the data file).

## Report prep (the owner always submits)
- **Always available:** Health > Copycats > "Prepare report" shows copy-ready answers for X's copyright form, one form per copying account, plus the form link (from `data/report_links.json`, sent only after the link check below confirms it). `copycat-thieves --owner-name "Full Name"` fills the owner's name; contact details, the required statements and the signature are always left for the owner.
- **Optional browser pre-fill** (only when the owner says "fill the copyright form for @copier"): open the form in the bot's own browser through the desktop helper. The URL already has "I need to report possible copyright infringement" and "I am the copyright owner" selected. Fill only the factual fields, using the exact labels from `data/report_links.json` (`field_map`) and that account's evidence pack (guard/evidence.json → forms):
  - "Where is this infringement happening?": X
  - "Type of copyrighted work": Text, Image/Photograph, Audio Recording, Video/Audiovisual Recording or Other (from the report answers)
  - "Please provide a detailed description of the original work"
  - "Please provide direct link(s) to the original work if available": the owner's original links
  - "Please provide URL(s) to the infringing material (e.g., post URL)": the copy links (this is a separate field)
  - "Please provide a detailed description of the infringement"
  Leave these for the owner: Copyright owner's full name, Your full name, Company, Job title, Your email, Street address, City, State/Province, Postal code, Country, Phone number, Fax number, the three statements (512(f) Acknowledgment, good-faith belief, accuracy/penalty of perjury), the consent statement, and Signature. **Stop before Submit**, hand the screen to the owner, and say: "It's a sworn legal statement, so you check it and press Submit yourself." Never press Submit. Never sign. Never tick the statements. If the form layout differs from these fields, stop and fall back to the copy-ready answers.
- **Clone accounts:** Health > Copycats > "Prepare report: @clone" shows copy-ready answers for X's impersonation form ("Authenticity on X"): the choices to pick, your X username, the reported username, the link, and details. Also saved in guard/clone_forms.json. Tell the owner plainly: X asks you to verify with a government ID through Persona, and to confirm your email with a code; you do those yourself, check the form, and press Submit. The bot never does the ID check, never fills the owner's details and never submits. Optional, only when the owner asks: the bot may fill the reported username, links and details in its browser and stops before the ID check and Submit. The link comes from `data/report_links.json` and is checked the same way; `.../impersonation.html` is the same form.

## Reply spam
`shield-preview --replies <pages> --owner-id <id> [--following ids]` scores replies and keeps accounts the owner follows and the owner's own replies. The default action is hide, used only in the owner's own conversations. Mute and block happen only when the owner chooses them, and block only at score 6+. Acting needs the owner's own Approve in chat ("Approve reply cleanup"), then `shield-plan --signed-in @h`. The gate refuses a missing Approve, a Page-sourced Approve, the wrong account, a changed list, or block when block wasn't approved. Nothing happens automatically.

### Coordinated reply-ring check (opt-in)
When the owner says "Check for reply rings @h" (~10–15 X reads across recent threads), fetch recent replies across the owner's last 5–10 active threads and run `reply-rings --replies <pages> --owner-id <id> [--following ids]` (saves `guard/reply_rings.json`), then `page-edit`. Clusters accounts showing tight-window co-replies, high text/template similarity, mutual-reply amplification, or newly-active/verified-low-follower overlap. Always label results strictly as **signals, not proof**—nothing is hidden or muted until the owner approves in chat.
