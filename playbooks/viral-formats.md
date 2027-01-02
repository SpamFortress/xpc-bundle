# Viral post format templates, format experiments & draft originality warning (1.2.57)

Inspired by @LoganTGott's list "Top 10 viral content formats on X right now" (https://x.com/LoganTGott/status/2138766184216490367). Every template and tip below is written in plain English as a structural starting point—never copy another creator's text or visuals.

## Rules (unchanged)
- **Drafting only, never posts:** "Help me write this" helps the owner draft 1–2 options in their own voice. X Post Cleaner never posts to X, and approval rules for cleanups are unchanged.
- **Originality warnings (warn only, never blocks):** The backend check_draft_originality function and the Page use the same three levels. Only drafts matching X Post Cleaner's own built-in templates get the gentle note: "This is still the template. Fill in the [brackets] with your own topic, numbers, and examples before posting." A partial match to a pasted example or another creator's post gets a caution naming the creator and highlighting the overlapping text. A full or near-full copy (at least 80% of the source's distinct words, or at least 80% of the draft's distinct words when it also covers at least 60% of the source) gets a strong red warning naming the creator and linking the original post. It says posting a copy as one's own can affect creator payouts and payout eligibility, and the original creator can report it. Never block the draft and never post it.
- **Other creators' posts:** The Page compares drafts with a pasted example (the owner can add its link or @handle), up to 40 posts saved in state/creator-data.json under draft_sources (each with text, source_handle, and source_url), and reposts already in the owner's archive. This check uses saved local data and makes no X requests.
- **Owner's own numbers only:** Experiments format tracking compares strictly the owner's own posts (median views, median likes, median bookmarks, count, and best example). Never present another creator's claimed view counts as expected results.

## The 10 fill-in-the-blank formats
1. **X Article + quote reposts** (`article_quotes`)
   - Template: `Publish one deep X Article on [Topic] with a clean cover image, then quote-repost your best takeaways in the first hour.`
   - How to make it: Write one substantial, useful Article with a clear header, then share 2–3 quote reposts highlighting the sharpest points so readers see the payoff right in the feed.
2. **"How to tell if [X] is [Y]" flowchart** (`flowchart_check`)
   - Template: `How to tell if your [subject] is [outcome] — follow the yes/no path.`
   - How to make it: Sketch one playful, hand-drawn yes/no decision chart on a single page and post it with a short one-line hook.
3. **"The [things] making the most [metric]" tiered grid** (`tiered_ranking_grid`)
   - Template: `The [group of items] leading in [real metric], ranked into tiers (No. 1, 2–5, 6–10…).`
   - How to make it: Sort dozens of logos, accounts, or tools into clear ranked bands backed by one real, verifiable number on a single tall graphic.
4. **"Top [things] right now (copy these)" tall cards** (`top_cards_carousel`)
   - Template: `Top [N] [tactics or examples] working right now in [niche] — 1 breakdown card per item.`
   - How to make it: Build around 10 tall swipeable cards—one per item—each with a headline stat, a quick breakdown of why it works, and a real example.
5. **"Who actually has [trait] in [niche]?" 2×2 chart** (`two_by_two_matrix`)
   - Template: `Where everyone in [niche] actually lands: [Axis A] vs. [Axis B].`
   - How to make it: Place recognizable names or brands on a simple 2×2 quadrant with two sharp, opinionated axes that invite friendly debate in the replies.
6. **"How I see every [category]" meme cards** (`meme_roast_cards`)
   - Template: `How I see every [brand, role, or tool] in [niche]: [one-line playful take].`
   - How to make it: Pair a clean logo or caricature with a punchy one-line joke in that brand's or persona's voice; post 4 to 10 cards together.
7. **"[Famous founder] on how to [outcome]" notes lessons** (`founder_notes_lessons`)
   - Template: `[Person or founder] on how to [desired outcome]: [N] lessons worth keeping.`
   - How to make it: Distill one great talk or interview into phone-notes screenshots with a highlighted title, bold subheadings, and crisp one-line bullets.
8. **"[Company] tried [bold experiment]" captioned clip** (`bold_experiment_clip`)
   - Template: `[Company or person] tried [unusual experiment]. Here is what happened:`
   - How to make it: Cut a short podcast or interview video clip with large burned-in captions, and set up the tension in your post text so the clip delivers the payoff.
9. **"How [company] built a content machine" teardown** (`content_machine_teardown`)
   - Template: `How [company or creator] built a [result] engine: [volume] per day, broken down on one page.`
   - How to make it: Summarize a standout growth or content playbook onto one clean teardown sheet: logo, posting cadence, key numbers, channel split, and sources.
10. **"[Niche] bookshelf essentials"** (`niche_bookshelf`)
    - Template: `The [niche] bookshelf: [N] books that actually changed how I think about [topic].`
    - How to make it: Design a clean visual shelf of book spines side by side for one focused niche so readers bookmark it as a reading list.

## Tagging posts by format (Experiments tab)
- `guess_post_format(post)` and `tag_posts_by_format(posts, overrides)` in `scripts/xpc_v1253.py` auto-guess format tags from post text and media metadata, and owner corrections (`creator-data.json` `format_overrides`) always win.
- `format_experiment_stats(posts, overrides, min_posts=3)` computes per-format count, median views, median likes, median bookmarks, and best example. When no format has at least 3 tagged posts, show the plain-English "Not enough posts yet" notice.
