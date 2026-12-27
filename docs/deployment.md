# Railway deployment

Use one web service from the main branch and one private MySQL 8.4 service with persistent storage. Keep the workspace on Free. Check remaining credits and storage before launch. A sleeping instance may take time to wake.

Generate the web domain. Keep a single web replica for the OAuth session. For a database service named MySQL, set these references in the web service.

```dotenv
DB_HOST=${{MySQL.MYSQLHOST}}
DB_PORT=${{MySQL.MYSQLPORT}}
DB_NAME=${{MySQL.MYSQLDATABASE}}
DB_USER=${{MySQL.MYSQLUSER}}
DB_PASSWORD=${{MySQL.MYSQLPASSWORD}}
ONELINE_SSE=0
```

The entrypoint uses HTTPS and RAILWAY_PUBLIC_DOMAIN unless APP_URL is set. Register that exact origin with GitHub and append /oauth.php for the callback. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET as runtime variables. Keep secrets out of source control. Polling avoids holding Apache workers open on a small instance.

On an empty dedicated database the first start installs the schema and opens Pixel City for 30 days. Existing data is preserved. Back up and apply missing migrations before redeploying an older database. A failed partial installation requires inspection.

Check /health.php, /api.php and /session.php on the generated domain. Verify configured is true, sign in and finish onboarding. Follow [admin setup](admin.md) inside the web service shell. Check publishing, visibility from a second browser, and persistence after redeploy. Roll back to a compatible previous deployment if necessary. Never reset a live database to fix a startup failure.
