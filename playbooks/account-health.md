# Account health signals and investigator report (read-only)

Loaded by the Account health section of XPC maintenance. Sha-pinned with the bundle.

## What it is
A read-only look, after a cleanup (or on the owner's ask), for patterns worth reviewing. **Signals to review, never a verdict.** X has no public check for reduced reach, so never say an account is or isn't "limited", "shadowbanned", "flagged" or "safe". Use the words "signals to review".

## Run
`python3 <home>/scripts/xpc_core.py account-health <home>/state/posts.jsonl --log <home>/state/run_log.jsonl [--log <home>/state/unfollow_log.jsonl --log <home>/state/followers_log.jsonl] --gone <home>/state/deleted_ids.jsonl`
Local only: no X calls, nothing changes. Posts already deleted (`--gone`) are left out.

## Signals
| Code | What it checks | Plain line |
|---|---|---|
| `repeated_posts` | 3 or more live posts from the last year with the same text (links and @names ignored) | Repeated text is a common spam pattern |
| `action_burst` | Deletes, unfollows and removals per local day (over about 350) or per 15 minutes (over 45) | Bursts can trigger X's checks; keep the pace steady |
| `high_risk_terms` | Live posts with slurs or self-harm insults | The posts most likely to be reported |
| `reply_heavy` | Last 30 days: 50+ replies making up 80%+ of posts, or 10+ replies repeating the same text | Lots of near-identical replies can look automated |

## Show it
Page Daily note or one short Page status line (`page-status --tone info --lead "Account health" --text "<summary>"`), then the signal lines and the note: "These are signals to review, not a verdict." Nothing stood out → one line saying so. Offer next steps only as choices (Keep, a new cleanup preview, slowing the pace); never start a delete from this check.

## Never (both parts)
Claim an official or verified verdict · call it a shadowban test · delete, unfollow or block from this check · send post text anywhere

## Investigator report (1.2.43, on the owner's ask: "check my account health")
An outside look at the account, read-only. Outside checks use Grok Bot's shared X read tools (`x` namespace), which read as Grok Bot, never the owner's login. **Signals to review, never a verdict.** Never say shadowbanned, limited or safe.

### Gather (stay under 30 reads a minute; a quick check uses about 50 to 80 reads, see Quick check below)
1. `get_users_by_username` (withheld, protected, followers).
2. Posts and replies, last 65 days, reposts left out: `search_posts_all` `from:HANDLE -is:retweet` with `start_time` 65 days back, 25 per page (`get_users_posts` with `exclude` can stop early). Keep id, created_at, text (note_tweet.text when present), public_metrics.impression_count, withheld, possibly_sensitive.
3. **Outsider search**: compare that list with the owner's own list (archive or `get_users_posts` pages) for the same window: found / total. Run it **3 times, at least 5 minutes apart**; record each run.
4. **Reply threads**: 10 newest replies, each `search_posts_all` `conversation_id:<id> from:HANDLE` (1 read each): found / total, 3 runs. Relevancy order is not X's in-app reply order: never use it.
4b. **Reply views vs other replies** (about 30 reads): `search_posts_all` `from:HANDLE is:reply` (last 60 days, up to 3 pages); fill missing conversation_id with `get_posts_by_ids`; one reply per conversation; `get_posts_by_ids` on the conversation ids (missing = parent deleted or protected, leave out; root author = the owner = own thread, leave out). For each of up to 25-35 threads: `search_posts_all` `conversation_id:<id> is:reply` from 2 hours before to 2 hours after the reply (widen to 24 hours if fewer than 5 other replies). Busy threads need 2 search pages. Peers = other people's replies, the post author's left out. Mark `answered_by_author` when the post author replied to the owner's reply. Store as `reply_peers[{cid, reply{id, created_at, impressions, likes}, peers[{created_at, impressions, likes}], answered_by_author, excluded}]`. The script leaves out replies and peers under 1 hour old and threads with fewer than 5 peers. Hidden replies don't come back from search, so they can't be judged. Fewer than 20 usable threads = "Not enough data". Flag only when the median percentile is under 15% AND 40%+ of the replies got likes (and like-matched replies also trail): "a pattern consistent with your replies being pushed down". Never "hidden" or "shadowbanned".
5. Optional, any browser signed out: open each of those replies' own permalink (x.com/HANDLE/status/<id>) and note whether it loads → `reply_permalinks[{id, loads}]`. Context only: it shows a direct link works, not reach. Do **not** try to judge "Show more replies" / "probable spam" signed out: X shows only the top 2-3 replies, then a login wall, so collapse is "can't tell from outside". 1.2.47: the opt-in Outside view check (outside-view.md) reads folds signed in as a second account the owner made, only on the owner's ask.
6. Browser lane where the owner is signed in, read-only: Under the Hood (x.com/i/jf/under_the_hood) is X's own answer. **X builds this report once a month, so it shows last month's labels. Anything newer will appear in next month's report.** Reply-related labels it can show: SPAM_HIGH_RECALL / SpamHighRecall and PROMOTES_REPLIES; the reply-spam label RiskyHighVizReply is not in the report (underTheHoodLabels.strato). Record the period, post count, generated date, label names (account or post), counts and listed posts → `browser.under_the_hood{checked, period, posts, generated, labels[{name, scope, count}], post_ids}`. Limits: it needs 10+ posts in the prior month and an account at least 1 year old, and it covers **only the previous month**, so say "for <period>". X's old Account status page (x.com/settings/account_status) no longer exists; don't send the owner there or ask for a password.
7. Optional friend check (never required): the report lists 5 recent reply links: "If you want certainty, ask a friend who doesn't follow you to open these and see if your reply is in the main list or under Show more." Owners who want this without a friend can turn on the Outside view check (outside-view.md).
Write the probe json (`handle, checked_at, account, posts[type: post|reply|quote], search_runs[{found,total,at}], reply_runs[...], reply_peers?, reply_permalinks?, browser?`) to `<home>/state/health_probe.json`.

### Quick check: timing and read plan (1.2.43, the default for onboarding, on ask and monthly)
Measured on @John_wintersIV, Dec 13, 2026 at 11:22 PM PT: **about 50 to 80 X reads, 2 to 4 minutes** (53 reads and about 1 min 50 s on one account) of X reads at the 30-a-minute pace, plus 0.2 s each for `health-report` and `page-health`. That fits inside the ~5-minute Page build, so run it **alongside** the build, never before it. The Under the Hood read runs in the browser lane at the same time.
| Stage | Reads | Time |
|---|---|---|
| Account, posts and replies for 65 days (`from:` search, 25 a page), own timeline for 14 days (outsider search) | 14 | 28 s |
| Fill missing conversation ids, look up the posts they replied to (25 ids a call) | 5 | 12 s |
| Reply views vs other replies: one `conversation_id:` search per thread, ±2 h (24 h only if fewer than 5 others); stop at 22 usable threads | 24 | 50 s |
| Reply threads: 10 newest replies, `conversation_id:<id> from:HANDLE`, ±1 min | 10 | 19 s |
| `health-report` + `page-health` (local) | 0 | 0.4 s |
- Pace at one read every ~2 s with up to 2 in flight, so there are no idle gaps and you never pass 30 a minute. Stop the reply-views loop at 22 usable threads. Each check runs **once** in a quick check; the 3-run repeat (5 minutes apart) is only for validation and a future Deep scan.
- Before 1.2.43's speed fix, the playbook asked for 3 runs at least 5 minutes apart: 9:33–9:47 PM PT on Dec 13 (14 min) and about 110 reads, plus a separate reply-views pass.
- While it runs, show progress on the Health tab without blocking: `page-health --checking DONE/TOTAL --step "<stage>"` (text only, no second progress bar). Update it at most 3 times (start, halfway, before the report), then fill the card with `page-health <report.json>`.
- Put the reads you spent in the probe (`x_reads`) and `mode: "quick"`. The report's `basis_line` (for example "Quick check: based on 171 posts and 22 reply threads (53 X reads), checked Dec 13.") sits under the badge, and every bar shows its n.
- **Chat verdict message**: exactly two lines, the `verdict` and then the `basis_line`, for example "No problems found" / "Quick check: based on 171 posts and 22 reply threads (53 X reads), checked Dec 13." Nothing else unless something is Worth a look.

### Run
`python3 <home>/scripts/xpc_core.py health-report <home>/state/health_probe.json [--baseline <home>/state/health_report_prev.json] > <home>/state/health_report.json`
Signals come from `data/algo_signals.json` (refresh: `playbooks/algo-signals-refresh.md`).

### Confidence (every check shows one)
| Check | Confidence | Why |
|---|---|---|
| Under the Hood (previous month only) | confirmed_by_x | X's own word |
| Withheld flag (API) | confirmed_by_x | X's own field |
| Reply links open signed out | weak (context) | a direct link works; says nothing about reach |
| Collapsed replies | cant_tell | hidden behind X's login wall when signed out |
| Follow-for-follow posts | strong | confirmed by an X post |
| Reply views vs other replies | weak | public views only; big accounts rank high, small ones sit near the middle |
| Optional friend check | cant_tell (owner's choice) | 5 reply links for a friend who doesn't follow you; never required |
| Outsider search, reply threads | weak | API search index, not the app's ranking; agreed with Under the Hood for 1 account (Nov 2026) |
| Views trend, repeated text, short replies | weak | a hint, triggers aren't public |
| Not run | cant_tell | |
A check whose result flips between runs shows as unreliable and is never a signal.

### Show it
Lead with the `verdict` line. Nothing fired → exactly "No problems found" and no advice. Each signal: its plain line, confidence, and fixes **with their source link** (an xai-org/x-algorithm file or a post from @XOpenSource, @kcoleman or @michaelo). Independent claims appear only as "Unconfirmed tip:", never as an instruction. Save the report as the baseline for the next run (`compare` shows before/now).

### One-line verdict (top of every report)
`verdict` is exactly one of: "No problems found", "Worth a look: <the one thing>", "Not enough data yet". Worth a look only when a strong or confirmed-by-X check flags something, or two or more weak checks flag together; one weak signal alone stays "No problems found" (it still shows in its row). Not enough data yet when fewer than two core checks (outsider search, reply threads, impressions, reply reach, Under the Hood) could run. Never say shadowbanned.

### Account health card on the Page
The card is tab 2 (Health), between Archive and the rules (Pick). If the owner skips or declines the offer, run `page-health --skipped`: tab 2 turns gray with a Skipped chip but stays tappable and says "You skipped this. Say *Run health check* in chat." A filled report replaces that. After a report, fill it: `python3 <home>/xpc-bundle/scripts/xpc_core.py page-health <report.json> --canvas <saved ReadCanvas>` prints one EditCanvas edit (LOADED_HEALTH, about 3 KB, always under 20,000 B). It shows a colored verdict badge (green No problems found, yellow Worth a look, red only when X's own labels flag, gray Not enough data yet), each check with a bar or chip for its real measured value (found/total, reply-views percentile, unflagged/checked, share of replies, label count; never a made-up overall score), its confidence and date, the month-behind Under the Hood note, and the friend-check links. page-verify and page-where ignore the card's data, so they still pass.
### Offer while the Page builds (onboarding, once)
While the Page builds (about 5 minutes), send one tap card: "Want me to check your account's health while your Page builds?" with **Yes** and **Skip**. Yes → gather + `health-report`, then fill the card with `page-health` once the full Page is written. Skip (or no answer) → `page-health --skipped` grays tab 2; "Run health check" runs it later. Save the answer in `<home>/state/health_offer.json`; never offer again or nag.

### Suggested rule tweaks (in the card)
Only for a check that flags (status signal) and has a sourced fix in `data/algo_signals.json`: one line such as "Under the Hood shows labels on some posts: add those posts to your delete list?" with its Source link, plus "A suggestion for your rules, not a fix: deleting posts isn't shown to change reach." Never claim deleting will fix reach. The owner applies a tweak with the normal rules on Pick; nothing is added to the list automatically.

### Before and after a cleanup
- After Approve, before the first delete batch: run the gather steps and `health-report <probe.json> --save-baseline <home>/state/health_baseline.json` (read-only, within the shared 30/min and 1,000/day X reads; about 60 reads). Skip it if reads are short; never delay the cleanup for it.
- 7 days after the run finishes (with the final proof-pass re-check): gather again and run `health-report <probe.json> --baseline <home>/state/health_baseline.json`. Show the verdict before and now, the `compare` numbers, and the `compare.note` word for word: correlation, not proof; other things also change reach. Never claim the cleanup caused a change.

### Monthly re-check reminder (opt-in, offered once)
X builds Under the Hood once a month (Dec 2026 report was generated Dec 7). After the first report, offer once: "Want a monthly account-health re-check around the 8th? Read-only, you can pause it any time." Yes → the main bot creates the routine (never auto-created, never offered again after a No). Each run: gather + `health-report --baseline <last report>`, read Under the Hood in the signed-in browser (x.com/i/jf/under_the_hood) for last month, fill the Page card, one short message with the verdict line. "Pause health check" pauses it.


### Health tab extras (1.2.44, read-only, no auto-actions)
- **Counts on suggestions:** `page-health REPORT --posts <home>/state/posts.jsonl` adds "Would catch N posts · N replies · N reposts" to each sourced suggestion, counted with the same rules engine as the Pick table.
- **Profile mix pies (Review):** two small pies from the Review totals: the archive now and what stays after the approved list. The only pie on the Page.
- **Following checkup:** `social-checkup IN.json` with the owner's following list (owned read or signed-in browser list, with most_recent_tweet_id), following.js ids and capped user lookups (suspended / not found). Counts suspended, not found, and no post in 12+ months, plus a following-vs-followers bar. Keep reads inside the shared 30/min, 1,000/day; when a list isn't available, leave the section out (can't tell).
- **Spam follower review:** same transparent points as the follower lane (no posts, empty bio, extreme ratio, new account, digit handle, inactive). Each row has high/medium confidence and a profile link; worded "looks like a bot or spam account (signals, not proof)". Nothing is removed or blocked.
- **Lists you're on:** from a list-memberships read when one is available (`lists` in IN.json); spam-looking names or owners are marked worth a look. X doesn't let you remove yourself from someone else's list. With no read, the card says can't tell.
- **Likes by year:** `likes-insights like.js…` counts likes by the year of the liked post (from its id); like.js has no like dates.
- **Feed lean (rough topic sort):** `likes-insights like.js… --posts posts.jsonl` sorts likes and the owner's own posts into politics, humor, sports, art/creative, tech, news, crypto/finance, other with the keyword/hashtag lexicon in data/topics.json (deterministic, no X reads). Recent vs older likes shows only when like.js order tracks recency (concordance of file position with liked-post id time ≥ 0.8); otherwise "can't tell recency from the archive". Basis: x-algorithm README (Phoenix reads the viewer's recent engagement history, the user action sequence) and home-mixer/params/param.rs (RecentViewsSequenceLength, VMRankerSendHistoryTopics). On "preview likes about <topic>": `likes-topic-preview like.js… --topic T`, then unliking only through the opt-in likes lane with its own Approve. Never promise the feed changes; point to X's "Not interested in this post" and muted words as faster tools.
- Fill the Page with `page-extras --social S.json --likes-insights L.json` (one small EditCanvas each).
- **Topics by reading (1.2.44):** `topics-export --posts posts.jsonl --out T.json` lists the most recent 600 own posts and replies plus up to 300 recent reposts (id, kind, text; local only). The bot reads them in batches of about 100 and gives each one topic from: Politics, Humor and memes, Tech, Sports, Faith, Family and life, Local and community, News and current events, Business and money, Crypto, Cars, Giveaways and contests, Art and creative, Outdoors and animals, Entertainment, Health and fitness, Food, Music, Gaming, Science, Education, Parenting, Military and veterans, Guns and hunting, Pets, Travel, Fashion and beauty, Relationships, Self-improvement, Spam and promo; "Can't tell" only when there is nothing to read (bare link, lone emoji, media with no text). 1.2.46: a link-only reply (only a link, or @mentions plus a link) carries parent_id; run `topics-export --parents parents.json` after one read-only `get_posts_by_ids` call for its `parent_ids` (at most 100; save `{"texts": {id: text}, "unavailable": [ids]}`), then label each row that has parent_text from the post it answers and add `"via": "parent"` to that label row. No parent_text (deleted, private, over the budget) stays Can't tell. Stay neutral, don't judge the content, don't guess beyond the text, and never share post text outside this computer. Also write up to 5 specific themes in plain words. Save `{"labels": [{"id", "topic"}], "themes": [...]}` and run `topics-apply --labels labels.json --posts posts.jsonl [--likes like.js…] --out L.json`; it keeps only known topics and real ids, ignores duplicates and bad rows, and uses the keyword sort for anything unlabeled. Then `page-extras --likes-insights L.json`. The Page shows "What you post about" (original posts) and "What you engage with" (likes plus replies to other people's posts; closer to what shapes your feed), each with its source and date range, "Sorted by reading N posts." or "Rough keyword sort.", the themes, "Emerging lean" (last 30 days vs before; engagement first, own posts with a note when there are no likes or replies; a topic shows only with 15+ recent posts, +10 points or more, and 8+ more posts than the earlier rate predicts), "Accounts you reply to most" (top 10 from in_reply_to_screen_name, last 90 days, no reads), and steering tips: the likes lane (opt-in), "Not interested", muted words, and the Topics you follow on X (xai-org/x-algorithm query_hydrators/followed_grok_topics_query_hydrator.rs; simclusters_source.rs and the engagement-signal hydrators also feed candidates). X's own topic tags (context_annotations) came back for 2 of 5 of John's posts on 2026-12-14 and were missing on the other 3, so use them only as an optional cross-check when reads allow, never as the sort.

### Deep scan (1.2.44, opt-in, offered once)
After the cleanup's proof-pass checks finish (never during deletes or verification), ask once: "Want a deeper health check over the next few days? It uses spare X reads and a little Grok Bot usage each day." Only on yes, the owner's bot creates a daily routine with this prompt:

> X Post Cleaner deep health scan, day run. Read-only; no X writes. Budget: at most 800 X reads this run, paced under 30 a minute, and skip the run if fewer than 900 of today's 1,000 shared reads are left. Gather more reply threads and older posts than earlier runs (account-health.md Gather, skipping ids already in <home>/state/health_deep_probe.json), save the new probe, then run `health-deep-merge <home>/state/health_deep_probe.json NEW.json --out <home>/state/health_deep_probe.json`, `health-report <home>/state/health_deep_probe.json`, append the health card to <home>/state/health_deep_cards.jsonl, fill the Page with page-health, and run `health-deep-stop --cards <home>/state/health_deep_cards.jsonl --started <first day>`. If it says stop: delete this routine and send one message: "Your health check is fully complete" with the verdict and the basis line. Otherwise stay silent. "Pause health check" deletes this routine.

Stop rule: stop when the last three runs agree (same verdict, and every shared bar moved less than 5 points, two runs in a row) or after 7 days, whichever comes first. The settled stop counts only when the agreeing runs cover at least 40 usable posts and 15 reply threads (from the basis line); otherwise it keeps going to day 7. Merged reports use mode "deep" and cumulative n, so the basis line reads "Deep scan: based on N posts and M reply threads (R X reads), Dec X–Y."



## Active & verified followers (1 API call)
When checking account health or audience, include `active_follower_count` and `verified_followers_count` in `getUsersMe` and record with `an-me --store <home>/state/analytics --me me.json` so Active followers (`X of Y · Z%`) and Verified followers show automatically.
