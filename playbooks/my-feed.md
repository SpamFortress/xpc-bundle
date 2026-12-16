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

## Protect list in every lane
- The protect list also joins the unfollow and follower lanes' keep list: `unfollow-preview ... --feed-store state/analytics` and the same for follower-preview (they report feed_protect).
- likes-topic-preview skips likes on contest and giveaway posts (protected_skipped). Entries can depend on them.

## Undo log and interruptions
- `feed-undo-log --list` shows entries not yet reversed. After a reversal's own Approve ran, mark it: `--undone <at>`. An entry is never reversed twice.
- A retried or resumed step with the same action and items within 24 hours is logged once ("already": true).
- A feed step never starts while a delete batch is running, in flight, cooling off or in a proof check (the same busy list as updates). A slowdown, lock or verification stop pauses every lane. Log only what actually ran.
