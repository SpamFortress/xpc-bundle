# Free-lane browser delete brief (1.2.26)

Loaded by XPC paced delete before any Free-lane browser delete. Sha-pinned with the bundle; the skill's gates (Approve, check-before-click, Hard stops, the daily budget) always win. Written from the 2026-12-06 live test, where a helper left only about 13 s between two items and one reply page offered the parent post's menu first.

## The bot times the gap, never the helper
- One item per helper dispatch. Never hand a browser helper a list with "wait 15–25 s between them"; it may not wait.
- Before each dispatch, run `python3 <home>/scripts/xpc_core.py pace-gap --last <resume marker last_action_at> --sleep`. It waits out a random 15–25 s target measured from the last confirmed action (deletes, undo-reposts, unlikes, retries, browser proof checks), then prints `{"wait_s": …}`. A garbled last-action time waits the full gap (never proceeds at once). Never dispatch the next item before it returns.
- After a confirmed action, write `last_action_at` (ISO time) to the resume marker. A Soft failure's longer gap (× 1.5, max 15 min) is on top of this, never instead of it.

## Brief text for one item (copy, fill the brackets)
> Open [status URL] in the signed-in browser. If the page says the post doesn't exist, report `already_gone` and click nothing. Otherwise find the article whose author handle is @[owner handle] and whose link is /status/[id] (on a reply page this is NOT the first article: the parent post is shown above it). Open the More (⋯) menu inside that article only, choose Delete, confirm Delete, reload the URL and report `gone` or `still_visible`. Never open the More menu of any other article. If you see a login wall, captcha, lock, "unusual activity" or any verification prompt, stop at once and report it. Do only this one item.

## Reply pages
- X shows the parent post (and sometimes more of the thread) above the owner's reply. The parent's More menu has no Delete for the owner, but other items (Mute, Block, Report) are one click from a mistake.
- Target the article whose time link is `/[owner handle]/status/[id]` (the approved id), never "the first More button".
- If no article on the page matches the owner's handle and id, report `not_found_on_page` (Soft); never fall back to another article.
