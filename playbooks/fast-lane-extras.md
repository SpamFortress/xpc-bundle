# Fast-lane extras (opt-in, each behind its own Approve)

Loaded by the Fast-lane extras stub in XPC paced delete. Sha-pinned with the bundle; gates in the skill stubs win. Endpoints, scopes and limits are from docs.x.com (rate limits, users and lists references, pay-per-use pricing), checked 2026-12-05.

## Rules for every extra
- Each extra (unrepost, bookmarks removal, lists, unlike) is separate: own preview, own doomed export, own Approve, own log (`<lane>_log.jsonl`). A post-cleanup Approve, an Approve for another extra, a Page tap or an Approve code never opens one.
- **One-item test first.** The first Fast-lane write of each extra is a one-item test behind its own Approve (`kind: "test"`, count 1). Only after it passes the proof check does the bot write `<home>/state/lane_tests.json` `{"<lane>": {"passed": true, "at": ...}}`; then a full run needs its own Approve (`kind: "run"`). `lane-plan` refuses a run without a passed test (`needs_test`).
- **Free lane stays the fallback** for each extra. A 403, missing scope or failed test → stop and offer the Free lane (new preview). Never switch lanes on your own.
- **Free pace by default.** X publishes per-15-minute limits for these writes, but daily caps are not verified (only likes state 1,000 per 24 hours). So extras use the Free pace daily budget (Steady 100 · Faster 200 · Fastest ~350, shared) and at most 85% of the 15-minute limit. Only the posts and replies lane runs at about 4,000 a day. Faster extras need a passing test and John's say-so.
- **Scopes:** extras need more than the base Fast-lane scopes. Rerun `oauth start --lanes <list>` for a new consent; save the new tokens to the vault as usual. Key check: missing scope for a lane → that lane only is refused.
- **Stop at $X:** each extra has its own estimate and spending limit before its Approve; spend tracked in mills (a tenth of a cent); `lane-plan --limit-cents` stops before passing it.
- Dry run before every batch: `python3 <home>/scripts/xpc_core.py lane-plan --lane <lane> --mode fast ...` (prints request shapes; performs nothing). `lane-info` prints this table.

## Endpoints, prices, limits
| Extra | Write (owner's own OAuth 2.0 user token) | Scopes | Price per write | Limit (per user) |
|---|---|---|---|---|
| Unrepost | `DELETE /2/users/{id}/retweets/{source_tweet_id}` | tweet.write | Interaction: Delete $0.010 (mapping not verified; estimate $0.010) | 50 per 15 min; daily not verified |
| Bookmarks | `DELETE /2/users/{id}/bookmarks/{tweet_id}` | bookmark.read, bookmark.write | Bookmark $0.005 | 50 per 15 min; daily not verified |
| Lists | `DELETE /2/lists/{list_id}` or `DELETE /2/lists/{list_id}/members/{user_id}` | list.read, list.write | List: Manage $0.005 | 300 per 15 min; daily not verified |
| Unlike | `DELETE /2/users/{id}/likes/{tweet_id}` | like.write | Interaction: Delete $0.010 (mapping not verified) | 50 per 15 min, 1,000 per 24 h |
| Unfollow | `DELETE /2/users/{source_user_id}/following/{target_user_id}` | follows.write | Interaction: Delete $0.010 (mapping not verified) | 50 per 15 min; daily not verified |

Reads: `GET /2/users/{id}/bookmarks` (max 100 per page, 180 per 15 min), `GET /2/users/{id}/owned_lists` (max 100, 15 per 15 min), `GET /2/users/{id}/following` (max 1000, 300 per 15 min) are Owned Reads at $0.001 per resource. `GET /2/lists/{list_id}/members` price for the owner's own lists is not stated (estimate $0.010 per member). On 429 honor `x-rate-limit-reset` / `Retry-After`. Prices can change; the Developer Console is the source of truth.

## Unrepost
Needs the **original** post id; archive reposts often lack it. Get it from the Free-lane status page (the repost sweep already logs it) or `GET /2/users/{id}/tweets` with `referenced_tweets` (owned read, recent posts only). No original id → that item stays in the Free lane (`fallback_free`), never guessed. `DELETE /2/tweets/:repost_id` stays an untested route.

## Bookmarks removal
Source: `GET /2/users/{id}/bookmarks` (Fast) or the Bookmarks lane live read (Free). Removing a bookmark tells nobody.

## Lists
Only lists the owner **owns** (`owned_lists`). Preview shows name, member count, description and private/public. Two actions, never mixed in one Approve: **delete the whole list**, or **remove members** (named per list). Followed lists and lists the owner is a member of are not touched. Free fallback: `x.com/<handle>/lists` → list → Edit list → Delete list, or Members → Remove. Deleting a list can't be undone.

## Unlike
Source is `like.js`. X's April 20, 2026 change makes API unliking unconfirmed: the one-item test decides; if it fails, likes stay in the Free Likes lane.

## Check first, click once
Write `in_flight` before every call. "Not found", "not bookmarked", "not reposted", "not liked", "not following" or list gone = `already_clear` / `already_gone`, a success. Proof pass now, +2 days, +7 days on a sample or all.

## Never
Run any extra without its own Approve · skip the one-item test · reuse another lane's Approve · raise the pace past the Free budget without John's say-so · pass the spending limit · touch lists the owner doesn't own · run in Read-only mode
