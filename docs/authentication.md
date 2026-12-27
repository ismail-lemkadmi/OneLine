# GitHub sign-in for OneLine

## Enable locally

1. Follow the [database setup](../database/README.md). Use the seeded local database to try publishing.
2. Open [New GitHub OAuth App](https://github.com/settings/applications/new) in the account that will own the app. Use **OneLine Local** as the name. Set the homepage to `http://127.0.0.1:8000` and the authorization callback to `http://127.0.0.1:8000/oauth.php`.
3. Generate a client secret. Keep both values in the PHP server environment. The app reads environment variables directly. Never put a client secret in JavaScript, a URL, a screenshot, repository files or chat.
4. Start PHP at the project root with the database variables set. The Bash commands below keep the secret out of shell history.

```bash
export APP_URL=http://127.0.0.1:8000
read -rp 'GitHub client ID ' GITHUB_CLIENT_ID
read -rsp 'GitHub client secret ' GITHUB_CLIENT_SECRET
export GITHUB_CLIENT_ID GITHUB_CLIENT_SECRET
php -S 127.0.0.1:8000 -t public
```

Open [Sign in](http://127.0.0.1:8000/#signin) using that exact hostname. Choose **Continue with GitHub**. Complete onboarding once, refresh the dashboard, publish a test line, sign out and sign in again. Expect one member with the same display name and no second daily allowance. Check that cancelling at GitHub returns to sign-in.

## Server requirements

- PHP 8.4 with PDO MySQL, writable PHP session storage, OpenSSL, a trusted CA store and HTTPS streams enabled via allow_url_fopen. Permit outbound HTTPS to github.com and api.github.com.
- Serve only public/ at the root of the origin. Use a separate production OAuth app with the production HTTPS origin and the same /oauth.php path. APP_URL has no path, query or fragment. The application accepts plain HTTP only on localhost and 127.0.0.1.
- Keep query strings on OAuth callbacks, authorization headers and cookie values out of access logs. Use shared PHP session storage across multiple web nodes. The PHP development server is for local testing only.
- For the current badge catalog see the [migration notes](features.md). Never install sample accounts in production.

## Flow

The [GitHub authorization flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) uses a one-time state and PKCE S256. The temporary flow lasts ten minutes. OneLine requests no extra scopes, reads the authenticated user ID and login, and discards the provider token. The GitHub ID identifies a member across renames.

New accounts receive the member role and default preferences. Each successful login rotates the browser session. The cookie is HttpOnly, SameSite Lax and Secure on HTTPS. The database holds the session digest. Sessions expire after seven days and sign-out revokes the current session. Disabling a member denies access. Browser writes require a matching Origin and X-OneLine header. The bearer API remains available for existing clients.

The public demo runs separately when index.html opens as a file. Demo identities have no server access. On HTTP, personal screens require a session. Moderator and admin roles can open the moderation preview. The PHP API checks reviewer privileges independently. Community posts and votes use the session. The moderation UI remains a preview.

## Verification

With a fresh database ending in _test, set DB_NAME to that database and run the following from the project root with Python Playwright and Chromium installed.

```bash
DB_NAME=oneline_auth_test python tests/auth.py
```

The test uses temporary PHP session storage, MySQL and Chromium. A test-only PHP router substitutes the external token exchange and identity lookup. The test verifies the authorization URL and PKCE challenge, cancellation, invalid state, callback replay, registration, repeat login, protected routes, cookie writes, logout, disabled accounts and expiry. Real provider consent and token exchange require the configured application and a live smoke test.
