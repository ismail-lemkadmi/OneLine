<?php
declare(strict_types=1);

require_once __DIR__.'/../app/database.php';
ini_set('display_errors','0');
header('Cache-Control: no-store, no-transform');
header('X-Content-Type-Options: nosniff');
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    http_response_code(405);
    exit;
}

// Publish only a public invalidation key. Clients fetch the canonical visible snapshot.
// Each read is a new autocommit statement, so uncommitted changes cannot be seen.
function checkpoint(PDOStatement $query): string
{
    $query->execute();
    $row = $query->fetch();
    $query->closeCursor();
    return $row ? implode('-', [$row['id'], $row['seq'], $row['day_no'], $row['utc_day']]) : 'closed';
}

try {
    $db = database();
    $query = $db->prepare("SELECT s.id, COALESCE((SELECT MAX(r.seq) FROM revisions r
        WHERE r.season_id=s.id),0) AS seq, TIMESTAMPDIFF(DAY,s.starts_at,UTC_TIMESTAMP(6)) AS day_no,
        TO_DAYS(UTC_DATE()) AS utc_day FROM seasons s WHERE s.active_slot=1
        AND s.starts_at<=UTC_TIMESTAMP(6) AND s.ends_at>UTC_TIMESTAMP(6)");
    $key = checkpoint($query);
    if (isset($_GET['poll'])) {
        header('Content-Type: application/json');
        echo json_encode(['key'=>$key]);
        exit;
    }

    header('Content-Type: text/event-stream; charset=utf-8');
    header('X-Accel-Buffering: no');
    // A long-lived request would block a single-worker development server.
    $setting = getenv('ONELINE_SSE');
    if ($setting === '0' || (PHP_SAPI === 'cli-server' && $setting !== '1')) {
        echo "event: polling\ndata: $key\n\n";
        exit;
    }

    ini_set('zlib.output_compression','0');
    while (ob_get_level() && ob_end_clean()) {}
    echo "retry: 1000\n\n";
    $last = null;
    $end = microtime(true) + 20;
    $heartbeat = 0;
    do {
        $now = microtime(true);
        if ($last !== $key || $now >= $heartbeat) {
            $event = $last === $key ? 'heartbeat' : 'revision';
            echo "event: $event\nid: $key\ndata: $key\n\n";
            flush();
            $last = $key;
            $heartbeat = $now + 5;
        }
        if (connection_aborted()) break;
        usleep(750000);
        $key = checkpoint($query);
    } while (microtime(true) < $end);
    echo "event: renew\ndata: $key\n\n";
    flush();
} catch (Throwable $e) {
    if (!headers_sent()) http_response_code(503);
}
