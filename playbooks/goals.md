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
