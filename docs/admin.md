# OneLine administration

## First administrator

1. Serve only the public directory. Configure the database and [GitHub authentication](authentication.md) for the intended APP_URL.
2. Fresh installs already include the admin_audit table. For an existing milestone 10 installation, back up the database and apply migration 003 once from the project root.

```sh
mysql -u "$DB_USER" -p "$DB_NAME" < database/migrations/003_admin.sql
```

3. Sign in with the owner's GitHub account and complete onboarding. Verify the numeric GitHub ID against the intended account. On the server, set OWNER_GITHUB_ID to that ID and run the following command with the application's database environment.

```sh
php database/bootstrap-admin.php "$OWNER_GITHUB_ID"
```

4. Sign in again. Open **Admin panel** from the menu or visit /#admin on your server. The offline demo cannot manage server data.

The command requires an active account, revokes its existing sessions and records the assignment. It refuses to run if an administrator already exists. Keep CLI and database access restricted.

## Permissions and workflow

- **Members** can report another author's line from History once per line. Include the reason for review.
- **Moderators and administrators** can review activity for the last seven UTC days, search code, open reports, compare a line with the previous visible line in the season, dismiss a report or hide the line. Open Resolved to undo a decision. Another active hide on the same line keeps it hidden. Check Audit log for recorded decisions and reasons.
- **Administrators** can grant or remove moderator access and ban or restore accounts. These changes revoke sessions. The panel protects administrator accounts and cannot create additional administrators.
- **Administrators** can plan a season with a city or blank starting canvas and a duration of 1 to 365 days. Archive the current season before launching another. Archiving ends publishing for that season. Launch creates its community discussions.

## Tests

Use two separate empty MySQL test databases with the application's DB credentials. Both suites install fixtures. The browser suite also needs Python Playwright and Chromium.

```sh
DB_NAME=oneline_admin_test php tests/admin.php
DB_NAME=oneline_browser_test python tests/admin.py
```
