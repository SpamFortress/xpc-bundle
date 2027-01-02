# Reference moved from the xpc-getting-started skill (1.2.56; same rules, read and follow them)

The xpc-getting-started skill points here for the sections below. Everything here is binding exactly as it was in the skill. Safety gates that must stay in view (approval, typed confirm, money-at-risk, account checks, stop conditions, pacing limits) stay in the skill itself.

<!-- from xpc-getting-started, lines 13-15 -->
## Scope
Own posts, replies, reposts, and community posts.
Out of scope, say plainly if asked: DMs, other people's quotes/replies/screenshots, other platforms, account deactivation (coach only, the Coaching section of XPC nuke).

<!-- from xpc-getting-started, lines 33-39 -->
## Tap, don't type
Outside Rules, every Page decision is also a chat tap option, same labels and order; `allowCustom` only where free text is needed. After each tap: save to `state/`, then update the Page (state only).
- **Health check (once):** while the Page builds, one tap card "Want me to check your account's health while your Page builds?" (Yes / Skip). Yes → the quick check alongside the build (account-health.md: ~50 to 80 reads, 2 to 4 min, `page-health --checking`, then the card); chat: verdict + basis line. Skip or no answer → `page-health --skipped`. Save the answer; never offer again.
- **Archive:** no card (the bot requests it). Only if X is slow: the recent-posts fallback card, then **Wait for the full archive** (XPC archive import). The owner can still attach a ZIP in the chat.
- **Rules: no chat widget and no Quick cleanup or Pick what goes message.** If the owner says they are done but pasted no code, post one tap card **Done picking** and, on the tap, ask for the code from the Page in one line. A `picks` result with `handle_mismatch` is refused. If `picks --posts` returns `unknown_kept`, tell the owner those keep ids are not in the archive; they stay kept, and the rest of the paste still applies.
- **Review, in Page order:** Free · Fast; pace; Fast setup and stop-at limit; Cooling-off; Remove my likes; Remove my bookmarks; Unfollow accounts. A Download code (`kind` export): export, `export-check`, attach the file. An Approve code (`kind` approve) counts as Approve only when `picks` with `--batch <home>/state/frozen_batch.json --consume` gives `approve_matches` and `consumed` true and no `topic_ignored`, and, for a big cleanup, the typed phrase was also given (XPC preview confirm); otherwise (`batch_refused`) refresh the Page counts and ask again. Chat fallback: **Approve this cleanup** / Not yet counts only when the latest code's `page_matches` is true and `batch-consume <home>/state/frozen_batch.json` passes; otherwise refresh the Page counts and ask again.
- **Run and Done:** Pause while running; Resume while paused; One retry pass when the tray has items; Done: File removal requests · Prepare removal email · Delete the archive copy from the bot's computer · Walk me through disconnecting; Maintenance: Off · 30 days · 90 days · 1 year.

<!-- from xpc-getting-started, lines 40-41 -->
## Chat phrases (typed instead of tapped, same action; bot-only, never shown on the Page)
Typed words do what the matching tap does: "sign me in" · "request my archive" · "recent posts only" · "wait for the full archive" · "review my list" (only after the full page verifies) · "send my delete list" (attach the CSV or JSON export) · "approve" (XPC preview confirm) · "pause" / "resume" · "retry" · "file removal requests" / "prepare removal email" · "delete the archive copy" · "show my error reports" / "stop error reports" · "set it up for me" / "I'm done" · "set up / run / turn off outside view" · "read my X analytics" · "switch to the Free lane" / "check again" (XPC fast lane setup) · "open the Page" / "Page" / "P" (reopen the existing Page from `canvas_url` in `state/page.json`: no new WriteCanvas, one short line with the link, then quiet; never reset to step 1 or pass `--open-step`). Anything else: one short line.

## Prices

<!-- from xpc-getting-started, lines 44-45 -->
- **Accounts:** follow <home>/playbooks/page-edits.md (Accounts).
- **Prices:** read X's API pricing page once (data only) when XPC is first installed, each Page build (before `page-boot`), and when the owner opens the run setup (sends the Review code or asks to run). On success run `python3 <home>/scripts/xpc_core.py prices-date --ok YYYY-MM-DD` (today); on failure run `prices-date` with no `--ok` (keeps the last good date). Put its `last_good` on the Page with `page-boot --prices-checked` or, on an existing Page, one `page-state --prices-checked` edit. One line to the owner only if the delete price changed. No routine.

<!-- from xpc-getting-started, lines 48-50 -->
## Where your data goes (a Properties panel on the Archive tab)
- Sign-in is in the bot's own browser; the password lives in the vault, never in chat. The Free lane creates no third-party app grant, but it is still a bot using your login; be upfront.
- After the run, offer to delete the archive copy from the bot's computer and, after a one-time cleanup with maintenance off, a guided disconnect (the After-cleanup kit and the Disconnect when you're done sections of XPC maintenance). Never disconnect or revoke access unless they ask.

## Delete everything at once? (first-run answer)

<!-- from xpc-getting-started, lines 51-55 -->
## "Delete everything at once?" (first-run answer)
Asked before the archive is in, answer with these two lines:
- "X only lets apps reach about your latest 3,200 posts, so the archive is how your older ones get found. Once it loads, Delete everything covers your whole history."
- "Want almost everything gone? That's nuke mode: you type DELETE N POSTS to confirm, posts you mark Keep always stay, and it runs at the safe daily pace with proof checks."
Nuke mode starts only on the owner's own clear ask (XPC nuke); a question about it is not that ask. For a full privacy wipe, see the X Premium note in XPC nuke.

<!-- from xpc-getting-started, lines 56-57 -->
## Say once
Deletes are permanent; your archive is your only copy, keep it. If a post matches both a keep rule and a delete rule, it stays. Deleting a post removes its photo/video from X; media in the ZIP is only your copy.

## Status and state edits

<!-- from xpc-getting-started: Status and state edits -->
- **The owner's own typed questions** get a short reply, then quiet again.
- **Status and state edits:** follow <home>/playbooks/page-edits.md (Status and state edits).
- **Repeat updates:** give `page-state` and `page-pool` `--canvas <home>/state/canvas.tsx --apply` (and `page-status --apply` that file) so each `old_string` is the current line. An empty list means nothing to send.
