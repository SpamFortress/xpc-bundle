X Post Cleaner bot bundle: the static Page source, the local helper script, and its word lists and card settings.

This repository holds no user data, secrets, or personal handles. Nothing here talks to a server; the script reads an X archive on the owner's own bot computer only.

Bots install a release by its immutable tag xpc-vX.Y.Z: download manifest.json, check its sha256 against the value pinned in the bot's skill (or in latest.json for an owner-approved update), then download every file in it and check each one's bytes and sha256. On any mismatch the bot refuses the file.

latest.json on main names the newest release. Bots only read it to offer an update, which the owner must approve.

Changes go only through pull requests. Release tags are never moved or deleted. Release history: CHANGELOG.md.

## Files

- `page.canvas.tsx`: the readable Page design source. `page.min.tsx`: the same Page shrunk (comments, whitespace and repeated style objects removed); it compiles to the same JavaScript and is what the canvas holds when the build is done.
- The bot writes `page.min.tsx` once (stamped with `page-boot`). Sign in and Archive are fully present from the first write; Pick, Review and Run are in the same Page but stay locked until their gates. There is no first-page stub, no `page/02.json`–`16.json`, and no setup overlay. The sign-in window and a plain chat line (waiting for sign-in, tap Done after) come first; the Page card is posted only after sign-in is confirmed.
- `scripts/xpc_core.py`: archive parsing, rules, counts, exports, pick codes and every Page edit. `data/`: word lists and quick-cleanup cards. `tools/`: release-time tools.

## The Page

- It always opens on step 1 (Sign in), including after every remount, and never moves by itself; only a tap changes tabs. There is no blocking screen. Step 1 keeps "What this does" and "Where your data goes," and shows one yellow "Waiting to sign in" line until sign-in (any sign-in warning shows as that same line; the Page never says "sign in again"). The top status box says "Status: not signed in yet." until sign-in, then becomes the one green "Signed in as @HANDLE." Step 2 (Archive) stays locked until sign-in, then shows "Get your archive," "What to expect," and, while the ZIP downloads, "Pulling your archive, this may take a while" with a progress bar and time left (from `LOAD_STARTED_MS` and `LOAD_ETA_SEC`, moving only forward, at most 95% until the archive is in, then "Archive loaded · 100%"). A small "Archive · loading" hint can appear on the tab label; it does not switch tabs. Pick unlocks when the archive is in; Review and Run keep their later gates. There are no mid-load edits. The bot must not set a landing step: `OPEN_STEP` is ignored for which tab opens. Picks reach the bot only as a pasted code (`XPC1.…`).
- After the Page is built, a short status line and a "Waiting on you" line sit at the top of the Page, plus "Post content never leaves this computer. Nothing is deleted without your Approve." Next: Archive turns primary (the owner can read step 2 and watch the archive). Step 2, before the archive loads, shows this note: "The number on your X profile is a lifetime total and includes posts deleted over the years. Your archive only holds the posts that still exist, so your review count may be lower." Pick opens only after the archive has loaded; Review and Run wait for the loaded archive and the Approve flow.
- State lines the bot edits (one line each): `START_PHASE`, `START_RUN`, `SIGNED_IN_HANDLE`, `PAGE_STATUS`, `PAGE_ID`, `BUILD_STARTED_MS`, `LOAD_STARTED_MS`, `LOAD_ETA_SEC`, `OPEN_STEP` (kept for compatibility; the Page always opens on step 1), `LAST_CHECKED_MS`, plus loadable data (`LOADED_*`, `ARCHIVE_*`, `POOL`, `COUNT_INDEX` (rows are `[days bucket, type, likes, flags, n]`; flags: 1 community, 2 self-reply, 4 photo, 8 video, 16 GIF; `media: true` when the flags are present), `LOAD_PROGRESS`, `ACCOUNTS`, `PRICES_CHECKED`, `PROFILE_POST_COUNT_LABEL`). `BUILD_DONE`, `PICK_BUILT` and `ALL_BUILT` ship true (the full Page is written once). `page-verify` and `page-where` reset or ignore the boot and data lines before comparing, so data edits never fail the check.
- The Page never holds every post: Python computes totals; the Page shows them plus at most 50 sample posts. `page-pool` payloads stay at most 20,000 bytes. SSN-shaped numbers are masked as `***-**-NNNN` in everything the script prints.

## Commands (bots)

- `python3 scripts/xpc_core.py selftest --no-typecheck`: first-turn check (Python logic plus every manifest file's bytes and sha256). Full `selftest` is the release gate and also type-checks `page.min.tsx`, `page-signed.tsx` and `page-ready.tsx`.
- `parse <archive.zip|folder|tweets.js ...> --own-id ID --out /workspace/xpc/state [--progress FILE]`: reads only the post files (never media). `ready_for_review` needs every manifest-listed tweets file and at least one post.
- `load-eta --bytes N` prints `LOAD_ETA_SEC` for an archive ZIP of N bytes (download + unzip; unknown size is 600). `page-boot --out FILE [--handle H --phase grabbing|waiting|ready] [--prices-checked YYYY-MM-DD]` writes a stamped `page.min.tsx` (fresh `PAGE_ID`, optional handle and phase; never a landing step) for one `WriteCanvas`.
- `prices-date [--ok YYYY-MM-DD] [--state DIR]` prints the last good X prices/limits check (`--ok` records a successful live check; a failed check keeps the last good date). Pass it to `page-boot --prices-checked` or `page-state --prices-checked`. `page-state --handle` also clears a leftover sign-in warning.
- `page-verify <saved ReadCanvas>` and `page-where <saved ReadCanvas>` check that the canvas matches the full Page (`--after` is ignored; `page-where` prints `full`).
- `page-status --tone info|warn|error|ok --lead "..." [--text "..."]` (`--clear` hides it) and `page-state` (`--handle --phase --run --qa --kept --lane --pace --cooling --rules --failed --deleted --verified --left --unchecked --likes --totals --proof --progress --accounts --bookmarks --size-label --profile-label --build-started-ms --load-started-ms --load-eta-sec --open-step --last-checked-ms`) print exact `{"old_string","new_string"}` edits. `--accounts` replaces the whole list. Add `--canvas FILE --apply` for repeat edits so `old_string` matches the current line.
- `page-pool posts.jsonl [--qa ...] [--counts-only]`, `page-finish posts.jsonl --handle H [--canvas FILE] [--phase ready]` (counts + POOL + optional page-state as one EditCanvas list; `--counts-only` only if the POOL sample would exceed 20 KB), `verdict`, `export --out list.csv|list.json`, `export-check`, `rules --qa CARD`, `picks CODE --posts posts.jsonl --handle H`. All take `--pins`; kept ids never reach an export.

## Release (maintainers only; bots never run these)

1. Edit `page.canvas.tsx`, then `node tools/shrink_page.js page.canvas.tsx page.min.tsx` (Node with typescript and esbuild; set `XPC_NODE_TOOLS`).
2. `python3 scripts/xpc_core.py page-typecheck` (strict tsc with React types, real canvas kit typings when present) must pass.
3. `python3 tools/make_manifest.py X.Y.Z`, then the full `selftest`; latest.json names the new version and manifest sha in the same pull request, and the tag is cut from the merge commit.
