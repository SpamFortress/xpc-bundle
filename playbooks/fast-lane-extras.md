# Fast-lane extras (opt-in, each behind its own Approve)

Loaded by the Fast-lane extras stub in XPC paced delete. Sha-pinned with the bundle; gates in the skill stubs win. Endpoints, scopes and limits are from docs.x.com (rate limits, users and lists references, pay-per-use pricing), checked 2026-12-05.

## Rules for every extra
- Each extra (unrepost, bookmarks removal, delete lists, remove list members, unlike) is separate: own preview, own doomed export, own Approve, own log (`<lane>_log.jsonl`). A post-cleanup Approve, an Approve for another extra, a Page tap or an Approve code never opens one.
- **One-item test first.** The first Fast-lane write of each extra is a one-item test behind its own Approve (`kind: "test"`, count 1). Only after it passes the proof check does the bot write `<home>/state/lane_tests.json` `{"<lane>": {"passed": true, "at": ...}}`; then a full run needs its own Approve (`kind: "run"`). `lane-plan` refuses a run without a passed test (`needs_test`).
- **Free lane stays the fallback** for each extra. A 403, missing scope or failed test → stop and offer the Free lane (new preview). Never switch lanes on your own.
- **Free pace by default.** X publishes per-15-minute limits for these writes, but daily caps are not verified (only likes state 1,000 per 24 hours). Unless the owner turns on the Fast pace below, extras use the Free pace daily budget (Steady 100 · Faster 200 · Fastest ~350, shared with deletes) and at most 90% of the 15-minute limit (the Free pace; 45 of 50); the Fast pace below uses 95%; without it, only the posts and replies lane runs at about 4,500 a day. 1.2.20 and 1.2.21 had no faster setting; raising the pace came back to the owner after the live tests, with numbers, and he approved the opt-in Fast pace for 1.2.22 (2026-12-05, 11:37 PM PT).
- **Scopes:** extras need more than the base Fast-lane scopes. Rerun `oauth start --lanes <list>` for a new consent; save the new tokens to the vault as usual. Key check: missing scope for a lane → that lane only is refused.
- **Stop at $X:** each extra has its own estimate and spending limit before its Approve; spend tracked in mills (a tenth of a cent); `lane-plan --limit-cents` stops before passing it.
- **Token-safe calls (1.2.21):** the token never goes on a command line. Header from a 0600 file (`curl -H @file`), token bodies from a 0600 file or stdin; templates in `<home>/playbooks/fast-lane-setup.md`, exact argv from `oauth curl-argv`.
- **Own lists need `owner_id`** on every `lists` / `list_members` item (from `owned_lists`), or `lane-plan` skips it ("owner_id missing").
- Dry run before every batch: `python3 <home>/scripts/xpc_core.py lane-plan --lane <lane> --mode fast ...` (prints request shapes; performs nothing). `lane-info` prints this table.

## Endpoints, prices, limits
| Extra | Write (owner's own OAuth 2.0 user token) | Scopes | Price per write | Limit (per user) |
|---|---|---|---|---|
| Unrepost | `DELETE /2/users/{id}/retweets/{source_tweet_id}` | tweet.write | Content: Manage $0.005 (live 2026-12-05: billed as Content Manage) | 50 per 15 min; daily not verified |
| Bookmarks | `DELETE /2/users/{id}/bookmarks/{tweet_id}` | bookmark.read, bookmark.write | Bookmark $0.005 | 50 per 15 min; daily not verified |
| Lists (delete a whole list; lane `lists`) | `DELETE /2/lists/{list_id}` | list.read, list.write | List: Manage $0.005 | 300 per 15 min; daily not verified |
| List members (remove a member; lane `list_members`) | `DELETE /2/lists/{list_id}/members/{user_id}` | list.read, list.write | List: Manage $0.005 | 300 per 15 min; daily not verified |
| Unlike | `DELETE /2/users/{id}/likes/{tweet_id}` | like.write | Interaction: Delete $0.010 (live 2026-12-05: billed as Interaction Delete) | 50 per 15 min, 1,000 per 24 h |
| Unfollow | `DELETE /2/users/{source_user_id}/following/{target_user_id}` | follows.write | Interaction: Delete $0.010 (live 2026-12-05: billed as Interaction Delete) | 50 per 15 min; daily not verified |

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
Run any extra without its own Approve · skip the one-item test · reuse another lane's Approve · raise the pace past the Free budget without the owner's own Fast pace Approve (Pay Per Use, cost shown first) · go past 95% of X's limits · retry before X's reset · pass the spending limit · touch lists the owner doesn't own, or followed lists · run in Read-only mode

## Live one-item tests (2026-12-05, 22:33 PT)
All six passed on @example_user, each with the owner's own go, one item, one call, no retries: unfollow `{"following":false}`, unlike `{"liked":false}` (so API unliking works on this account), unrepost `{"retweeted":false}` (original post id alone, no lookup), bookmarks `{"bookmarked":false}`, list_members `{"is_member":false}`, lists `{"deleted":true}`. All HTTP 200; X charged $0.04 of free credits in total. Buckets seen: 50 per 15 min for the user-action writes, 300 per 15 min for the list writes. Verify note: a GET of the deleted list returns HTTP 200 with a "Not Found Error" body (`lane-verify` handles it). A passed test opens a full run only behind that lane's own Approve; it does not change the pace. At the time, faster than the Free pace was not approved (the owner's call); the owner approved the opt-in Fast pace below for 1.2.22. Rate-limit headers on every write: limit / remaining 50 / 49 for the four user-action writes and 300 / 299 for the two list writes, each resetting 15 minutes later (22:48 PT). The Developer Console listed Interaction Delete 2 (unfollow, unlike), Content Manage 1 (unrepost), Bookmark 1 and List Manage 2: $30.00 to $29.96 of free credits.

## Fast pace for extras (opt-in, Pay Per Use, 1.2.22)
Off by default: `LANE_FAST_PACE` stays False and every extra runs at the Free pace until the owner turns the Fast pace on for that one extra. All of these must hold, per extra: the owner's app is on Pay Per Use (Key check or the owner says so); that extra's one-item test passed (`lane_tests.json`); the owner saw the per-item cost and the estimate for the exact frozen list; then the owner's own Approve for the Fast pace, in chat, separate from the run Approve.
1. **Cost first:** `python3 <home>/scripts/xpc_core.py lane-pace-offer --lane <lane> --items <frozen list> [--reads N] --out <home>/state/pace_offer_<lane>.json`. Post its `text` on a tap card: **Turn on Fast pace for <extra>** · Keep Free pace. Per write (docs.x.com pricing, matched by the live console): unfollow and unlike $0.010 (Interaction: Delete), unrepost $0.005 (Content: Manage), bookmarks $0.005 (Bookmark), lists and list members $0.005 (List: Manage); lookup reads extra where the list needs one ($0.001 per owned read; list members estimated at $0.010).
2. **Record the Approve:** on the owner's yes, write `<home>/state/approved_<lane>_fastpace.json` = `{"lane":"<lane>","kind":"fast_pace","plan":"pay_per_use","source":"owner_chat","approved_at":"<iso>","cost_shown":<the offer's cost_shown>}`. A changed list (count or ids) or a changed price makes the shown cost stale: show a new offer.
3. **Dry run:** `lane-plan ... --fast-pace <home>/state/approved_<lane>_fastpace.json` prints `"pace": "fast"`, or `fast_pace_refused` with the reason (`cost_not_shown`, `cost_stale`, `cost_after_enable`, `not_pay_per_use`, `needs_test`, `not_owner_chat`) and plans at the Free pace.
4. **Caps (95% of X's documented limits, never above; the owner, 2026-12-06):** unfollow, unlike, unrepost and bookmarks 47 per 15 min (X: 50 per 15 min); lists and list members 285 per 15 min (X: 300 per 15 min); unlike at most 950 a day (X: 1,000 per 24 h). Where X publishes no daily cap there is no daily ceiling: the 15-minute pace is the limit (47 per 15 min is about 4,500 a day; lists about 27,000). Gaps 20–23 s (4–7 s for the list lanes). One extra at a time; `--actions-today` counts that extra's API writes today. Stop at $X still applies.
5. **Headers after every write:** save them with `curl -D "$D"` and run `python3 <home>/scripts/xpc_core.py lane-backoff --headers-file "$D"`. `wait`: pause exactly `wait_s` (from `retry-after`, else `x-rate-limit-reset`, else 15 min, plus 5 s), then retry that item once (`--consecutive-429 1` on the next 429). `remaining` 0: wait for the reset before the next write. A second 429 in a row, a wait over an hour or the 24-hour user limit: stop and tell the owner when it can resume. Never retry before X's reset.
6. **Turn off:** the owner says so, a 403, or the app leaves Pay Per Use: delete `approved_<lane>_fastpace.json`; the extra goes back to the Free pace.

## Errors other than 429 (1.2.23)
`lane-backoff` now decides these too (pass `--retried` once the item was retried): **401** = refresh the token (`oauth token-body-file`, as in the setup playbook) and retry that item once, a second 401 stops; **403** = stop, back to the Free pace; **5xx** = wait 45 s and retry that item once, then stop; any other non-2xx = stop. A `Retry-After` given as an HTTP date is read as a date.
