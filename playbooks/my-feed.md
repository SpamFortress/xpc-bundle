# My feed / Tune my feed (1.2.49)

Reading is read-only. Every write is opt-in and shown first, then waits for its own Approve. Only after that does it run.

## Read ("Read my feed")
- In the signed-in browser, read only (no clicks except scrolling):
  - x.com/settings/your_twitter_data/twitter_interests (name, checked)
  - x.com/settings/muted_keywords
  - about 200 posts from x.com/home For You (id, handle, text, lang, whether you liked it, whether you follow the author, Promoted, whether you replied).
- Save the read: `feed-read --store state/analytics --result read.json`. Optional: "protect": [handles] for contest and giveaway accounts.
  The previous read is kept for "Did it work?".
- Optional closer sort: label the samples with the READ_TOPICS list (same format as topics) and pass --labels.
- Then `page-feed --store state/analytics [--labels l.json] --canvas <saved>` and apply the LOADED_MYFEED edit (under 20,000 B).

## Rules
- Show examples before naming junk. "Looks machine-made (possible AI slop)" needs at least 3 examples.
- Giveaways and contests, and any handle on the protect list, are never unliked or unfollowed by a feed cleanup.
- The "Tune my feed: ... XPCF1.<code>" code goes through `feed-plan --store state/analytics --code "<text>"`. It returns separate steps:
  - unlike (likes lane)
  - unfollow (unfollow lane)
  - uncheck or check interests
  - mute (words plus muted-word packs: crypto shilling, engagement bait, political overload; set for 30 days or forever)
  - delete_replies (goes to Pick, the Review preview and Approve)
- Show one step, get its own Approve, run it, then record it with `feed-undo-log --action <a> --items ...`.
  "Undo my last feed cleanup" means: list the log, then reverse it with its own Approve.
- "Did it work?": a weekly read (only with the owner's yes to a schedule) compares the junk share with the read before.

## Guidance only (no automation)
- Ad interests and personalized ads: x.com/settings/your_twitter_data/twitter_interests and Privacy and safety > Ads preferences. Explain them; the owner changes them.
- Sensitive content and language settings: Privacy and safety > Content you see, and Accessibility, display and languages > Languages. Explain each setting plainly.
