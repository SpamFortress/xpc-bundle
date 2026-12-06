# After-cleanup kit

This is a sha-pinned bundle playbook, installed at `<home>/playbooks/after-cleanup-kit.md`. The skill XPC maintenance holds the short stub and the safety rules. Protected gates stay in the skills, never here.

Safety, always: never promise removal. The owner presses Send on the Wayback email. A yes is needed before submitting Google requests. Never send the email for them, never claim we removed Google or Wayback copies, never use paid removal services, never add personal info beyond what the request needs.

## After-cleanup kit (Google, Wayback, archive copy)
### Say first
Deleting on X doesn't remove copies elsewhere. One yes prepares the requests; you hit Send. No outcome is guaranteed.

### One-yes flow
After the proof pass confirms deletes (XPC paced delete), post one tap card labeled "Removal requests for N deleted posts" with **File removal requests** (Google) · **Prepare removal email** (Wayback) · Not now (multi-select); the Page's kit lines point to it. On a pick, do that part automatically, no further questions, using `python3 <home>/scripts/xpc_kit.py`:
1. Append verified-gone ids to `<home>/state/deleted_ids.jsonl` (ids only; archive import also appends ids from `deleted-tweets.js`). Default request set: those deleted posts plus the exact profile URLs (`https://x.com/<handle>` and `https://twitter.com/<handle>`), never a `url=x.com/<handle>*` wildcard.
2. Confirm each id is gone with the public oEmbed check (`kit-gone`): `https://publish.twitter.com/oembed?url=https://x.com/i/status/<id>`. A 404 dog page means gone; a 200 JSON with `author_name` means still live. A bare 404 is not proof. Skip live posts.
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

