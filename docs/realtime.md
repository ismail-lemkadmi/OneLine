# OneLine real-time updates

Open [Playground](http://127.0.0.1:8000/#playground) and [Shared site](http://127.0.0.1:8000/#watch) in separate windows after [starting PHP and MySQL](../database/README.md). Publish a line in one window. The other window should show the change without a reload. Home totals and Published lines also follow the open season.

## Connection indicator

| Label | Behavior |
| --- | --- |
| Live | A server-sent events connection watches for committed revisions. The server checks MySQL every 750 ms. |
| Auto | The browser checks a small JSON checkpoint every two seconds. This is the default with the single-worker PHP development server. |
| Syncing | The first snapshot is loading. |
| Retrying | A request failed. The client retries snapshots and falls back to checkpoint requests when a stream fails. |
| Offline | The browser lost connectivity. Reconnecting checks the current season again. |

These intervals are targets. Actual delay depends on server load, network and browser scheduling. File previews stay offline.

## Server setup

The ordinary PHP development command uses Auto so a long request cannot monopolize its one worker. On a Unix development host with PHP worker support, use the following command to test Live with a few tabs. Keep the [database and sign-in variables](authentication.md) configured.

```sh
PHP_CLI_SERVER_WORKERS=8 ONELINE_SSE=1 php -S 127.0.0.1:8000 -t public
```

PHP-FPM uses streaming by default. Disable reverse proxy buffering and compression for /events.php and allow a read timeout longer than 20 seconds. Each stream holds one PHP worker and one database connection. Reserve capacity for normal requests and writes. Set ONELINE_SSE=0 for a small worker pool. For a larger audience, move the shared revision check to a dedicated broadcaster before scaling up.

## Data and recovery

The public endpoint emits only a checkpoint made from the active season ID, highest committed revision, season day and UTC day. A closed season emits a closed marker. No draft, source text, account ID or session token travels in the stream. A fresh connection always receives the current checkpoint. The stream sends a heartbeat every five seconds and renews after about 20 seconds.

A changed checkpoint triggers a fresh visible snapshot. This also covers hides, restores and season transitions. Intermediate events can be coalesced because the snapshot includes all visible lines in order. The client serializes reads, retries failures and releases subscriptions when navigating away. The canvas replaces the shared layer while preserving the input, selection and local preview. If someone publishes while you are editing, review the changed site before submitting. The server still rejects stale revisions.

## Automated verification

Use the [database test prerequisites](../database/README.md) on a Unix host. Each command needs a different empty database ending in _test.

```sh
DB_NAME=oneline_stream_test python tests/realtime.py
TEST_POLL=1 DB_NAME=oneline_poll_test python tests/realtime.py
```

The tests run two browser contexts, check private draft isolation and cursor selection, hide and restore a contribution, disconnect one viewer, publish during the outage, reconnect, verify the homepage and publication feed, then close and reopen the season. The separate playground suite covers authenticated publishing and stale-preview recovery.
