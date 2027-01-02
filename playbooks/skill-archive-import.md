# Reference moved from the xpc-archive-import skill (1.2.56; same rules, read and follow them)

The xpc-archive-import skill points here for the sections below. Everything here is binding exactly as it was in the skill. Safety gates that must stay in view (approval, typed confirm, money-at-risk, account checks, stop conditions, pacing limits) stay in the skill itself.

<!-- from xpc-archive-import, lines 17-18 -->
## Silent bot (archive status)
All archive status goes on the Page (`page-status`, the `START_PHASE` line), never chat (Silent bot in XPC getting started); chat only: the archive choice tap card when one is needed, the Sign in to X card for a re-check, and one tap card when the owner must send a missing part.

<!-- from xpc-archive-import, lines 19-25 -->
## Fast path — post files only
Data files sit before `data/tweets_media/`, roughly the first ~250 MB even for multi-GB archives. **Big archives come as several ZIP parts and split post files** (`tweets.js`, `tweets-part1.js`, `tweets-part2.js`, …), and a part file can sit in a later ZIP. List every ZIP part X offers and scan each one's first ~250–400 MB.
1. Download on the bot's own network unless the owner chose routing; once past ~250–400 MB (or failed), work on the partial (`.crdownload` or `.part`); don't wait for the full ZIP.
2. Scan local headers (`PK\x03\x04`) in every ZIP part, extract by name: `data/tweets.js` and every `data/tweets-part*.js`, `data/community-tweet.js`, `data/note-tweet.js`, `data/manifest.js`, `data/like.js` (for the Likes lane section of XPC filter rules, only if that lane is on), `data/deleted-tweets.js` (counts only). Raw-inflate (zlib wbits -15) until stream end (zip64 sizes may be 0xFFFFFFFF).
3. If a needed file is cut off: retry the download (up to 3 tries), then report what was recovered.
4. Then cancel the download THIS run started and delete only its partial. Cancel or delete nothing else: not a finished ZIP, not another bot's archive, not a download you did not start. With a Step 0 match there is no download to cancel. Media is never needed: deleting a post removes its media from X.
5. Download links expire (about a week); note the expiry in the resume marker.

<!-- from xpc-archive-import, lines 26-27 -->
## Fallback — manual drop
ZIP or `.js` files; suggest just the small `data/tweets.js` and `data/community-tweet.js`. Corrupt ZIP → report what parsed; never claim complete.

<!-- from xpc-archive-import, lines 28-29 -->
## ZIP check before parsing
Run `zip-check <file or folder>` first (parse records `zip_checks` too). On failure, show its plain `message`, never a traceback: not a ZIP or empty (often an expired link's error page) or cut off/damaged → download again, or request a new archive if the link expired. `partial_ok` (cut off, post files still read) can continue; check counts.

## Parse

<!-- from xpc-archive-import, lines 31-36 -->
Save the archive (ZIP parts, partials, or dropped `.js` files) in `<home>/archive/`. Parse with `python3 <home>/scripts/xpc_core.py parse <home>/archive --own-id <signed-in account's numeric id> --out <home>/state` (`parse_archive`). It writes `posts.jsonl` and `import_meta.json` to `<home>/state/` and prints the counts and `ready_for_review`.
`parse` implements these; never hand-parse around them:
- Reads **every** `tweets*.js` from every ZIP part, in order, and cross-checks `manifest.js`. A missing or cut-off part, or a count that doesn't match: say exactly what was read and keep **Next: Review →** off until the part arrives. Never claim complete.
- Tolerant of wrappers, BOM and cut-off files (keeps every complete record, reports where it stopped); one bad record never stops the import (skipped and listed); unreadable or future dates stay listed with a "date unreadable" / "date in the future" note (XPC filter rules).
- Ids stay **text** end to end (19 digits lose precision as numbers).
- Types post / reply / self_reply / quote / repost (a typed `RT @` with likes, or a reply, is a post; archive reposts carry **no original post id**). `community-tweet.js` posts are deduped and labeled "Community". Long `note-tweet.js` posts attach only when the same time and opening text match; otherwise they are listed as unmatched.

<!-- from xpc-archive-import, lines 37-38 -->
## Profile counts for the post-count card
Read `public_metrics` with `get_users_by_username` (`user.fields=public_metrics`); store `tweet_count`, `media_count` and the read time in `state/import_meta.json`. The post-count card (XPC preview confirm) shows them against the archive count.

<!-- from xpc-archive-import, lines 41-42 -->
## Optional gap-fill
Read-only live skim of posts newer than the archive date; never replace archive rows.

<!-- from xpc-archive-import, lines 43-44 -->
## Explore handoff
Year buckets and counts cover the whole archive. Page search covers its sample; a chat ask ("find my posts about X") runs `page-search` (see `--help`) on every post and sends its edits; after Done picking, `page-search --clear` empties them.

## Step 0

<!-- from xpc-archive-import: Step 0 -->
## Step 0: an archive already on this computer (before requesting or downloading)
Once sign-in is confirmed and the Page card is posted, before any archive request or download, run `python3 <home>/scripts/xpc_core.py archive-find --handle HANDLE` (add `--own-id ID` when the numeric id is known). It is read-only. It looks at `twitter-*.zip` in `~/Downloads` and `archive/` in every XPC home, including another bot's, opening only `manifest.js`. The bundle-install executor runs it first and reports `use` (or "none"); the browser step waits for that report.
- `use` is set (same account, a whole archive, generated within 30 days): parse it read-only with `parse <its path> --own-id ID --out <home>/state`. Never copy, move, rename or delete it; write `state/archive_source.json` (`path`, `generated`). No request, download or click in X. Before parse, one load-start edit (Load progress) plus `page-status --tone info --lead "Found your archive on this computer. Loading it now."`; the finish edit adds `page-status --clear`. Posts after its date use the recent-only pass below.
- `use` is none (nothing matches, or only another account, partial, unfinished or stale files): go on with the Primary path. If X already shows **Download archive** (ready), download it once; never request a new archive then.
- Never start a second download of the same file. Before clicking **Download archive**, check the browser's downloads list and `~/Downloads` for that file name (also with " (1)") or a `.crdownload`; if one is finished or running, use or wait for it and do not click again.

## Primary path — bot grab

<!-- from xpc-archive-import: Primary path — bot grab -->
## Primary path — bot grab
1. Right after the sign-in hand-back, with no button or card (XPC getting started), and only when Step 0 found no archive: X's Download-your-data page is already open from the sign-in window → request.
2. Show it with ONE edit once X confirms: `page-state --handle HANDLE --phase waiting --last-checked-ms MS` (`MS` is now; `--phase grabbing` only if X takes over a minute); never pass `--open-step`. The Archive board says the rest; no card or chat line that session. Don't switch tabs for them. Load start and finish: Load progress in XPC getting started.
3. Watch (routine, twice a day, quiet) for the X email or the settings page showing Download.
4. Login/2FA/password re-check: clean stop, `page-status --tone warn --lead "Waiting to sign in"`, raise the Sign in to X card (XPC getting started wording), then resume (the next `page-state` edit clears that warning; no other sign-in status).
