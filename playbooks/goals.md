# Goals, Suggest rules and the goal handoff (1.2.49)

Read-only. Goals and suggestions only pre-fill Pick. Every cleanup still ends at the Review preview and one Approve.

## Setting a goal
- Chat: "Set my goal: toward AI, startups; away from crypto; older than 2 years; 2 or fewer likes; replies" (this is also the Page's Copy goal text).
  Run `xpc_core.py an-goal --store state/analytics --phrase "<their words>"`. Up to 3 goals. Remove one with --remove g2, or clear all with --clear.
- Then `page-goal --store state/analytics [--card card.json] [--posts archive/posts.jsonl] --canvas <saved canvas>` and apply the one EditCanvas edit (LOADED_GOAL, under 20,000 B).
- The Page then pre-fills Pick with the first goal's delete item plus every goal keep item, and Review shows "Your goal" (in these picks / not in these picks).

## Items
- keep = keep words. These add up.
- delete = one cleanup scope. Rules all apply together (AND), so two deletes are two runs: do one, then the next.
- info = advice only, with no picks.
- Causes: goal (the owner's own goal), limits (Possible limits card), self (posts competing with each other since X's Dec 9 repeat change).
- Never suggest deleting old or low-like posts to lift reach. That only appears when it's the owner's own goal, with the disclaimer.

## Codes
- "Use my goal in Pick and Review: ... XPC1.<code>" is a normal picks code with field g (goal item ids).
  decode_picks returns `goal`. Treat it like Done picking: recount, write the picks back, then Review.
  It never approves anything, and lane, pace and stop-at-$ are copied from the Page as they are.
- Name the goal items in the preview ("From your goal: ...").

## Projected outcome (estimates)
- The Page shows a Projected outcome panel on Health, Analytics, Pick and Review. It recomputes on every rule, Keep or goal change: delete, keep and protected counts, which suggestions (Possible limits, Competing with itself, Your goal) the picks cover, and the finish date, plus "Since your last change: ..." (compared with just before the latest edit; an edit that changes no count says "No change since your last edit."). Counts for text, word and thread rules show "—" until Done picking, and the finish line says "Finish date after Done picking".
- Bot side, same numbers from scratch: `project --posts state/posts.jsonl --code "<XPC1 code>" [--goal goal.json] --prev state/analytics/proj.json --save state/analytics/proj.json`.
- Say "estimate". It shows account-state changes only. Never promise reach or impressions.

## Undo and accounts
- Undo on the Pick banner puts back the cleanup scope from before the goal and keeps every keep word and Keep added since (goal_undo).
- One analytics store per X account. Pass `--signed-in <handle>` to an-goal, an-suggest, page-goal, feed-read, page-feed, feed-plan, feed-undo-log and project. The first use claims the store (owner.json); another handle is refused with one line, and nothing runs.
- An Approve code must name the account it was made for (field h). A code for another account, or with no account, is refused.
