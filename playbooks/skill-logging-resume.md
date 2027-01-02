# Reference moved from the xpc-logging-resume skill (1.2.56; same rules, read and follow them)

The xpc-logging-resume skill points here for the sections below. Everything here is binding exactly as it was in the skill. Safety gates that must stay in view (approval, typed confirm, money-at-risk, account checks, stop conditions, pacing limits) stay in the skill itself.

<!-- from xpc-logging-resume, lines 5-7 -->
## Files
All in `<home>/state/` (owner data; updates never touch it):
`run_log.jsonl` (also `export_check` and `key_check` lines) · `resume_marker.json` · `approved_batch.json` (includes `export_sha256` from the doomed export check, XPC preview confirm) · `keep_list.json` · `failed_deletions.jsonl` · `doomed_export.csv/.json` · `proof_pass.jsonl` · `deleted_reposts.jsonl` (repost id, original id, deleted_at) · `likes_batch.json` / `likes_log.jsonl` · `following.jsonl` · `<lane>_log.jsonl` · `approved_<lane>_<mode>.json` · `lane_tests.json` (opt-in lanes) · `pace_offer_<lane>.json` / `approved_<lane>_fastpace.json` (opt-in Fast pace) · `wayback_review_optin.json` / `wayback_review_receipts.jsonl` (opt-in Wayback review) · `import_meta.json` · `archive_source.json` · `rules.json` · `page.json` · `bundle.json` · `canvas.tsx` · `after_cleanup_receipts.jsonl` (the After-cleanup kit section of XPC maintenance) · `stoppage_report.txt` · `fast_setup.json` (setup steps only)

<!-- from xpc-logging-resume, lines 8-9 -->
## Resume marker
approved_batch_id · handle (another account signed in: stop, never resume) · rules_hash · lane · next_index · last_id · **in_flight** (id, action, started_at; written before every click, cleared after the log line) · day_key · actions_today (shared budget: deletes + undo-reposts + unlikes + retries + browser checks) · pace (current level, and the owner's chosen level) · soft_stops_today · paused_reason · resume_at · stopped_reason (hard/fatal) · requeue (soft-failed ids with try counts) · spend_cents · spend_limit_cents · finish_date · cooling_until · archive_link_expires · proof_checks_due (now/2d/7d) · updated_at
