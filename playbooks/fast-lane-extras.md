# Fast-lane extras (opt-in, each behind its own Approve)

Loaded by the Fast-lane extras stub in XPC paced delete. Sha-pinned with the bundle; gates in the skill stubs win. Endpoints, scopes and limits are from docs.x.com (rate limits, users and lists references, pay-per-use pricing), checked 2026-12-05.

## Rules for every extra
- Each extra (unrepost, bookmarks removal, delete lists, remove list members, unlike) is separate: own preview, own doomed export, own Approve, own log (`<lane>_log.jsonl`). A post-cleanup Approve, an Approve for another extra, a Page tap or an Approve code never opens one.
- **One-item test first.** The first Fast-lane write of each extra is a one-item test behind its own Approve (`kind: "test"`, count 1). Only after it passes the proof check does the bot write `<home>/state/lane_tests.json` `{"<lane>": {"passed": true, "at": ...}}`; then a full run needs its own Approve (`kind: "run"`). `lane-plan` refuses a run without a passed test (`needs_test`).
- **Free lane stays the fallback** for each extra. A 403, missing scope or failed test → stop and offer the Free lane (new preview). Never switch lanes on your own.
- **Free pace only; no faster setting.** X publishes per-15-minute limits for these writes, but daily caps are not verified (only likes state 1,000 per 24 hours). So in 1.2.20 (and still in 1.2.21) extras use the Free pace daily budget (Steady 100 · Faster 200 · Fastest ~350, shared with deletes; `lane-plan` has no faster option) and at most 85% of the 15-minute limit. Only the posts and replies lane runs at about 4,000 a day. Raising the extras' pace comes back to John after the live tests, with numbers: writes per 15 min and per day actually accepted, 429s and `x-rate-limit-*` headers seen, and spend.
- **Scopes:** extras need more than the base Fast-lane scopes. Rerun `oauth start --lanes <list>` for a new consent; save the new tokens to the vault as usual. Key check: missing scope for a lane → that lane only is refused.
- **Stop at $X:** each extra has its own estimate and spending limit before its Approve; spend tracked in mills (a tenth of a cent); `lane-plan --limit-cents` stops before passing it.
- **Token-safe calls (1.2.21):** the token never goes on a command line. Header from a 0600 file (`curl -H @file`), token bodies from a 0600 file or stdin; templates in `<home>/playbooks/fast-lane-setup.md`, exact argv from `oauth curl-argv`.
- **Own lists need `owner_id`** on every `lists` / `list_members` item (from `owned_lists`), or `lane-plan` skips it ("owner_id missing").
- Dry run before every batch: `python3 <home>/scripts/xpc_core.py lane-plan --lane <lane> --mode fast ...` (prints request shapes; performs nothing). `lane-info` prints this table.

## Endpoints, prices, limits
| Extra | Write (owner's own OAuth 2.0 user token) | Scopes | Price per write | Limit (per user) |
|---|---|---|---|---|
| Unrepost | `DELETE /2/users/{id}/retweets/{source_tweet_id}` | tweet.write | Interaction: Delete $0.010 (mapping not verified; estimate $0.010) | 50 per 15 min; daily not verified |
| Bookmarks | `DELETE /2/users/{id}/bookmarks/{tweet_id}` | bookmark.read, bookmark.write | Bookmark $0.005 | 50 per 15 min; daily not verified |
| Lists (delete a whole list; lane `lists`) | `DELETE /2/lists/{list_id}` | list.read, list.write | List: Manage $0.005 | 300 per 15 min; daily not verified |
| List members (remove a member; lane `list_members`) | `DELETE /2/lists/{list_id}/members/{user_id}` | list.read, list.write | List: Manage $0.005 | 300 per 15 min; daily not verified |
| Unlike | `DELETE /2/users/{id}/likes/{tweet_id}` | like.write | Interaction: Delete $0.010 (mapping not verified) | 50 per 15 min, 1,000 per 24 h |
| Unfollow | `DELETE /2/users/{source_user_id}/following/{target_user_id}` | follows.write | Interaction: Delete $0.010 (mapping not verified) | 50 per 15 min; daily not verified |

Reads: `GET /2/users/{id}/bookmarks` (max 100 per page, 180 per 15 min), `GET /2/users/{id}/owned_lists` (max 100, 15 per 15 min), `GET /2/users/{id}/following` (max 1000, 300 per 15 min) are Owned Reads at $0.001 per resource. `GET /2/lists/{list_id}/members` price for the owner's own lists is not stated (estimate $0.010 per member). On 429 honor `x-rate-limit-reset` / `Retry-After`. Prices can change; the Developer Console is the source of truth.

## Unrepost
Needs the **original** post id; archive reposts often lack it. The bot looks it up itself, read-only, before the preview: `GET /2/users/{id}/tweets` with `expansions=referenced_tweets.id` (owned read $0.001 per post, recent posts only, depth not verified) or the Free-lane repost page. Save rows `id` + `original_id` (or `referenced_tweets`) and run `python3 <home>/scripts/xpc_core.py unrepost-resolve --items F --lookup rows.jsonl --out resolved.json --log <home>/state/unrepost_log.jsonl`. Anything not found is **skipped and logged** (`skipped_no_original`), never guessed, and is not retried. Show the skipped count in the preview; the owner may choose a separate Free-lane unrepost for them (new preview, new Approve). `DELETE /2/tweets/:repost_id` stays an untested route.

## Bookmarks removal
Source: `GET /2/users/{id}/bookmarks` (Fast) or the Bookmarks lane live read (Free). Removing a bookmark tells nobody.

## Lists (own lists only)
Two separate lanes, each with its own preview, doomed export, Approve, one-item test and log: **`lists`** deletes whole lists, **`list_members`** removes members from them. One Approve never covers both. Only lists the owner **owns**: items come from `GET /2/users/{id}/owned_lists` (`list.fields=owner_id,member_count`) and `lane-plan` skips any list whose `owner_id` is not the signed-in owner. **Out of scope:** unfollowing lists the owner follows (`followed_lists`), lists the owner is only a member of, and pinned lists; the bot never calls those endpoints. Preview shows name, member count, description and private/public; for members, the named accounts per list. Free fallback: `x.com/<handle>/lists` → list → Edit list → Delete list, or Members → Remove. Deleting a list can't be undone.

## Unlike
Source is `like.js`. Live-tested 2026-12-05 on a self-serve Pay Per Use app: works (HTTP 200). X can change this; a 403 means it's blocked again and the lane falls back to Free. Likes stay in the Free Likes lane when it falls back.

## Check first, click once
Write `in_flight` before every call. "Not found", "not bookmarked", "not reposted", "not liked", "not following" or list gone = `already_clear` / `already_gone`, a success. Proof pass now, +2 days, +7 days on a sample or all.

## Never
Run any extra without its own Approve · skip the one-item test · reuse another lane's Approve · raise the pace past the Free budget without John's say-so · pass the spending limit · touch lists the owner doesn't own, or followed lists · run in Read-only mode

## Live one-item tests (2026-12-05, 22:33 PT)
All six passed on @John_wintersIV, each with John's own go, one item, one call, no retries: unfollow `{"following":false}`, unlike `{"liked":false}` (so API unliking works on this account), unrepost `{"retweeted":false}` (original post id alone, no lookup), bookmarks `{"bookmarked":false}`, list_members `{"is_member":false}`, lists `{"deleted":true}`. All HTTP 200; X charged $0.04 of free credits in total. Buckets seen: 50 per 15 min for the user-action writes, 300 per 15 min for the list writes. Verify note: a GET of the deleted list returns HTTP 200 with a "Not Found Error" body (`lane-verify` handles it). A passed test opens a full run only behind that lane's own Approve; it does not change the pace. **Faster than the Free pace is not approved** (John's call; still Free pace only).
