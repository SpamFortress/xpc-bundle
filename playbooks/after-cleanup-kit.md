# After-cleanup kit

This is a sha-pinned bundle playbook, installed at `<home>/playbooks/after-cleanup-kit.md`. The skill XPC maintenance holds the short stub and the safety rules. Protected gates stay in the skills, never here.

Safety, always: never promise removal. The owner presses Send on the Wayback email. A yes is needed before submitting Google requests. Never send the email for them, never claim we removed Google or Wayback copies, never use paid removal services, never add personal info beyond what the request needs.

## After-cleanup kit (Google, Wayback, archive copy)
### Say first
Deleting on X doesn't remove copies elsewhere. One yes prepares the requests; you hit Send. No outcome is guaranteed.

### One-yes flow
After the proof pass confirms deletes (XPC paced delete), post one tap card labeled "Removal requests for N deleted posts" with **File removal requests** (Google) · **Prepare removal email** (Wayback) · Not now (multi-select); the Page's kit lines point to it. On a pick, do that part automatically, no further questions, using `python3 <home>/scripts/xpc_kit.py`:
1. Append verified-gone ids to `<home>/state/deleted_ids.jsonl` (ids only; archive import also appends ids from `deleted-tweets.js`). Default request set: those deleted posts plus the exact profile URLs (`https://x.com/<handle>` and `https://twitter.com/<handle>`), never a `url=x.com/<handle>*` wildcard.
2. Confirm each id is gone with the public oEmbed check (`kit-gone`): `https://publish.x.com/oembed?url=https://x.com/i/status/<id>` (1.2.28: was publish.twitter.com, which now redirects here; the check reads the final response). A 404 dog page means gone; a 200 JSON with `author_name` means still live. A bare 404 is not proof. Skip live posts.
3. Wayback: per-URL CDX only (`kit-cdx`), including the exact profile URLs. Retry 429, 502, 503, 504 or a TLS error three times, then skip. Label JSON or `-` rows as index records, not pages to exclude. Collect exact `web.archive.org/web/...` snapshot URLs.
4. Google: no `site:` search (WebSearch is not Google). Hand over the full list of confirmed-gone status URLs. Open https://search.google.com/search-console/remove-outdated-content in the bot's browser. Signed in: paste each URL and stop at the final submit so the owner confirms (or submit each if their yes said 'submit them all'). Not signed in: the ready-to-paste list plus a one-tap Google sign-in handoff. Log each request's status.
5. Personal info in results (phone, address, email, ID numbers): prefill Results about you (https://myactivity.google.com/results-about-you; help https://support.google.com/websearch/answer/12719076) the same way.
6. Wayback email (`kit-email`): draft the info@archive.org email on the email draft card, fully filled: subject "Request to exclude archived pages of my X account @<handle>", confirmed HTML snapshot URLs in the body, period to exclude and the period the owner controlled the account, proof of control (sent from the account's email if available, plus a signed-in profile screenshot attached when supported), one plain reason paragraph, no extra personal info. Attach the full status-URL list plus unconfirmed CDX rows. The owner presses Send. See https://help.archive.org/help/how-do-i-request-to-remove-something-from-archive-org/.
7. Update the After-cleanup kit on the Page (`EditCanvas`), put "Google: N URLs ready (or submitted). Wayback: email ready, just hit Send. Next check <dates>." on the Page, then at most "Your X Post Cleaner Page is updated." (no re-shared card). The Wayback email draft card is a decision card.

### Other copies (notes only)
Others' quotes, replies, screenshots, mirrors and other search engines need separate requests per host; list the ones the owner points to. Never suggest robots.txt (it no longer removes Wayback copies).

### Receipt log
`after_cleanup_receipts.jsonl`, one row per request: date, destination, exact URLs, confirmation or ticket ID, status Waiting | Done | Rejected | Re-check.

### Re-check
- Google: 3 days after submitting, then 7 days if anything's still showing.
- Wayback: 7 days, then 14 days.
- Then monthly while any row is open (re-crawls or Save Page Now can bring copies back); a returning copy gets a new row and the same flow, prepared automatically.

## Disconnect when you're done: connected-apps sweep (guidance only)
Added in 1.2.36. Part of the walkthrough the owner said yes to (XPC maintenance, Disconnect when you're done); never started on its own. Say: "Also look over X Settings → Security and account access → Apps and sessions → Connected apps. Revoke any old ones you don't use, especially post-deleter or automation apps you tried before: they keep write access on their own tokens until you revoke them. Keep any app you still use." The Page's Disconnect card also says the owner can tell the bot "disconnect me from X" once truly done: then read back the same steps (guidance only; access stays until then for the 2-day and 7-day proof passes, retries, other cleanups and maintenance). The owner taps Revoke. The bot never opens the Revoke buttons, never revokes, signs out or changes anything there, and does not ask for the list or a screenshot.

## Older Wayback copies review (opt-in, off by default)
Added in 1.2.22. Off by default: it runs only when the owner asks for it in chat after a cleanup ("check Wayback for older copies"). It is never part of the One-yes flow, never started by a routine, a Page tap or another bot.
1. **Turn on:** `python3 <home>/scripts/xpc_kit.py kit-wayback-optin --file <home>/state/wayback_review_optin.json --on` right after the owner's ask (`--off` turns it off again). Without that file, `kit-wayback-review` exits 3 (`off_by_default`) and looks nothing up.
2. **What it looks up:** only posts logged as deleted in `<home>/state/deleted_ids.jsonl` (verified-gone ids and the archive's `deleted-tweets.js` ids), both exact status URLs per post (`x.com` and `twitter.com`). Never a wildcard and never the handle-wide CDX list: that list holds live posts too. Ids stay text end to end (a number is refused, never converted).
3. **Read-only lookups:** `python3 <home>/scripts/xpc_kit.py kit-wayback-review --handle <handle> --ids-file <home>/state/deleted_ids.jsonl --optin <home>/state/wayback_review_optin.json --receipts <home>/state/wayback_review_receipts.jsonl --fetch --out <home>/state/wayback_review.json`. GET requests to the Wayback CDX API only, with one availability-API lookup when CDX drops the connection. No Save Page Now, no form, no email. 3 seconds between lookups, at most 200 deleted posts per review (`--cap`, hard ceiling 1,000); after 3 failed lookups in a row it pauses, and a later run resumes from the receipts.
4. **Receipts:** one row per lookup in `wayback_review_receipts.jsonl` (time, id, exact URL, query, HTTP status, copies found). A rerun skips URLs already looked up.
5. **Show the owner:** how many deleted posts have older copies, each copy's exact `https://web.archive.org/web/<timestamp>/<url>` link (oldest first), and the removal-request path: an email to info@archive.org naming the copies and the time period to exclude (https://help.archive.org/help/how-do-i-request-to-remove-something-from-archive-org/). JSON or `-` rows are index records, not pages; they are counted, not listed.
6. **Request text (draft only):** `python3 <home>/scripts/xpc_kit.py kit-wayback-request --handle <handle> --review <home>/state/wayback_review.json --out <home>/state/wayback_review_request.json` fills the subject and body. Put it on the email draft card; the owner sends it and the bot never sends it. When the owner says it went out, add a row to `after_cleanup_receipts.jsonl` (destination Wayback, status Waiting) and re-check like the kit (7 days, then 14).
7. **Wording:** say a request can help. The Internet Archive reviews each request and makes no promise about the outcome, and copies on other sites need their own requests.

**Next batch (1.2.23):** posts whose two status URLs are already in `wayback_review_receipts.jsonl` come back from the receipts (no lookups) and do not count toward the cap, so each capped review moves on to the next posts (`already_checked`, `new_ids`, `left_after`). Lookups honor archive.org's `Retry-After` (+5 s); a wait over 5 minutes stops that lookup and the review resumes later from the receipts.
