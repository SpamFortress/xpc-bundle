# Account analytics (1.2.48)

Read-only. Off until the owner asks ("Read my X analytics") or turns on a schedule. Nothing here posts, likes, follows or changes a setting on X.

## Sources, in order
1. X analytics in the bot's signed-in browser: x.com/i/account_analytics (Overview, Content, Audience, Video tabs). Read only: open, pick a date range, tap Download CSV, read numbers. Never tap anything that changes a setting, subscribes, or starts a trial.
2. An export the owner downloads and sends in chat (Overview CSV, or Content CSV up to 3 months each).
3. The archive (likes only, no views) and the 1.2.47 Outside view.
4. Optional backup: the owner's own paid X API key (the Fast lane key). Off by default; show an-api-estimate first, needs the owner's yes, a passing key-check and a stop-at-$ limit.

## Read procedure (dashboard)
1. Open x.com/i/account_analytics. If X shows a lock, verification, captcha or warning: stop, tell the owner, no retry that day.
2. Overview: range 1Y (or the longest offered), Download CSV -> overview_csv text.
3. Content: Download CSV in 3-month ranges back to 1 year -> content_csv (one call to an-dashboard per file is fine; overlapping files merge safely).
4. Audience: active times as [weekday 0=Mon, hour, value] cells, followers, verified followers, and the follower vs non-follower impressions split (nonfollower_pct) if shown. Creator numbers only if X shows them (verified_imp_90d, organic_imp_90d).
5. Video (only if the account posts video): views, watch_hours, completion_pct, retention_pct, avg_watch_s.
6. Optional early numbers: for posts under 2 hours old, {post_id: {age_min, imp}} from the post's analytics page.
7. Write the result json and run an-dashboard --store <home>/state/analytics --result r.json.
Pace: one page at a time, a few seconds between pages, no loops.

## Commands
- an-import --store S --csv FILE... (exports from chat; tolerant headers; blank cells stay not available, never 0)
- an-dashboard --store S --result r.json
- an-settings --store S [--reading ask|schedule --schedule "weekly Mon 9:00 AM PT" --owner-yes] [--api on|off --api-limit 2 --fast-key-ok --owner-yes] [--custom A1,A2,B1,B2|clear]
  A schedule is recorded only after the owner says yes; then make the routine yourself. Turning it off: --reading ask, then remove the routine.
- an-api-estimate --posts-30d N
- an-test --store S --change "link in a reply" [--start YYYY-MM-DD] [--posts ID...] (2-week test; called only when the lead holds in both weekly checks)
- page-analytics --store S --posts archive/posts.jsonl --outside state/outside_view.jsonl --run-log run_log.jsonl --handle H --canvas <ReadCanvas file> [--card-out card.json] [--csv-pill 28d]
  Prints a list of EditCanvas edits (LOADED_ANALYTICS, then LOADED_AN_MORE1..3), each under 20,000 bytes. Apply them in order. It also appends the period figures to state/analytics/history.jsonl (append-only; report from it, never carry an old figure forward as new).

## What the Page shows
Analytics tab (beside Health), sub-tabs: Summary (plain summary, 3-5 KPI cards with deltas, sparklines and grades, period pills, one try next), Reach (weekly chart with X update and cleanup markers, volume vs rate, all numbers with inputs on tap, follows vs unfollows), Posts (top posts with percentile badges and labeled guesses, formats with Fading tags, posts that compete with each other, first 2 hours), Audience (best-times heatmap, followers vs non-followers, follow funnel), Video, Experiments (2-week tests, cleanup impact), Settings (sources, schedule, API backup, creator programs). Health keeps restrictions, Outside view and Possible limits; each links to the other once.
Pills: Last 28 days vs the 28 before (default), completed calendar months only, before -> after X updates and cleanups inside the data, custom.

## Grades
Clear, Likely, Early sign, No clear change, Not ready. Not ready only when a side has fewer than 3 posts after pooling; it always says what's missing, when it's ready and the fix. Posts under 7 days old wait unless that leaves fewer than 3 (then 2+ days, labeled early).

## Chat summary order
Coverage first (days and sources, what's missing). Headline (period, total, biggest mover), KPI lines vs the prior period, top movers, 3-5 commentary lines, gaps. Each change is split into volume (posts) vs rate (views per post) and tied to a visible cause (a post, a posting gap). If the data can't explain it, say so and name the one fact needed. Never use "the algorithm" or seasonality as filler; X updates "line up with", never "caused". Counts are whole numbers, rates have 1 decimal. Guesses say "A guess" and come with what would disprove them and one next test.

## Verified X code facts (xai-org/x-algorithm, checked Dec 14, 2026)
- Small-account boost: home-mixer/params/param.rs L768-806, home-mixer/scorers/author_cold_start.rs L240-245, L268-277, L351-362, L95-130 (viewer language): original posts from accounts with 50,000 followers or fewer, under 2 hours old, under 200 Home views, can be lifted to about the 16th For You slot (one per feed load). Widened Sep 29, 2026 (commit 77d431a).
- Ranking: param.rs L468-626. Shares (most of all copied links), replies (more with mutual follows), quotes, follows and video count far more than likes; mute, block, report and Not interested push down hard. Weights multiply predicted chances, not counts. Never show raw numbers to the owner.
- Repeat posts and media: vm-ranker/scoring/content_dedup.rs (on since Dec 9, 2026, commit 26cc435): the highest-scoring copy of the same post, quote, media or file hash is kept in a feed.
- Labels: under-the-hood/strato/lib/underTheHoodLabels.strato L141-206: some account labels hide posts from recommendations to non-followers. Under the Hood (x.com/i/jf/under_the_hood) is a pilot. Say "possible limits", never a verdict or "shadowban".
- Links: judge from the owner's own link posts vs their usual, not a general rule.

## Chat phrases the Page shows (each must work)
- "Read my X analytics": run the read-only dashboard read (an-dashboard), then page-analytics.
- "Turn on analytics schedule": ask for day and time, get the owner's yes, then an-settings --reading schedule --schedule "<day time>" --owner-yes; create the routine only after that yes.
- "Paid analytics cost" or "Analytics API cost": an-api-estimate with the owner's posts in the last 30 days; show the text, change nothing.
- "Turn off paid analytics": turn off the paid analytics backup, the same as "Turn off analytics API".
- "Start a 2-week test: <the change>": record the test in state/analytics/experiments.json (one variable, success metric, minimum sample, stop rule); it is called only when the lead holds across 2 consecutive checks.
- "Run health check" and "Set up outside view": see playbooks/account-health.md and playbooks/outside-view.md.

- an-me --store S --me me.json (1 API call via `getUsersMe` with `active_follower_count` and `verified_followers_count`; populates Active and Verified followers without scraping X Analytics)

## Viral post formats & Experiments tagging (1.2.57)
Read `playbooks/viral-formats.md` when the owner uses the 10 viral format templates in "Help me write this", tags posts by format on the Experiments tab, or triggers the draft originality heads-up.
