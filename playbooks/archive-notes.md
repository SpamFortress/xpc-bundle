# Missing long-post text in the archive

Loaded by XPC archive import. Sha-pinned with the bundle; the skill's gates win.

## What happens
Some X archives made since about December 2026 cut every long post (over 280 characters) off in `data/tweets.js` with "…" and write `data/note-tweet.js` (and `deleted-note-tweet.js`) as an empty list `[ ]`. Normally `note-tweet.js` holds the full text of long posts, and X Post Cleaner joins it to each post, so word and phrase rules see the whole post. Reported by @hiropon4m on 2026-12-10 (https://x.com/hiropon4m/status/2131211433132343622); other users reported the same. X's own "Your archive" viewer shows the cut-off text too. X normally lets you request a new archive only about every 7 days.

## How the import detects it
`parse` checks `note-tweet.js`. When it is missing or has 0 entries, it counts the owner's own posts (not reposts) whose text ends in "…" after any trailing t.co links (a quote or media link) are removed, and whose X-weighted length is at least 260 (near X's ~280 cut-off; links count 23, CJK and emoji count 2). Reposts are skipped because X also cuts reposts at about 140 characters. Short posts that end in "…" are not counted.

- The count is saved as `missing_long_post_text_count` in `state/import_meta.json` (with `note_tweet_file`: `missing`, `empty` or `present`).
- When the count is above 0, `owner_notes` gets this warning (also printed by `parse`):
  "X's archive cut off N long posts with "…" and left note-tweet.js empty, so keyword and phrase rules can't see the text past the cutoff. Review your long posts and keep the ones you want, or request a new archive from X later, before deleting by keyword."
  With no `note-tweet.js` at all it says "did not include note-tweet.js". One post reads "1 long post".
- The warning never blocks Review and nothing is deleted because of it.
- Limits: a long post cut off very early (one Japanese post in a test archive was cut at 69) is not counted, and a normal post of 260+ characters that the owner ended with "…" can be counted. Treat the count as a heads-up, not an exact total.

## What to do
1. Show the warning on the Page with `page-status --tone warn` (lead: "Long posts may be cut off in your archive"; text: the `owner_notes` line). Do not put it in chat unless the owner asks.
2. Before any word, phrase or topic rule is used to pick posts for deletion, tell the owner that text after the "…" is not in the archive, so a word that appears only later in a long post will not match.
3. Suggest keeping long posts: on Pick, keep posts that end in "…" (pick-to-keep), or leave them off the delete list until the full text is available.
4. If the owner wants the full text, they can request a new archive from X once X allows it (about 7 days after the last request) and load it again. Never request an archive without the owner's OK.
5. When a later archive has entries in `note-tweet.js`, the warning goes away on its own and long posts are joined in full again.
