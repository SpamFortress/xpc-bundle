# Several X accounts and the delete queue (1.2.50)

One bot, any number of X accounts (no cap). Each account has its own folder, browser profile, archive, rules, keep lists, goals, feed, undo log, logs, resume markers and daily budget. The Page shows a pill per account; full archives never leave the bot's computer. All commands below are `python3 <home>/scripts/xpc_core.py accounts|queue <action> --home <home> ...` and print one JSON line.

## Folders
- Your first account stays where it always was: `<home>/state`, `<home>/archive`, `<home>/logs` (home "."). A 1.2.49 install becomes account #1 with nothing moved, so rolling back to 1.2.49 just works.
- Each added account: `<home>/accounts/<handle>-<8 hex>/` with `state/`, `archive/`, `logs/`, `browser-profile/`, plus `state/owner.json` and `state/account.json` naming its handle and id.
- `<home>/accounts/registry.json` lists the accounts (handle, id, folder, color, avatar initials, archive dates) and the global cap; `<home>/accounts/queue.json` holds the delete queue. Both survive restarts.
- First 1.2.50 turn: `accounts migrate` (records account #1 from `state/account.json`; never moves or rewrites a file; an older `accounts/<handle>-*` copy is named in `notes` and left alone).

## Add an account
1. Owner says "add account". `accounts add --handle <new> --id <numeric id>` prints `profile` (its own `browser-profile/` folder). Raise the Sign in to X card for that profile and sign in there only. Never reuse another account's profile.
2. Pull that account's archive into its own `archive/` and parse into its own `state/` (xpc-archive-import with the paths `accounts home --handle <new>` prints). Record the dates: `accounts archive --handle H --requested-at ... --link-expires ... --generated-at ...`.
3. Refresh the Page pills (below).

## Switch (the pills)
- Each pill has its own color and initials. Tapping a pill shows that account's own health, counts, rules, goals, archive and queue line at once, from the Page's light summary. Nothing bleeds between accounts; the loaded account's Pick, Review and Run are hidden while another pill is open.
- To pick, review or approve for another account, the owner copies "switch to @handle" into the chat; load that account's state and Page (its own folder only).
- You can edit one account (rules, keeps, goals, a preview) while another one is deleting.
- **Before every plan, Approve and run:** `accounts guard --handle <account the plan is for> --signed-in <handle signed in on X in that profile> --what plan|approve|run [--code-handle H] [--archive-id ID]`. `ok: false` = stop and say the `line`. It refuses when the signed-in handle, the code's handle, the folder's owner or the archive's account don't match. `picks` and `batch-freeze` refuse a folder owned by another handle too.
- The handle is shown big on every preview, Approve and delete confirmation ("For @handle" on Review, Approve and Run).

## Page refresh
`accounts page-edit --signed-in <loaded handle> --canvas <current canvas file> [--show H]` returns `calls`: make one EditCanvas call per item, in order (each under 20,000 B). With many accounts, accounts that are not loaded, deleting or queued drop to pill-only rows ("this one's numbers stay on the bot's computer"), and past what fits, a "+N more on the bot's computer" chip. On "show @handle", rerun with `--show handle` so that account keeps its numbers on the Page. The queue box lists the first 25 and counts the rest.

## The delete queue (one account at a time)
- Never delete on two accounts at once. When a run is asked for while another account is running, `queue start` refuses with this exact notice; say it, then offer to queue:
  "Can't run deletes on two accounts at the same time; it raises the chance X locks your accounts for automation under its own rules."
  "Queue it instead? It starts on its own after the current run, with a short gap."
- Queue at Approve time: the account's own preview and Approve happen first (xpc-preview-confirm), then `queue add --handle H --approved`. It starts on its own after the current one, with no second Approve and no second submit. `queue add` without `--approved` refuses.
- Gap between accounts: 20 minutes by default (`queue gap --gap N`).
- After each account finishes: `queue finish --handle H`. On every wake or restart: `queue next` says `continue` (an account was mid-run: resume it from its own marker, never start the next), `start` (the next account; its Approve already happened), `wait` (gap or cap, with `until`), `paused` or `idle`.
- **A lock or verification on ANY account pauses the WHOLE queue** (this replaces the older note that only that account pauses): `queue stop --handle H --code <hard stop code>`. Tell the owner which account, what X showed, and which accounts are waiting. Nothing starts or resumes until the owner says Resume (`queue resume --owner-said`). Soft slowdowns (429, try later) wait and continue as before and never pause the queue.
- Order, ETA per account, Remove and Up/Down are on the Page (the running account has no buttons). The owner copies "Apply my queue: XPCQ1...." into the chat: `queue apply --code <code>`. Also `queue move --handle H --to N` and `queue remove --handle H`.

## Daily caps
- Each account keeps its own pace cap (Steady 100 / Faster 200 / Fastest ~350 actions a day), and a global cap across all accounts holds too (default 350; the owner can set 25 to 350 with `accounts cap --cap N`). `accounts budget --handle H` gives what that account may still do today (the smaller of the two).
- The global cap counts browser (Free lane) actions. Fast-lane accounts are limited by X's own API limits instead, but they still never run alongside another account.
- One combined daily one-liner for all accounts, in queue order: `queue one-liner` (Daily note on the Page).

## Archive expiry
`accounts expiry` lists each account's archive state: no archive yet, link expires soon, link expired, or saved posts getting old. Remind per account, by handle, at most once a day.

## Remove an account
- "remove account @handle": ask the owner to type the exact phrase `REMOVE @handle`, then `accounts remove --handle H --confirm "REMOVE @handle"`. That wipes the account's folder and its browser profile on the bot's computer (nothing on X).
- **Your first account stays; you can remove the others.** Its data is the bot's main folder, so it can't be removed here. An account that is deleting or waiting in the queue can't be removed until it's taken out of the queue.


## Two XPC copies on the same X account (cross-box risk)

Within one computer, X Post Cleaner's queue enforces one active delete run at a time. If you run two separate XPC copies on different computers pointed at the **same** X account, X itself has no cross-box lock. Before starting a batch, XPC checks for recent delete or rate-limit signals in the last 5 minutes (`check_concurrent_activity`) and stops if another session appears active. Never run two bots on the same X account at the same time.
