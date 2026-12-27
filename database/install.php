<?php
declare(strict_types=1);
require_once __DIR__.'/../app/database.php';

function installSchema(PDO $db, bool $seed): void
{
    if ($db->query('SHOW TABLES')->fetchAll()) {
        throw new RuntimeException('Use an empty database. No existing tables were changed.');
    }
    $scripts = [__DIR__.'/migrations/001_core.sql', __DIR__.'/migrations/002_badges.sql', __DIR__.'/migrations/003_admin.sql', __DIR__.'/migrations/004_write_limits.sql'];
    if ($seed) {
        $scripts[] = __DIR__.'/seeds/development.sql';
    }
    foreach ($scripts as $path) {
        // Drain all statement results so a later SQL error cannot be missed.
        $db->setAttribute(PDO::ATTR_EMULATE_PREPARES, true);
        $result = $db->query(file_get_contents($path));
        while ($result->nextRowset()) {}
        $result->closeCursor();
        $db->setAttribute(PDO::ATTR_EMULATE_PREPARES, false);
    }
}

if (PHP_SAPI === 'cli' && realpath($argv[0]) === __FILE__) {
    installSchema(database(), in_array('--seed', $argv, true));
    echo "OneLine database installed.\n";
}
