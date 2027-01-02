# Reference moved from the xpc-fast-lane-setup skill (1.2.56; same rules, read and follow them)

The xpc-fast-lane-setup skill points here for the sections below. Everything here is binding exactly as it was in the skill. Safety gates that must stay in view (approval, typed confirm, money-at-risk, account checks, stop conditions, pacing limits) stay in the skill itself.

<!-- from xpc-fast-lane-setup, lines 29-37 -->
### Manual-steps fallback
If they prefer to click themselves, the Page's I'll do it myself panel shows these steps; send only an **I'm done** tap card and wait. Never ask them to paste keys; when the app is ready, start the PKCE flow with them,.

1. Open `https://console.x.com` and sign in.
2. Accept X's developer terms if asked.
3. Create a project and an app (or open an existing one).
4. Open the app, then the Settings button at the top right (Authentication settings): Native App, callback `http://127.0.0.1:18787/callback`, website `https://x.com`. Save only when you mean to. Scopes are picked when you approve access.
5. Add a card or credits in the X developer console.
6. Tell the bot you're done. It runs the sign-in prompt and saves the tokens to your vault. You can revoke the app anytime in X settings.

## OAuth details

<!-- from xpc-fast-lane-setup: OAuth details -->
Apps created on or after 1 Dec 2026 use OAuth 2.0 with PKCE (the only guided path). App type is Native App (public client; PKCE uses no secret). Callback is `http://127.0.0.1:18787/callback` (exact match, no trailing slash). Scopes: `tweet.read`, `tweet.write`, `users.read`, `offline.access`. Access tokens last 2 hours. Refresh tokens rotate (single-use, about 6 months) and must be re-saved to the vault after every refresh. Never print them. Opt-in extras (unfollow, unrepost, bookmarks, lists, unlike) need more scopes: `oauth start --lanes …` (Fast-lane extras playbook), only when the owner turns one on.
