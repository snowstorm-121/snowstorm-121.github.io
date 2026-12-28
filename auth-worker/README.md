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
