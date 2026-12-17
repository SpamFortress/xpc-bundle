# Changelog

Release history for the X Post Cleaner bot bundle. Each release is an immutable tag `xpc-vX.Y.Z`. The README describes only the current release.

## 1.2.51

- Payout readiness (Analytics > Payout, read-only): progress toward X's Original Content Rewards requirements (Premium or higher, 500 verified followers, 500,000 verified Home Timeline impressions in 90 days with replies excluded). Plan and verified followers are read from the account's own X connection, with typed input as the fallback. The impressions number isn't available to the bot (X shows it in Creator Studio > Original Content Rewards); the owner can type it in to fill the bar. Older posts that might hold the account back are flagged as "Likely cause, not a verdict".
- Before and after: your own result (Analytics > Reach): the 28 days before your newest cleanup against the 28 days after, with X changes in that window listed. Not a promise.
- Copycats (Health, review only): clone accounts (lookalike handle, same photo or bio; same name alone never counts) and content thieves. The thief search uses each post's rarest phrases, newest posts first, within a read budget. Results show match %, the two posts side by side with matching words highlighted, both times, whose came first, accounts that copied more than once at the top, a "Worth a look" group for verbatim copies with added commentary on widely repeated lines, and an evidence pack per copy. "Check for copies" copies one short line to paste into chat, and the bot does the rest. Optional, off by default: translated copies (cost shown first) and photo matching (mirrored, flipped, cropped, turned or filtered copies). Only public posts X search can see are covered.
- Report prep: copy-ready answers for X's copyright form per copying account, plus the form link. An optional browser pre-fill (playbooks/guard.md) fills only factual fields and stops before Submit. The owner always signs and submits; the bot never does.
- Reply spam: preview (hide by default; mute or block only when chosen) and one Approve in chat. No automatic actions.
- Follower soft-remove is the existing "Remove this follower" action (follower lane); there's no block-then-unblock fallback.
- Likes: optional "Bookmark them first" before unliking, off by default, with its own Approve. A like is unliked only after its bookmark is confirmed.
- Report links kept current: the copyright and impersonation form URLs, the expected form choices and field labels, and last_verified live in `data/report_links.json`. `guard report-link-check` runs right before "Prepare report" or the browser pre-fill, and weekly from the daily update check. A 404, 410 or redirect to a non-form page is dead; a 403 is unsure, so the bot confirms in its own browser. A dead or changed form is replaced only by a current form it confirmed, and the owner is told. The evidence pack records "Form link checked <date> PT", and the Page shows a form link only once confirmed.
- Report forms matched to what X shows (browser-verified Dec 16, 2026): the copyright answers use the form's own labels, the copy links go in "Please provide URL(s) to the infringing material (e.g., post URL)" and the owner's links in "Please provide direct link(s) to the original work if available", and each copy gets a "Type of copyrighted work" (Text or Image/Photograph). Owner-only fields, statements and signature are listed as the owner's. Clone accounts get copy-ready impersonation-form answers, with a plain note that X asks the owner to verify with a government ID through Persona and to press Submit. Label matching ignores trailing punctuation and extra explanatory text; the impersonation form's .html URL and its after-picks URL count as the same form. When the Page data is trimmed, "Worth a look" rows are kept ahead of plain not-counted rows.
- Expand reading view on Health, Analytics and Review: full screen, larger text (also on phones), section chips, account pills, Escape or Close back to the same spot. Approve stays in the normal view only.

## 1.2.50

- Several X accounts, no cap. "Add account" signs in with the new account's own browser profile and pulls its archive into its own folder (`<home>/accounts/<handle>-<8 hex>/`: archive, rules, keep lists, goals, feed, undo log, logs, resume markers, daily budget). Your first account stays where it was, so a 1.2.49 install becomes account #1 with nothing moved (`accounts migrate`), and rolling back to 1.2.49 keeps working.
- Handle pills on the Page, each with its own color and initials. A pill switches instantly and shows only that account's health, counts, rules, goals, archive and queue line (light summaries only; full archives stay on the bot's computer). With many accounts, the ones not loaded, deleting or queued show pill-only, then a "+N more" chip; "show @handle" loads one. "For @handle" on Review, Approve and Run.
- Isolation: `accounts guard` before every plan, Approve and run (signed-in handle, code handle, folder owner and archive account must match); `picks` and `batch-freeze` refuse another handle's folder.
- One delete queue: deletes never run on two accounts at once ("Can't run deletes on two accounts at the same time; it raises the chance X locks your accounts for automation under its own rules."), then the bot offers to queue. The queued account is approved at queue time and starts on its own after the current one with a short gap (20 min default), no second submit; the queue survives restarts. A lock or verification on any account pauses the whole queue until the owner resumes (replaces the older per-account pause). Queue order, ETA per account, Remove and Up/Down on the Page (XPCQ1 code). A global daily cap across accounts (default 350, 25 to 350) plus each account's own cap; Fast-lane accounts follow X's API limits but never run alongside another account. One combined daily one-liner.
- Archive expiry tracked and reminded per account. Removing an account wipes its folder and browser profile after the typed confirm "REMOVE @handle"; your first account stays, you can remove the others.
- Review pies: each kind of post now keeps one fixed color in both pies and the legend (Posts blue #0072B2, Replies orange #D55E00, Reposts green #009E73, Quotes magenta #B5548E, Community dark gold #8C6D1F). The old size-based colors gave the two largest kinds pale near-white tones, which some viewers drew as blank legend squares. The new colors are medium to strong, easy to tell apart with common color blindness, at least 3:1 against both the light and the dark Page background, and the legend squares keep a thin outline.
- `accounts` and `queue` commands never crash on an older, missing or damaged Page file: they print one JSON line with ok false and a plain note (for example, that the Page is still on the older version and needs the 1.2.50 Page update first) and change nothing.
- New: `scripts/xpc_accounts.py` (`accounts` and `queue` commands), `playbooks/accounts.md`. The update gate counts a running or queued account as busy.

## 1.2.49

- Goals in Analytics carry into Pick and Review. A new Goals sub-tab has a goal form (move toward, move away from, age, likes, kinds). It's saved by chat ("Set my goal: ...", an-goal) or used on the Page right away.
  - Saved goals pre-fill Pick: the first goal's delete item plus every keep item, with a banner and Undo.
  - Review shows "Your goal" (in these picks / not in these picks).
  - Done picking sends the goal item ids (field g in the picks code). decode_picks returns `goal`, so the bot's preview names them.
  - "Copy to chat" gives the exact phrase plus a picks code. Rules all apply together, so one delete suggestion is one cleanup; keep words add up.
- Suggest rules only uses real causes: Possible limits (sensitive-media warning, slurs), posts competing with each other (repeat reposts, newest copy kept), and the owner's goal. It never suggests deleting old or low-like posts to lift reach. It pre-fills only and always ends at the preview and Approve.
- My feed (new Analytics sub-tab): a read-only For You sample and X Interests, grouped into topics and junk by share (ads, spam in other languages, engagement bait).
  - "Looks machine-made (possible AI slop)" needs at least 3 examples, and the examples are shown first.
  - Per topic: More / Same / Less. Per junk group: Remove.
  - Opt-in actions, each with its own Approve: unlike, unfollow, uncheck/check interests, muted words, and muted-word packs (crypto shilling, engagement bait, political overload) for 30 days or forever. Deleting replies is a separate opt-in through Pick, Review and Approve.
  - Contest and giveaway accounts plus a protect list are never removed. An undo log (feed-undo-log) records each unlike, unfollow and mute. "Did it work?" compares the junk share with the read before.
- New commands: an-goal, an-suggest, page-goal, feed-read, page-feed, feed-plan, feed-undo-log. New playbooks: goals.md, my-feed.md (ad interests and sensitive-content/language settings are guidance only).

- Projected outcome (estimates) on Health, Analytics, Pick and Review: delete, keep and protected counts, suggestions covered, finish date and "Since your last change". Same numbers from the bot with the new project command. Never a reach promise.
- Integration fixes: undoing a goal keeps keep words and Keeps added after it; the My feed protect list now also guards the unfollow and follower lanes, and contest likes are skipped by the likes lane; the undo log logs a retried step once and never reverses an entry twice (--undone).
- Accounts (guards only; switching comes later): goals, feed read, feed plan, undo log and projections live in one store per account (--signed-in, owner.json); an Approve code must name its account. The Accounts box keeps 2 to 12 accounts.
- Integration selftest: chained changes across tabs recomputed from scratch, with the Page and bot agreeing at every step.

## 1.2.48

- Account analytics, from the owner's request: a new Analytics tab (a sibling of Health) with sub-tabs Summary (plain summary, 3-5 KPI cards with deltas, sparklines and grades, period pills, one try next), Reach (weekly typical views with X update and cleanup markers, volume vs rate, every number with its inputs on tap, follows vs unfollows), Posts (top posts with percentile badges, labeled "A guess" with signal, evidence, what would disprove it and a next test; a standout counts only when engagement rate isn't below usual; formats with Fading tags; posts that compete with each other since X's Dec 9 repeat-media change; first 2 hours), Audience (best-times heatmap, followers vs non-followers, follow funnel), Video, Experiments (2-week tests called only when the lead holds in both weekly checks; cleanup impact) and Settings (sources, read schedule, paid API backup, creator programs near thresholds). The sub-tab and pill persist; empty sub-tabs say what to do.
- Read-only and off by default: reads only when the owner asks or on a schedule they approved. Sources in order: X analytics (x.com/i/account_analytics read in the signed-in browser, or exported CSVs; tolerant headers; overlapping files merge; X's own numbers win), the archive (likes on the owner's own posts and replies; reposts are left out because they carry the original post's likes), the Outside view, and an optional paid X API backup on the owner's Fast-lane key (cost shown first, owner yes, key check and stop-at-$ limit).
- Grades: bootstrap with shrinkage toward no change; Not ready only below 3 comparable posts after pooling, always with what's missing, when it's ready and the fix. Missing inputs read "not available", never 0. Commentary splits each change into volume (posts) vs rate (per post) and names visible causes (a standout post, a posting gap, a short archive). Period figures are appended to state/analytics/history.jsonl.
- Health keeps restrictions, the Outside view and a new Possible limits card (never a verdict), with one link each way. X code facts (small-account boost, ranking, repeat media, labels) cited by file and line from xai-org/x-algorithm, without raw weights.
- New commands: an-import, an-dashboard, an-settings, an-api-estimate, an-test, page-analytics (up to 4 EditCanvas edits, each under 20,000 bytes: LOADED_ANALYTICS and LOADED_AN_MORE1..3; page-verify ignores them). New playbooks account-analytics.md and page-edits.md (Page edit and lane details moved out of the skills to keep them under the size cap).

## 1.2.47

- Outside view check (opt-in, off by default), from the owner's request: signed in as yourself X always shows you your own replies, so a second account gives a better, still not definitive, read on whether replies and search are hidden from others. New Health tab card "Outside view check (optional)" with "What a second account adds", setup steps, Ready, results, Stopped, and a trend chart. The owner creates the checker account on X's own sign-up (separate email, plain name, no posts, bio or banner, follows nobody, especially not the main account) and signs it in once in a separate browser profile (`<home>/checker-browser`); the bot never creates accounts and never sees the password. Runs only when the owner asks, at most once a day, read-only (open, scroll, expand folds), random 20 to 45 s between page opens (`outside-gap`), and stops on a lock, verification, captcha, warning or rate limit (no loops, no retry that day).
- Checks: search Latest and Top for recent posts, People search and typeahead, profile and Replies tab, a temporarily restricted or caution notice, sensitive-media warnings on up to 3 recent media posts, 2 to 3 exact-phrase searches, one hashtag search, and 10 to 20 recent reply threads (main list, behind Show more replies, behind Show probably spam, not found, thread unavailable, with position such as 7th of 40).
- Results (`state/outside_view.jsonl`, local only, no post text): the summary line ("Seen from one outside account: 14 of 18 replies in the main list, 3 behind Show more replies, 1 not found; search: found"), a your-view-vs-outside-view table that counts where the two differ, an outside visibility score 0 to 100 with its formula shown (50 replies, 30 search, 20 profile; a measure, not a verdict), fold breakdowns by link, typed @mention, length, age and big vs smaller account replied to ("folded X of Y (Z%)", groups of 5+ only), and a trend over runs with owner notes such as "X algorithm change" (`outside-note`) for before vs after. Under 15 points reads as about the same.
- New commands: `outside-plan`, `outside-record` (refuses a run signed in as the main account; drops anything not in the plan), `outside-gate`, `outside-setup` (refuses a checker that is the main account or follows it), `outside-note`, `outside-gap`, `page-outside` (one LOADED_OUTSIDE edit under 20,000 bytes; page-verify ignores it). New playbook `playbooks/outside-view.md`; account-health.md points to it.

## 1.2.46

- Page fixes from the live 1.2.45 review: (1) a quiet "Version 1.2.46" label at the top and the ok status line ("Updated to 1.2.46.") now renders (an "Updated to" line for another release stays hidden); page-verify also checks the Page's XPC_VERSION. (2) After a run, Review says "This cleanup already ran" (or "is running") with Open Done; Approve comes back only with a fresh, saved and checked list. (3) Done's re-checks show "Done · Verified gone: N…" when a result exists (`page-state --proof-log` adds the 2-day and 7-day results from proof_pass.jsonl), "Overdue, will run next time the bot checks" once the date has passed, else Scheduled. (4) Quick cleanup cards: an even grid that sizes to content; the era card's year pickers sit side by side and its note shows only when selected. (5) Pick rows: 3+ leading @mentions sit on their own line, cut with an ellipsis ("+N more"); the meta line wraps between items, never over the date. (6) Pick and Review both name the sample from the same number (pool size); Pick adds "Showing N of M". (7) Archive's What to expect follows the state: loaded, loading, or waiting. (8) Health: "Mostly replies" shows one fraction (the percent and "A of B" are the same posts: last 30 days, reposts not counted; older stored reports are relabeled on the Page), plus a note that Health covers recent activity while Review's totals cover the whole archive (Posts = original posts).
- Review pies: colors by size, consistent across both pies and the legend: the two largest types get calm light tones, smaller ones bright Okabe-Ito colors (colorblind-safe), smallest first; every non-zero slice gets at least 8 degrees, with thin gaps and an outline.
- Risky old posts is flag-only by default: turning it on flags matches for review and adds nothing to the delete list. A separate opt-in switch, off by default, "Also put flagged posts on the delete list", brings back the 1.2.42 behavior. Keep wins; nothing is deleted without Approve.
- Topic sort: a reply whose text is only a link (or @mentions plus a link) is labeled by the post it answers. `topics-export --parents CACHE` adds parent_id and, when cached, parent_text; parent_ids lists what to look up (at most 100, one read-only get_posts_by_ids call). Label rows carry `"via": "parent"`; `topics-apply` counts them and the method line says "N link-only replies labeled by the post they answer." Unreadable parents stay Can't tell. On the owner's archive this cut "Can't tell" in What you engage with from 25.7% to 13.0% (75 to 38 of 292).
- tools/shrink_page.js takes the previous release's page.min.tsx as an optional third file and keeps its shared style names, so live-Page rollouts are small, guarded, type-valid steps.

## 1.2.45

- Smarter Fast-lane pacing: new `fast-pace` (reads only). A 429 waits exactly what X says: `retry-after` header, else body `retry_after`, else `x-rate-limit-reset` or body `reset`, else 15 min (said plainly); plus 5 s, never negative. Success with `x-rate-limit-remaining: 0` waits for the reset. Stops, with a plain line: wait over 1 h, second 429 in a row, 402 credits-depleted, 429 usage-capped, X spending-cap errors, and the owner's Stop at $X checked before every next write. Each result carries `kind` (soft / hard / billing) and `auto_resume`, so the Slowdown policy is unchanged. Never sends `x-api-minor-version` (since Dec 4, 2026 a bad value fails with 400). `lane-backoff` is kept.
- Remove me from unwanted lists (opt-in, explicit ask only): `lists-leave-preview` reviews public lists other people made that include you, with keep/remove picks (unpicked = kept, Keep wins), grouped by list owner. X has no leave-list button and the API removes members only from lists you own; the only way off is blocking the list's owner, which takes you off all of that owner's lists and removes follows both ways (unblocking restores neither). One Approve does block-then-unblock (soft block) per owner: block, confirm, unblock right away, confirm; 2 actions per owner from the shared daily budget, never starting a block with fewer than 2 left. A pending-unblock record is written before each block and cleared only after the unblock is confirmed; on any stop, crash, soft stop or next run, pending unblocks are finished first (`lists-leave-recover`), with "N accounts still blocked, finishing unblocks" in status and the daily one-liner; `lists-leave-proof` checks each owner is unblocked. Follow warning only when a follow exists (both directions checked): neither = "No follows affected.", otherwise it names which follow is lost; unreadable = "Follow status unknown", treated as possibly affected; no-follow owners first. An owner who also made a kept list is held back unless the owner says "block anyway". `lists-leave-plan` refuses without this lane's own Approve from the owner's chat. Browser only (X's API block is Enterprise-only). Playbook `playbooks/lists-leave.md`. The Page's Lists you're on note adds that a block also removes any follow between you.

## 1.2.44

- Health tab extras, all read-only: each sourced suggestion shows how many posts, replies and reposts it would catch (same engine as the Pick counts); following checkup (suspended, not found, no post in 12+ months, following vs followers bar); followers that look like spam, with confidence and profile links (signals, not proof; nothing removed); lists you're on (can't tell when no read exists; X doesn't let you leave someone else's list).
- Feed lean, a rough topic sort of likes and your own posts (data/topics.json keyword/hashtag lexicon, no X reads), with recent vs older likes only when like.js order tracks recency; preview a topic, then unlike only through the opt-in likes lane with its own Approve. Cites x-algorithm's user action sequence; no promise the feed changes.
- Likes by year of the liked post (from like.js ids) and two small profile-mix pies on Review (now vs after the approved list).
- Opt-in deep scan after the proof pass: daily routine, at most 800 X reads a run, merges into one report (mode deep, cumulative n), stops when settled 2 runs in a row or after 7 days, then pings once. New CLIs: likes-insights, likes-topic-preview, social-checkup, page-extras, health-deep-merge, health-deep-stop; page-health --posts.
- Adversarial test fixes: deep-scan merge ignores a probe that is already merged (no double-counted reads or runs) and the span start uses PT; following checkup and spam-follower review show "can't tell" instead of 0 when activity or a full list is missing (Page shows it); "fed up" no longer sorts as Crypto and finance; `health-deep-stop` gains `--remaining-reads` (under 900 left = skip today) and `--paused` (owner said Pause health check: stop and delete the routine); the 1.2.44 Page rollout stops at R1 if re-run on an updated Page. Plus the 1.2.43 adversarial fixes.

## 1.2.43

Account health investigator (John, 2026-12-13: "implement all five of those ideas"). Builds on 1.2.42; everything in 1.2.42 is kept. Read-only everywhere: no X writes, no deletes. Reports say `bundle` 1.2.43: the Worker must list 1.2.43 before tagging.

- `health-report`: a per-user report built from a probe the bot gathers with Grok Bot's shared X read tools (reads as Grok Bot, not the owner's login) plus optional read-only browser readings. Checks: (1) Under the Hood labels (browser lane where the owner is signed in; confirmed_by_x; X builds it once a month, so it shows last month's labels; needs 10+ posts that month and an account 1+ year old; names the reply-related labels), (2) outsider search found/total, (3) replies returned in their own conversation found/total, reply views vs other replies in the same threads (percentile vs replies posted within 2 hours; under 20 usable threads says not enough data; flags only a median under 15% while the replies still get likes; thresholds from validation), an optional friend check with 5 reply links, plus optional signed-out reply permalinks (context only; collapse under Show more replies is can't tell from outside: X shows the top 2-3 replies, then a login wall), (4) withheld and sensitive-media fields, (5) views trend (posts at least 2 days old, medians 2-30 vs 30-65 days, a drop must last two weeks; a hint, not proof), and behaviour checks (repeated text, same @mention message, follow-for-follow posts, very short replies, mostly replies as context). Every check carries a confidence: confirmed_by_x / strong / weak / cant_tell. A check whose result flips between runs shows as unreliable and is never a signal. A one-line `verdict` leads every report: "No problems found", "Worth a look: <the one thing>" (only when a strong or confirmed check flags, or two or more weak checks agree) or "Not enough data yet"; never a shadowban claim. `--baseline` compares with an earlier report (correlation, not proof) and `--save-baseline` saves one; the approved delete flow saves a baseline before the first batch and compares 7 days after the run.
- Page tabs: the Sign in tab is gone (sign-in stays in the chat). Tab 1 Archive now also holds What this does, the feature list and Where your data goes, and has the only archive progress bar (the duplicate in the top status box is removed). Tab 2 is Health, tab 3 Pick, then Review and Run. A new start lands on Archive.
- Page: an Account health tab (tab 2), before the rules; gray with a Skipped chip (`page-health --skipped`) when the owner skips the offer, still tappable ("You skipped this. Say Run health check in chat."): a colored verdict badge (red only for X's own labels), each check with a bar or chip for its real measured value (no composite score), result, confidence and date, sourced rule suggestions that never promise reach, the month-behind Under the Hood note and friend-check links, filled by `page-health <report.json>` as one small EditCanvas edit (LOADED_HEALTH); page-verify and page-where ignore its data.
- `playbooks/algo-signals-refresh.md`: weekly read-only algorithm watch for the maintainer (new xai-org/x-algorithm commits + trusted-account posts, at most 20 X reads), proposing cited signal changes for review; owners get them through normal releases.
- Quick check speed: measured on a real account at 53 X reads and about 1 min 50 s (was 3 runs over 14+ minutes and about 110 reads), so it runs alongside the ~5-minute Page build. One run per check, the reply-views loop stops at 22 usable threads, reads are paced at 30 a minute with no idle gaps, and the Health tab shows "Checking…" (text, `page-health --checking`) instead of blocking.
- Data basis under the verdict badge from the report's real numbers (`basis_line`, e.g. "Quick check: based on 171 posts and 22 reply threads (53 X reads), checked Dec 13."), every bar shows its n, a `mode` field reserves "Deep scan", and the chat verdict message carries the same line.
- Onboarding: one tap card while the Page builds, "Want me to check your account's health while your Page builds?" (Yes / Skip), offered once; Skip leaves "Run health check" on the Page.
- Monthly account-health re-check around the 8th (Under the Hood is monthly): offered once, opt-in, pausable, never auto-created.
- New `data/algo_signals.json` (22 dated signals, incl. RiskyHighVizReply from grox/flows/reply_spam and PROMOTES_REPLIES / SOFT_NSFW confirmed in under-the-hood/strato/lib/underTheHoodLabels.strato): confirmed_code entries cite a file in xai-org/x-algorithm (home-mixer filters and params, visibility-filtering rules), confirmed_official entries cite posts from @XOpenSource, @kcoleman or @michaelo; independent claims (@vincenzo_naked, @miguelrodrov, @venthewise, @adil_kadival, @denogrowth) are unconfirmed until matched to the code and appear only as "Unconfirmed tip:". Fixes always carry their source link. No invented weights.
- Playbooks: `playbooks/account-health.md` (investigator gather, run, confidence table, show rules), new `playbooks/algo-signals-refresh.md`.
- Validation (2026-12-13, @John_wintersIV and 6 control accounts): outside checks agreed with Under the Hood for November (no labels, nothing flagged), 3 runs without flips, 0 false positives on controls. X's old Account status page (x.com/settings/account_status) no longer exists, so it was removed. The API reply-relevancy rank and the signed-out collapse check failed and are not shipped as signals.
- Self-tests: new `_run_1243_selftests` (fixtures only). No Page change.
- Files: `scripts/xpc_core.py` (`__version__` 1.2.43), `data/algo_signals.json`, `playbooks/account-health.md`, `playbooks/algo-signals-refresh.md`, `latest.json`, `manifest.json`, `README.md`, `CHANGELOG.md`.
- Adversarial test fixes: malformed probe fields (text counts, junk posts, text labels) now read "Not checked" instead of crashing or "20 of 0"; found above total is unreadable; protected accounts show the outsider checks as can't tell (no false "Worth a look"); the basis line counts own posts only and says "checked date unknown" for a bad date; card labels never show negative, NaN or impossible numbers; an unknown badge text is replaced by the checks' verdict; `page-health --checking` with bad input gives a clean error; `parse` marks an archive whose manifest names another account as not ready (`account_mismatch`).

## 1.2.42

Seven additions from the catch-up review (John, 2026-12-12 evening: "Let's go ahead and add all of them"). Builds on 1.2.41. Everything shipped in 1.2.41 is kept. Reports say `bundle` 1.2.42 (key `k124`): the Worker must list 1.2.42 before tagging.

- Unfollow lane, inactive and bot-signal filters: `unfollow-preview` rules `inactive_days` (90, 180 or 365; anything else is refused) and `min_bot_score`. Inactivity comes from each followed account's latest post id (`most_recent_tweet_id`; X ids carry their creation time, `snowflake_ms`), so no extra reads; 0 posts = never posted. Bot signals are points shown per account (never posted 2, fewer than 10 posts 1, empty bio 1, follows 20x more than follow it with 500+ following 2, account under 30 days 1, handle ends in a long number 1, no posts in a year 2 / 6 months 1); missing data adds nothing. Keep rules (keep list, mutuals, verified, recent N) are checked first; no activity data keeps the account (unresolved). `follow-load --live` keeps `most_recent_tweet_id`, `description`, `public_metrics` and `created_at`. Playbook: `playbooks/unfollow-lane.md`.
- New opt-in Bot/Spam Follower Cleaner lane (off by default, Free lane only: X has no API for Remove this follower). `follower-preview` scores followers read live (keep list, accounts you follow back and verified kept by default, recent N, cap; default minimum score 4 or an inactivity cutoff), sorts worst first, and sets each account's action: Remove this follower by default, Block only when the owner sets `block: true` and the score reaches `block_min_score` (6). `follower-plan` is a dry run that refuses without the lane's own owner Approve (`approved_followers_free.json`, ids sha covers each account's action, `block_count` must match), refuses the Fast lane, and plans check-first browser steps within the shared daily budget. Playbook: `playbooks/follower-lane.md`.
- Pick, "Risky old posts" toggle (in Profanity, slurs and people) with its criteria spelled out: work or job venting and partying, profanity or insults, heated ALL-CAPS rants, personal info like a phone number or email address. On adds the 24 `risky` words (`data/wordlists.json`, same list as the Page's `RISKY_WORDS`) to the delete words and sets When it was posted to Older than 1 year only when no time is set (off undoes only what it added). ALL-CAPS rants and personal info are flagged for review, never deleted unless another rule covers them. Up to 8 flagged sample posts show their reasons with Keep and Open on X; `COUNT_INDEX.risky` (`risky_counts`) gives whole-archive counts by reason; `wordCounts` covers the risky words too. Keep rules and Keep taps still win.
- `account-health`: read-only after-cleanup signals to review: repeated posts (3+ with the same text in the last year), action bursts (over about 350 a day or 45 per 15 minutes in the run logs), live posts with slurs or self-harm insults, reply-heavy patterns. Always says "signals to review, not a verdict"; never a reach or shadowban claim. Playbook: `playbooks/account-health.md`.
- Bookmarks removal filters: `bookmark-filter` (older than N days by the post's date, containing words, keep words and ids, and dead / unavailable bookmarks: deleted, suspended or "This post is unavailable" tombstones, or API error entries). Output feeds `lane-plan --lane bookmarks`; own preview and Approve as before. No bookmark folders. Playbook: `playbooks/fast-lane-extras.md`.
- Run, "Why didn't my profile post count drop?" card: X's profile number is a lifetime counter that updates slowly and may never drop all the way; the proof pass numbers (verified gone, still live, couldn't check) are what count.
- `lists-on`: read-only Lists you're on summary (spam-looking names first) with guidance: X has no leave button, blocking the list's owner is the only way off (you can unblock right after), never auto-block. Playbook: `playbooks/lists-guidance.md`.
- Skill size: the Likes lane procedure moved from the `xpc-filter-rules` skill into new `playbooks/likes-lane.md`, and the Fast-lane Key check steps from `xpc-paced-delete` into `playbooks/fast-lane-setup.md` (Key check steps). Same rules; the skills keep the gates and point at the playbooks, so the template stays under its size cap.
- Self-tests: new `_run_1242_selftests` (fixtures only) plus the Page string checks. No new X calls, no deletes, no change to Approve, the spending limit or any existing keep rule.
- Files: `page.canvas.tsx`, `page.min.tsx`, `scripts/xpc_core.py` (`__version__` 1.2.42), `data/wordlists.json` (`risky`), `playbooks/unfollow-lane.md`, `playbooks/fast-lane-extras.md`, `playbooks/fast-lane-setup.md`, new `playbooks/follower-lane.md`, `playbooks/account-health.md`, `playbooks/lists-guidance.md`, `playbooks/likes-lane.md`, `latest.json`, `manifest.json`, `README.md`, `CHANGELOG.md`. Nothing is removed.

## 1.2.41

Word box, Review lock and wording fixes (John, 2026-12-12 evening, from his own testing). Builds on 1.2.40. Everything shipped in 1.2.40 is kept. Reports say `bundle` 1.2.41 (key `k124`): the Worker must list 1.2.41 before tagging.

- Pick, "Add your own words or hashtags": every word typed there now shows as a removable chip right below the box, even one of the 31 built-in profanity and slur words with no matches in the sample (before, those chips were hidden, so the word looked refused). A word is never added twice (any letter case) and never shows twice: a word already shown as a found-word chip above is not repeated below. Tapping x on a built-in word the Profanity and slurs toggle still covers removes only the chip; any other word also leaves the rules. Turning the toggle off keeps a built-in word the owner typed themselves.
- Pick: a line under the box says words added there are checked against the entire archive, including long posts, after Done picking.
- Full-archive counts: `count_index` now carries `wordCounts` (`word_counts` in `scripts/xpc_core.py`): for each built-in profanity or slur word, how many posts in the whole archive hit it, using the same full-text matcher as the rules (profanity over the post text plus its expanded links, slurs over the post text), so long posts count in full. Only words with a count above 0 are listed, so it adds almost no bytes. "Found in your posts" and the found-word chips use it (profanity and slurs together); without it (an older bot) they count the loaded sample as before. Slurs found while Profanity and slurs is on show as plain pills without a remove button.
- Done picking code box: now says "This Page can't talk to the bot directly. Paste this code in the chat box below so the bot can save your picks, recount your whole archive, and unlock Review." The Approve and Download code boxes keep their text.
- Review, "Type to confirm": the DELETE N POSTS box stays locked, with "Tap Done picking in Pick and paste the code in chat first to unlock this box.", until the bot has saved the delete list (same check that turns Approve on).
- Review: "Back to Pick to change your list" is now "Back to Pick to change your rules".
- Run, "Disconnect when you're done": the Walk me through disconnecting / Hide walkthrough button is gone and the steps are always shown, with the reason access stays (2-day and 7-day proof passes, any retry pass, other cleanups, optional maintenance) and "tell the bot disconnect me from X".
- Run: the Spam Fortress card is titled "Protect your phone and email from spam, scammers, and unwanted calls".
- Self-tests: updated for the strings above; new checks for `word_counts`, `wordCounts` in COUNT_INDEX, the typed-word chips and the locked confirm box.
- No new X calls, no deletes, no change to Approve, the spending limit or any keep rule.
- Files: `page.canvas.tsx`, `page.min.tsx`, `scripts/xpc_core.py` (`__version__` 1.2.41, `word_counts`, self-test strings), `playbooks/after-cleanup-kit.md`, `latest.json`, `manifest.json`, `README.md`, `CHANGELOG.md`. Nothing is removed.

## 1.2.40

Clearer Spam Fortress card, directory links, and cleaner post rows (John, 2026-12-11 11:37 PM PT and after). Builds on 1.2.39. Everything shipped in 1.2.39 is kept. Reports say `bundle` 1.2.40 (key `k124`): the Worker must list 1.2.40 before tagging.

- Run, After-cleanup kit: the "More from Spam Fortress" card is now "Stop spam and protect your phone and email". It opens with what Spam Fortress is (a free pair of privacy and anti-scam bots from the same creator as X Post Cleaner, Phone Fortress and Email Fortress, that work alone or pair in one tap, coach in plain English, and never send, file or submit anything without your OK). "Phone Fortress" and "Email Fortress" each open a one-line overview and a "Get …" link, plus a "More info" / "Less info" toggle with the full list of what the bot does (18 items for Phone Fortress, 12 for Email Fortress, each with a bold label) and the link again at the bottom. The lists are the shipped Fortress v1.2.19 features (`PHONE_FORTRESS_ITEMS`, `EMAIL_FORTRESS_ITEMS`).
- Links: `PHONE_FORTRESS_URL` and `EMAIL_FORTRESS_URL` now point to the directory pages https://grok-bot.directory/bots/phone-fortress and https://grok-bot.directory/bots/email-fortress (were x.ai/bot links). Both open in a new tab.
- Sign in, "What this does": the Fortress line now reads "Want to stop spam and protect your phone and email? Spam Fortress is a free pair of privacy and anti-scam bots from the same creator: Phone Fortress (…) and Email Fortress (…)." with both links.
- Post rows (Pick sample list and Review list, "Find posts to keep" results, and the chat archive-search results): `t.co` short links are removed from the shown text (a post that was only a link shows "(Photo/video post)" or "(Link post)"); a post longer than 140 characters starts as a short preview (about 130 characters, cut at a word) with a **More** button that shows the stored snippet (up to 280 characters) in place and **Less** to fold it back; shorter posts have no button. Each row's detail line ends with **Open on X ↗** (`https://x.com/i/web/status/<id>`, opens in a new tab) when the id is a valid post id, so the owner can read the full post, media and replies on X before deciding. Display only: the stored text, the matching, counts and rules are unchanged. "Worst 50" is a chat list, not on the Page.
- Self-tests: the URL constants check uses the directory links; new checks for the card title, intro and overview lines, the 18 and 12 list items, both links, three `SnippetText` and three `OpenOnX` rows, and the Page's own `snippetParts` and `openOnXUrl` run in node (t.co stripped, link-only posts, cut-off links, 140-character limit, preview cut, valid ids only).
- No new X calls, no deletes, no change to Approve, the spending limit or any keep rule.
- Files: `page.canvas.tsx`, `page.min.tsx`, `scripts/xpc_core.py` (`__version__` 1.2.40, self-test strings), `latest.json`, `manifest.json`, `README.md`. Nothing is removed.

## 1.2.39

Clearer Adjust rules helper line on Pick (John asked, 2026-12-11 10:43 PM PT, "yes" to rewording it), plus two Pick fixes in "Profanity, slurs and people" (John, 2026-12-11 10:44 PM PT). Builds on 1.2.38. Everything shipped in 1.2.38 is kept. Reports say `bundle` 1.2.39 (key `k124`): the Worker must list 1.2.39 before tagging.

- Pick, "Adjust rules": the helper line under the rule boxes now reads "Each box shows how many posts match that one rule on its own. Your final count on Review combines all your rules and subtracts anything you kept, so it's usually smaller." (was "Each box counts its own rule across your whole archive. Review shows the combined result of all your rules together, minus anything kept, so its numbers are smaller."). Wording only; counts, rules and Review are unchanged.
- Self-test: the Page-fixes check looks for the new line's opening words instead of the old ones.
- Pick, "Profanity, slurs and people": the toggle label "Profanity and slurs (31 words)" is now just "Profanity and slurs". The toggle and the built-in lists (31 words) are unchanged.
- Pick, "Add your own words or hashtags": each word or hashtag the owner adds there now shows right under the input and Add button as a removable chip (same look as the handle chips and the "Never delete posts containing" chips); tapping a chip removes that word. Before, an added word only changed the count at the top and never showed as a chip unless it was found in the Page's sample. `customDeleteWords` = words in `deleteWords` that are not built-in preset words (`SWEAR_PRESET`, `SLUR_WORDS`, case-insensitive) and are not already shown as a found-word chip above, so no word appears twice. Matching is unchanged.
- Self-tests: the 1.2.33 toggle check now looks for `label="Profanity and slurs"` and that the count is gone (still asserts the lists hold 31); new check that the custom-word chips render under the Add row and remove the tapped word.
- Pick, "Keep a post by its link" (John, 2026-12-11 10:55 PM PT): the box is taller, `rows` 2 -> 4 (6 when the pasted text has several lines) and `minHeight: 104`, so the two-line placeholder fits even when it wraps to a third line on narrower widths, with room to spare.
- Post rows use the full width (John, 2026-12-11 10:55 PM PT): in "Find posts to keep" and the chat archive-search results, the text column now grows to fill the row beside Keep (`flex: 1 1 0`), and the 2-line and 3-line clamps are removed. In the Pick sample list, the row grid's fixed 220px verdict column is now `auto` (capped at 220px), so an empty verdict no longer leaves a blank strip on the right, and the 4-line clamp on post text is removed. Long unbroken strings wrap (`overflow-wrap: anywhere`).
- Longer post text: `page-pool` (Pick sample list) trims each post at 280 characters instead of 80; `page-search` shows up to 280 characters instead of 140. Over the 20,000-byte edit cap, `page-pool` now shows fewer sample posts (down to 30) before trimming text below 200 characters, so many kept posts no longer shrink the text to 20 characters. Over the 9,000-byte `LOADED_SEARCH` cap, `page-search` shows fewer matches (down to 10) while the text is at least 200 characters, then trims (140, 80, 40) and shows fewer, as before. Reposts in the archive are already cut by X at about 140 characters.
- Run, Proof pass preview (John, via parent, 2026-12-11 11:02 PM PT): "After a run, the bot checks that each deleted post is really gone: right away, again 2 days later, and once more 7 days later." -> "The proof pass runs automatically right after your cleanup finishes, then again 2 days later and 7 days later. You don't need to ask in chat. It checks that each deleted post is really gone."
- Run, Maintenance (optional): new line under "Tap Rolling cleanup in chat.": "Rolling cleanup is optional ongoing cleanup: once a week it looks for newer posts that have aged past your rule. It stays off until you turn it on in chat, and by default it deletes those posts only after you say continue." (The weekly review is read-only unless auto-continue is on; see xpc-maintenance.)
- Run, "Disconnect when you're done" (John approved, 2026-12-11 11:05 PM PT): the walkthrough button toggles. Once open it reads "Hide walkthrough" (was "Walkthrough open") and clicking it closes the walkthrough.
- Run, After-cleanup kit: new "More from Spam Fortress" card after "Disconnect when you're done". "Phone Fortress" and "Email Fortress" each open a short overview, a "Get …" link (`PHONE_FORTRESS_URL`, `EMAIL_FORTRESS_URL`) and a "More info" toggle with the fuller "… can" list reused from the 1.2.5 Fortress card (removed in 1.2.6) and the link again.
- Sign in, "What this does": new short line "Want to lock down other parts of your digital life too? Check out Phone Fortress (…) and Email Fortress (…)." with both links.
- No new X calls, no deletes, no change to Approve, the spending limit or any keep rule.
- Files: `page.canvas.tsx`, `page.min.tsx`, `scripts/xpc_core.py` (`__version__` 1.2.39, self-test strings), `latest.json`, `manifest.json`, `README.md`. Nothing is removed.

## 1.2.38

Whole-archive search from chat, many links in one Keep, and Run (step 5) as a preview once the archive loads (John, 2026-12-10 11:13 PM–11:30 PM PT). Builds on 1.2.37. Everything shipped in 1.2.37 is kept. Reports say `bundle` 1.2.38 (key `k124`): the Worker must list 1.2.38 before tagging.

- `page-search <posts.jsonl> --query "..." [--limit 40] [--canvas F --apply] [--clear]`: searches every post, reply, repost, quote and community post in the archive (not the Page's sample). Every word must appear (case-insensitive, part of a word counts, "quoted words" are one phrase) in the text, expanded links, replied-to or reposted account, or id; `@name` also matches replies to and reposts of that account; a query of only post links or ids finds those posts. Newest first. It prints one `LOADED_SEARCH` edit `{query,total,shown,at,items[{id,date,type,text,likes}]}`; text is SSN-masked and trimmed (140, 80, 40 characters, then fewer items) so the new value is at most 9,000 bytes and every edit stays under 20,000. `--clear` sets it back to null. `LOADED_SEARCH` is in `PAGE_DATA_CONSTS`, so page-verify ignores it.
- Pick, "Find posts to keep": new hint "Want to search your whole archive? Ask in chat (like "find my posts about …") and the matches pop up right here." The chat search shows right there: 'Archive search for "…" — showing N of M matches' (or 'No posts in your archive matched "…".'), Keep all N, Clear, and a Keep / Kept toggle per post on the same kept list. A new search opens Pick at its results once (never during a run); the landing step is unchanged.
- "Keep a post by its link" takes one or many links or post ids at once (new lines, spaces or commas; x.com, twitter.com, mobile.twitter.com, i/web/status, /statuses/, bare ids; repeats count once): "Kept 4 posts." or "Kept 3 posts (1 already kept, 1 not recognized)." A single link reads exactly as before.
- Run (step 5) unlocks with Pick and Review once the archive is in, as a read-only preview: "Nothing is running yet. Finish Review and approve a cleanup list to start.", what Today and the daily note will show, the proof pass (same day, 2 days, 7 days), the after-cleanup kit and the failure tray explained, no run controls. The Page still lands on Run only once a run started. Running and Done are unchanged.
- Self-test `_run_1238_selftests`: search beyond the sample, phrase, @handle, ids and links, zero matches, the cap and sizes, the `--apply` round trip and `--clear`; the link parser and lines in node; Tab 5 unlock and landing in 8 states.
- No new X calls, no deletes, no change to Approve, the spending limit or any keep rule.
- Files: `page.canvas.tsx`, `page.min.tsx`, `scripts/xpc_core.py` (`__version__` 1.2.38, `archive_search`, `page_search_payload`, `page_search_clear`, `page-search`, self-tests), `latest.json`, `manifest.json`. Nothing is removed.

## 1.2.37

Both account search boxes on Pick work the same way now (John's 1.2.36 test, 2026-12-10 11:10 PM PT). Builds on 1.2.36. Everything shipped in 1.2.36 is kept. Reports say `bundle` 1.2.37 (key `k124`): the Worker must list 1.2.37 before tagging.

- `@` in both boxes: "Your replies to, or posts that mention, these accounts" and the repost box both take `@name` or `name`. The box keeps exactly what was typed (the repost field used to strip the `@` as you typed, so `@` could not be entered); the `@` and letter case are ignored only when matching and saving, and chips show `@handle`.
- Search handles finds any account in the archive: before, the replies/mentions search only looked at the loaded sample of posts (about 80), so typing `@k` found only accounts already in "Accounts you reply to most". `page-pool` now writes a `REPLY_COUNTS` data line (how many of the owner's own posts reply to or @mention each account, the same match the rule uses; handles and counts only, no post text; the owner's own handle and reposts are left out; capped at 9,400 characters, most-used first, "?" when not every account fits). Matches that start with the typed text come first, then the most-used, up to 8, each with its count.
- Add any handle: press Enter, or tap the "Add @handle" chip that appears when the typed handle is not in the suggestions (letters, numbers or _, up to 15). Picked accounts show as removable chips ("@handle ✕") right under the box, so you can add one, then another, then another.
- The repost box is now the same picker: heading "Undo your reposts of these accounts", "Search handles", suggestions from every account you reposted (`REPOST_COUNTS`), quick-pick chips "Accounts you repost most", removable chips, and one live line for all picked accounts: "17 reposts of @BGatesIsaPyscho picked to undo." or "24 reposts of 2 accounts picked to undo." (an account with no reposts adds "No reposts of @name in your archive."). "Undoing a repost only removes your repost. The original author's post stays public." stays.
- The replies box's quick-pick row is now "Accounts you reply to or mention most" (was "Accounts you reply to most") because its counts now come from the whole archive (`REPLY_COUNTS`, replies and mentions), not the sample.
- Rule format (backward compatible): `repostOf` stays one text; several accounts are separated by spaces (commas also read), e.g. `"BGatesIsaPyscho NASA"`. An older single-handle rule (`"bob"` or `"@bob"`) and an older Done picking code read exactly as before. `repost_handles()` in `scripts/xpc_core.py` reads it for `verdict`, `group_counts` and the cards; a hand-built list is joined into the text by `coerce_rules`. Matching is still case-insensitive and still only your reposts of those accounts.
- Self-test: runs the Page's own `repostList`, `typedHandle`, `handleMatches`, `enterHandle` and `repostPickLine` in node (`page_fn_eval`): `@` kept and dropped only for matching, search beyond the top chips, Enter adds any valid typed handle, multi-account counts and lines; backend verdicts for one, two, comma, list and old single-handle rules; `group_counts`; a Done picking code with two accounts round-trips; `reply_counts`.
- No new X calls, no deletes, no change to Approve, the spending limit or any keep rule.
- Skills: release line 1.2.37 in all 12.
- Files: `page.canvas.tsx`, `page.min.tsx`, `scripts/xpc_core.py` (`__version__` 1.2.37, `repost_handles`, `reply_counts`, `REPLY_COUNTS` in `PAGE_DATA_CONSTS` and `page-pool`, `page_fn_eval`, self-tests), `README.md`, `latest.json`, `manifest.json`. Nothing is removed.

## 1.2.36

Reads X's new error fields, adds a connected-apps step to the disconnect walkthrough, and follows X's move of Likes and Bookmarks into History. Builds on 1.2.35. Everything shipped in 1.2.35 is kept. Reports say `bundle` 1.2.36 (key `k124`): the Worker must list 1.2.36, and the three new stop codes, before tagging.

- X's structured errors (X API changelog Dec 2, 2026; docs.x.com Response Codes & Errors and Rate limits): `lane-backoff` reads `type`, `missing_scopes`, `used`, `cap`, `limit`, `remaining`, `reset`, `retry_after` and `limit_window` from the error body. 402 `credits-depleted`: stop, no retry (`402_credits_depleted`), plain line plus the console link. 429 `usage-capped`: stop, no retry (`429_usage_capped`; waiting does not clear a usage cap; before this, it waited 15 minutes and retried once), with X's used and cap. 403 `missing-scopes`: stop (`403_missing_scopes`) naming the scope in plain words, e.g. "Your X key is missing permission to delete posts (tweet.write)."; other 403s stop as before (`403_back_to_free`). 429 rate limit: the wait and the one retry are unchanged; the line says "X's limit reached: 50 of 50 in this 15 minutes. Resuming at 10:15 AM." (counts from the body or the `x-rate-limit-*` headers; no counts are invented when X sends none).
- Safety: values are checked before use (type = lowercase words and dashes, scopes = `name.name`, counts = whole numbers); X's own text is never shown or run; the console link is the fixed https://console.x.com and `billing_url` is never copied; `page-status --link` refuses any other link; a response body that is not JSON is read as no fields instead of failing. No new X calls, no new retries, the slowdown policy and every Approve and spending-limit gate are unchanged.
- Page: the status banner can carry the console link ("Open the X developer console"). The Disconnect panel now also tells the owner to look over Connected apps and revoke old ones they don't use (both lanes; the owner taps Revoke, the bot never does). The Bookmarks switch says the bot reads them from History → Bookmarks.
- Page, Sign in, "Where your data goes" (John, 2026-12-10 10:01 AM PT): the "Yes, send error reports" toggle and its hint now sit inside the Reports row, directly under the Reports paragraph and lined up with it on the same left edge (before, the toggle sat below the row, outdented to the left). The two separate lists in that section (above and below the toggle) are now one list, same rows in the same order. The hint "Off unless you turn this on. On means yes, send anonymous error reports." is now "Off by default. Turn it on to send anonymous error reports." The paragraph says "The toggle under this note starts off." (was "switch"). The toggle's label, default (off), memory and `er` code field are unchanged.
- Wording (John, 2026-12-10 10:16 AM PT): `playbooks/error-reports.md` ("has one toggle labeled **Yes, send error reports**") and `README.md` ("has a toggle \"Yes, send error reports\" that starts off") now call the error-reports control a toggle, not a switch. A selftest check fails if "switch" comes back near this control in the Page, the playbook or the README; unrelated uses (Grok settings, "switch lanes", "switch tabs") are left alone.
- New stop codes in `STOPPAGE_CODES`: `402_credits_depleted`, `403_missing_scopes`, `429_usage_capped` (the report Worker lists them).
- Playbooks: `after-cleanup-kit.md` has the connected-apps step; `fast-lane-extras.md` has the error-fields section, `--body-file` in the headers step, and the History paths.
- History (read-only check by John's bot, 2026-12-10 9:52 AM PT): the sidebar now has History (https://x.com/i/history). Bookmarks is the first tab there, Likes is https://x.com/i/history/likes; https://x.com/i/bookmarks and https://x.com/<handle>/likes redirect; profile tabs are Posts, Replies, Reposts, Media. Only wording and paths changed (skills xpc-paced-delete and xpc-filter-rules, the Page, the playbook); the old URLs stay accepted in browser steps; no delete or unlike behavior changed.
- Skills: `xpc-paced-delete` (the Fast lane error line, the Bookmarks path), `xpc-filter-rules` (Likes path), `xpc-maintenance` (connected apps), release line 1.2.36 in all 12.
- Files: `page.canvas.tsx`, `page.min.tsx`, `scripts/xpc_core.py` (`__version__` 1.2.36, `x_error_fields`, `scope_line`, the `lane-backoff` and `page-status` changes, `_run_xerror_selftests`), `playbooks/after-cleanup-kit.md`, `playbooks/fast-lane-extras.md`, `README.md`, `latest.json`, `manifest.json`. Nothing is removed.

## 1.2.35

Picks survive leaving the Page, and the Page's Approve is tied to the checked list. Builds on 1.2.34 (merge #50 first). Everything shipped in 1.2.34 is kept. Reports say `bundle` 1.2.35 (key `k124`): the Worker must list 1.2.35 before tagging.

- Owner report (2026-12-09 11:55 PM PT): after Done picking he had to leave the Page to approve in the chat, and when he came back his rules and kept posts were gone. Causes: the Page frame has no storage (its picks memo lives only while the Page is open), so picks come back only from the bot's write-back of `LOADED_*`; the skills put the export and the Approve card before that write-back; and on a second write-back `page-pool` measured old + new sample text against the 20,000-byte limit, so the staying part shrank to 0 and kept posts dropped out of the list.
- `page-pool`: an edit whose old + new text passes 20,000 bytes is sent as two edits in a row, first to a placeholder (`0/*xpc-fill*/`) and then to the new value (`_split_big_edits`); EditCanvas applies them in order, recompiles once, and writes nothing if one fails. Kept posts always lead the staying part, up to 15 (`KEPT_SAMPLE_FLOOR`), before the sample is shrunk. Measured on a 1,970-post archive with 2 kept posts: the second write-back keeps both kept posts and 50 delete posts; largest edit 19,826 bytes.
- Order rule: after a Done picking code the bot writes the picks back to the Page first, then exports and checks the list, then freezes it, and only then sends the CSV and any card. `batch-freeze` refuses (`reason: order`) until the canvas holds those picks.
- New `LOADED_BATCH` on the Page and `state/frozen_batch.json`: batch id, count, and 16-hex fingerprints of the sorted delete ids, the export file and the rules (`rules_hash`: quick card or rules, plus sorted kept ids). No post text or ids on the Page. `batch-freeze`, `batch-consume`, `batch-clear` and `page-state --batch` manage it; a new Done picking code clears it.
- The Page's Approve code now carries `b` (the `LOADED_BATCH`). Approve stays off until the bot has saved and checked the list, and while picks differ from the ones the bot loaded. `picks --batch F [--consume]` accepts it only when the batch id, count, fingerprints and rules hash all match, the recount gives the same ids, the export file is byte-identical, the account matches, and the batch is unused; then it is marked used. A second paste, an older Page's code without `b`, or any mismatch is refused (`batch_refused` lists why). The Fast-lane Stop at $ check, the typed DELETE N POSTS phrase for big cleanups and nuke, the CSV in chat and the Fast-lane cost card are unchanged. The chat Approve card stays as a fallback and uses the same once-only batch (`batch-consume --source chat_card`).
- Page: Review's summary says "Delete list saved and checked: N posts. The file is in the chat (check code XXXXXXXX)." when the batch is loaded. When picks changed since Done picking, Pick and Review say "You changed picks since Done picking. Tap Done picking again." A bot write-back of exactly the picks the Page sent keeps changes made since (the Page remembers what Done picking sent). The Approve panel says "This is your Approve. It works once, for this list only."
- Review: the button under the delete summary "Keep or change anything in Pick" is now "← Back to Pick to change your list" (owner read "Keep" as an action there). Same behavior: it opens Pick on the delete list.
- Files: `page.canvas.tsx`, `page.min.tsx`, `scripts/xpc_core.py` (`__version__` 1.2.35, the batch functions and commands, `_split_big_edits`, the self-tests), `README.md`, `latest.json`, `manifest.json`. No playbook changed. Nothing is removed.

## 1.2.34

One small Page fix. Everything shipped in 1.2.33 is kept. Reports say `bundle` 1.2.34 (key `k124`): the Worker must list 1.2.34 before tagging.

- Pick, Adjust rules, "What kind of post" box, the field "Undo your reposts of one account's posts (type their @handle)" (owner: he typed "elon", the suggestion @elonmusk filled the box and the suggestions went away, so nothing showed that the rule had taken, 2026-12-09 PT). A plain line now sits above "Undoing a repost only removes your repost. The original author's post stays public.", in the same small helper style as the other notes. When the box holds a handle the archive has reposts of (matched without regard to upper or lower case, the same match the rule uses) it says how many the rule picks, for example "4 reposts of @elonmusk picked to undo." ("1 repost of @handle picked to undo." for one). When the typed handle has no reposts in the archive and no handle in the archive contains the typed text, it says "No reposts of @handle in your archive." While the box is empty, while the typed text is only part of a handle, and before the archive is loaded, it shows nothing. A list that is only partly loaded never says "No reposts".
- New Page data line `REPOST_COUNTS`, written by `page-pool` with the other counts as its own edit (the largest single `page-pool` edit is unchanged). It holds the number of the owner's reposts for each account, as handles only (lowercase) and counts, most-reposted first, `!` when every account is listed or `?` when only the most-reposted fit within 9,400 characters. No post text is added. `page-verify` and `page-where` reset it with the other loaded data. New self-tests cover the encoding, the size cap, the Page strings and their position above the existing note.
- Pick, Your posts, "Search posts" box: the placeholder "e.g. giveaway, old job, truck" is now "Type a word or @name". Search itself is unchanged.
- Step 5, Run: the "Grok and X privacy" panel moved here from the Review step (where it sat between "Worth a second look" and "How it runs"), after the After-cleanup kit and before the Failure tray (owner, 2026-12-09 11:52 PM PT: put it on tab five after the run, and say up front what it is). It is said only once, and it shows whenever Run is open, including while a run is going; Run itself stays locked until a run starts. Heading "Grok and X privacy" -> "Grok and X privacy (optional)". The opening sentence "This is guidance only. Turning a setting off does not undo past training." is replaced by "Want X to stop using your posts and info to train Grok? Here's how to turn that off. It only stops future use. Anything already used for training stays used." The how-to is now a seven-item numbered list with the same facts: the Settings path (training and personalization are separate switches), the Data Sharing untick, the Grok Personalization switch, protected posts excluded, Grok.com and the app's own Data Controls, deleting history (up to 30 days, legal exceptions), and thumbs-up and thumbs-down can still feed training. "The bot never flips a setting." -> "You flip these switches yourself. X Post Cleaner never changes your settings." The official help link help.x.com/en/using-x/about-grok is kept. The playbook `playbooks/grok-kit.md` and the maintenance skill do not say where the Page shows this, so they are unchanged.
- Prices date: X's docs (docs.x.com pricing and rate-limits) were re-checked 2026-12-09 PT. Prices and limits the bundle shows are unchanged: Interaction: Delete $0.010, Content: Manage $0.005, Bookmark $0.005, List: Manage $0.005, Owned Reads $0.001; 50 per 15 min for post delete, unfollow, unlike, unrepost and bookmark removal (unlike also 1,000 per 24 h); 300 per 15 min for list delete and member removal. The Page's shipped `PRICES_CHECKED` moved from 2026-12-05 to 2026-12-09, and its self-test with it.
- Review, "How it runs", Fast lane pace line: "About 4,500 a day, 47 per 15 minutes (95% of X's 50), posts and replies only." -> "About 4,500 a day (47 every 15 minutes, just under X's limit of 50), posts and replies only." (all three versions of the line: before a cleanup is picked, while the recount waits, and with a finish date). The numbers are unchanged. The self-test checks the new wording.
- Review, "How it runs", Fast lane cost line: the parenthetical "(about $0.01 each, unconfirmed; check your X bill after the first)" (owner: can't tell what "after the first" means) -> "(about $0.01 each. X doesn't list an exact price, so check your usage in the X developer console after the first day of deletes)". X's pricing page (docs.x.com, re-checked 2026-12-09 PT) lists Interaction: Delete $0.010 and Content: Manage $0.005 but does not say which one a post delete is billed under, so the per-delete price is still not confirmed and this is the second wording. The amount "about $0.01" is unchanged. No skill or playbook had this phrase.
- Files: `page.canvas.tsx`, `page.min.tsx`, `scripts/xpc_core.py` (`__version__` 1.2.34, `repost_counts`, the new `page-pool` edit and the self-tests), `README.md`, `latest.json`, `manifest.json`. No playbook changed. Nothing is removed.

## 1.2.33

Copy fixes on the Page. Everything shipped in 1.2.32 is kept. Reports say `bundle` 1.2.33 (key `k124`): the Worker must list 1.2.33 before tagging.

- Sign in, "What this does": the long sentence "After your archive loads, this Page also covers likes and bookmarks, ..." (owner: it sounds weird, 2026-12-09 9:59 PM PT) is now the lead-in "Once your archive is in, you can also:" and a six-line list in the Page's existing list style: unlike posts and clear bookmarks; turn on an optional rolling auto-delete; check that deletes really stuck; get help asking Google and the Wayback Machine to remove leftover copies; see posts that may be worth a second look; read a short guide to your Grok and X privacy settings. The features themselves, their toggles and their wording elsewhere on the Page are unchanged.
- Pick, under the Quick cleanup cards: the hint "Want to save specific posts? Find them under Always keep at the bottom of the rules and tap the green Keep button." (owner: the Always keep link took him to the Always keep rule box, not to the posts with the Keep buttons, 2026-12-09 10:30 PM PT) is now "Want to save specific posts? Find them in Your posts below and tap the green Keep button." The link now scrolls to the Your posts list (`pick-posts`, the same smooth `scrollToId` scroll, and no longer opens the Always keep rule box), where each post row has a green Keep button. The Always keep rule box also has a "Find posts to keep" search whose results have Keep buttons, so the hint adds one sentence saying so. The unused `jumpToAlwaysKeep` helper is removed.
- Pick, Adjust rules intro: "Optional. Fine-tune a quick cleanup or build your own. Keep rules always win over delete rules." (owner: "win" is confusing, 2026-12-09 10:33 PM PT) is now "Optional. Fine-tune a quick cleanup or build your own. If a post matches both a keep rule and a delete rule, it stays." Bot-facing playbook text (`unfollow-lane.md` "Keep always wins.") is unchanged.
- Pick, Adjust rules, "What kind of post" box (owner: "replies to or mentions of these accounts" read as if it might delete the handles or their posts, 2026-12-09 10:43 PM PT). It is a delete rule: it picks the owner's own posts that are replies to a listed account or that @mention it; it cannot touch another account or its posts. Heading "Replies to or mentions of these accounts" -> "Your replies to, or posts that mention, these accounts". Chip label "Most replied-to in your archive" -> "Accounts you reply to most". Help line "Matches replies to these accounts and posts that @mention them." -> "Picks your own replies to these accounts and your posts that @mention them. Their posts and accounts aren't affected." Repost field label "Undo my reposts of a specific account's posts (type their @handle)" -> "Undo your reposts of one account's posts (type their @handle)". "Search handles" and "Undoing a repost only removes your repost. The original author's post stays public." are unchanged.
- Pick, "Profanity, slurs and people" box (owner: "12 slurs" but only one chip, "hell", showed, 2026-12-09 10:49 PM PT). Toggle label "Profanity and 12 slurs, as one group" -> "Swear words and slurs (31 words)". The 31 is `SWEAR_PRESET.length + SLUR_WORDS.length` (19 swear words + 12 slurs, the same lists as `data/wordlists.json`), computed, not typed. The box header "19 delete words" counts only the 19 swear words added to `deleteWords`; the 12 slurs are the separate `deleteSlurs` flag and are never listed, so 19 + 12 = 31. Help line "Matching also catches endings and disguised spellings." -> "Also catches word endings and disguised spellings. Only the ones found in your posts are shown below." The chips below list only the delete words found in the owner's posts (slurs are never shown as chips); with none found, no chips show and the "Found in your posts: 0" pill stays, so the help line still reads.
- Pick, Always keep header (owner: turned on "Keep my photos/art" but the header said "0 kept by you", 2026-12-09 10:51 PM PT): "N kept by you" counted only hand-picked Keeps (the Keep buttons and kept links), never rule keeps such as photos/art or whole threads. It now reads "N picked by you", and a rule that is on is named with "on": "whole threads on", "photos/art on". No count is shown for a rule the Page cannot count.
- Pick, Live counts box (owner: dashes for Scanned/Keep/Delete after turning on whole threads or "Keep posts that @mention someone else"): the dashes are intended. The Page counts live from its count index, which has no thread or mention data, so those rules wait for the bot's recount after Done picking. The line under the numbers said "Finish date updates after Done picking" and now says "Counts and finish date update after you tap Done picking". The note under the Done picking button "— means this rule can't be counted on the Page: counts update after Done picking, when the bot recounts your whole archive." is now "Some rules (whole threads, @mentions, word lists) are counted after you tap Done picking." The Review totals note is shortened the same way.
- Bug: the Done picking button stayed disabled when the only rule turned on was "Keep posts that @mention someone else", because `hasActiveRules` did not count `skipMentions`. It does now. When no rule is on, a line under the button says "Pick a cleanup or turn on a rule to use Done picking."
- Pick, Your posts (owner: "showing 20 of 1,970 (a sample)", how to show more, 2026-12-09 10:57 PM PT): the list now shows 20 rows at a time and has a "Show more" button that adds 20 more from the loaded sample until all of it is shown. The "The list is showing N of 1,970" text counts the rows shown. The loaded sample is the posts the bot puts on the Page: up to 50 posts marked for deletion plus up to 20 staying posts. With no delete rule on, only the staying part loads, so John saw 20. The staying part is raised from 20 to 30. Measured on his archive with `page-pool`: the sample edit grows from 5,647 to 8,506 bytes with no delete rule, and the largest sample edit (Replies card) from 18,259 to 19,711 bytes, under the 20,000-byte limit per edit. 200 posts would be about 58 KB, over the limit, so the sample is not raised that far.
- The Always keep "Find posts to keep" search only searches the loaded sample. Its help line "Search your posts and tap Keep. You don't need the link." now reads "Searches the sample of posts loaded on this Page, not your whole archive. To keep a post that isn't shown, use "Keep a post by its link" below."
- Pick, Live counts card (owner: point the line to Review, 2026-12-09 10:59 PM PT): "Pick a cleanup to see a finish date" is now "Continue to Review to check your list". Review only shows a finish date when posts are selected ("Finishes <date>"), and this line shows only when none are, so it does not promise a finish date.
- Pick, "Profanity, slurs and people" box (owner: "swear words" sounds childish, "profanity" sounds better, 2026-12-09 11:04 PM PT): the toggle label "Swear words and slurs (31 words)" is now "Profanity and slurs (31 words)". N is still `SWEAR_PRESET.length + SLUR_WORDS.length`. No other user-facing Page text said "swear"; internal identifiers such as `SWEAR_PRESET` are unchanged.
- Files: `page.canvas.tsx`, `page.min.tsx`, `scripts/xpc_core.py` (version, staying-sample size, self-test checks of the new copy), README, CHANGELOG, manifest, latest.json.

## 1.2.32

Updates install themselves. Everything shipped in 1.2.31 is kept. Reports say `bundle` 1.2.32 (key `k124`): the Worker must list 1.2.32 before tagging.

- `playbooks/update-check.md` and `update-gate`: a valid newer `latest.json` returns `install: true` and `offer: false`. No Update / Not now card. The same checks as before still gate the swap: the tag is downloaded into `<home>/next/`, `manifest_sha256` and every file must match, then `selftest` must exit 0. Only then does `update-gate outcome --verified` allow the swap (live files to `<home>/prev/`, `state/bundle.json` written). A failed check keeps the installed version, logs it, and puts one Page line (`Update did not apply. <version> stayed; will retry.`). The gate never swaps to an older release.
- Busy defers the install (`--busy running|in_flight|cooling|proof|unfinished`): a delete batch running or in flight, cooling-off, a proof-pass check, or an unfinished approved batch. The next idle check installs. The owner's approved rules, kept ids, lane, spend limit, and consent stay. The only `state/` data an update rewrites, besides its own bookkeeping, is a stale archive re-parse (`import-check`).
- `decline` still stores a version so an old state file parses, and judge ignores it. `ask` is accepted and ignored.
- Checks: the once-a-day `due` throttle and the 4-second fetch stay. A failed fetch is silent. At first setup the bot creates one quiet daily routine for this check, and still checks when the owner asks, at the start of a cleanup, and on the maintenance tick. If the Page source changed, rebuild it as page build says and keep the old canvas until the new one verifies. Success is one Page line `Updated to <version>.` Chat is only "Your X Post Cleaner Page is updated." when the Page was rebuilt.
- Files: `playbooks/update-check.md`, `scripts/xpc_core.py`, README, CHANGELOG, manifest, latest.json. The Page source is unchanged.

## 1.2.31

Four owner requests on 2026-12-08: take two notes off the Archive step (11:31 PM PT: "Yes, take those two lines off the archived step"), fix the Add account box and the later proof-check gap (11:33 PM PT: "Let's also work on a fix for the ad account and also the gap for later checks"), and remove the left "On this step" rail on the Archive step (11:35 PM PT). Everything shipped in 1.2.30 is kept, including the new-start landing on Sign in.

- Archive notes: the Page's Archive step (step 2), "What to expect" list (`whatToExpect` in `page.canvas.tsx`, regenerated `page.min.tsx` with `tools/shrink_page.js`): removed the bullet "Worth a second look: after the archive loads, a short summary flags personal-leak patterns, job-hunt wording, fighty replies, old media, and giveaway replies. Counts and a few masked samples only. Nothing is deleted from this summary." and the bullet "Grok and X privacy: guidance only, on this Page. Turning a setting off does not undo past training." Kept: the "Worth a second look" (`rev-stranger`) and "Grok and X privacy" (`rev-grok`) panels on the Review step, and the other six "What to expect" bullets.
- Archive left rail: step 2 no longer shows the left "On this step" rail that listed "Get your archive" and "What to expect". `railItems` for `step === "archive"` is now `[]`, the same as Sign in, so the aside stays `visibility: hidden` and the layout matches step 1. The main Archive content (the "Get your archive" heading and the "What to expect" section) is unchanged. Steps 3 Pick, 4 Review and 5 Run keep their rails.
- Add account: the top-right Accounts box showed the signed-in account only while `ACCOUNTS` was empty, so an "add account" edit built from the empty saved list saved only the pending row and the signed-in account vanished. New `accountsBoxRows(ACCOUNTS, SIGNED_IN_HANDLE)` lists the signed-in account first whenever `ACCOUNTS` does not include it (handles compared without "@", case-insensitive), shows repeated pending rows (empty handle) once, and gives each row a stable key (normalized handle, an occurrence suffix for a repeated handle, or "pending"). No account switching was added. Skill draft (not in this bundle), xpc-getting-started Accounts: start from the displayed signed-in account when the saved list is empty, skip a pending row that is already there, and keep every existing account when the pending row is swapped for the new handle.
- Later proof checks: `playbooks/proof-pass.md` Schedule gets item 3, "Set up the later checks (1.2.31)": right after the immediate proof check of a cleanup, the bot sets up the read-only +2 day and +7 day re-checks of the same ids, without waiting for optional maintenance, and deletes nothing. The moved-section pin in `scripts/xpc_core.py` (`MOVED_SECTIONS`) is updated to the new bytes and sha256. Skill draft (not in this bundle), xpc-paced-delete Proof pass: one line with the same handoff.
- Manual Fast lane setup: the Review panel opened by "I'll do it myself: about 10–15 minutes." keeps the existing steps, including the Settings button at the top right (Authentication settings), Native App, callback `http://127.0.0.1:18787/callback`, website `https://x.com`, "Save only when you're ready.", and the scopes sentence (tweet.read, tweet.write, users.read, offline.access, picked later when you approve access). It adds the four traps already in `playbooks/fast-lane-setup.md`: choose Native app / Public client, not "Web app, automated app or bot"; leave "Request email from users" off; after Save, close the Client Secret dialog and do not copy the secret; do not click Access Token – Generate. The "Set it up for me" panel is unchanged. The playbook text is unchanged.
- Error reports toggle: Sign in, directly under the Reports note in Where your data goes, gains a switch labeled "Yes, send error reports". It starts off; turning it on means yes. The choice stays in Page state while the owner moves through Archive, Pick and Review (`goStep` only changes the step). A `page-pool` or `page-state` EditCanvas remounts the Page and drops `useState` (the same in-frame remount the picks memory exists for; mid-load edits were already called out as remounts). The switch is kept in that window memo (`xpc-reports-${PAGE_ID}`), not in the picks stamp, because a loaded-rules edit voids the stamp. Only a saved `1` comes back on. A new Page id, a missing value, or anything other than `1` starts off. The blank page id `000000000000` does not record a choice. Done picking, Approve and Download the delete list put it in the same XPC1 code as `er` (true or false). `decode_picks` reports `error_reports`: true, false, or null when `er` is missing or not a real boolean, so a pasted off or an older code cannot turn reports on. `playbooks/error-reports.md`: true saves `consent yes` before any delete and skips the consent card; false does not enable sending and does not run `consent no` (a left-off toggle is not "stop error reports", and it does not erase a yes already saved); null keeps today's card. "show my error reports", "stop error reports" and "start error reports" stay. Nothing here deletes or sends a report.
- `page.min.tsx`: regenerated with `tools/shrink_page.js` for the manual-panel wording and again for this toggle. The style-constant renumber versus 1.2.30 is unchanged. With the style constants expanded, the differences from 1.2.30 are the Archive items, the I'll-do-it-myself traps, and this toggle.
- Files: `page.canvas.tsx`, `page.min.tsx`, `playbooks/proof-pass.md`, `playbooks/error-reports.md`, `scripts/xpc_core.py` (version, playbook pin, manual-panel wording, error-reports choice), README, CHANGELOG, manifest, latest.json. The Page changed, so an installed Page needs a rebuild.

## 1.2.30

A new start opens on step 1 again, and the wait shows on the Page (the owner's go, 2026-12-08 10:19 PM PT: "fix the next version like that exactly how we planned it"). Everything shipped in 1.2.29 is kept.

- The Page's landing step (`landingStep` in `page.canvas.tsx`, regenerated `page.min.tsx`) no longer returns Pick. Before, a fresh copy that reused an archive already on the computer had `START_PHASE` "ready" with nothing picked, so its first Page card opened on step 3 (Pick). Now: Run once a run started, else Review once picks are loaded (a quick card, own rules, or kept posts), else Sign in. A remount or refresh during a new start lands on Sign in too, because landing reads only these state lines. It still never lands on Archive, never moves by itself, and ignores `OPEN_STEP`. Gates are unchanged: Archive unlocks after sign-in, Pick once the archive is ready, Review once the archive is in, Run only after Approve.
- Skills (template draft, not in this bundle): the Page card is posted as soon as sign-in is confirmed, before the archive search, request, download or load; never held for archive work. An archive already on this computer (archive import Step 0) now gets one load-start `EditCanvas` (`--phase grabbing`, `--load-started-ms`, `--load-eta-sec`, info status "Found your archive on this computer. Loading it now.") and the finish edit clears that status, so the Archive step shows it being loaded and then "Archive loaded · 100%". Chat stays silent about the archive; banned chat lines stay banned.
- Self-test: runs the Page's own `stepAllowed`/`landingStep` under node for new-start and return states (archive ready with no picks lands on Sign in; picks loaded lands on Review; a started or finished run lands on Run; `OPEN_STEP` is ignored) and checks the landing code has no Pick branch.
- Files: `page.canvas.tsx`, `page.min.tsx`, `scripts/xpc_core.py` (version, self-test), README, CHANGELOG, manifest, latest.json. The Page changed, so an installed Page needs a rebuild for the new landing.

## 1.2.29

Fixes the Fast lane console path wording found in the 2026-12-08 read-only console walkthrough (the owner's go, 2026-12-08 9:27 PM PT). Everything shipped in 1.2.28 is kept.

- The old text said Keys and tokens → User authentication settings → Set up. On the app, the Keys and tokens tab has no "User authentication settings" section and no "Set up" button. The saved user-authentication form is reached from the **Settings** button at the top right of the app page, and that page is titled **Authentication settings**. The new wording is "open the app, then the Settings button (Authentication settings)". The playbook no longer claims a Set up button exists on that form.
- Unchanged: Native app / Public client, callback `http://127.0.0.1:18787/callback`, website `https://x.com`, the four scopes (`tweet.read`, `tweet.write`, `users.read`, `offline.access`; they are picked at the authorize step, not on this form), the hard stop before Save, and never clicking Access Token – Generate.
- Files: `playbooks/fast-lane-setup.md`, the Page's "Set it up for me" and "I'll do it myself" steps (`page.canvas.tsx`, regenerated `page.min.tsx` with `tools/shrink_page.js`), and the core self-test that checks the Page wording. The Page changed, so an installed Page needs a rebuild only if the owner wants the new wording.

Checks: core and kit self-tests; the Page wording assertion now requires the new path and rejects the old one.

## 1.2.28

Fixes the after-cleanup gone check found in the 1.2.27 link audit (the owner's go, 2026-12-07 11:53 PM PT). Everything shipped in 1.2.27 is kept.

- `kit-gone --fetch`: `publish.twitter.com/oembed` now answers 301 to `publish.x.com/oembed`, and the kit read the first status line in curl's header dump (the 301), so a live post and a missing post both came back "error". The oEmbed address is now `https://publish.x.com/oembed`, and the header parser (`split_curl_output`) walks every leading header block and uses the final response's status, content type and Retry-After, so another redirect will not break it the same way. Only blocks that start with a real status line count, so a body is never taken as headers.
- Unchanged rule: "gone" only on the known 404 dog page; a bare 404 is not proof; 200 with `author_name` is live.
- The kit user agent says XPostCleaner/1.2.28 (was 1.2.23).
- Playbook `after-cleanup-kit.md` names the publish.x.com address.

Checks: kit selftests for the redirect case (301 then 200 = live, 301 then 404 dog page = gone, 301 then bare 404 = error, proxy "Connection established" block, body with blank lines).

## 1.2.27

Fixes everything the Page click-through test found on 1.2.26 (the owner's go, 2026-12-06 9:40 PM PT, relayed by Spam Fortress). Everything shipped in 1.2.26 is kept. Reports say `bundle` 1.2.27 (key `k124`): the Worker must list 1.2.27 before tagging.

Release holds fixed:
- Stop at $ (Fast lane): a typed stop is carried exactly in dollars and cents (1.5, 0.99), 0 to 100,000. Anything else (abc, -5, over 100,000, 1e9) is refused on the Page with a clear message and Approve stays off until it is fixed; it is never silently zeroed or dropped. The bot refuses a Fast-lane Approve code with a missing or invalid stop (`approve_matches` false, `approve_refused` says why); `page-state --spend-limit` takes cents too.
- "Delete a past era" card: the tap applies exactly the year range and count the card shows (it said 4 posts for 2023-2024 but applied 2026-2026, 1,896).

Counts (the owner's rule: exact, live where possible, never stale numbers that contradict the selection):
- A Keep toggle moves Keep and Delete by exactly that one post: kept posts outside the Page's sample are never counted as deletes (an `ID_INDEX` gives the Page every archive post id and its count row; 1.2.26 counted 48 instead of 2).
- After likes, kind, time, years or keep-by-link edits the totals are recounted live, or show a dash with "Counts update after Done picking" where the Page can't count exactly; never the last count under an "Updating" note. The Your posts tabs show the same dash instead of dropping the number. Turning every card off or Clear all shows the real totals (1,970 / 0).
- Quick cleanup cards that weren't tapped no longer drift by 1 after a Keep toggle.
- Review's "N of the staying posts are protected" counts the whole archive (66), not the sample (20).
- Turning a quick cleanup card off restores the rules from before it was tapped, instead of clearing them.
- The likes chips are toggles: a second tap puts back the cap from before the first.

Wording:
- The profile line shows the profile post count ("11,572"), not "@handle on your profile"; `--profile-label` refuses a handle or other text.
- Singulars: 1 like, 1 delete, 1 reply, 1 post, 1 post matches, "Delete 1 post from X?", the Review type line and the export panel.
- "Pick shows a sample of N posts" replaces "including the Worst 50" (the sample can be smaller); the "After your archive loads" note no longer shows once it has loaded; the "All" tab notes that the list is a sample.
- The Keep button's tooltip says "Kept posts are never deleted" only on kept posts; other rows say "Keep this post so it is never deleted".
- Keep by link: a link the Page can't read says so; an id that isn't in the archive is kept with a note on the Page (the bot also warns with `unknown_kept`).

Checks: new core selftests (Stop at $ cents and refusal, profile label, protected total, ID_INDEX, never-stale guards); the Page click-through suite (938 snapshots, 27,477 assertions, every control exercised) finds nothing on the 1.2.27 Page in both the pre-run and live variants.

## 1.2.26

Follow-up to the 1.2.25 live test and stress test (the owner's go, 2026-12-06, relayed by Spam Fortress). Everything shipped in 1.2.25 is kept; the payload, endpoint and key of the error reports are unchanged. Reports say `bundle` 1.2.26 (key `k124`): the Worker must list 1.2.26 before tagging.

Page (owner-approved fixes from the 1280x800 visual check):
- Counts get thousands separators everywhere (Review table, totals line, summary list); the table never wraps its numbers.
- Cooling-off: the label follows the switch ("Cooling-off is on: ..."), the note says the wait adds one day and gives the finish date, and the Run-side finish line says "includes the 1-day cooling-off".
- The "Delete all my replies" card says how many replies to yourself (or marked Keep) are not counted; each rule box says "match this rule alone", with one line that Review shows the combined result; the box subtitles wrap instead of being cut off.
- Captions and notes have more contrast (secondary ink 78%, tertiary 70%); the Quotes row reads n/a in both columns with the explanation in a full-width note.
- The "About:" line is dropped when it only repeats the post's own text; the Pick list uses page scroll instead of a small scroll box; the Fast lane says "unconfirmed" once.
- The Page opens at the owner's current step (Run, else Review once picks are loaded, else Pick once posts are ready, else Sign in); it never lands on Archive and only a tap moves tabs afterwards. (Open question for the owner: this replaces "always opens on step 1".)
- The Fast lane "Stop at $" field is loadable: `LOADED_SPEND_LIMIT`, `page-state --spend-limit N|clear`, and a picks code carries it (`spend_limit`).

Stress-test fixes (B1-B10 of the 1.2.25 stress test):
- B1: a `protectDate` that is not YYYY-MM-DD keeps everything (fails closed, with a `rule_notes` line in `verdict`), in the scripts and in the Page. (Open question for the owner: 1.2.25 ignored an unreadable date.)
- B2: `parse` writes `posts.jsonl` and `import_meta.json` through temporary files and replaces them posts first, meta last; `verdict`, `export`, `page-pool`, `page-finish`, `picks --posts`, `stranger-report`, `rules --posts` and `page-state --posts` refuse a posts.jsonl whose line count differs from `import_meta.json` ("the last archive read did not finish").
- B3: `update-gate judge` reads up to 256 KB of latest.json (was 16 KB). B8: versions are ASCII digits without leading zeros.
- B4-B6 (`xpc_report.py`): a state file that is not an object, or has wrong field types, is ignored or healed instead of breaking every command; the report lock gives up after 2 s (result `busy`); `show` skips a damaged log line and counts it.
- B7: a missing archive path gives the normal JSON (`missing_files`), not a traceback. B9: a word or handle list given as one string is one item; a delete-word, keep-word or reply-handle list that is a number or an object, or a non-empty list whose items are all unusable (for example `[{a:1}]`), is refused with a clear error (it is never treated as an empty list, which would put every in-scope post on the delete list). B10: a reversed year range is swapped (and says so in `rule_notes`).
- `export-check` accepts the numeric cells of a JSON export (it crashed on integer likes).

From the live test:
- New `playbooks/browser-delete-brief.md` (sha-pinned): the bot times the 15-25 s gap itself with `pace-gap --last T --sleep`, one item per browser helper; a garbled last-action time waits the full gap (never proceeds at once). On a reply page the helper opens the More menu of the owner's own article (handle and id), never the parent post's, and reports `not_found_on_page` if none matches.
- Fast-lane key check: a first 401 means refresh once, then retry. `oauth key-check --log F --first-status 401` writes one token-free `key_check` line (`type`, `at`, `http`, `scopes`, `result`, `ok`, and `refreshed`, `http_before`, `http_after`); a second 401 is `key_invalid`.
- Set it up for me (`playbooks/fast-lane-setup.md`): `fast-setup get|done|stop|reset` is a resume marker (step names only; an owner who walks away resumes at the current step), `fast-pay-card` gives the exact new charge for the one payment card before anything is bought (credits that cover it mean $0.00 new charge; if that estimate is over the Stop at $, the card says it will stop at $S; non-finite amounts such as nan or inf are refused; an unread or over-the-stop minimum purchase means no card, ask the owner), and `oauth callback` reads the loopback callback (state checked, code saved 0600, `approval_denied` named).
- The mocked first-time setup test (stress harness group 8) covers the happy path and terms declined, no credits, approval denied, expired token (one refresh, logged) and abandon-then-return.
- Skills: XPC paced delete (bot-timed gap, own article, key-check log, spend-limit save; the "$0.01" price caveat says "unconfirmed for posts"), XPC fast lane setup (pointer to the marker, card and callback), XPC logging resume (`fast_setup.json`), XPC getting started (picks include the spend limit), XPC page build (opens at the current step, never "always opens on Sign in"). Release lines say xpc-v1.2.26.
- Selftests cover B4–B6 and a real interrupted parse (kill -9 while `posts.jsonl.tmp` is being written; the previous complete files stay consistent).

## 1.2.25

A small fix to the opt-in error reports (the owner's go for a local build, 2026-12-06 3:35 PM PT, relayed by Spam Fortress): sending a report must never stall a cleanup on an owner's computer. Everything shipped in 1.2.24 is kept. The payload, the endpoint and the key are unchanged.

- `playbooks/error-reports.md` gains a "Sending never stalls a run" section: `run-start`, `on-stop`, `on-ok`, `retry` and `run-end` run as a background Shell call (`block_until_ms` 0) and their output is never waited on, read or acted on (if an approval card appears, leave it and carry on); `status`, `consent`, `show` and `example` face the owner and run normally. Every command still runs only on the bot's own box, never with a `machineId` on the owner's computer. If Auto-review blocks a send, an approval card appears or the call errors, skip that report silently and keep the delete run going; never ask for approval for a report mid-run and never retry one by hand. The consent card adds a clause: a blocked report is simply skipped.
- XPC paced delete's Error reports line says the same in one sentence. Release lines in every skill say xpc-v1.2.25.
- Reports say `bundle` 1.2.25 (same key `k124`): the Worker lists 1.2.24 and 1.2.25 for that key, so deploy that Worker change before tagging. `xpc_report.py` otherwise unchanged (payload, endpoint, key). `xpc_core.py` `__version__` is 1.2.25.
- Update check at the start of each cleanup (the owner's go, 2026-12-06 3:52 PM PT): the Updates rule of XPC bundle install also runs once at the start of each new cleanup, before its list or preview is built. At most once a day (the last-check date is kept in `state/update_check.json`); the bot fetches `latest.json` as data only with a short timeout (`curl --max-time 4`) and a failed, slow or empty fetch is silent; a newer, valid tag the owner hasn't declined gets the usual **Update** / **Not now** card; **Not now** stores the declined version (not asked again for it until the owner asks or a newer version comes out); never during a run, cooling-off or proof pass; nothing updates without **Update**. New `playbooks/update-check.md` holds the steps; XPC bundle install (Updates) and XPC preview confirm carry the rule in the skills. Bundle-updated 1.2.24 installs keep relying on the weekly maintenance tick and "check for updates". New `xpc_core.py update-gate due|judge|decline` does only the bookkeeping (network-free; `--ask` ignores a declined version).
- `xpc_core.py selftest` checks that the playbook carries the scoped no-stall rules and the update-check rule text, and exercises `update-gate` (once a day, declined and newer versions, invalid, not-newer and unreadable files).

## 1.2.24

Opt-in anonymous error reports (the owner's choices, relayed by Spam Fortress 2026-12-06 afternoon PT; design `error-report-design.md` section 7, Worker schema v1 as the allow-list). Local build; the Page gains one data-panel row (see below). Everything shipped in 1.2.23 is kept, including the local `stoppage-report` draft.

- `scripts/xpc_report.py` (new; the only XPC script that sends anything): asks once at your first cleanup (`status`, `consent yes|no|asked`), then sends automatically in a detached background process. A stop report (`on-stop`) carries only version, lane, speed, rule kinds as buckets, stop and step codes (`STOPPAGE_CODES` or `http_NNN`), HTTP status, retries, X's rate-limit numbers as buckets, a Free-lane stuck point enum, and bucketed planned/done/failed counts, elapsed time and archive size. A "finished fine" ping (`on-ok`) carries only version, lane, speed, done/failed buckets and elapsed. Random run id per run (`run-start`/`run-end`), signed with the public per-version key `k124` (HMAC-SHA256, `X-XPC-Kid/Ts/Sig`), fixed `User-Agent: xpc/1.2.24`, to `https://xpc-reports.fortress-reports.workers.dev/v1/report`.
- Limits: one report per stop code per run, 5 stop reports and 3 pings a day, no ping after a stop in the same run; a network error, timeout or 5xx retries once at the next pause (`retry`), then drops; 4xx never retried; 410 switches the version off; test and fixture runs never send. Every command exits 0 and never blocks or delays deletes.
- Owner controls: "show my error reports" (`show`, the exact JSON sent with results, local log capped at 200 lines), "stop error reports" / "start error reports". No answer to the question means nothing is sent.
- `playbooks/error-reports.md` (new): the consent card wording, when to call each command, the Free-lane stuck mapping, limits and phrases. `playbooks/stoppage-report.md`: notes that automatic sending exists only through error reports; the draft stays the path for owners who have not said yes.
- Hardening (Spam Fortress review): every `xpc_report.py` command exits 0, even on bad arguments (`usage_error`); the background sender re-checks consent, the allow-list, this bundle's version and the Worker's plausibility rule (`done` <= `planned`, `failed` <= `done` unless `done` is 0) before signing, and gives up after 20 s overall; a report that fails the plausibility pre-check is logged `skipped` (reason `implausible_counts`), never `sent`; the playbook defines `planned`, `done` and `failed` for resumed runs; the consent card says only the day is kept, no time.
- Owner's answers: the consent card says the question comes once, at the first cleanup before anything is deleted; limits stay 5 stop reports and 3 "finished fine" pings a day. The allow-list grows by seven `stuck` values (`account_locked`, `verify_phone_id`, `account_warning`, `suspended`, `network_error`, `x_error_page`, `no_undo_repost`), `rules.time` `all` (no date limit chosen) and speeds `cap270` / `cap285` (lists and list members at the Free / Fast pace); the Worker's allow-list carries the same values. The Page's "Where your data goes" panel gains a Reports row and its Sharing row names the optional report, so `page.min.tsx` and `page.canvas.tsx` change (text only). XPC getting started's "Never upload owner data anywhere" now excepts the opt-in anonymous error report. The owner's handle, name and account ids are removed from shipped files (selftest fixtures use `example_user`).
- `selftest`: `xpc_report.py selftest` (also run by `xpc_core.py selftest`) checks the allow-list, buckets, signing, caps, retry-once, consent-off, 410, the test flag, the background send and the log against a local stub server, and fails if any host other than this computer is contacted.
- Skills: XPC paced delete's Stoppage report section becomes a short Error reports trigger (consent wording and steps moved to the playbook); XPC getting started adds the two phrases. Release lines say xpc-v1.2.24; the XPC bundle install pin moves to xpc-v1.2.24 at the pin-swap after the merge and tag.

## 1.2.23

Fixes from the 1.2.22 overnight stress test (2026-12-06), the owner's go for a local build at 9:56 AM PT. The Page changes only in wording and its shipped prices date, so `page.min.tsx` is rebuilt and `page_build.result_sha256` changes; no new controls. Everything shipped in 1.2.22 is kept.

- Re-read on update (`scripts/xpc_core.py`, XPC bundle install): `import-check` reads `state/import_meta.json` and says `stale` when the posts were read by a parser older than 1.2.17 (unescaped `&amp;`, expanded links, long posts joined). On an owner-approved Update the bot re-runs `parse` before the Page refill; `verdict` adds an `import_warning` while the posts are stale. The code ships only: no owner's saved posts are re-read by the release itself.
- `lane-backoff`: 401 = `refresh` the token and retry the item once (a second 401 stops); 403 = `stop` (back to Free); 5xx = `wait` 45 s and retry once, then `stop`; any other non-2xx = `stop`. `--retried` marks the retry. Before, all of these said `continue`. Retry-After given as an HTTP date is read as a date (was a 15-minute fallback).
- Wayback review (`scripts/xpc_kit.py`): ids already checked in the receipts skip first, then the cap applies, so a capped review moves on to the next batch (selftest: 135 ids at cap 50 = 100, 100, 70 lookups). Lookups honor archive.org's `Retry-After` (+5 s); a wait over 5 minutes stops for now.
- Prices date: the Page ships `PRICES_CHECKED` 2026-12-05 (X's docs re-checked 2026-12-05 11:45 PM PT). `prices-date --dry-run [--canvas F]` shows the date `--ok` would record and its one Page edit without writing state; recording for an owner still needs `prices-date --ok`.
- Post-delete price: about $0.01 per post delete is an estimate, now marked unconfirmed on the Page and in XPC paced delete (`POST_DELETE_PRICE`); the live unrepost was billed as Content: Manage ($0.005). Read the Developer Console bill line after the next live post delete.
- Post-delete pace (the owner, 2026-12-06 10:08 AM PT): the Free lane's 15-minute window cap is 90% of X's 50 (45 per 15 min). Its daily budget stays Steady 100 · Faster 200 · Fastest ~350, so do not quote 4,320 a day for Free. The Fast lane (posts and replies only) is 95% (47 per 15 min); `FAST_LANE_PER_DAY` is 4,512 (47 × 96), and finish dates say about 4,500 a day. The extras' opt-in Fast pace was already 95% and is unchanged.
- Anonymous stoppage report (`stoppage-report`, `playbooks/stoppage-report.md`): when a run freezes, stops on an error, or hits a second 429/403/stop, build a short draft (bundle version, lane, step, error, HTTP status, counts, pace, elapsed time, UTC timestamp). step and error are a strict enum of run codes (or `http_NNN`, including `not_reachable` from LANE_DONE); anything else is `[omitted]`. No handle, ids, text, paths, tokens, or OS info. Show the owner the exact text. Draft only (no anonymous send path); send only after a one-tap yes.
- `lane-pace-offer`: past 365 days the time reads in years (197,136 unlikes: "about 5.4 years (1,972 days)"), thousands commas, and lists over 10,000 items or $100 get a line suggesting narrowing by year or account.
- Small adds: `parse` reports `missing_parts` (a gap in tweets part numbers, e.g. tweets.js + tweets-part2.js) and is not ready for review, even without manifest.js; `verdict` adds `years_text` ("2023 to 2026") and, when it matches 0 under a year rule, `zero_hint` (e.g. "2023 has only 4 items: 4 reposts. None of them fit this rule."; over 50 items in the year, drop "only" and say "no item matches the other parts of this rule"); `selftest --log FILE` appends the result line (install.log).
- Skills: XPC bundle install (re-read on update, `selftest --log`), XPC paced delete (price unconfirmed), XPC preview confirm (`years_text`, `zero_hint`). Release lines say xpc-v1.2.23; the XPC bundle install pin moves to xpc-v1.2.23 at the pin-swap after the merge and tag.

## 1.2.22

Two opt-ins the owner picked on 2026-12-05 (11:37 PM PT): an older Wayback copies review and a faster pace for the Fast-lane extras. Both are off by default. The Page gains one short line for each opt-in (the Wayback card on the Done screen, and under More options for the Fast pace), so `page.min.tsx` is rebuilt and `page_build.result_sha256` changes; no new controls. Everything shipped in 1.2.21 is kept.

- Older Wayback copies review (`playbooks/after-cleanup-kit.md`, `scripts/xpc_kit.py`): only on the owner's own ask after a cleanup (`kit-wayback-optin`). Read-only GET lookups of the Wayback CDX API (availability API as a fallback) for the exact status URLs of posts logged as deleted in `deleted_ids.jsonl`, 3 s apart, at most 200 posts per review (hard ceiling 1,000), pause after 3 failed lookups, receipts in `wayback_review_receipts.jsonl` and resume from them. Lists each older copy (oldest first) with the archive.org removal-request path; `kit-wayback-request` prepares the request text and the owner sends it. Wording says a request can help, never that copies go away. Selftest: off by default, GET only (no POST, mail or Save Page Now), caps, pause and resume, ids as text, no promise words.
- Fast pace for the extras (`playbooks/fast-lane-extras.md`, `scripts/xpc_core.py`): per extra, for Pay Per Use owners, after its passed one-item test and its own Approve (`approved_<lane>_fastpace.json`). `lane-pace-offer` shows the per-item cost and the estimate for the exact list first; the Approve carries that `cost_shown` record and `lane-plan --fast-pace` refuses a missing, stale or later-shown cost. Caps are 95% of X's documented limits (the owner, 2026-12-06): 47 per 15 min for unfollow, unlike, unrepost and bookmarks (X: 50), 285 per 15 min for lists and list members (X: 300), unlike at most 950 a day (X: 1,000 per 24 h); where X publishes no daily cap there is no daily ceiling of ours, so the 15-minute pace is the limit (about 4,500 a day at 47). The default Free pace is unchanged. `lane-backoff` honors `retry-after` and `x-rate-limit-reset` / `-remaining` (and the 24-hour user headers), retries an item once after the wait and stops on a second 429. `LANE_FAST_PACE` stays False; without the Approve every number is unchanged from 1.2.21.
- Prices from the live console of 2026-12-05: unrepost is billed as Content: Manage ($0.005, was estimated at $0.010); unfollow and unlike as Interaction: Delete ($0.010). Six one-item writes = $0.04, as charged.
- Skills: XPC paced delete (extras stub) and XPC preview confirm name the opt-in Fast pace; XPC maintenance names the opt-in Wayback review; XPC logging resume lists the new state files. Release lines say xpc-v1.2.22; the XPC bundle install pin moves to xpc-v1.2.22 at the pin-swap after the merge and tag.

## 1.2.21

Setup fixes and the key fix, from the first live Fast-lane setup and the six live one-item tests (2026-12-05). No Page change: `page.min.tsx` and `page_build.result_sha256` are unchanged. Everything shipped in 1.2.20 is kept.

- Key fix: no access token, refresh token, authorization code or verifier on any command line or in the process list. `scripts/xpc_core.py` adds `oauth header-file` (header to a 0600 file for curl's `-H @file`), `oauth token-body-file` (exchange or refresh body to a 0600 file for `--data @file`), `oauth curl-argv` (exact token-safe argv; runs nothing), `exchange-body --code-file`, and 0600 output for `oauth start`, `exchange-body` and `refresh-body`. `token-scan` flags text that would put a token on a command line. Selftest builds every request with sentinel tokens and fails if one reaches any argv, and scans the playbooks, README and CHANGELOG (and skill text when `XPC_SKILL_TEXT_DIR` is set).
- `playbooks/fast-lane-setup.md` (new, sha-pinned): first-time setup for apps with no user authentication yet (no Client ID until Save), each Set up field (Read and write, Native app, the valid 127.0.0.1 callback, Website URL), the Client Secret dialog (don't read it, Close, optional Rotate), never the Access Token Generate button, harmless 422/404 console noise, credits quoted not promised, and the token-safe call templates.
- Verify: `lane-verify` treats a deleted list's HTTP 200 + "Not Found Error" body as gone (seen live), and checks each lane's expected write body. `lane-plan` names a missing `owner_id` on list items. `lane-info` shows the live-test record.
- Live tests recorded: all six extras passed on 2026-12-05 (HTTP 200, expected bodies, $0.04 of free credits; 50 per 15 min for user actions, 300 per 15 min for lists). Extras stay at the Free pace: a faster pace is not approved.
- Skills: XPC fast lane setup points to the new playbook, fixes the "no app secret" wording, and says never to click Access Token Generate. XPC paced delete and the Likes-lane Never list now match the live unlike result (works, HTTP 200; stays in the Free Likes lane unless the Fast-lane unlike test has passed; a 403 drops back to Free; no unlike without its own Approve).
- Unfollow and unlike playbook lines now state the live result (works, HTTP 200 on a self-serve Pay Per Use app; a 403 means blocked again and the lane falls back to Free).
- Template headroom: three long skill passages moved verbatim into new sha-pinned playbooks (`proof-pass.md` from XPC paced delete, `word-matching.md` from XPC filter rules, `recent-only-pass.md` from XPC archive import). Each skill keeps a pointer, its gates and its stop rules; selftest pins each moved text's bytes and sha256.

## 1.2.20

Opt-in unfollow lane and Fast-lane extras (unrepost, bookmarks removal, own lists, unlike), each behind its own Approve. The Page gains an Unfollow toggle under More options (beside likes and bookmarks), so `page.min.tsx` is rebuilt from `page.canvas.tsx` and `page_build.result_sha256` changes. Everything shipped in 1.2.19 is kept.

- Unfollow lane: unfollow comes off the out-of-scope line. Off by default; its own preview (kept by reason, 50-account sample, finish date), doomed export, own Approve, shared daily budget, check-first steps (never click Follow), log, resume and proof pass. Source: `following.js` / `follower.js` from the archive when present (ids only), the signed-in browser following page (Free), or `GET /2/users/{id}/following` with the owner's own token (Fast). Keep rules: keep-list of handles, mutuals, verified, most recent N follows by list order; a rule without data keeps the account. "Most recent N" is approximate and says so in the preview, the Page and the skill text, because X gives no follow dates; a "followed within N days" rule is not offered. The Page toggle carries that note and a `LOADED_FOLLOWING` count (`page-state --following N`). Procedure in `playbooks/unfollow-lane.md`.
- Fast-lane extras in `playbooks/fast-lane-extras.md`: `DELETE /2/users/{id}/retweets/{source_tweet_id}`, `DELETE /2/users/{id}/bookmarks/{tweet_id}`, `DELETE /2/lists/{list_id}` and `/members/{user_id}` (the owner's own lists only, two separate lanes `lists` and `list_members` with separate Approves; unfollowing followed lists, memberships and pinned lists are out of scope), `DELETE /2/users/{id}/likes/{tweet_id}`, and `DELETE /2/users/{source_user_id}/following/{target_user_id}`, with scopes, prices and per-15-minute limits from docs.x.com. Each needs its own Approve and spending limit and a one-item test (own Approve) before a full run. Daily caps are not published, so extras run at the Free pace budget; only posts and replies run at about 4,000 a day. Extras stay at the Free pace with no faster setting; raising it goes back to the owner after the live tests, with numbers. Unrepost looks up each original post id by a read (`unrepost-resolve`); anything not found is skipped and logged, never guessed. Free lane stays the fallback.
- `scripts/xpc_core.py`: `follow-load`, `unfollow-preview`, `lane-plan` (dry run; refuses without the lane's own owner-chat Approve, a matching ids sha256 and count, and for Fast runs a passed test) `unrepost-resolve` and `lane-info`; `oauth start --lanes` adds lane scopes (default scopes unchanged). No network in any of them. Selftest adds fixture and dry-run tests for every lane.
- Skills: short stubs in filter rules (unfollow) and paced delete (extras); preview confirm, fast-lane setup and logging resume name the new lanes, logs and scopes.

## 1.2.19

Bundle playbooks, a guidance-only Grok privacy kit, and a stranger-view pre-delete report. The Page changes (Grok panel, worth-a-second-look summary on Review), so `page.min.tsx` is rebuilt from `page.canvas.tsx` and `page_build.result_sha256` changes. Everything shipped in 1.2.18 is kept.

- Playbooks: long procedures live in sha-pinned `playbooks/*.md`, listed in the manifest and installed with the other bundle files. The After-cleanup kit procedure moves to `playbooks/after-cleanup-kit.md`. The maintenance skill keeps a short stub that loads `<home>/playbooks/after-cleanup-kit.md` and the safety rules: never promise removal, the owner presses Send, a yes is needed before submitting. Protected gates stay in the skills.
- Grok and X privacy, guidance only: `playbooks/grok-kit.md` and a Page panel. The X path is Settings and privacy → Privacy and safety → Data sharing and personalization → Grok & Third-party Collaborators. Training and personalization are separate switches; protected posts are excluded from training; Grok.com and the Grok app have their own Data Controls. Turning a setting off does not undo past training. The copy never claims the model forgets anything. The bot never flips a setting; if the owner says yes, it may open X's Grok settings and hand the browser back.
- Stranger-view report: `python3 scripts/xpc_core.py stranger-report` (built on `risk_rank` categories: personal-leak patterns, job-hunt wording, fighty replies, old media, giveaway replies). Counts and at most a few SSN-masked samples, wording "worth a second look" only, no deletes. A short filter-rules stub and a Review panel on the Page. Political wording is opt-in and off by default (`--include-political`, and a toggle on the Page).

## 1.2.18

Fast-lane OAuth 2.0 rewrite, after-cleanup kit fixes, and Page-only show-off copy for existing features. The Page changes (show-off copy on Sign-in and Archive, Fast-lane setup wording), so `page.min.tsx` is rebuilt from `page.canvas.tsx` and `page_build.result_sha256` changes. Everything shipped in 1.2.17 is kept. Bundle playbooks are deferred to 1.2.19, as planned.

- Fast lane, OAuth 2.0 PKCE only (apps created on or after 1 Dec 2026 cannot use OAuth 1.0a). A `oauth` helper in `scripts/xpc_core.py` builds the Native App (public client) authorize URL, token-exchange and refresh bodies, and `DELETE /2/tweets/:id` request shape. Callback is `http://127.0.0.1:18787/callback` (exact match). Scopes: `tweet.read`, `tweet.write`, `users.read`, `offline.access`. Access tokens last 2 hours. Refresh tokens rotate (single-use) and must be re-saved to the vault after every refresh. The helper does no network and never prints secrets. The key check is `GET /2/users/me`: a 401 refreshes once; missing `tweet.write` is read-only; the IP allowlist path is gone. Guided setup fills User authentication settings, then a hard stop: Save only after the owner says yes. Credits wording quotes the docs ($20 after a first credit purchase, plus an auto-recharge match up to $50, rolling out, expiring in 3 months) and never promises $30.
- After-cleanup kit: new `scripts/xpc_kit.py`. Verified-gone ids (and archive `deleted-tweets.js` ids) append to `state/deleted_ids.jsonl` (ids only). Gone-check uses `publish.twitter.com/oembed` (404 dog page = gone, 200 with `author_name` = live; a bare 404 is not proof). Wayback uses per-URL CDX, exact profile URLs, retries on 429/502/503/504/TLS, and labels JSON/`-` rows as index records. Google gets the full confirmed-gone URL list plus a sign-in handoff; no `site:` search. The Wayback email puts confirmed snapshot URLs in the body and attaches the rest. Live posts are never requested as exclusions.
- Page-only show-off copy: Sign-in and Archive now name likes, bookmarks, rolling auto-delete, the proof pass, and the after-cleanup kit. No new chat or skill copy for this. Chat setup stays short.

## 1.2.17

Fixes from the 1.2.16 sandbox test and the robustness audit of other people's archives. The Page changes (word matching, Topic removed), so `page.min.tsx` is rebuilt from `page.canvas.tsx` and `page_build.result_sha256` changes.

- Word matching, one matcher on both sides: the bot's `find_words` and the Page's `wordHit` now fold text the same way (HTML unescape, NFKC fancy fonts and full-width, small caps such as ᴄʀʏᴘᴛᴏ, invisible marks, optional Arabic/Hebrew marks, curly apostrophes, full case folding such as İ and ß). Possessives (Mom's), words with digits (web3, COVID-19, ps5), hyphen parts (pro-Biden), cashtags ($TSLA and tsla), stray punctuation around a typed word, phrases, @names, AT&T-style words, `<3` and site names match. Unicode letters match on the Page. Emoji match as typed, ignoring skin tones. Japanese, Chinese, Thai and Korean words match anywhere in the text. A shared case list (`word_cases` in `data/wordlists.json`, 112 cases) runs through both in `selftest`: the bot always, and the Page's own `wordHit` from `page.min.tsx` in the full selftest. Known limits stay: accents (`cafe` vs café), Arabic prefixes and Hindi endings must be typed as written.
- Import: post text is `html.unescape`d once at import, so cards, the CSV and rules see AT&T, Q&A and `<3`, and `amp`/`gt` no longer match escaped symbols. A half emoji (lone surrogate) becomes U+FFFD instead of crashing `parse`. The expanded links behind t.co (`entities.urls`) are kept as `urls` and matched by delete and keep words on both sides, so `youtube.com` finds a t.co link. A post in both tweets.js and community-tweet.js keeps its Community label. A typed `RT @bob hello` without a colon records `bob` as the reposted account.
- Reply-to-@handle: replies to and @mentions of the account match the same way on the bot and the Page.
- Topic removed: the Find by topic box, `topic` rule and its matcher are gone from the Page and the bot (the bot never filtered on it). A picks code from an older Page that carries a topic returns `topic_ignored` and a warning.
- Dates: years, day windows and dates use the owner's local date (`$XPC_TZ` or the saved zone), not UTC, so a post at 11:30 PM on Dec 31 stays in that year.
- Likes: a post with no likes count in the archive is left out of likes rules (`likes_unknown`; COUNT_INDEX flag 32).
- Chat Approve: every Page code now carries the Page's shown count (`n`); `picks --posts` returns `page_count` and `page_matches`, so the chat **Approve this cleanup** can be checked the same way as an Approve code.

- Long posts: `match_notes` now strips the leading @names from a reply (X puts every thread name first) before comparing its text with the note text, and ignores leading names on the note too. A reply keeps its own leading names after the merge. The compare also runs `html.unescape` on both sides, so a tweets.js post that stores `&gt;` still matches a note that starts with `>`. Stored and merged text is left as-is. On the test archive this merges all 19 long posts (was 7), so delete and keep word matching sees the full text. Selftest cases cover a reply with leading names, a plain post at the same second, and an HTML-escaped `>`.
- Picks: a keep id in a picks code that is not in the archive is still kept (it can never match), and `picks --posts` now reports it as `unknown_kept` with a `warning` so the bot can tell the owner. Nothing else about the parser changed.

## 1.2.16

Only the fixes from the review of the 1.2.15 fresh install (a second bot on the same computer wrote into the first bot's install, and started a second 30 GB archive download). The earlier 1.2.16 home and archive-find work stays. These two Adjust rules fixes are added on top.

- Own folder (XPC home): a bot never writes into another XPC bot's install. New `home --agent-id ID [--canvas-id CID ...]` prints which folder is this bot's: `/workspace/xpc` when no XPC install is there or it is already this bot's (`state/bundle.json` or `state/page.json` carries `owner` = the first 8 hex characters of its agent id, or `page.json` names one of its Pages), else `/workspace/xpc-<first 8 of the agent id>`; it stops (exit 1) when neither can be proven this bot's. It writes nothing. `parse` and `prices-date` now default to the `state/` of the `scripts/` they run from (`$XPC_HOME` overrides) instead of a fixed `/workspace/xpc/state`. The skills carry the same check inline (it runs before any file is installed) and every skill path becomes `<home>`.
- Existing archive: new `archive-find (--own-id ID | --handle H)` lists archives already on the computer (`twitter-*.zip` in `~/Downloads`, and `archive/` in every `/workspace/xpc*` home) and names the one to use: same account, whole (not partial, ZIP at least 99% of the size X listed), generated within 30 days. Read-only; it opens only `manifest.js`. `.crdownload` and `.part` files are ignored.
- Likes gap (not a count bug): the Replies likes rule still counts only replies to other people, same as the "Delete all my replies" card, so replies to your own posts stay out. Community posts stay out too (they have their own Kind). The Likes helper now says the Posts option only counts your own original posts (reposts and community posts stay out), and the Replies option only counts replies to other people, so your own threads stay. The leftover count lines are unchanged. The number buttons under the cap are no longer called shortcuts: the helper names them "number buttons," and the last one by its live value (for example 16,533) or "the last button" if there is no max.
- Content defaults: Photos, Videos, GIFs and Text only now start off. Nothing on (or all four on, including a saved choice) means no content filter, so every content type matches. Turning one or more on deletes only those. Helper text under the switches says this.
- Skills: a Step 0 before any archive request or download uses it, so a bot that finds a matching archive parses it read-only and skips the download; X showing 'ready' with no local match downloads once, and never a second time. Fast path step 4 cancels only a download the run started. The sign-in window opens X's Download-your-data page so X's password re-check happens in the same handoff. The silent bot never narrates a correction or cancel.
- Skills (apply after this tag; pins stay until then). Apply the exact replacements first, in order, then the path sweep.

  - xpc-bundle-install.md: insert the text between the lines `----8<----` and `---->8----` (below) directly before the line `## Bundle (install on the first turn, before the Page)`.

````text
----8<----
## Home (this bot's own folder, found before any write)
A bot never writes into another XPC bot's install. In every xpc-* skill `<home>` means this bot's own folder. Find it before the first install, and on any later turn that does not already know it, with ONE read-only Shell call (`python3 - <<'EOF'`):

```python
import json, os, re
def pick_home(agent_id, canvas_ids=(), root='/workspace'):
    me = re.sub('[^0-9a-fA-F]', '', str(agent_id or '')).lower()[:8]
    if len(me) < 8:
        return {'ok': False, 'error': "need this bot's agent id (at least 8 hex characters)"}
    mine = [str(c) for c in canvas_ids or () if c]

    def read(path):
        try:
            v = json.load(open(path, encoding='utf-8'))
            return v if isinstance(v, dict) else {}
        except Exception:
            return {}

    def status(d):
        """empty | mine | foreign"""
        st = os.path.join(d, 'state')
        used = [os.path.join(d, 'manifest.json')] + [os.path.join(st, n) for n in ('bundle.json', 'page.json', 'posts.jsonl', 'account.json')]
        if not any((os.path.exists(f) for f in used)):
            return 'empty'
        b, pg = (read(os.path.join(st, 'bundle.json')), read(os.path.join(st, 'page.json')))
        if me in (str(b.get('owner') or ''), str(pg.get('owner') or '')) or str(pg.get('canvas_id') or '') in mine:
            return 'mine'
        return 'foreign'
    default = os.path.join(root, 'xpc')
    own = os.path.join(root, 'xpc-' + me)
    sd, so = (status(default), status(own))
    if sd in ('empty', 'mine'):
        return {'ok': True, 'home': default, 'reason': 'default folder is ' + ('empty' if sd == 'empty' else "this bot's own")}
    if so in ('empty', 'mine'):
        return {'ok': True, 'home': own, 'reason': 'another XPC install is in ' + default + "; using this bot's own folder"}
    return {'ok': False, 'error': 'both ' + default + ' and ' + own + ' hold installs this bot cannot prove are its own'}
print(json.dumps(pick_home("AGENT_ID", ["CANVAS_ID"])))
```

Pass your own agent id (your Agent profile has it) and the `canvas_id` of every Page this bot made (from your notes; none on a new bot). It prints `{ok, home, reason}`: `/workspace/xpc` when no XPC install is there or it is already yours (its `state/bundle.json` or `state/page.json` has `owner` = the first 8 hex characters of your agent id, or `page.json` names one of your Pages), else `/workspace/xpc-<first 8 of your agent id>`. Write one line in your notes, `XPC home: <path>`, and put that path in every executor and browser brief; no helper picks a folder on its own. If `ok` is false, stop before any write and tell the owner in one line: "X Post Cleaner found another cleanup bot's files and stopped before changing them. The bot's creator needs to check." (a Page `page-status --tone warn` if the Page exists). Never write to, move, or delete anything in a folder that is not yours; another bot's `archive/` may be read, never changed. Your folder carries your mark: `state/bundle.json` and `state/page.json` hold `owner`. Core commands default to the `state/` of the `scripts/` they run from, so run them as `<home>/scripts/xpc_core.py`.
---->8----
````

  - xpc-bundle-install.md: change

    `- **Install (ONE Shell call, an inline `python3 - <<'EOF'` script):**`

    to

    `- **Install (ONE Shell call, an inline `python3 - <<'EOF'` script, only into `<home>` from Home above):**`

  - xpc-bundle-install.md: change

    `checking `bytes` and `sha256`; print `install ok`.`

    to

    `checking `bytes` and `sha256`; write `state/bundle.json` (`tag`, `manifest_sha256`, `installed_at`, `owner`); print `install ok`.`

  - xpc-bundle-install.md: change

    `and write `/workspace/xpc/state/bundle.json` (`tag`, `manifest_sha256`, `installed_at`).`

    to

    `and write `/workspace/xpc/state/bundle.json` (`tag`, `manifest_sha256`, `installed_at`, `owner`).`

  - xpc-page-build.md: change

    `(`canvas_id`, `built_step: full`, `verified: false`)`

    to

    `(`canvas_id`, `built_step: full`, `verified: false`, `owner`: the first 8 hex characters of this bot's agent id)`

  - xpc-archive-import.md: insert the text between the lines `----8<----` and `---->8----` (below) directly before the line `## Primary path — bot grab`.

````text
----8<----
## Step 0: an archive already on this computer (before requesting or downloading)
Once sign-in is confirmed, before any archive request or download, run `python3 <home>/scripts/xpc_core.py archive-find --handle HANDLE` (add `--own-id ID` when the numeric id is known). It is read-only. It looks at `twitter-*.zip` in `~/Downloads` and `archive/` in every XPC home, including another bot's, opening only `manifest.js`. The executor that installs the bundle runs it first and puts `use` (or "none") at the top of its report; the browser step starts only after that report.
- `use` is set (same account, a whole archive, generated within 30 days): parse it read-only with `parse <its path> --own-id ID --out <home>/state`. Never copy, move, rename or delete it, and never copy a ZIP into your `archive/`; write `state/archive_source.json` (`path`, `generated`). No request, no download, no tab or click in X. No mid-load Page edit; one finish `EditCanvas` as in Load progress. Posts after its date use the recent-only pass below.
- `use` is none (nothing matches, or only another account, partial, unfinished or stale files): go on with the Primary path. If X already shows **Download archive** (ready), download it once; never request a new archive then.
- Never start a second download of the same file. Before clicking **Download archive**, look in the browser's downloads list and `~/Downloads` for that file name (also with " (1)") or a `.crdownload`; if one is finished or running, use or wait for it and do not click again.
---->8----
````

  - xpc-archive-import.md: change

    `1. Right after the sign-in hand-back, with no button or card (XPC getting started): signed-in X → Settings → Download an archive of your data → request.`

    to

    `1. Right after the sign-in hand-back, with no button or card (XPC getting started), and only when Step 0 found no archive: X's Download-your-data page is already open from the sign-in window → request. (Ready on X with no local match is Step 0's download-once case.)`

  - xpc-archive-import.md: change

    `and one tap card when the owner must send a missing part.`

    to

    `and one tap card when the owner must send a missing part. Never narrate a correction, cancel, restore, retry or duplicate in chat (for example "I canceled the second download"); fix it quietly.`

  - xpc-archive-import.md: change

    `4. Then cancel the download and delete the partial. Media is never needed: deleting a post removes its media from X.`

    to

    `4. Then cancel the download THIS run started and delete only its partial. Cancel or delete nothing else: not a finished ZIP, not another bot's archive, not a download you did not start. With a Step 0 match there is no download to cancel. Media is never needed: deleting a post removes its media from X.`

  - xpc-getting-started.md: change

    `(3) after sign-in, the bot requests the archive on its own (X can take hours or days; no extra chat);`

    to

    `(3) after sign-in, the bot first looks for an archive already on the computer (XPC archive import, Step 0) and only if none is usable requests the archive on its own (X can take hours or days; no extra chat);`

  - xpc-getting-started.md: change

    `on `https://x.com/login`, in the bot's own browser. Card text: "Sign in to X in this window, then tap Done. The bot takes it from there and requests your archive."`

    to

    `on `https://x.com/i/flow/login?redirect_after_login=%2Fsettings%2Fdownload_your_data` (sign-in, then X's Download-your-data page, so X's password re-check, if it asks, happens in this same window), in the bot's own browser. Card text: "Sign in to X in this window. If X asks for your password again, enter it too, then tap Done once. The bot takes it from there." If the hand-back Screenshot still shows X's password check, raise this same window once more on that page; never type the password, and never raise a later window for it.`

  - xpc-getting-started.md: change

    `No progress, explanations, status, recaps, or "done" messages.`

    to

    `No progress, explanations, status, recaps, or "done" messages. Never narrate a correction, cancel, restore, retry or duplicate (for example "I canceled the second download"); fix it quietly. A hidden wake with nothing for the owner ends the turn with no text at all, not even one plain closing sentence (it shows as a missed message and forces a chat line).`

  - Path sweep, in xpc-archive-import.md, xpc-bundle-install.md, xpc-filter-rules.md, xpc-getting-started.md, xpc-logging-resume.md, xpc-maintenance.md, xpc-page-build.md and xpc-preview-confirm.md: replace every `/workspace/xpc` that is not followed by a letter, digit, `_` or `-` (so `/workspace/xpc-node-tools` stays) with `<home>`, except inside the new Home section. Then, in each of those files except xpc-bundle-install.md, add this paragraph right after the `Release:` line:

    `<home>` below is this bot's own XPC folder, found in XPC bundle install (Home); every path and command here runs there, never in another bot's folder.

## 1.2.15

Only the items the owner flagged on the 1.2.14 fresh install. Everything else is unchanged.

- Sign in (step 1): one yellow "Waiting to sign in" line replaces the "X needs you to sign in again" banner, the "Sign in to X" heading, and the "Sign in to X in the window in the chat…" line. It shows until a handle is stamped. Any sign-in warning (step 2 included) shows as that same neutral line, so the Page never says "sign in again". `page-state --handle` now also clears a leftover sign-in warning, so the Page stops waiting once the bot knows the owner is signed in.
- Delete a past era: the card says "Choose a year range on this card." The note under the year pickers says the years run from your first post to your most recent post. The pickers now end at the most recent post's year, as the core already did.
- Bug: a time range alone ("From the beginning") left Delete at 0. Cause: no Kind was on, and a post must match a Kind (or a checked Likes type), so the time rule matched nothing while the When card counted every kind. Picking a time range when nothing else picks a type now turns every Kind on, like the quick cards. Setting it back to Not set turns them off again if they are unchanged. Time ANDs with Kind, Content and Likes.
- Bug: Never touch the last → Custom date snapped back. Cause: choosing it left the date empty, so the dropdown fell back to the old value and the date field (shown only for a non-empty date) never appeared. Custom date now stays chosen and opens the date field. The core now honors Never touch the last (span or custom date) when it builds the delete list; before, only the Page did. The same snap-back in When it was posted → Older than → Custom date is fixed the same way (the core already used the custom date).
- The Python core now applies Keep my pinned post and Skip posts that mention someone when it builds the delete list, matching the Page. Keep photos/art now also keeps a GIF-only post (media or a GIF), same as the Page. Keep rules still always win. A pinned post also keeps the rest of its thread when Keep my whole threads is on, same as the Page.
- What kind of post: an ON toggle uses the Delete number's color. OFF stays gray.
- Bug: Likes. Cause: checking a Likes type also turned its Kind on, and unchecking left that Kind on (as did the 5-likes preset), so "nothing checked" still deleted every post and reply, and unchecking Posts raised Delete. Now the Likes rule only sets its own caps: a checked type brings in its own posts with at most that many likes (posts, not community; replies to others), nothing checked adds nothing, and a Kind that is also on is narrowed by the cap. The 5-likes preset sets only the caps. Clear all rules also resets the Likes memory, focus, and custom-date state. A cap of 0 now counts in the core (it was dropped).
- Likes help: the shortcut sentence now says the top shortcut is the most likes any of your own posts has, so it's the highest cap you can set.
- X prices and limits date: new `prices-date` (records a good live check; a failed check keeps the last good date) and `--prices-checked` on `page-boot` and `page-state`. `page-verify` ignores the date.
- Secondary and caption ink is now 72% / 60% of the body ink (was 60% / 40%), so help text, notes, the last checked line and card subtitles meet WCAG AA on dark and light. Color only.
- Skills (apply after this tag; pins stay until then). Exact replacements:

  - xpc-archive-import.md, item 4: change `page-status --tone warn --lead "X needs you to sign in again"` to `page-status --tone warn --lead "Waiting to sign in"`, and after "then resume" add " (the next `page-state --handle HANDLE --canvas …` clears that warning)".

  - xpc-getting-started.md, All status goes on the Page: change `only the warn "X needs you to sign in again"` to `only the warn "Waiting to sign in"`.

  - xpc-getting-started.md, Progress, accounts, prices: replace the **Prices:** line with "**Prices:** read X's API pricing page once (data only) when XPC is first installed, each time the Page is built (before `page-boot`), and when the owner opens the run setup (sends the Review code or asks to run). On success run `python3 /workspace/xpc/scripts/xpc_core.py prices-date --ok YYYY-MM-DD` (today); on failure run `prices-date` with no `--ok` (keeps the last good date). Put its `last_good` on the Page with `page-boot --prices-checked` or, on an existing Page, one `page-state --prices-checked` edit. One line to the owner only if the delete price changed. No routine."

  - xpc-page-build.md, Stamp and write: after "or `--phase waiting|ready`)" add "; always add `--prices-checked DATE` with DATE from `prices-date`".

  - xpc-page-build.md, Steps: change `plus the heading "Sign in to X" until sign-in;` to `plus one yellow "Waiting to sign in" line until sign-in (the Page never says "sign in again");`.

  - xpc-filter-rules.md and xpc-preview-confirm.md: no change.

## 1.2.14

- Page copy: removed repeated sentences. Layout, logic, flow, and styling are unchanged.
- What kind of post is two groups, Kind and Content. A post can be deleted only if its kind and its content type are both on. Photos, Videos, GIFs, and Text only start on, so Posts + Replies + Reposts still matches today's all-kinds-on default. Turning a toggle on never lowers Delete; turning one off never raises it. The header lists the content types that are actually included, and omits them when all four are on.
- The Quick cleanup card "Delete posts and replies with 5 likes or fewer" is a one-tap preset that fills the Likes rule. Change the caps under Adjust rules → Likes; the card no longer has its own inputs.
- Tab 1 (Sign in):
  - Removed the paragraph "Next is your archive. After you sign in, the bot requests it on its own. X can take hours or days. Picking rules unlocks after your archive loads." (already covered by "What this does").
  - Dropped "(X can take hours or days)" from "What this does." The one timing line now lives on tab 2.
  - Cleared the Sign in tab hint ("You sign in once, yourself, in the bot's own browser. The bot never sees your password.") because the window sentence already says you sign in yourself and the bot never sees your password.
  - Folded the unique media fact into "Where your data goes": posts that include photos or videos can still be in your cleanup list, "and those photos and videos are deleted with the post."
- Tab 2 (Archive):
  - Timing is said once, in "What to expect": "X usually takes a few hours to a couple of days to get your archive ready."
  - The subtitle no longer says "X emails the file in about 1–3 days"; it is now "The bot requests the file and loads it for you."
  - The Wait step no longer repeats the timing or "Picking rules unlocks after your archive loads."
  - The waiting box no longer says "X can take hours or days" or "Next: picking rules unlocks after your archive loads."
  - Kept the profile lifetime-total note once, in the tab 2 intro. Removed it from "What to expect" and from the unused Review fallback.
  - Removed "Big archives can be huge because they include all your photos and videos..." from "What to expect" (media is covered on tab 1). If an archive size is known, "Yours is …" now sits on the progress-bar bullet.
  - Removed "Photos and videos in a post are deleted with the post" from "What to expect" (merged into tab 1 "Where your data goes").
- Review, sidebar, and the code panel:
  - Review no longer repeats "Counts appear once your archive loads." (the sidebar already says it; the Totals subhint only appears once counts are in).
  - Review no longer repeats the lifetime-total paragraph (kept on tab 2).
  - The right sidebar no longer repeats archive-vs-profile notes on Review (those stay under Totals; Pick still shows them in the sidebar).
  - The "Copy this into the chat" panel no longer ends with "Nothing is deleted without your Approve." (already in the always-visible privacy line).

## 1.2.13

- The top status box and step 1 agree. While not signed in, step 1's heading is "Sign in to X" (no "initializing") and the status box says "Status: not signed in yet." After sign-in, the status box becomes the one green "Signed in as @HANDLE" line (not repeated in the step).
- Skills (apply after this tag; pins stay until then). Raise the sign-in window first, say in chat that you are waiting for sign-in and to tap Done, and post the Page card only after sign-in is confirmed. Exact replacements:

  - xpc-getting-started.md, First turn, item (2): change "in the SAME step, first raise the Sign in to X window, then install if needed and write the full Page once (XPC page build, `page-boot` then one `WriteCanvas`), so they can sign in and read tab 1 while they wait;" to "in the SAME step, first raise the Sign in to X window and say plainly in chat that you are waiting for them to sign in and to tap Done after; install if needed and write the full Page once in the background (XPC page build, `page-boot` then one `WriteCanvas`) if that helps, but do not post or announce the Page card yet;"

  - xpc-getting-started.md, First turn, item (4): change "post the Page card the moment that write returns (there is no overlay and no status strip)." to "post the Page card only after sign-in is confirmed (stamp `page-boot --handle HANDLE` or one `EditCanvas` with the handle first), so the Page already shows Signed in as @HANDLE. There is no overlay and no status strip."

  - xpc-getting-started.md, Very first messages: replace the two exact lines ("Setting up your X Post Cleaner page. Open the Page below to follow along." then "While you wait, let's grab your archive. Sign in to X to get it going.") with exactly "Setting up your X Post Cleaner page." then exactly "Sign in to X in the window below, then tap Done. I'm waiting for that sign-in before we go further." Then raise the Sign in to X window, before install or any executor. Do not mention the Page or "Open the Page below" until sign-in is confirmed.

  - xpc-getting-started.md, "The chat message is the Page card" / "no chat text during setup" / "One Page card, ever.": chat until sign-in is the first-message line(s) and the Sign in to X window; post the one Page card only after sign-in is confirmed, not after the first `WriteCanvas`.

  - xpc-getting-started.md, flow line: "First message → sign-in window first, full Page written once in the same step → Page card as soon as that write returns → after sign-in the archive is requested automatically" becomes "First message → sign-in window first (wait for Done) → full Page may be written in the background → Page card only after sign-in is confirmed → the archive is requested automatically"

  - xpc-getting-started.md, Sign in step spec: change `The Page's Sign in step has ONE line ("Sign in to X in the window in the chat. You sign in yourself; the bot never sees your password." → "Signed in as @handle"); no heading, no button.` to `The Page's Sign in step shows the heading "Sign in to X" and the window sentence while not signed in; once signed in, the top status box is the one green "Signed in as @HANDLE" (not repeated in the step); no button.`

  - xpc-page-build.md, Write once: change "return the `canvas_id` at once, and post the Page card (the only Page card for this setup)." to "return the `canvas_id` at once; the bot posts the Page card only after sign-in is confirmed (the only Page card for this setup)."

  - xpc-page-build.md, Stamp and write: change "the bot posts the Page card (no label) right away, once." to "the bot posts the Page card (no label) only after sign-in is confirmed, once."

  - xpc-page-build.md, Steps: change `plus "Signing in, initializing" then one green "Signed in as @HANDLE."` to `plus the heading "Sign in to X" until sign-in; the top status box then becomes the one green "Signed in as @HANDLE."`

  - xpc-page-build.md, Sign in / Archive: change `After sign-in, step 1 shows one green "Signed in as @HANDLE", no info badges.` to `After sign-in, the top status box shows the one green "Signed in as @HANDLE", no info badges.`

## 1.2.12

- The setup bar no longer stays on "Loading your posts…" when counts are already in and `POOL` is still empty. `postsPending` clears as soon as `LOADED_TOTALS.scanned > 0`.
- Sign in shows one green line: "Signed in as @HANDLE." The extra "Signed in" line and "Ready. Your Page and archive are loaded." are gone (the top status card already says when the archive is loaded).
- `page-finish` prints counts, `POOL`, and optional page-state edits as one list for a single EditCanvas. `page-pool --counts-only` is only for the rare case the `POOL` sample would exceed 20 KB.
- Skills (apply after this tag; pins stay until then). Finish the archive load in ONE `EditCanvas` that includes counts and `POOL` together (`page-pool` or `page-finish` without `--counts-only`, plus `page-state`; no `--open-step`). Exact replacements:

  - xpc-page-build.md, "Counts after the archive is in." (keep the opening sentences through "do not switch tabs for them." then): When loading finishes, one finish `EditCanvas` (never `--open-step`) carries counts and `POOL` together: run `page-pool /workspace/xpc/state/posts.jsonl --handle H --pins KEPT_IDS --canvas …` without `--counts-only` (and without `--qa` or `--rules` until the owner picks), then `page-state` with `--phase ready`, `--load-started-ms 0`, `--last-checked-ms` (now), `--profile-label`, and the same `--qa`/rules and `--kept` if any, and send every edit from both commands in that one `EditCanvas`. Until the owner picks (a Done picking code or a tap), pass neither `--qa` nor `--rules`: a new Page shows nothing selected; never default to a quick cleanup card. Use `--counts-only` only if that `POOL` payload would exceed 20 KB; otherwise the sample (≤50 posts plus totals) goes in the same finish edit. Every count the bot states comes from `verdict` (same flags), never the sample. If `EditCanvas` rejects them, never hand-fix: `page-status --tone error --lead "Couldn't load your posts. Nothing was deleted."`. Review and Run stay locked until their later gates, and nothing is deleted without Approve.

  - xpc-page-build.md, Steps: change `plus "Signing in, initializing" then a green "Signed in."` to `plus "Signing in, initializing" then one green "Signed in as @HANDLE."`

  - xpc-page-build.md, Sign in / Archive: change `After sign-in, step 1 shows a green "Signed in" and "Signed in as @HANDLE", no info badges.` to `After sign-in, step 1 shows one green "Signed in as @HANDLE", no info badges.`

  - xpc-getting-started.md, Load progress, last sentences: When `parse` says `ready_for_review`, one `EditCanvas` carries every pending change: `page-pool` without `--counts-only` (no `--qa`/`--rules` unless already picked) plus `page-state` `--phase ready`, `--load-started-ms 0`, `--last-checked-ms` (now), `--profile-label`. Use `--counts-only` only if the `POOL` payload would exceed 20 KB. Warnings show in the right box; never an ok banner.

  - xpc-archive-import.md: change "one finish EditCanvas with counts and no --open-step" to "one finish EditCanvas with counts and POOL and no --open-step".

## 1.2.11

- The full Page is written once, when the sign-in window opens. There is no first-page stub and no 16-step background build. The published bundle is smaller (the staged-build files are gone; `page.canvas.tsx` still ships).
- The Page always opens on Sign in, including after a remount. It never jumps to Archive on its own. Only a tap moves tabs. After you sign in, Next: Archive lights up and tab 2 unlocks. A small "Archive · loading" hint can appear on the tab label; it does not switch tabs.
- Tab 1 still has "What this does" and "Where your data goes." It now also shows "Signing in, initializing," then a green "Signed in" (and "Signed in as @handle").
- Tab 2 still has "Get your archive," the request steps, and "What to expect." While the ZIP downloads it also shows "Pulling your archive, this may take a while," with a progress bar and time left that only move forward, stay at most 95% until the archive is in, then "Archive loaded · 100%."
- Pick unlocks when the archive is in. Review and Run stay locked until their later gates. Counts, kind switches, and the single Next: Archive button from 1.2.10 are unchanged in spirit.
- Skills (shipped separately): write `page.min.tsx` once with `page-boot`; one EditCanvas per real event (signed in, load start, archive ready). Do not set a landing step. The install pin stays on 1.2.10 until the 1.2.11 tag exists.

## 1.2.10

- The full-screen "Setting up your page" overlay is gone. The Page always shows the normal steps (1 Sign in, 2 Archive, and the rest) at once, including during the build and the archive load. While the later steps are still building, one small line in the top status box says so (about N min left, or "Finishing the last parts"); it disappears when the build ends and the status reads "your archive is loaded".
- The archive load bar lives in step 2 and also shows slim in the top status box. It only moves forward, stays at most 95% until the archive is in, then step 2 reads "Archive loaded · 100%". An archive that is already loaded when the Page opens lands straight on "Archive loaded" with no loader.
- Step 1 has one "Next: Archive →" button (side panel on wide screens, bottom bar on phones), not two. Every other step already had one next button. While the later steps build (the first build steps), the side panel and bottom bar are not drawn yet, so no Next button shows; the stepper's "2 Archive" tab works from the first paint, and Next: Archive appears with the rest of the Page.
- Counts never turn to dashes once the archive is loaded. Photos, Videos, GIFs, Text only and Keep photos/art are now counted live over the whole archive (each row of the count index carries photo, video and GIF flags, so the index is a little bigger and may be monthly and approximate on very large archives). A rule the index can't count (a word list, a thread rule) keeps the last numbers with a small "Updating" note until Done picking recounts. Approve and the delete-list export still wait for that recount.
- Post-type and media-type switches ("Posts", "Replies", "Reposts", "Quote posts", "Photos", "Videos", "GIFs", "Text only", "Community posts") no longer wrap or push the switch out of the box: each label stays on one line with a fixed-size switch, the two groups sit side by side when there is room and stack in one column when the box is narrow, and the rules card no longer clips its content.
- Skills (shipped separately, pinned to this release): the chat no longer promises "about 10 minutes" or points at a setup overlay; it points to the Sign in to X window and the Page, and the Page card is the one link to the real Page.

## 1.2.9

- The first page now opens with a full-screen loading overlay: "Setting up your page", a progress bar, and "About N min left" (or "Almost there" if the wait has passed). The bar is counted from a start time written into the Page, so a reload does not reset it, and it stays at most 95% until the last build step finishes.
- Once the Page is built, steps 1 and 2 explain what X Post Cleaner does. A short status line and a "Waiting on you" line sit at the top of every step, plus "Post content never leaves this computer. Nothing is deleted without your Approve." Step 2 uses a compact board (status, progress, time left, last checked, next step) instead of a text wall. The archive progress bar only moves forward. Step 2, before the archive loads, notes that the number on an X profile is a lifetime total (it includes posts deleted over the years) and that the archive only holds posts that still exist, so the review count may be lower. Next: Archive lights up then, so the owner can read and wait on step 2. Pick stays locked until the archive has loaded; Review and Run keep their later gates. Step 1 and 2 copy no longer asks people to set rules while they wait.
- When the arrived archive starts loading, the bot sets `LOAD_STARTED_MS` and `LOAD_ETA_SEC` once, from the archive ZIP size (download and unzip). Reading posts is near-instant (about 1,908 posts parsed in 0.17 seconds), so the estimate is not based on post count. A roughly 330 MB ZIP is about 10 minutes (`load-eta --bytes`). The Page itself shows a progress bar and time left from those constants. There are no mid-load edits (those would remount the Page back to step 1). One edit when loading finishes carries the counts, marks the archive ready, and sets `OPEN_STEP` to Archive so the remount stays on step 2.
- New state lines: `BUILD_STARTED_MS`, `BUILD_ETA_MIN` (10 minutes), `BUILD_DONE` (turns true at the last build step), `LOAD_STARTED_MS`, `LOAD_ETA_SEC`, and `OPEN_STEP`, and `LAST_CHECKED_MS`. `page-steps` stamps the build start time when it prints the first page; `page-state` can set the new lines.
- Skills (shipped separately, pinned to this release): after install the chat is only the first-message line(s) and the Sign in to X window. After sign-in the bot requests the archive on its own (X can take hours or days). The Page card is posted as soon as the first page is written, so the owner can watch the setup overlay. First chat line: "Setting up your X Post Cleaner page. This will take about 10 minutes. Open the Page below to watch the progress."

## 1.2.8

- Cleanup release, no change to what the owner sees.
- Removed the unused `--start` option from `page-steps` and `page-state`, and the `START_STEP` line from the Page (the Page always opens on step 1 since 1.2.7). `page-verify` and `page-where` no longer reset that line.
- The Page's remount memory no longer tries browser storage (the sandboxed canvas frame has none); the in-window memory that keeps a tapped step and picks across in-frame redraws stays.
- Removed a committed Python cache file and added `.gitignore`.
- README trimmed to the current release; history moved here.
- Skills (shipped separately, pinned to this release): add-account passes the current list plus the new row (`--accounts` replaces the whole array); stale pointers fixed (Fast-lane guided setup lives in XPC fast lane setup; Live counts card matches the Page); leftover preview and reversal wording removed; repeated rules point to their one home.

## 1.2.7

- First page layout: before the side columns exist, the main content now fills the width (it was squeezed into the 200px left column, so words ran down vertically). Step labels no longer overlap on phones (only the current step's label shows below 520px).
- Step 1 holds until everything is in: the Page always opens on step 1 and never moves by itself. While the Page builds and the archive loads, step 1 says "Loading. Stay here; this button lights up when everything is in."; once both are done it says "Ready. Your Page and archive are loaded." and Next: Archive turns primary. The canvas frame has no storage (sandboxed), so a refresh lands on step 1; a tapped step and picks survive in-frame redraws only.
- Copy buttons work: one copy pattern for Add account, "set it up for me" and the code box (direct copy first, clipboard API with a timeout second). If copying is blocked, the text is selected with a one-line hint. Accounts card: one line, "To add another X account, type this in the chat:", then `add account` with Copy.
- Title readable on light backgrounds: a thin dark outline on "X Post Cleaner" in light theme only; dark theme keeps the glow.
- Review shows one profile-count note instead of two; the side box on steps 1 and 2 says "Your archive is loaded. Counts show from Pick on." once it is in.
- Skills (shipped separately, pinned to this release): one Page card per setup, every later update an in-place edit with no re-shared card or status chat; fewer background edits during sign-in and archive load; no `--start` wiring.

## 1.2.6

- Step 1, one sign-in element: a single line "Sign in to X in the window in the chat. You sign in yourself; the bot never sees your password.", which becomes "Signed in as @handle". Sign-in info badges are gone (warnings such as "X needs you to sign in again" still show). Step 1 also shows a short "Where your data goes" panel. The Archive step shows only "What to expect" (no tabs) and reads "Your archive is loaded." once it is in.
- The Page keeps your step and picks: the current step is saved per `PAGE_ID`, so background edits never bounce you back to step 1, and picks survive the archive data arriving. A new Page still opens on step 1 with nothing selected (the few-likes card no longer looks pre-checked).
- Live counts on every tap: `page-pool` writes `COUNT_INDEX` (the whole archive as time / type / likes rows), so the side box, quick cleanup cards and the When / What kind / Likes lines update as you pick. Text, media and thread rules show "Count updates after Done picking". Era years run from the archive's oldest year to the current year; like shortcuts stop at the highest like count on your own posts.
- One Next per step: the bottom "Next: Pick your rules" and "Next: Review" buttons are gone; the side box holds Next (the bottom bar on phones).
- Tidier Pick and Review: "What kind of post" puts Posts / Replies / Reposts in one column with Community on its own row; the duplicate data questions and the other-bots block are removed; the Fast lane options start collapsed and "Set it up for me" says to type "set it up for me" in the chat, with a Copy button; a line explains why the profile count is higher than the archive.
- Add account: one line, "Adding an account opens an X sign-in in the chat.", with a Copy button.
- Faster first turn (skills): the sign-in window is raised first, install is one Shell call (parallel downloads, every sha checked), and the first-turn gate is `selftest --no-typecheck` (the strict type-check runs at release time).

## 1.2.5

- Less sign-in text once signed in: step 1 shows only the setup progress card and one green line, "Signed in as @HANDLE". The "Signed in to X" heading and its description, the how-to-sign-in panel and the Page's own "Signed in. Getting everything ready…" badge are gone (Where your data goes stays on the Archive step's tab).
- Guided order, every move a tap (no auto-advance): step 1 has "Next: Archive →" (in the setup card while setup runs, in the side card after); step 2 has "Next: Pick your rules →" once Pick unlocks; Pick ends with "Your picks are saved. When your archive finishes loading, tap Review to see what goes." and, once Review is open (archive in and full page built), "Next: Review →". Picks stay put between steps (page state plus the per-PAGE_ID saved copy).
- Signed in, info statuses are hidden on step 1, and a leftover "Waiting for X sign-in" / "Signed in…" info status is hidden on every step. Warnings such as "X needs you to sign in again" still show. Not signed in: unchanged.

## 1.2.4

- Signed-in Sign in step: once `SIGNED_IN_HANDLE` is set, the step reads "Signed in to X" / "Your X account is connected. The bot never sees your password.", the three how-to-sign-in rows are hidden, and only the signed-in line, the setup progress and the Where your data goes panel remain.
- A leftover info status "Waiting for X sign-in" is replaced on the Page by "Signed in. Getting everything ready…" while setup is still running, and hidden once it's done. Warn/error statuses (for example "X needs you to sign in again") still show as set.
- While the archive is still downloading, unzipping or being read (`LOAD_PROGRESS` set, phase not ready), every step past Sign in shows "Still unpacking your archive. Your rules are saved, and counts and previews fill in automatically when it's done." with the known progress (download / unzip / posts read and the note). Rule edits stay on the Page (saved locally) and go to the bot with Done picking as before. Cards, groups, tabs and the right box show "Counting…" / "…" meanwhile, never 0. The notice goes away when the bot sets `--progress clear --phase ready`.
- The unpacking notice adds "Reading your archive usually takes 5 to 15 minutes, depending on its size." When the bot knows the ZIP size or post count, it puts a rough estimate for that archive in the progress `note` (shown in the notice), based on a real run: about 1,900 posts took about 10 minutes after the build.
- Nothing preselected on a new Page: saved picks in the browser are scoped to a per-Page `PAGE_ID` (12 hex, set by `page-steps --show 1 --part 1` and reused for later parts; same length as the placeholder, so parts split the same), so an older Page's picks (for example a selected few-likes card with Posts/Replies ≤ 5) never come back on a fresh Page. The placeholder id restores nothing. The Likes picker shows no focus ring until tapped or a cap is set.
- Not signed in: unchanged (sign-in prompt, rows and badge). Still opens on step 1, no auto-advance; Review and Run stay gated.

## 1.2.3

- Setup banner at the top of the main column while the Page is still being filled in: "Setting things up. This takes a few minutes the first time." plus a thin progress bar and the current step ("Building your Pick screen…", "Counting your posts…", "Adding Review and Run…", "Loading your posts…"). It goes away by itself when everything is in. It ships on the first page.
- Build flags `PICK_BUILT` and `ALL_BUILT` are `false` on the first page and turn `true` in the finish step of phase A (step P) and phase B (step F). No new bot calls.
- Early Pick: right after step P the bot runs `page-pool … --counts-only --apply` (whole-archive totals, cards and groups, no `POOL`), so Pick's templates, keep/delete rules and pick-to-keep work before Review and Run exist. Until the counts land, cards, groups, tabs and the right box show "Counting…" / "…" instead of 0. The full `page-pool` (with posts) still runs after step F.
- The Page always opens on step 1 (Sign in). Finished steps show their green done state and the owner taps forward; `START_STEP` no longer picks the landing step (it stays as a state line so older `page-state --start` calls still apply). Pick unlocks as soon as it is built (step P) with the archive loaded; Review and Run stay gated on the full Page plus the existing Approve flow.
- `stage_plan.js` keeps the count constants (ARCHIVE_*, LOADED_TOTALS/CARDS/GROUPS) in phase A so the counts-only load always finds them.

## 1.2.2

- Pick's Your posts tabs use typed `SegmentedOption<ListView>[]` options (the 1.2.1 mixed-shape ternary failed the real canvas type-check at step 11).
- `tools/typecheck_page.js` checks against the real canvas kit typings when the box has them (`XPC_KIT_TYPES`, `/exec-daemon/agent-sdk/grok/canvas`, or the canvases `node_modules`); otherwise strict stubs with the kit's generic option types. `XPC_KIT_TYPES=none` forces the stubs.
- `PAGE_STATUS` and its status box ship on the first page (top of the main column), so `page-status` works from step 1; no later step adds it.
- `page-status --apply`, `page-state --apply` and `page-pool --apply` validate before writing and write atomically (temp file + rename); a missing declaration returns `ok: false` and leaves the file unchanged.

## 1.2.1

- Done picking, Approve and Download show one clear box: "Copy this and paste it in the chat box below", the code, a Copy button, and a small animated thin-line down-arrow (stroke, currentColor) toward the chat box, so the owner never leaves the Page. The arrow stays hidden until the owner scrolls to the end of the step (sentinel + IntersectionObserver, scroll fallback); nothing auto-scrolls.

## 1.2.0

- Archive reading: whole ZIP parts are read through their central directory (only the post files, never the media, so 30 GB archives are fine); partial parts use a memory-mapped scan. The manifest count is the sum of `dataTypes.tweets.files[].count`, every listed tweets file must be present (`missing_files`), and `ready_for_review` needs at least one post. `parse --progress FILE` writes read progress.
- One shared count: Scanned, the archive line, cards, the right box, Your posts tabs, Totals and Summary all read the same numbers. `page-pool` now also writes `ARCHIVE_YEARS`, `LOADED_CARDS` (whole-archive totals per quick card) and `LOADED_GROUPS` (per rule box), and `ARCHIVE_POST_COUNT` includes community posts. Community reposts are counted once (Community row only).
- Picking happens only on the Page. Done picking, Approve and Download make a code (`XPC1.…`) the owner pastes in chat; `python3 scripts/xpc_core.py picks CODE --posts posts.jsonl --handle H` decodes it, recounts the whole archive and checks an Approve count.
- New Page data: `LOAD_PROGRESS`, `ARCHIVE_SIZE_LABEL`, `PRICES_CHECKED`, `ACCOUNTS`, `LOADED_BOOKMARKS` (page-state `--progress`, `--size-label`, `--accounts`, `--bookmarks`, `--profile-label`). The top status banner is gone; warnings show in the right box.
- Few-likes card starts at 5 likes or fewer for posts and replies. Past era stays inside the archive's own years. JSON export keeps numbers and booleans typed.
- `tools/make_manifest.py VERSION` rewrites manifest.json at release time.

## 1.1.2: building the Page (small first page, rest in the background)

A bot has to type every byte of a Page into WriteCanvas and EditCanvas, so a big page is slow to publish. 1.1.2 makes the first page small and fills in the rest afterwards, into the same canvas.

- page.canvas.tsx is the readable design source. page.min.tsx is the same page with comments, indentation and repeated style objects removed (152,355 bytes down to 106,870). It compiles to exactly the same JavaScript as the design source. This is what the canvas holds when the build is done.
- page/01-first.tsx (14,598 bytes) is the first page a bot types: the same styles, header, stepper, and status banner, the five state lines, a one-line Sign in note, and the Archive view, including the requested-archive line. Pick, Review and Run show as locked steps. The full Sign in steps and both Where your data goes panels are filled in by a later step. It is generated from page.min.tsx, not written by hand. `page-steps --show 1` prints it in two parts; join them with nothing between.
- page/02.json through the last numbered JSON file are EditCanvas edit lists. `page/plan.json` names each step. Phase A fills in the Pick screen; Pick unlocks when that phase finishes. Phase B fills in Review and Run; the canvas is page.min.tsx exactly when the last step finishes. Every step compiles on its own, because each missing part waits inside a comment.
- page/plan.json lists every step with the sha256 the canvas must have after it. page/regions.json records which parts of page.min.tsx each phase adds.

Commands:

- `python3 scripts/xpc_core.py page-steps` lists the steps. `page-steps --show 1 --part K` prints the first page in parts (join them with nothing between). `page-steps --show N` prints the edits for step N as JSON. If N is past the last step, it exits non-zero and prints `the plan has N steps`.
- `python3 scripts/xpc_core.py page-verify <saved ReadCanvas result> [--after N]` checks the canvas against the expected text after step N (no --after: the finished page).
- `python3 scripts/xpc_core.py page-where <saved ReadCanvas result>` tells which step the canvas is at, so an interrupted build can resume.
- `python3 scripts/xpc_core.py page-build` regenerates page/ from page.min.tsx and page/regions.json and checks that every step reassembles byte for byte.

Release-time only (bots never need these): `node tools/shrink_page.js page.canvas.tsx page.min.tsx` and `node tools/stage_plan.js page.min.tsx page/regions.json`. They need Node with the typescript and esbuild packages; set XPC_NODE_TOOLS to a folder that has them installed.

## 1.1.5: order (historical; `--start` was removed in 1.2.8)

Sign-in happens first, in parallel with the Page build.

1. The bot's first message.
2. The X sign-in window opens immediately, while the Page builds in the background.
3. On sign-in the bot requests the archive itself. There is no grab button and no grab tap card.
4. The Page card appears. Once the archive is requested (`START_PHASE` `grabbing` or `waiting`), the Archive step shows one plain line: "Your archive has been requested. X usually takes 1 to 3 days. The bot will pull it in automatically and let you know when it's ready. Meanwhile, set up your rules." There is no spinner. The owner can open Pick and set rules while X prepares the file. When the archive is ready, the Page shows the archive-ready view as designed.

The sign-in line on the Page reads the same either way: "Sign in in the X window in the chat. If you already signed in, you're set." There is no Sign in button. A Page button cannot drive the browser.

If sign-in finished before the Page existed, the first write can open on the archive step with the handle already filled. The shipped page still starts at sign-in with an empty handle, so nothing identifies anyone before sign-in.

- `python3 scripts/xpc_core.py page-steps --show 1 --part K --start archive --handle HANDLE --phase grabbing` prints that first page. Join the parts with nothing between them.
- `python3 scripts/xpc_core.py page-state --start archive --handle HANDLE --phase grabbing` prints the exact `START_STEP`, `SIGNED_IN_HANDLE`, and `START_PHASE` edits. `page-state --phase grabbing` or `--phase waiting` is the one-line edit for the requested-archive line. `page-state --phase ready` is the one-line edit for the archive-ready view.

The full archive is the default. If X is slow, the bot can offer recent posts with a tap card. "Wait for the full archive" stays a tap-card line only on the recent-only view.

`page-verify` and `page-where` put those lines back to the defaults before comparing, so either start still matches the build.

Bot actions are not buttons. A plain line names the tap card in the chat (approve, grab the archive, recent posts, retry, removal requests, and the rest). Buttons that only change the Page, such as rules, filters, Keep on the preview list, sort, and download, stay.

`python3 scripts/xpc_core.py selftest --no-typecheck` is the first-turn fast path: it checks the Python logic and that every file in manifest.json matches its bytes and sha256, and it does not run Node. The full `selftest` is the release gate. It also type-checks every build step. `page-typecheck` looks for typescript and `@types/react` in `XPC_NODE_TOOLS`, or in `/workspace/xpc-node-tools` when that variable is unset. If those packages are missing, the script installs `typescript@5.6.3`, `esbuild@0.28.2`, and `@types/react@18.3.18` there. If that install cannot run, the type-check is skipped and the full selftest still finishes.

## 1.1.6: archive data on the Page

The Page never holds every post. Python computes the totals. The Page shows those totals plus a sample of at most 50 posts (the Worst 50 first). Each EditCanvas payload from `page-pool` is at most 20,000 bytes. `page-steps` parts stay at most 9,500 bytes. `page.min.tsx` in this release is 99,809 bytes. The Pick, Review, and Run controls are still in that file. `page-state --rules` and `--rules` on verdict, page-pool, and export take a file path or JSON that starts with `{`, and a partial object is filled in from the default rules. `export --out` writes CSV or JSON.

- `python3 scripts/xpc_core.py verdict posts.jsonl [--rules rules.json | --qa everything|oldest|era|replies|reposts|best] [--handle HANDLE] [--pins id,id]` prints full-archive counts, the no-date count, and whether Delete everything needs the typed phrase.
- `python3 scripts/xpc_core.py page-pool posts.jsonl [--qa ...] [--handle HANDLE]` prints the EditCanvas edits for `ARCHIVE_CAPS`, `ARCHIVE_POST_COUNT`, `LOADED_TOTALS`, and `POOL`.
- `python3 scripts/xpc_core.py export posts.jsonl --out list.csv [--qa ...] [--handle HANDLE]` writes the doomed list. Free-text fields are SSN-masked. Ids are `="..."`.
- `python3 scripts/xpc_core.py export-check list.csv` prints the row count and the ids unwrapped from `="..."`.
- `python3 scripts/xpc_core.py rules --qa era [--posts posts.jsonl]` prints that card's rules JSON. `page-state --qa era` writes both `LOADED_QA` and `LOADED_RULES`.
- `python3 scripts/xpc_core.py page-state --run running` edits `START_RUN`. `--qa`, `--kept`, `--lane`, `--pace`, `--cooling on|off`, `--rules`, `--failed`, `--deleted`, `--verified`, `--left`, `--unchecked`, `--likes`, `--totals`, and `--proof` edit the loadable constants. Pass `--canvas FILE` so the next edit matches the current line, and `--apply` to write it. Clear all rules still uses `BASE`, not those constants.
- `export-check` prints the row count and the sha256 of the sorted ids. `--ids` adds the full list. `verdict`, `export`, and `page-pool` all take `--pins`, and a kept id is left out of the export and the sample.

Posts with no readable date are left out of deletes and counted. Replies-to-others does not delete replies in your own threads. A past era starts at the oldest year and the year after it. `page-verify` and `page-where` ignore `POOL`, the archive caps, and the loaded constants, so a canvas still matches after data is loaded.

Page 1 is the small file a bot types first: styles, header, stepper, the status banner, the five state lines, a one-line Sign in note, and the Archive view. The full Sign in steps and the Where your data goes panels are filled in by a later step.

## 1.1.3: Page status

The bot can show where things stand without sending a chat message. These top-level lines are the ones it edits:

- `PAGE_STATUS` is `null` when the banner is hidden. Otherwise it is `{tone, lead, text}` with tone `info`, `warn`, `error`, or `ok`. The banner sits under the stepper on every step, including the first page. Empty lead and text stay hidden.
- `START_STEP`, `START_PHASE`, `START_RUN`, and `SIGNED_IN_HANDLE` are the starting step, archive phase, run phase, and signed-in handle. Each is one line. An empty handle is not shown. The shipped handle line is exactly `const SIGNED_IN_HANDLE:string="";` (the `:string` keeps the canvas type-check from treating it as the literal `""`).
- `PHONE_FORTRESS_URL` and `EMAIL_FORTRESS_URL` are also annotated `:string`, so comparing them to `""` type-checks. Shipped lines: `const PHONE_FORTRESS_URL:string="https://x.ai/bot/a_4tVB4gwbwFBLkUhkTCW";` and `const EMAIL_FORTRESS_URL:string="https://x.ai/bot/MyKDbPYVwJeJpCNtVTFym";`.
- `page-verify` and `page-where` put those five lines back to their defaults before comparing, so a status edit does not fail the build check.
- `python3 scripts/xpc_core.py page-status --tone info --lead "..." --text "..."` prints one JSON object, `{"old_string","new_string"}`, for EditCanvas. `old_string` is the shipped `const PAGE_STATUS:...=null;` declaration. `new_string` is that same declaration with the initializer replaced. Quotes, backslashes, and newlines are escaped. SSN-shaped numbers are masked as `***-**-NNNN` and the full number is never printed. `--clear` hides the banner. `--apply <file>` writes the initializer into a saved canvas.

`PHONE_FORTRESS_URL` and `EMAIL_FORTRESS_URL` are the share links for Phone Fortress and Email Fortress. Each name is a real external link that opens in a new tab, on the archive step once the Where your data goes panel is restored and on the finished run step. An empty URL would have no link styling and no external-link arrow.

`python3 scripts/xpc_core.py page-typecheck` type-checks the first page, every later build step, and the finished page with `tsc --strict` and the React types. It must pass before a release is tagged.

## 1.1.2: Page controls

A tap on the Page never reaches the bot. Buttons keep their labels and look; a button whose action needs the bot has a short "Opens in the chat" note under it, and the bot offers the same choice in the chat as a tap option. The archive step also links to X's own Download your data page, which opens in the owner's own browser.
