# Security and regression checks

## Upgrading milestone 11

Back up the database. Apply [migration 004](../database/migrations/004_write_limits.sql) once **before** deploying the updated PHP files. Fresh installs already include this table.

```sh
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p "$DB_NAME" < database/migrations/004_write_limits.sql
```

Application writes require JSON objects. The session endpoint accepts up to 4096 bytes and other write endpoints accept 8192. Media type errors return 415 and oversized requests return 413. Cookie writes require the configured origin and X-OneLine header. The API also accepts explicit bearer sessions.

A fixed UTC minute allows 60 authenticated write attempts per account across sessions and endpoints. Rejected submissions can consume budget. Excess requests receive 429 with Retry-After in seconds. Reads, OAuth and logout remain available. The daily publication rule still applies independently.

## Local verification

Use a **disposable local MySQL server** on 127.0.0.1. Set DB_PORT, DB_USER and DB_PASSWORD for a test account with privileges to create, populate, trigger and drop temporary oneline_*_test schemas. Keep these privileges separate from the runtime account. Each suite creates a random schema and removes it on normal exit or test failure.

Install PHP 8.4 CLI with PDO MySQL and proc_open, Node.js, Bash, Python with Playwright and Chromium. Use Linux for multi-worker SSE. Set CHROMIUM_PATH when using an external Chromium executable.

```sh
ONELINE_TEST_MYSQL=local bash tests/check.sh
```

The runner stops on failure. A custom TEST_DB_RUNNER executable can provision an isolated test database and invoke the supplied command instead. Set TEST_POLL=1 for the polling transport.

| Area | Automated coverage |
| --- | --- |
| Interface | All 18 offline routes at 360 and 1040 px, overflow, keyboard skip and menu navigation, editor validation |
| Data | Concurrent edits, rollback, daily quota, stale revisions, hidden content, voting and privacy |
| Identity | Local OAuth fixture, state, PKCE, expiry, sign-out, account restrictions and request origin |
| Staff | Reports, role boundaries, session revocation, visibility, audit and season lifecycle |
| Live views | Two browser sessions, private drafts, reconnect and season changes |
| HTTP | Response headers, JSON type and size, error format, per-account throttling and logout |

## Deployment checks

- Serve only public/ over HTTPS. Set APP_URL to the exact public origin. Keep PHP errors private and exclude credentials, authorization headers, cookies and OAuth callback queries from logs.
- Set X-Frame-Options to DENY and send Content-Security-Policy with frame-ancestors 'none' on the HTML response at the web server. The HTML meta policy limits scripts to same-origin files and allows inline styles for canvas rendering. Framing protection requires an HTTP header.
- Limit body size, anonymous traffic, OAuth requests and concurrent event streams at the edge. Verify HTTPS cookies, real GitHub callback and SSE buffering on the deployed host.
- Exclude development fixtures. Follow [administrator setup](admin.md) with the verified owner ID. Check backup restoration and revoke test sessions before launch.
- Check keyboard focus and screen-reader announcements on target devices. Chromium regression coverage alone cannot establish accessibility conformance or guarantee security.
