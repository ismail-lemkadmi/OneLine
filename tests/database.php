<?php
declare(strict_types=1);
require __DIR__.'/../database/install.php';
require __DIR__.'/../app/models/SeasonStore.php';

function verify(bool $ok, string $name): void
{
    if (!$ok) {
        throw new RuntimeException($name);
    }
    echo "PASS $name\n";
}

function rejects(callable $fn, int $code = 0): bool
{
    try {
        $fn();
    } catch (DomainException $e) {
        return $code === 0;
    } catch (PDOException $e) {
        if ($e->errorInfo[1] === $code) return true;
        throw $e;
    }
    return false;
}

if (!str_ends_with((string)getenv('DB_NAME'),'_test')) {
    throw new RuntimeException('Use a new database ending in _test');
}
$db = database();
$store = new SeasonStore($db);
if (isset($argv[1])) {
    echo "ready\n";
    fgets(STDIN);
    echo rejects(fn()=>$store->publish((int)$argv[1],2,'HTML','<p>Concurrent</p>'),1062) ? 'duplicate' : 'saved';
    exit;
}

function race(array $members): array
{
    $workers = [];
    foreach ($members as $id) {
        $proc = proc_open(['php',__FILE__,(string)$id],[['pipe','r'],['pipe','w'],STDERR],$pipes);
        $workers[] = [$proc,$pipes];
    }
    foreach ($workers as [,$pipes]) {
        if (trim(fgets($pipes[1])) !== 'ready') throw new RuntimeException('Worker startup');
    }
    foreach ($workers as [,$pipes]) fclose($pipes[0]);
    $out = [];
    foreach ($workers as [$proc,$pipes]) {
        $out[] = stream_get_contents($pipes[1]);
        fclose($pipes[1]);
        if (proc_close($proc)) throw new RuntimeException('Worker failed');
    }
    sort($out);
    return $out;
}

installSchema($db,true);
$scalar = fn($sql)=>$db->query($sql)->fetchColumn();
verify(count($db->query('SHOW TABLES')->fetchAll())===20,'20 tables');
verify($scalar("SELECT COUNT(*) FROM information_schema.referential_constraints WHERE constraint_schema=DATABASE()")>=29,'foreign keys');
verify($store->overview()['stats']['total']===3,'seeded active season');
verify(rejects(fn()=>$db->exec('INSERT INTO reactions VALUES(1,999,NOW())'),1452),'invalid FK');
verify(rejects(fn()=>$db->exec('INSERT INTO reactions VALUES(2,4,NOW())'),1062),'duplicate like');
verify(rejects(fn()=>$db->exec("UPDATE seasons SET status='active' WHERE id=1"),1062),'single active season');
verify(rejects(fn()=>$store->publish(1,1,'HTML','<p>Test</p>')),'archived season');
verify(rejects(fn()=>$store->publish(1,2,'HTML',"<p>a\nb</p>")),'multiline');
verify(rejects(fn()=>$store->publish(1,2,'HTML','<script>unsafe</script>')),'unsupported syntax');
verify(rejects(fn()=>$store->publish(1,2,'HTML','<p>'.str_repeat('a',194).'</p>')),'over 200');
$db->beginTransaction();
$db->exec("INSERT INTO contributions(member_id,season_id,mode,source,published_at) VALUES
    (1,1,'HTML','<p>A</p>','2020-01-01 23:59:59'),(1,2,'HTML','<p>B</p>','2020-01-02 00:00:00')");
verify(rejects(fn()=>$db->exec("INSERT INTO contributions(member_id,season_id,mode,source,published_at)
    VALUES(1,1,'CSS','color: #ffffff;','2020-01-02 12:00:00')"),1062),'UTC boundary and cross-season quota');
$db->rollBack();
$db->exec("CREATE TRIGGER fail_revision BEFORE INSERT ON revisions FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='test'");
verify(rejects(fn()=>$store->publish(1,2,'HTML','<p>Test</p>'),1644),'forced revision failure');
$db->exec('DROP TRIGGER fail_revision');
verify($scalar('SELECT COUNT(*) FROM contributions')===4,'publication rolled back');
verify(race([1,1])===['duplicate','saved'],'simultaneous same author');
verify(race([2,3])===['saved','saved'],'simultaneous different authors');
verify($scalar('SELECT MAX(seq) FROM revisions WHERE season_id=2')===6,'revision order');
$store->vote(1,1,1);
$store->vote(1,1,2);
verify($scalar('SELECT position FROM votes WHERE member_id=1')===2,'vote replacement');
verify(rejects(fn()=>$store->vote(1,1,999),1452),'invalid choice');
$db->exec('UPDATE polls SET closes_at=UTC_TIMESTAMP() WHERE id=1');
verify(rejects(fn()=>$store->vote(1,1,1)),'closed poll');
verify(rejects(fn()=>$store->moderate(1,1,'hide','test')),'role check');
$store->moderate(4,1,'hide','test');
$store->moderate(4,2,'hide','test');
$store->moderate(4,1,'undo','test');
verify($store->overview()['stats']['total']===5,'second hide still effective');
verify(!in_array('color: #3344ff;',array_column($store->overview()['recent'],'source')),'hidden line omitted');
$store->moderate(4,2,'undo','test');
verify($store->overview()['stats']['total']===6,'visibility restored');
verify($scalar("SELECT GROUP_CONCAT(kind ORDER BY seq) FROM revisions WHERE decision_id IS NOT NULL")==='hide,restore','only effective changes recorded');
verify(rejects(fn()=>$store->moderate(4,2,'undo','test')),'no duplicate undo');
$canvas = $store->canvas();
verify($canvas['revision']===8 && count($canvas['lines'])===6,'canvas includes restored lines in original order');
verify(array_column($canvas['lines'],'seq')===[1,2,3,4,5,6],'replay order');
verify(rejects(fn()=>$store->publish(4,2,'HTML','<p>Retry</p>',6)),'reject stale draft');
verify($store->publish(4,2,'HTML','<p>Retry</p>',8)===9,'stale draft used no allowance');
$store->moderate(4,1,'hide','visibility');
verify(!in_array('color: #3344ff;',array_column($store->canvas()['lines'],'source')),'canvas omits hidden code');
$db->exec("UPDATE seasons SET status='archived' WHERE id=2");
verify($store->canvas()===['season'=>null],'closed season has no active canvas');
