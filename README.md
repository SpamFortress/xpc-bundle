X Post Cleaner bot bundle: the static Page source, the local helper script, and its word lists and card settings.

This repository holds no user data, secrets, or personal handles. Nothing here talks to a server; the script reads an X archive on the owner's own bot computer only.

Bots install a release by its immutable tag xpc-vX.Y.Z: download manifest.json, check its sha256 against the value pinned in the bot's skill (or in latest.json for an owner-approved update), then download every file in it and check each one's bytes and sha256. On any mismatch the bot refuses the file.

latest.json on main names the newest release. Bots only read it to offer an update, which the owner must approve.

Changes go only through pull requests. Release tags are never moved or deleted. Release history: CHANGELOG.md.

## Files

- `page.canvas.tsx`: the readable Page design source. `page.min.tsx`: the same Page shrunk (comments, whitespace and repeated style objects removed); it compiles to the same JavaScript and is what the canvas holds when the build is done.
- `page/01-first.tsx`: the small first page a bot writes first (styles, header, stepper, status box, setup banner, state lines, Sign in note, Archive view; Pick, Review and Run locked). While `BUILD_DONE` is false it shows a small status strip at the top (never an overlay; steps 1 and 2 stay readable), with time left counted from `BUILD_STARTED_MS` and `BUILD_ETA_MIN` (10 minutes). `page/02.json` onward: EditCanvas edit lists. `page/plan.json` names each step and the sha256 the canvas must have after it; `page/regions.json` records what each phase adds. Phase A builds Pick (step P, `PICK_BUILT`); phase B adds Review and Run (step F, `ALL_BUILT` and `BUILD_DONE`).
- `scripts/xpc_core.py`: archive parsing, rules, counts, exports, pick codes and every Page edit. `data/`: word lists and quick-cleanup cards. `tools/`: release-time tools.

## The Page

- It always opens on step 1 and never moves by itself; the owner taps forward. The Page always shows the normal steps at once; there is no blocking screen. Until step F (`BUILD_DONE` is false) a small line in the top status box says the later steps are still building (about N min left, or "Finishing the last parts" once the ETA has passed) and disappears when the build ends. Steps 1 and 2 explain what X Post Cleaner does; the owner can go as far as step 2 (Archive) until the archive has loaded; Pick, Review and Run stay locked until then (Review and Run also keep their later gates). When the bot starts loading an arrived archive it sets `LOAD_STARTED_MS` and `LOAD_ETA_SEC` once (`LOAD_ETA_SEC` from the ZIP size for download and unzip, not from post count; a roughly 330 MB ZIP is about 10 minutes, and reading posts is near-instant); the Page shows a compact Archive board (status, a progress bar and time left that only move forward, last checked, and what happens next). The bar is counted from the embedded start time and clamped so it never jumps backward. There are no mid-load edits. The one edit that finishes the load also sets `OPEN_STEP` to `archive` so the remount lands on step 2, where Next: Archive (and then Pick) can light up. The canvas frame is sandboxed with no storage, so a tapped step and picks survive in-frame redraws only (a window-level memo); a refresh without `OPEN_STEP` lands on step 1. Picks reach the bot only as a pasted code (`XPC1.…`).
- After the Page is built, a short status line and a "Waiting on you" line sit at the top of the Page, plus "Post content never leaves this computer. Nothing is deleted without your Approve." Next: Archive turns primary (the owner can read step 2 and watch the archive). Step 2, before the archive loads, shows this note: "The number on your X profile is a lifetime total and includes posts deleted over the years. Your archive only holds the posts that still exist, so your review count may be lower." Pick opens only after the archive has loaded (and step P); Review and Run wait for the full Page, the loaded archive, and the Approve flow.
- State lines the bot edits (one line each): `START_PHASE`, `START_RUN`, `SIGNED_IN_HANDLE`, `PAGE_STATUS`, `PAGE_ID`, `BUILD_STARTED_MS`, `LOAD_STARTED_MS`, `LOAD_ETA_SEC`, `OPEN_STEP`, `LAST_CHECKED_MS`, plus loadable data (`LOADED_*`, `ARCHIVE_*`, `POOL`, `COUNT_INDEX` (rows are `[days bucket, type, likes, flags, n]`; flags: 1 community, 2 self-reply, 4 photo, 8 video, 16 GIF; `media: true` when the flags are present), `LOAD_PROGRESS`, `ACCOUNTS`, `PRICES_CHECKED`, `PROFILE_POST_COUNT_LABEL`). `BUILD_DONE` ships false on the first page and becomes true at step F (like `ALL_BUILT`); `BUILD_ETA_MIN` is 10. `page-verify` and `page-where` reset or ignore the boot and data lines before comparing, so data edits never fail the build check.
- The Page never holds every post: Python computes totals; the Page shows them plus at most 50 sample posts. `page-pool` payloads stay at most 20,000 bytes; first-page parts at most 9,500 bytes. SSN-shaped numbers are masked as `***-**-NNNN` in everything the script prints.

## Commands (bots)

- `python3 scripts/xpc_core.py selftest --no-typecheck`: first-turn check (Python logic plus every manifest file's bytes and sha256). Full `selftest` is the release gate and also type-checks every build step.
- `parse <archive.zip|folder|tweets.js ...> --own-id ID --out /workspace/xpc/state [--progress FILE]`: reads only the post files (never media). `ready_for_review` needs every manifest-listed tweets file and at least one post.
- `load-eta --bytes N` prints `LOAD_ETA_SEC` for an archive ZIP of N bytes (download + unzip; unknown size is 600). `page-steps` lists the steps; `page-steps --show 1 --part K [--handle H --phase grabbing|waiting|ready]` prints the first page in parts (join with nothing between; part 1 also stamps a fresh `PAGE_ID` and `BUILD_STARTED_MS`, later parts reuse both); `page-steps --show N` prints step N's edits.
- `page-verify <saved ReadCanvas> [--after N]` and `page-where <saved ReadCanvas>` check or locate the build.
- `page-status --tone info|warn|error|ok --lead "..." [--text "..."]` (`--clear` hides it) and `page-state` (`--handle --phase --run --qa --kept --lane --pace --cooling --rules --failed --deleted --verified --left --unchecked --likes --totals --proof --progress --accounts --bookmarks --size-label --profile-label --build-started-ms --load-started-ms --load-eta-sec --open-step --last-checked-ms`) print exact `{"old_string","new_string"}` edits. `--accounts` replaces the whole list. Add `--canvas FILE --apply` for repeat edits so `old_string` matches the current line.
- `page-pool posts.jsonl [--qa ...] [--counts-only]`, `verdict`, `export --out list.csv|list.json`, `export-check`, `rules --qa CARD`, `picks CODE --posts posts.jsonl --handle H`. All take `--pins`; kept ids never reach an export.

## Release (maintainers only; bots never run these)

1. Edit `page.canvas.tsx`, then `node tools/shrink_page.js page.canvas.tsx page.min.tsx` and `node tools/stage_plan.js page.min.tsx page/regions.json` (Node with typescript and esbuild; set `XPC_NODE_TOOLS`).
2. `python3 scripts/xpc_core.py page-build` regenerates `page/` and checks every step reassembles byte for byte.
3. `python3 scripts/xpc_core.py page-typecheck` (strict tsc with React types, real canvas kit typings when present) must pass.
4. `python3 tools/make_manifest.py X.Y.Z`, then the full `selftest`; latest.json names the new version and manifest sha in the same pull request, and the tag is cut from the merge commit.
