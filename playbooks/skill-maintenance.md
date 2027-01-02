# Reference moved from the xpc-maintenance skill (1.2.56; same rules, read and follow them)

The xpc-maintenance skill points here for the sections below. Everything here is binding exactly as it was in the skill. Safety gates that must stay in view (approval, typed confirm, money-at-risk, account checks, stop conditions, pacing limits) stay in the skill itself.

<!-- from xpc-maintenance, lines 11-14 -->
## Rolling auto-delete (opt-in)
- Window: keep the last 30 / 90 / 365 days (an age rule anchored to today); keep list, keep words, likes floor, never-touch still win.
- Flop rule (optional): own posts with < N likes after N days, never reposts; read current likes live (read-only), not the archive snapshot.
- Posts newer than the archive come from a read-only gap-fill; deletes still use XPC paced delete caps.

<!-- from xpc-maintenance, lines 15-16 -->
## Repost sweep (on whenever maintenance is armed, also offered alone)
Weekly, read-only: re-check every id in `deleted_reposts.jsonl`. Anything back → tray tagged "reappeared" with link, plus one Page line: "3 reposts came back since your cleanup." One optional retry each.

<!-- from xpc-maintenance, lines 19-25 -->
## Each tick (routine or manual)
1. Gap-fill since `last_maintenance_at` (read-only).
2. Rules → new candidates only (skip deleted, kept, and previously failed unless retry).
3. If due: repost sweep, proof re-checks (Proof pass, XPC paced delete), after-cleanup re-checks.
4. Nothing new: stay quiet when the routine says so.
5. Digest mode: count + samples + finish date on the Page, then one tap card labeled "N new posts match your rules" (Continue · Not now); wait for continue. No other chat text.
6. Auto-continue: a frozen maintenance batch under XPC paced delete (its budget, Slowdown policy, log, tray and proof pass); repost retries read the button first.

<!-- from xpc-maintenance, lines 26-32 -->
## Account health (read-only, after a cleanup or on ask)
<home>/playbooks/account-health.md: `account-health` and, on "check my account health", the 1.2.43 `health-report` investigator (checks in the playbook; shared X read tools, never the owner's login; under 20 threads = not enough data; Under the Hood in the signed-in browser, a month behind). Lead with the playbook's verdict line and wording rules. Signals to review, never a verdict (never say limited, shadowbanned or safe); never deletes. Fill the Page card with `page-health`.
Monthly re-check (opt-in): after the first report, offer once a routine around the 8th (health-report + Under the Hood, read-only). The main bot creates it only on yes; "Pause health check" pauses it; no re-offer after a No.
Deep scan (1.2.44, opt-in): after the proof pass, offer once; on yes create the daily routine in account-health.md; "Pause health check" stops it. Health tab extras (feed lean, following, followers, lists): same playbook, read-only.
Outside view (1.2.47, opt-in, on ask): <home>/playbooks/outside-view.md. The owner makes the checker (never the bot) and signs it in once in its own browser profile; read-only, 1 run a day, stops on any lock or check; never a verdict.
Analytics (1.2.48, read-only; on ask or an owner-approved schedule): <home>/playbooks/account-analytics.md.
Goals and Suggest rules (pre-fill Rules only): <home>/playbooks/goals.md. My feed (read-only; every unlike, unfollow, interest and mute has its own Approve and goes in the undo log): <home>/playbooks/my-feed.md.

<!-- from xpc-maintenance, lines 50-57 -->
### Disconnect when you're done
Offer only on the Done screen after a one-time cleanup with maintenance not armed (or when they turn it off later).

Ask once: "Want me to walk you through disconnecting access?" Silence is not yes. Never revoke, sign out, or disconnect on your own.
- Free lane: no app grant exists; on yes, walk them through signing out of X in the bot's browser, plus the password-change reminder if they are stopping.
- Fast lane: on yes, walk them through revoking their own developer app (X Settings → Security and account access → Apps and sessions, and/or https://console.x.com); never delete the app or vault keys unless they also ask.
- Both lanes: also tell them to look over X Settings → Security and account access → Apps and sessions → Connected apps and revoke old ones they don't use (`<home>/playbooks/after-cleanup-kit.md`). They tap Revoke; you never do.
- Say that a later cleanup, likes lane, or maintenance will need them to sign in or reconnect first.
