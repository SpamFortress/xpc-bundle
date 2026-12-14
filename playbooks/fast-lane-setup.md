# Fast-lane first-time setup and token-safe calls

Loaded by XPC fast lane setup. Sha-pinned with the bundle; the skill's gates (owner's yes before Save, no keys in chat, never print tokens) always win. Written from the first live setup on 2026-12-05 (a new app created after 1 Dec 2026, no user authentication yet) and its 17 friction points.

## Before you start: new app = first-time setup
- An app created on or after 1 Dec 2026 starts with **no OAuth 2.0 user authentication**: Keys and tokens shows only an App-only Bearer token and a masked Consumer Key. The user-authentication form is **not on the Keys and tokens tab** (no "User authentication settings" section there, and no **Set up** button): open the app, then the **Settings** button at the top right of the app page (the page is titled **Authentication settings**). That is a **first-time setup**, not a re-consent. Say so up front.
- There is **no Client ID until Save**. Never ask for, or try to copy, a Client ID before the settings are saved (it is about 34 characters and appears only after Save).

## The Authentication settings form (field by field)
Reach it from the app page: **Settings** button, top right. Keys and tokens is not where it lives.
1. **App permissions** is marked "(required)" but the note under it says OAuth 1.0a permissions do not apply to new apps. Pick **Read and write** anyway (harmless). The real permissions are the OAuth 2.0 scopes asked for when the owner authorizes the app.
2. **Request email from users**: leave it **off** (turning it on demands privacy and terms URLs).
3. **Type of app**: pick **Native app** ("Native app / Public client", the default). Not "Web app, automated app or bot / Confidential client", even though the word "bot" sounds right.
4. **Callback URI**: `http://127.0.0.1:18787/callback`, exactly. The placeholder ("https:// or scheme://") suggests http://127.0.0.1 is invalid; it is valid and X accepts it with no error.
5. **Website URL** is required: `https://x.com` unless the owner wants another. Organization name, Organization URL, Terms and Privacy are optional; leave them empty.
6. **Save changes** stays greyed out until the required fields are filled. That is normal, not an error.
7. **Hard stop before Save:** show the owner the filled form (screenshot) and the exact values; click Save only after their explicit yes. Nothing else on the page changes.

## After Save
8. A dialog "Did you save your OAuth 2.0 Client Secret?" shows the Client ID **and a Client Secret in plain text, even for a Native app**. The PKCE public flow never uses the secret. Do **not** read, copy, store or repeat it; close the dialog with **Close** (never Regenerate). The bot's page reader may still have seen the text, so tell the owner they can **Rotate** the secret in the console if they care; nothing in XPC depends on it.
9. Keys and tokens now shows an **Access Token** row with a **Generate** button ("for your own account", including DM access). **Never click "Access Token – Generate"** and never suggest it: it skips the scope choice and grants more than XPC needs. XPC gets its token only from the owner's Authorize click (PKCE).
10. Then copy the Client ID (not secret) from Keys and tokens, run `oauth start` (with `--lanes …` only for extras the owner turned on), and stop at X's consent screen: the owner clicks **Authorize app** themselves.

## Console noise that is harmless
11. Dashboard: a hidden **422** on `…/credits/auto_recharge` ("Unable to get auto-recharge"). The auto-recharge state is unknown; ignore it, never tell the owner something failed.
12. Keys and tokens: a hidden **404** on `…/oauth2SecretHint` and a console counter "1 errors". Harmless; setup works.

## Credits: quote, don't promise
13. The first live setup showed Total Balance **$30.00** ($0.00 paid + $30.00 Free Credits, Pay Per Use, no card needed). The docs at the same time said $20 after a first purchase. These differ, so never promise an amount: quote what the owner's own Dashboard shows today ("your console shows $X in free credits"), and if asked about the terms, quote the free-credits doc in one line.

## Lanes: what the live tests taught (2026-12-05)
14. **lists / list_members items need `owner_id`** (from `GET /2/users/{id}/owned_lists`, `list.fields=owner_id`), or `lane-plan` skips them ("owner_id missing"). Freeze them as `{"list_id":…,"owner_id":…}` and `{"list_id":…,"user_id":…,"owner_id":…}`.
15. **Rate buckets observed:** unfollow, unlike, unrepost and bookmarks 50 per 15 min each; lists and list members 300 per 15 min; `GET /2/users/me` and the list GET 75 per 15 min. Every response carried `x-access-level: read-write`. Read them from the saved response headers (`-D`), never from memory.
16. **Unrepost works with the original post id alone.** When the owner gives the original post's link, no lookup read is needed (`unrepost-resolve` only fills ids the owner didn't give).
17. **A deleted list's GET returns HTTP 200 with a "Not Found Error" body**, not a 404. Verify with `python3 <home>/scripts/xpc_core.py lane-verify --status <code> --body-file <body>` (gone = 404, or 200 with no data and a Not Found error).

## Resume marker, payment card and callback (1.2.26)
- **Resume marker:** after each step, `python3 <home>/scripts/xpc_core.py fast-setup done --step S --state <home>/state` (steps in order: signin, terms, app, settings, save_yes, secret_closed, pay_card, credits, authorize, tokens, key_check, first_delete). When the owner walks away and comes back, `fast-setup get` gives `resume_at` and the owner's next step (`owner_step`); start there, never from the top. A stop is `fast-setup stop --reason R` (`terms_declined`, `no_credits`, `pay_declined`, `approval_denied`, `key_invalid`, `owner_away`); it prints the Page line. The marker holds step names only, never a key, token, secret or code.
- **Payment card (before anything is bought):** read the Dashboard balance and X's minimum purchase from the console's purchase page (data only), then `python3 <home>/scripts/xpc_core.py fast-pay-card --balance B --estimate E --stop S --min-purchase M`. Show `card_label` as the one tap card; credits that cover the estimate mean "$0.00 new charge". If that estimate is over the Stop at $, the card says it will stop at $S (it does not claim the full estimate will be deducted). Non-finite amounts (nan, inf) are refused. `ask_owner: true` (X's minimum purchase is over the Stop at $, or not read yet) → no card; ask the owner first. Only after the tap (`pay_card`) does the owner add credits in console.x.com (`credits`: re-read the balance; none added → `fast-setup stop --reason no_credits`). Nothing is charged and no key is used before the tap.
- **Callback:** save the loopback callback URL to a 0600 file, then `oauth callback --url-file F --start-file <home>/state/oauth_start.json --code-out <home>/state/oauth_code.txt`. `approval_denied` = the owner clicked Cancel on X's prompt: stop with that reason, delete nothing; `state_mismatch` = ignore that callback and start again.

## Key check: a first 401 means refresh once, then retry (1.2.26 logs it)
1. `GET /2/users/me` (token-safe call above), then `oauth key-check --status N --body-file F --scope "<saved scopes>" --owner-id ID --log <home>/state/run_log.jsonl`.
2. **401** (`refresh_once: true`): refresh the token once (refresh-body below), save the new refresh token to the vault, repeat the read, then `oauth key-check --status N2 … --first-status 401 --log <home>/state/run_log.jsonl`. This writes one `key_check` line with `refreshed: true`, `http_before: 401`, `http_after: N2`, the time, scopes and result; never a token. A refresh that worked is a pass, not a stop; tell the owner nothing unless they ask.
3. A second 401 (or a failed refresh) is `key_invalid`: stop before deleting, `fast-setup stop --reason key_invalid` during setup, and rerun Set it up for me.

## Token-safe calls (the key fix, 1.2.21)
No access token, refresh token, authorization code or verifier ever goes on a command line: the process list shows every argument. The header travels in a **0600** file read by `curl -H @file`; token POST bodies travel in a 0600 file (`--data @file`) or stdin (`--data @-`). Delete the file right after the call. `oauth curl-argv` prints the exact argv; `token-scan` checks text.

Every API call (writes, the Key check `GET /2/users/me`, read-only verifies):
```sh
umask 077; H=$(mktemp); D=$(mktemp)
python3 <home>/scripts/xpc_core.py oauth header-file --token-file <0600 file with the access token> --out "$H"
curl -sS -X DELETE -H @"$H" -D "$D" -w '\nHTTP %{http_code}\n' "<URL>"; rm -f "$H"
```
If the token is already in a shell variable from the vault, `printf 'Authorization: Bearer %s\n' "$XPC_ACCESS_TOKEN" > "$H"` also works (printf is a shell builtin, so no new process sees it). Never pass it to `echo` in a subshell, `env`, `curl -H "…"`, or any other program's arguments. Read `x-rate-limit-limit`, `-remaining`, `-reset` from `"$D"`, then `rm -f "$D"`.

Code exchange (after the owner's Authorize) and refresh:
```sh
umask 077; B=$(mktemp)
python3 <home>/scripts/xpc_core.py oauth exchange-body --client-id <ID> --code-file <home>/state/oauth_code.txt --verifier-file <home>/state/oauth_start.json --out <home>/state/oauth_x.json
python3 <home>/scripts/xpc_core.py oauth token-body-file --body-json <home>/state/oauth_x.json --out "$B"
curl -sS -X POST -H "Content-Type: application/x-www-form-urlencoded" --data @"$B" -o <home>/state/oauth_resp.json -w '\nHTTP %{http_code}\n' https://api.x.com/2/oauth2/token
rm -f "$B" <home>/state/oauth_x.json <home>/state/oauth_code.txt
```
Refresh is the same with `oauth refresh-body --refresh-file <0600 file> --out <home>/state/oauth_x.json`. Then `oauth merge-tokens`, save to the vault (a new refresh token replaces the old one), and delete `oauth_resp.json`. All these files are written 0600; never print them.

## Key check steps (moved from XPC paced delete in 1.2.42)
Before the first Fast-lane delete and on every Resume:
1. One harmless read with the owner's own user token: `GET /2/users/me`. Never a delete, write, or test post (X may bill this read at its normal rate). Classify the response with `python3 <home>/scripts/xpc_core.py oauth key-check`.
2. **401** → refresh the token once (`oauth refresh-body`), re-save the new refresh token to the vault (rotation: the old one is now invalid), and repeat the read (log it: `--first-status 401 --log`). If it still fails, the token is missing, expired or revoked: rerun the guided setup (XPC fast lane setup). A returned id that isn't the signed-in owner's → stop: wrong account (`key_wrong_account`).
3. **Read-only key:** saved scopes without `tweet.write`.
4. Any failure: stop before deleting; keep the list frozen, write `stopped_reason` (`key_read_only`, `key_invalid` or `key_wrong_account`) to the marker, and show the matching line on the Page plus one tap card (options in XPC fast lane setup). Log one `key_check` line to `run_log.jsonl` (time, HTTP status, scopes, result); never the key or token.
5. Mid-run, a delete refused (403 or not permitted) is a **Hard** stop: run this check once to name the cause, then stop the same way.
6. **Switch to the Free lane** → new preview. **I fixed it, check again** → steps 1–3, then resume from the marker. No other retry; never fall back to the browser on its own.

## Smarter pacing: X's own wait and billing details (1.2.45)
X's changelog: since Dec 1, 2026 a 429 carries a `retry-after` header (seconds) and body fields `limit_scope`, `limit_window`, `limit`, `remaining`, `reset`, `retry_after`; since Dec 2, 402 `credits-depleted` carries `billing_url`, 429 `usage-capped` carries `used` and `cap`, and 403 `missing-scopes` carries `missing_scopes`. Since Dec 4, 2026 a bad `x-api-minor-version` request header fails with 400, so **never send `x-api-minor-version`** (the token-safe calls above send only the Authorization header). Every response also has `x-request-id`; it may be logged, never a token.

After every Fast-lane call (posts and replies, and the extras), save headers (`curl -D "$D"`) and body, then run:
`python3 <home>/scripts/xpc_core.py fast-pace --headers-file "$D" --body-file "$B" [--consecutive-429 N] [--retried] --spent-mills S (--limit <Stop at $X> | --limit-cents C) --next-mills M --done D --left L`
It reads only and sends nothing. Exit 1 = stop.
- **429 rate limit:** wait exactly what X says: `retry-after` header, else the body's `retry_after`, else `x-rate-limit-reset` (or the body's `reset`) minus now, else 15 minutes (said plainly: "X didn't say how long"). Plus 5 s, never negative; a reset already passed means retry after 5 s. Retry that item once. A second 429 in a row, or a wait over 1 hour, stops; the owner can ask to continue after the time shown.
- **Success with `x-rate-limit-remaining: 0`:** wait for the reset before the next write.
- **Billing stops (no retry, no auto-resume):** 402 credits ran out, 429 usage cap (`used` of `cap`), or an X spending-cap error. Plain line plus the console link. The owner's **Stop at $X** is checked before every next write: if spent + the next write would pass it, stop with "Your Stop at $X is reached … N done, M left."
- **Slowdown policy unchanged:** `kind` is `soft` (rate-limit waits resume on their own), `hard` (401 after refresh, 403, other refusals: stop), or `billing` (stop). A lock or verification check in the browser is still a Hard stop.
- Show the result's `text` on the Page with `page-status`.
