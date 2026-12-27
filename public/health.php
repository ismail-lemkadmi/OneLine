<?php
declare(strict_types=1);
require_once __DIR__.'/../app/http.php';
require_once __DIR__.'/../app/database.php';
header('Cache-Control: no-store');
header('Content-Type: application/json');
try {
    database()->query('SELECT 1 FROM seasons LIMIT 1');
    echo '{"ready":true}';
} catch (Throwable $e) {
    http_response_code(503);
    echo '{"ready":false}';
}
