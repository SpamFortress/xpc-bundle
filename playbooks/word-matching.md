# How words match

Loaded by XPC filter rules (Profanity and slur preset, delete words, keep words). Sha-pinned with the bundle; the skill's gates win. Text below is moved verbatim from that skill; the matcher in `scripts/xpc_core.py` (`find_words`) and the Page (`wordHit`) implement it identically.

### How words match (delete words and keep words alike)
- Whole words only (`class`, `assassin`, `Scunthorpe`, `cocktail` never hit). Hyphenated words match by their parts (a rule `ex` hits "ex-wife").
- Ignore case. Catch common endings: -s, -es, -ed, -er, -ers, -ing, -in, -y, -ty, -ies (fucking, Shitty, retards).
- Undo number and symbol swaps inside a word: 0→o, 1/!/|→i, 3→e, 4/@→a, 5/$→s, 7→t (sh1t, a$$hole). Plain numbers are left alone.
- Treat repeated letters as one (fuuuuck). A `*` stands for one hidden letter (f*ck, f**k).
- Check inside hashtags: whole tag, CamelCase parts, and a tag that starts or ends with a 4+ letter word (#FuckMondays, #fuckmondays). A word typed with `#` matches only that exact hashtag.
- Any language. Emoji, phrases, @names, AT&T-style words, web3/COVID-19 and site names (also the link behind t.co) match as typed; Japanese/Chinese/Thai/Korean match anywhere in the text; fancy fonts and small caps read as plain letters. Accents, Arabic prefixes and Hindi endings must be typed as written. The Page and `find_words` share one matcher.
- Name guard: dick, dyke, coon and cock in Title Case next to another capitalized word are treated as a name ("Dick Van Dyke") and skipped.
- The owner can still untick any false hit under Found in your posts.
