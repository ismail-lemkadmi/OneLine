<?php
declare(strict_types=1);

// Only create and remove a fresh random schema on a disposable loopback server.
if (PHP_SAPI !== 'cli' || getenv('ONELINE_TEST_MYSQL') !== 'local' || $argc !== 3) {
    throw new RuntimeException('Set ONELINE_TEST_MYSQL=local for a disposable local test server.');
}
$port = (int)(getenv('DB_PORT') ?: 3306);
$db = new PDO("mysql:host=127.0.0.1;port=$port;charset=utf8mb4",
    getenv('DB_USER') ?: 'oneline_test', getenv('DB_PASSWORD') ?: '',
    [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$name = 'oneline_'.bin2hex(random_bytes(8)).'_test';
$db->exec("CREATE DATABASE `$name` CHARACTER SET utf8mb4");
try {
    putenv("DB_NAME=$name");
    putenv('DB_HOST=127.0.0.1');
    putenv('DB_PORT='.$port);
    if (!getenv('DB_USER')) putenv('DB_USER=oneline_test');
    $child = proc_open([$argv[1], $argv[2]], [STDIN,STDOUT,STDERR], $pipes);
    if (!$child) throw new RuntimeException('Test process unavailable');
    $status = proc_close($child);
} finally {
    $db->exec("DROP DATABASE `$name`");
}
exit($status);
