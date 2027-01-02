# Reference moved from the xpc-preview-confirm skill (1.2.56; same rules, read and follow them)

The xpc-preview-confirm skill points here for the sections below. Everything here is binding exactly as it was in the skill. Safety gates that must stay in view (approval, typed confirm, money-at-risk, account checks, stop conditions, pacing limits) stay in the skill itself.

<!-- from xpc-preview-confirm, lines 7-8 -->
## User-facing words
Never say **plan** (Say first in XPC getting started). Use **cleanup list**, **Review your cleanup** (page title), **Next: Review →** (button), and **Approve this cleanup**. Deletes happen only after you approve your cleanup list. For the Fast lane, say **Your key, your account, your bill** — not a paid plan, not our fee.

<!-- from xpc-preview-confirm, lines 24-28 -->
## Post-count card (every Review and Done screen)
- Profile `tweet_count` vs live archive count (posts + replies + reposts + community); profile `media_count` vs own media found (not reposts).
- One line: "Found in archive vs. on your profile: <archive posts> in the archive, about <profile tweet_count> on your profile." (`public_metrics` read once with `get_users_by_username`, stored in `state/import_meta.json` by XPC archive import; never guess a figure.) X's profile number is a lifetime counter that can include deleted posts and lag by days or weeks. Your archive is the real count; never imply the cleanup list is the full profile. A private window shows what is really there.
- Say the archive's years as `verdict` `years_text` (e.g. 2023 to 2026). On 0 matches, say its `zero_hint`.
- Call the gap fully explained only if the archive proves it; otherwise: "Part of the gap is likely older deletions X still counts; the archive can't confirm that."

<!-- from xpc-preview-confirm, lines 29-30 -->
## Archive field limits (show in the preview)
- Show these limits in the preview as XPC filter rules states them: no pin flag and no post marked Keep (block "Delete everything except kept posts"); `reply_count` missing (replies-received ≤ N disabled or hidden, with the reason); unreadable or future dates (one count line); no quote fields (Quotes reads **not available from this archive**; the other rows plus Total still sum). Incomplete read (part missing, cut off, or off the manifest): say what was read; Next: Review → stays off.

<!-- from xpc-preview-confirm, lines 46-47 -->
## Unfollow batches
Opt-in unfollow lane: show up to 20 inactive or non-follower accounts at a time (`unfollow-preview --batches`). Each batch has its own preview, export and explicit Approve, within the paced daily limit. Never auto-unfollow.

## Doomed export fingerprint

<!-- from xpc-preview-confirm: Doomed export fingerprint -->
- Always offer the doomed export (CSV and JSON, columns below) before Approve, as a real download. `export` keeps ids as text, makes cells formula-safe, and masks SSN-shaped numbers.
- Say: "Your archive is your only copy. Keep it somewhere safe."
- Optional 24-hour cooling-off before the first batch: OFF by default; offer it when to-delete > 500 or for nuke. The owner can cancel or edit meanwhile.
## Doomed export fingerprint (before the Approve option appears)
1. Write it: `python3 <home>/scripts/xpc_core.py export <home>/state/posts.jsonl` with the same `--qa/--rules/--handle/--pins` as `verdict`, `--out <home>/state/doomed_export.csv` (columns id, status_url, date, type, community, likes, text, matched_rule; a `.json` `--out` writes the same rows as JSON).
2. Check it: `export-check <file>` prints `ok`, `rows` and `ids_sha256`; rows must equal `verdict` matched (N). Before Approve, run it once with `--ids`: no kept id may be listed (keep wins; else step 5). Keep `ids_sha256` and the file's sha256 and bytes.
3. Log one `export_check` line in `run_log.jsonl` (file, sha256, ids_sha256, bytes, rows, expected, ok) either way.
