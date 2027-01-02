# Reference moved from the xpc-filter-rules skill (1.2.56; same rules, read and follow them)

The xpc-filter-rules skill points here for the sections below. Everything here is binding exactly as it was in the skill. Safety gates that must stay in view (approval, typed confirm, money-at-risk, account checks, stop conditions, pacing limits) stay in the skill itself.

<!-- from xpc-filter-rules, lines 9-10 -->
## Pool
Posts, replies, quotes, reposts from tweets.js plus deduped community posts (label "Community"). Likes are a separate lane (Likes lane below), never mixed into this set.

<!-- from xpc-filter-rules, lines 11-12 -->
## Templates
Classic clean · Job-hunt · Light tidy · Deep archive · **Delete all my replies** (replies only; your own posts, quote posts and reposts stay) · **Giveaway replies** (replies whose text matches the `giveaway` words in `data/wordlists.json`) · **Old media** (posts/replies with photo, video, or GIF older than N).

<!-- from xpc-filter-rules, lines 15-16 -->
## Delete side
Age · types (post/reply/quote/repost/community) · media (any/text-only/has media, including GIFs) · clear-if words or #hashtags · junk ceiling · **replied-to filter** (by @account list: replies to, or @mentions of, that account) · **flop rule**: own posts and replies with < N likes after N days (never reposts; posts with no likes count are left out).

<!-- from xpc-filter-rules, lines 17-18 -->
## Ordering
Worst 50 week-one sprint ON by default (`risk_rank` in `xpc_core.py`), then chosen order (risk | low | oldest). ETA uses the whole matched count ÷ daily cap.

<!-- from xpc-filter-rules, lines 19-20 -->
## Stranger-view report
After the archive is in, run `python3 <home>/scripts/xpc_core.py stranger-report <home>/state/posts.jsonl` and load the counts onto the Page (`page-state --stranger`). A pre-delete look at what may deserve a second look: personal-leak patterns, job-hunt wording, fighty replies, old media, and giveaway replies. Counts and a few masked samples only; it never deletes. Political wording is opt-in, off by default (`--include-political`).

<!-- from xpc-filter-rules, lines 21-22 -->
## Undo reposts of one account
Optional @handle field matching the owner's reposts of that account (`RT @handle` / archive dest). Say in the UI: undoing only removes your repost; the original author's post stays public.

<!-- from xpc-filter-rules, lines 23-24 -->
## Profanity and slur preset
One-click chip filling an editable delete-word list. **Default is strong-only: stronger profanity plus the slur list.** Mild words (wtf, damn, hell, goddamn) are an optional "include milder words" add-on, never on by default. Word lists: `<home>/data/wordlists.json` (`strong`, `mild`, `slurs`), uncensored. Match with `find_words`. Owner edits live in `state/`, never the bundle.

## Profanity display and lists

<!-- from xpc-filter-rules, lines 27-32 -->

Show profanity **uncensored**; slurs show as one counted chip ("Slurs · N words"), expandable in chat or editable; the Page never prints the slur list. Two distinct lists:
- **Words we look for**: the preset plus the owner's words or #hashtags.
- **Found in your posts**: words that actually appear, each with a count and a checkbox; unticking drops a false hit from deleting.

 On each matching post card, highlight the word and list it as "Found in this post: …".

<!-- from xpc-filter-rules, lines 33-34 -->
### Risky old posts (Page toggle; flag-only, 1.2.46)
Looks for work or job venting and partying, profanity or insults, heated ALL-CAPS rants, personal info (phone, email). On only flags matches for review with the reason; nothing joins the delete words. A separate opt-in, off by default, "Also put flagged posts on the delete list", adds the risky words (data/wordlists.json risky) and Older than 1 year only when no time is set; off undoes only that. Keep wins.

<!-- from xpc-filter-rules, lines 35-36 -->
## Quote posts as their own type
Quotes are a separate checkbox from originals, replies, and reposts. With quote fields (`is_quote_status` / `quoted_status_id`) never fold them into posts or reposts. Without them, disable the checkbox, show **not available from this archive**, and never infer quotes from a status URL in the text (usually replies with a link). Counts still sum; the Quotes line may read 0 with that label.

<!-- from xpc-filter-rules, lines 37-38 -->
## Year range
The Between years picker runs from **2006** to the current year. **Delete a past era** defaults to the archive's oldest years (first year with posts through the next), never the most recent.

<!-- from xpc-filter-rules, lines 39-40 -->
## Posts with unreadable or future dates
They never match age, year or rolling-window rules. One Review line: "N posts have no readable date and are left alone"; the owner can still pick them by Keep/search.

<!-- from xpc-filter-rules, lines 41-42 -->
## Keep my photos/art
One-click keep chip in Always keep: photo, video and animated GIF count as visual media. Reposts of others' media are not "my photos/art".

<!-- from xpc-filter-rules, lines 45-46 -->
## Keep whole thread
When on, follow each reply chain back to the thread's first post (`thread_roots` in `xpc_core.py`). The chain (root, later parts, siblings) is one group; when it leaves the archive, the missing parent id is the group. One kept post keeps the whole group; show how many extra posts the rule protects.

<!-- from xpc-filter-rules, lines 47-48 -->
## Replies to yourself (thread parts)
A reply to the owner's own post (`in_reply_to_user_id` = owner) is a thread part. It has its own Replies-to-yourself box (`selfReplies`): Replies never takes it and Posts doesn't either, so "Delete replies" never strips the owner's threads; Delete everything does. The Replies row counts it.

<!-- from xpc-filter-rules, lines 49-50 -->
## Like counts
Read likes as whole numbers; "1.2K" = 1,200. Negative, junk or unparseable values become 0 and are noted in the import report.

<!-- from xpc-filter-rules, lines 51-54 -->
## Likes thresholds (own posts only)
Likes floor and ceiling ("only delete if likes are under N") apply to the owner's own posts and replies only; reposts (0 likes in the archive) are left to the undo-reposts rules. Say this on the likes controls.

Both likes controls, and any other engagement threshold, use a number input with +/− and number buttons; any typed number works. "At most 0" means zero likes.

<!-- from xpc-filter-rules, lines 55-56 -->
## Skip mentions
In a reply, X puts **every** name in the thread at the start of the text, unmarked by the display range. So ignore the whole leading run of @names in a reply, and the `RT @author` of a repost. Only skip (keep) a post when the owner typed an @name after that (`typed_mentions` in `<home>/scripts/xpc_core.py`). Say so on the toggle.

<!-- from xpc-filter-rules, lines 57-58 -->
## Replies received ≤ N
No `reply_count` (typical for tweets.js): hide or disable it and say why; never fall back to `favorite_count` or self-reply counts. Public reply counts may be fetched later read-only, with a source label. When available, same control as the likes thresholds.

<!-- from xpc-filter-rules, lines 59-60 -->
## Custom rules can stand alone
Any active custom rule builds a list for **Next: Review →** without a quick card, but only likes thresholds and type boxes work alone. Word, reposts-of and reply-to-handle rules need a ticked type, otherwise they match 0, even when a time range is set. With a ticked type they apply when the time range is "Not set."
