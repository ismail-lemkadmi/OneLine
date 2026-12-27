#!/bin/sh
set -eu
: "${PORT:=8080}"
case "$PORT" in *[!0-9]*) exit 1;; esac
export PORT
if [ -z "${APP_URL:-}" ]; then
    export APP_URL="https://${RAILWAY_PUBLIC_DOMAIN:?Generate the Railway domain first}"
fi
: "${DB_HOST:?}" "${DB_NAME:?}" "${DB_USER:?}" "${DB_PASSWORD:?}"
php deploy/prepare.php
exec apache2-foreground
