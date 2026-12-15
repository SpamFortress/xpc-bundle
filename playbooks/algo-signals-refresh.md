# Algorithm signals refresh (data/algo_signals.json)

Keeps the "hurts / helps reach" signals dated and sourced. Read-only. Run on the owner's ask or with the weekly review; never a background loop.

## Sources
- Code (confirmed): https://github.com/xai-org/x-algorithm — README "Notable Updates", `home-mixer/filters/`, `home-mixer/params/param.rs`, `visibility-filtering/rules/` (tweet_rules.rs, author_rules.rs, rule_spec.rs).
- Confirmed X accounts: @XOpenSource, @kcoleman (VP Product), @michaelo (Head of Safety).
- Independent code readers (claims must match the code before they count): @vincenzo_naked, @miguelrodrov, @venthewise, @adil_kadival, @denogrowth. (@starl3xx was dropped by the owner on 2026-12-13.)

## Steps
1. Fetch the README raw file; note any Notable Update newer than `updated`.
2. `search_posts_all` `from:<handle> -is:retweet` since `updated` for each source (8 reads), with words like label, reply, spam, nsfw, duplicate, follow back, Under the Hood.
3. For each new claim, open the code file it names (raw.githubusercontent.com/xai-org/x-algorithm/main/<path>) and search for the label or param. Found → `confirmed_code` with that path. A post from a confirmed X account → `confirmed_official` with its URL. Otherwise → `unconfirmed` with a `checked` note saying where you looked; it can only appear as "Unconfirmed tip:".
4. Never invent weights or numbers; copy a param's value only from the code, with its param name.
5. Bump `updated`, keep every `source.url`, run `xpc_core.py selftest`. A change to the data file ships in the next bundle release (sha-pinned).

## Weekly algorithm watch (1.2.43, maintainer only, opt-in routine)
Read-only. Proposes changes; never edits `data/algo_signals.json` in an owner's copy. Owners get new signals only through a normal sha-pinned release.
- Budget: at most 20 X reads per run (8 `from:` searches + up to 12 `get_posts_by_ids` for quoted or replied-to posts). One run a week, no retries in a loop, nothing overnight.
- State: `<home>/state/algo_watch/last.json` holds `last_commit` (sha) and `checked_at`. The first run sets them and reports only what's new since `updated` in the data file.
1. Commits: fetch `https://github.com/xai-org/x-algorithm/commits/main.atom` (public feed, no X reads). List entries newer than `last_commit`. For each, open the commit page and note the changed paths under `home-mixer/`, `visibility-filtering/`, `grox/`, `under-the-hood/` and the README "Notable Updates".
2. Posts: `search_posts_all` `from:<handle> -is:retweet` with `start_time` = `checked_at` for each trusted source (the 3 confirmed + 5 independent accounts above).
3. Each new claim or code change becomes a proposal only if it has a citation: a code path (`<path>` + the label, rule or param name, copied exactly) or a post URL from @XOpenSource, @kcoleman or @michaelo. An independent post without matching code → proposal as `unconfirmed` with a `checked` note, shown later only as "Unconfirmed tip:".
4. Write `<home>/state/algo_watch/<YYYY-MM-DD>.md`: new commits (sha, date, paths), new posts (URL, one line), and a proposed JSON patch to `data/algo_signals.json` (add / change / retire, each with its citation). Then update `last.json`.
5. Tell the maintainer in one short message: "Algorithm watch: N commits, M posts, K proposed signal changes" plus the file path. Nothing new → one line: "Algorithm watch: nothing new since <date>." The maintainer reviews, then ships accepted changes in the next release (steps 1-5 above, selftest, PR).
