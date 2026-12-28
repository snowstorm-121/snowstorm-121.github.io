# Homepage GitHub sign-in

Snowstorm Homepage uses the GitHub OAuth web flow with PKCE. The exact redirect URL is
`https://snowstorm-121.github.io/`. Keep wildcard redirects and device flow disabled.
The public client ID lives in wrangler.toml. Never add the client secret to Pages or Git.

From this directory, use Wrangler 4 with the Cloudflare account owning
`2971234387.workers.dev`. On first setup, run `wrangler d1 create snowstorm-auth`
and set database_id to its UUID. Never bind the visitor counter database.

```sh
wrangler d1 migrations apply snowstorm-auth --remote
wrangler deploy
wrangler secret put GITHUB_CLIENT_SECRET
curl -i -H 'Origin: https://snowstorm-121.github.io' https://snowstorm-auth.2971234387.workers.dev/config
```

Enter the secret at the hidden prompt. Verify the config returns 200 and only the public client ID before publishing the login button. Test sign-in, refresh and sign-out from the homepage.

The worker discards GitHub credentials after fetching the public identity. The tab keeps a site session token in sessionStorage. D1 stores its hash, GitHub ID, login and 12-hour expiry. Logout deletes the session. Expired sessions are rejected and cleaned up on the next successful sign-in. This identity grants no journal access.

## Public article discussions

The worker bundles `assets/archive-index.json` at deployment. After adding, moving or retiring public articles, regenerate the index and redeploy this worker before publishing the new pages. Keep private journal entries out of the index. Use the canonical decoded article path as the thread key. URL changes do not migrate discussions automatically.

Anyone can read comments and aggregate like counts. A valid site session is required to write. Comments are public plain text with a GitHub ID, username and timestamp. The author and site owner can delete a comment. The site owner is identified by numeric GitHub ID in `src/discussion.mjs`. Likes retain the GitHub ID until removed. The last posting time per GitHub ID is retained for throttling even after deletion.

Replies share the comment cooldown and quote only the immediate parent. Deleting a comment removes its likes. Its replies keep the parent ID but no copy of the deleted text or username. Comment likes are separate from article likes and cannot be applied to one's own posts.

Apply `0002_discussion.sql` and `0003_replies.sql` with the migration command above before deploying. Test writes against local D1 only. A read-only production check is

```sh
curl -fsS -H 'Origin: https://snowstorm-121.github.io' 'https://snowstorm-auth.2971234387.workers.dev/discussion?article=/research/tooltune/'
```
