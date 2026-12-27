#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for source in app/*.php app/models/*.php database/*.php public/*.php tests/*.php; do
    php -l "$source" >/dev/null
done
for source in public/js/*.js; do node --check "$source"; done
echo "PASS PHP and JavaScript syntax"
python tests/frontend.py
python tests/invite.py
runner=(php tests/isolated.php)
if [[ -n "${TEST_DB_RUNNER:-}" ]]; then runner=("$TEST_DB_RUNNER"); fi
for suite in database features admin; do
    echo "Running $suite.php"
    "${runner[@]}" php "tests/$suite.php"
done
for suite in api auth features playground realtime admin security; do
    echo "Running $suite.py"
    "${runner[@]}" python "tests/$suite.py"
done
