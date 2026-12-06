# Anonymous stoppage report (1.2.23)

Off by default until a run freezes, stops on an error, or hits a second 429/403/stop. Then build a short draft, show the owner the exact text, and send it only after a one-tap yes. Draft only: the bundle has no anonymous send path.

## Command
`python3 <home>/scripts/xpc_core.py stoppage-report --lane L --step S --error E [--status N] --done D --left X --failed F --pace P --elapsed S [--at UTC] [--out <home>/state/stoppage_report.txt]`

The command prints JSON with `text` (the exact draft to show), `destination: draft_only`, and `sent: false`. `--out` saves that text; the path is not put in the report.

## What goes in
Only: bundle version, lane, step, error code or type, X's HTTP status (or `none`), counts done/left/failed, pace, elapsed seconds, and a UTC timestamp (`YYYY-MM-DDTHH:MM:SSZ`). No OS name, hostname, or zone label.

## What must never go in
No handle, user id, post ids or text, archive or file paths, tokens, or anything else identifying. Do not pass those in the arguments. Each field is allow-listed: lane must be a known lane name; step and error must be a known run code or `http_NNN` (100-599); pace must be `steady`, `faster`, `fastest`, `free`, `fast`, or `NN/NNmin`; counts, HTTP status and elapsed must be integers; `at` must be a strict UTC timestamp (`YYYY-MM-DDTHH:MM:SSZ`). Anything else is `[omitted]`.

## Where it goes
Draft only, saved locally and shown to the owner. The Fortress bug-report inbox is not used: sending from the owner's own email would identify them, and the bundle has no anonymous send path. 1.2.24: automatic sending exists only through `playbooks/error-reports.md`, after the owner's one-time yes; this draft stays the path for owners who have not said yes. Offer a one-tap card (Send · Not now) only if the owner asks to send the exact draft themselves; never auto-send, never add extra detail.

## After
The draft does not resume the run. Keep following the Slowdown policy in XPC paced delete.
