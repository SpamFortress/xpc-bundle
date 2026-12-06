# Anonymous error reports (1.2.24, opt-in)

Loaded from XPC paced delete, section Error reports. Script: `python3 <home>/scripts/xpc_report.py ... --state <home>/state` (the only XPC script that sends anything). Every command exits 0 and prints one JSON line. **Never branch a run on its output, never wait on it, never retry it yourself.** If this file or the script is missing or fails its sha check, send nothing and carry on.

## Ask once (consent)
At the owner's first run start, before the first delete (also for owners updating from 1.2.23 or earlier), run `status`. Only if it prints `"consent":"ask"`, show this one tap card, word for word (it is a Silent bot decision card):

> **Send anonymous error reports?**
> If a cleanup stops (for example X rate-limits it), X Post Cleaner can send a short report to its developer automatically, plus one tiny "finished fine" note when a run completes. It helps fix problems and tune the speed.
> **A report has only:** the version, which mode and speed, which kinds of rules you turned on (never the words, handles or mentions you typed), why it stopped, X's rate-limit numbers, the step it was on, rounded counts and run time.
> **It never has:** your handle, posts, post links, files, keys, or your archive. Counts are rounded, only the day a report arrives is kept (no time of day), there's no tracking ID, and each run gets a random ID that's thrown away afterward.
> It goes to a server run by the publisher (`xpc-reports.fortress-reports.workers.dev`), which doesn't store your IP address, and reports are kept about 90 days. You can say **"show my error reports"** to see exactly what was sent and **"stop error reports"** to turn it off any time. If sending fails it tries once more and then gives up; it never slows or stops your cleanup.
> **[Yes, send automatically] [No thanks] [Show an example first]**

- Yes → `consent yes`. No thanks → `consent no`. Show an example first → `example`, show its two JSON objects as code, then the same card once more.
- Showing the card: `consent asked` at once. No answer → nothing is ever sent and the card is not shown again (the owner can still say "start error reports"). The run never waits for this answer.
- **Never default on.** Never ask in the middle of deletes, never ask twice, never nag.

## During a run (all background, never between two deletes)
| When | Command |
|---|---|
| Start of each approved run (a Resume after a pause or restart is the same run) | `run-start` (also retries a pending report once) |
| Any stop: soft stop, hard stop, fatal, a `lane-backoff` `stop`, a failed key check, second 429/403 (the 1.2.23 stoppage-report moments) | `on-stop --lane L --pace P --stop CODE --step CODE [--http N] [--retries N] [--headers-file <curl -D dump>] [--stuck ENUM] --planned N --done N --failed N --posts <home>/state/posts.jsonl --rules <home>/state/rules.json` |
| End of run, nothing stopped it | `on-ok --lane L --pace P --done N --failed N` |
| A natural pause of 10+ minutes (soft-stop hour, daily budget used up) | `retry` |
| After End of run | `run-end` (the run id is thrown away) |

- `--stop` / `--step`: the run code exactly as the run logged it (`lane-backoff` `why`, `lane-write-result`, key check, `lane_plan` `stopped`, Slowdown kind `soft-stop`/`hard-stop`/`fatal-stop`) or `http_NNN`. Anything else and the report is dropped, never sent with a guess.
- **`planned`, `done`, `failed` (one run = one approved cleanup list, from Approve to End of run, across every pause and Resume):** `planned` = how many items that approval listed (the ids in `approved_batch.json`, or the extra's approved items), never today's budget or the part left; a resumed run keeps the same `planned`. `done` = items of that list finished so far in the whole run (deleted, already gone, unreposted, ...; the same items the run log counts), cumulative across resumes, never ones finished before this Approve. `failed` = items of that list in the failed tray or logged failed. So `done` ≤ `planned` and `failed` ≤ `done` (or `done` is 0). The script skips a report that breaks this (the Worker would silently drop it): the log shows `skipped` / `implausible_counts`, nothing is sent, and no daily or per-reason slot is used, so call `on-stop` again with corrected numbers. Don't invent `planned`; if it isn't known, say nothing and skip the report.
- Exact counts are fine to pass: the script turns every count, time, archive size and rule setting into a bucket before anything leaves the box. Never pass a handle, id, post text, URL, path, word or token in any argument.
- Lanes: `free` (browser), `fast` (API posts and replies), or the extra's lane name. Pace: `steady|faster|fastest` (Free), `fast` or `free` (extras); the script sends the speed bucket.
- `--stuck` (Free lane only; the script drops it on any other lane): what stopped the browser, as one word from the table below. Never a URL, page title, button text or screenshot.

| What appeared (XPC paced delete wording) | `--stuck` |
|---|---|
| "rate limit", 429 banner | `rate_limit_banner` |
| Spinner stall, page never finished loading | `page_not_loaded` |
| Took too long, network drop | `timeout` |
| Post still visible right after delete (reload-verify) | `still_live_after_delete` |
| No ⋯ menu on the post | `no_menu` |
| Menu had no Delete item | `no_delete_item` |
| Delete confirm never appeared | `no_confirm` |
| Login wall, password re-check | `login_wall` |
| Signed out mid-run | `session_expired` |
| Captcha | `captcha` |
| "Unusual activity" | `unusual_activity` |
| Lock, phone or ID verification, account warning, suspension, "something went wrong", Undo repost button missing, anything else | `unknown` |

`post_not_found` exists in the list, but "post doesn't exist" is a success (`already_gone`), never a stop; don't report it.

## Limits (enforced by the script)
One report per stop code per run · at most 5 stop reports and 3 "finished fine" pings a day · no ping for a run that sent a stop report · a network error, timeout or 5xx is retried once (next `retry`/`run-start`), then dropped · 400/401/403/413/429 are never retried · a 410 switches this version off for good · selftests, fixture runs and `run-start --test` never send · the background sender re-checks consent and the allow-list itself and gives up after 20 seconds in all. Bad arguments print `usage_error` and still exit 0.

## Owner phrases
- **"show my error reports"** → `show` (add `--last 50` if they ask for more). Show the lines as a code block: each has the exact JSON that was sent (`sent_json`) and its result (`sent`, `failed_retry_pending`, `dropped`, `skipped` with a reason, `suppressed_dup`, `suppressed_cap`, ...). It holds no handle. Say plainly if it's empty.
- **"stop error reports"** → `consent no` (also stops the pings and drops anything pending). One short line: "Error reports are off."
- **"start error reports"** → `consent yes`. One short line: "Error reports are on."
- "Show an example" → `example`.

## Owners who haven't said yes
Nothing is sent. On a stop, do the 1.2.23 local draft exactly as before (`playbooks/stoppage-report.md`, `stoppage-report`): show the exact text; the owner may send it themselves.

## Never
Never send outside this script, never add a field, note or free text, never send from the owner's email or accounts, never show a send result in chat unless asked, never let a report change pace, retries or the run.
