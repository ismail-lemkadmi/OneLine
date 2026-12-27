<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/../database/install.php';
require_once __DIR__.'/../app/auth.php';
appOrigin();
for ($attempt=0; ; $attempt++) {
    try {
        $db=database();
        break;
    } catch (PDOException $error) {
        if ($attempt>=29) {
            fwrite(STDERR, "Database unavailable. Check private connection settings.\n");
            exit(1);
        }
        sleep(2);
    }
}
if ((int)$db->query("SELECT GET_LOCK('oneline_setup',30)")->fetchColumn()!==1) exit(1);
try {
    if (!$db->query('SHOW TABLES')->fetchColumn()) {
        installSchema($db,false);
        $db->beginTransaction();
        $db->exec("INSERT INTO seasons(number,title,canvas,starts_at,ends_at,status)
            VALUES(1,'Pixel City',JSON_OBJECT('template','city'),UTC_TIMESTAMP(6),
            UTC_TIMESTAMP(6)+INTERVAL 30 DAY,'active')");
        $season=$db->lastInsertId();
        $insert=$db->prepare('INSERT INTO threads(season_id,category,title) VALUES(?,?,?)');
        $insert->execute([$season,'discussion','What should we build next?']);
        $insert->execute([$season,'ideas','Pitch a season']);
        $db->commit();
    }
    foreach (['members','seasons','sessions','admin_audit','write_limits','threads','badges'] as $table) {
        $db->query("SELECT 1 FROM $table LIMIT 0");
    }
    echo "OneLine schema ready.\n";
} finally {
    if ($db->inTransaction()) $db->rollBack();
    $db->query("SELECT RELEASE_LOCK('oneline_setup')");
}
