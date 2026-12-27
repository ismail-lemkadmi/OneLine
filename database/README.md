# Running OneLine with MySQL

[Concepts](../docs/database/mcd.md) · [Relations](../docs/database/mld.md) · [SQL schema](migrations/001_core.sql) · [Development fixtures](seeds/development.sql)

## Start a development instance

Use MySQL 8.4 and PHP 8.4 CLI with PDO MySQL. Run commands at the repository root. Create an empty database using an account with database creation rights.

```sql
CREATE DATABASE oneline CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
```

Use an existing local database account with schema creation and data access rights on this database. Set DB_PASSWORD in the environment. The app reads environment variables directly. The examples use Bash.

```sh
export DB_HOST=127.0.0.1 DB_PORT=3306 DB_NAME=oneline DB_USER=oneline
read -rsp 'Local MySQL password ' DB_PASSWORD
export DB_PASSWORD
php database/install.php --seed
php -S 127.0.0.1:8000 -t public
```

Open [OneLine](http://127.0.0.1:8000/). The seeded home shows Pixel City with three authors, two countries and three lines. **View published lines** opens the latest 20 visible contributions. The list [updates automatically](../docs/realtime.md) and also supports manual refresh. Opening index.html without a server keeps the standalone demo.

Omit `--seed` for the schema and default badge catalog without demo accounts. Existing installations should follow the [badge](../docs/features.md), [admin](../docs/admin.md) and [write limit](../docs/security.md) upgrade guides in order, skipping migrations already applied. The installer refuses a database that already contains tables. MySQL DDL can commit one statement at a time. If installation fails, inspect the error and retry in a fresh empty database. Demo fixtures are intended only for local development. They contain no active sessions.

## Data conventions

- All connections use UTC. Use DATETIME(6) for instants. A generated DATE and a unique author/day index arbitrate competing submissions across modes and seasons.
- Unsigned BIGINT keys identify members, content and events. Choices use a poll-local position. Badge IDs and public season numbers use unsigned INT. Text uses utf8mb4. JSON holds the initial canvas descriptor.
- Generated active_slot permits multiple archived seasons and only one active season. New publications also check the opening and closing times. The PHP write path locks the season before appending a revision.
- The feed index supports season and visibility filtering. The revision primary key orders replay within a season. Inbox and session indexes support unread queries and expiration.
- The database retains hidden contributions for audit. Public reads exclude them. The aggregate country count respects the privacy setting. Anonymous work stays in the shared site without profile attribution.

## HTTP contract

GET /api.php returns the active season, stats and up to 20 recent visible lines. With no current season the response contains a null season. An unavailable database returns HTTP 503. The homepage retries loading the season.

POST /api.php accepts JSON with a Bearer session token or a session cookie plus matching Origin and X-OneLine headers. The server looks up the digest in sessions and checks expiry, revocation and member status. Client-supplied member IDs never select the author. The integration test provisions its own temporary sessions. See [GitHub sign-in](../docs/authentication.md) for session setup.

| Action | Required payload fields | Result |
| --- | --- | --- |
| publish | season, mode, source | 201 with revision number, 409 for a duplicate daily line |
| vote | poll, choice | 200 with saved flag. Choice is the position in that poll |
| moderate | report, decision, reason | 200 for hide, dismiss or undo. Requires moderator or admin |

Invalid sessions return 401. Unauthorized moderation returns 403. Invalid JSON returns 400. Business rule violations return 422. Authenticated publication writes to MySQL. Votes are stored in MySQL. See the [admin panel guide](../docs/admin.md) for staff setup.

## Repeatable checks

Create two **new empty** databases with the same utf8mb4 settings as above. Both names must end in _test. Use an isolated test account with schema creation, data access and trigger permissions for the rollback test. Keep php on PATH and enable proc_open. For the browser test install Python Playwright and Chromium.

```sh
DB_NAME=oneline_db_test php tests/database.php
DB_NAME=oneline_api_test python tests/api.py
python tests/frontend.py
```

Set CHROMIUM_PATH when using an existing Chromium executable. Each database suite installs fixtures once and leaves its results in that database. The API test starts a local PHP process on an available port and stops it on exit.
