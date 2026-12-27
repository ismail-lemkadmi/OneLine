<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
require_once __DIR__.'/../app/database.php';

$github = $argv[1] ?? '';
if (!preg_match('/^[1-9][0-9]{0,17}$/D',$github)) {
    throw new InvalidArgumentException('Pass the numeric GitHub ID of the project owner.');
}
$db = database();
$db->beginTransaction();
try {
    $staff = $db->query("SELECT id FROM members WHERE role='admin' FOR UPDATE")->fetchColumn();
    if ($staff) throw new RuntimeException('An administrator already exists.');
    $q = $db->prepare('SELECT id FROM members WHERE github_id=? AND enabled=1 AND onboarded_at IS NOT NULL FOR UPDATE');
    $q->execute([$github]);
    $id = $q->fetchColumn();
    if (!$id) throw new RuntimeException('No active onboarded account matches that ID.');
    $db->prepare("UPDATE members SET role='admin' WHERE id=?")->execute([$id]);
    $db->prepare("UPDATE sessions SET revoked_at=UTC_TIMESTAMP(6) WHERE member_id=? AND revoked_at IS NULL")->execute([$id]);
    $db->prepare("INSERT INTO admin_audit(actor_id,event_name,target_member,reason)
        VALUES(?,'bootstrap',?,'First administrator assigned through the server CLI')")->execute([$id,$id]);
    $db->commit();
    echo "Administrator created. Sign in again.\n";
} catch (Throwable $e) {
    $db->rollBack();
    throw $e;
}
