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
