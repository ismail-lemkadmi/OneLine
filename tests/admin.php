<?php
declare(strict_types=1);
require __DIR__.'/../database/install.php';
require __DIR__.'/../app/models/Administration.php';
require __DIR__.'/../app/models/SeasonStore.php';

if (!str_ends_with((string)getenv('DB_NAME'),'_test')) exit(1);
$db=database();
installSchema($db,true);
function testCase(bool $ok,string $name): void {
    if (!$ok) throw new RuntimeException($name);
    echo "PASS $name\n";
}
function runAction(callable $call): mixed {
    global $db;
    $db->beginTransaction();
    try {
        $value=$call();
        $db->commit();
        return $value;
    } catch (Throwable $e) {
        $db->rollBack();
        throw $e;
    }
}
function blocked(callable $call): bool {
    try {runAction($call);} catch (LogicException $e) {return true;}
    return false;
}
$db->exec("UPDATE members SET role='admin' WHERE id=1");
$admin=new Administration($db,1);
$member=new Administration($db,2);
$mod=new Administration($db,4);
$store=new SeasonStore($db);
$read=fn($view,$search='')=>runAction(fn()=>$admin->browse($view,$search,0));
testCase(blocked(fn()=>$member->browse('overview','',0)),'ordinary member denied staff statistics');
testCase(blocked(fn()=>$mod->browse('members','',0)),'moderator denied user directory');
testCase(blocked(fn()=>$mod->memberAction(2,'ban','test')),'moderator denied bans');
testCase(blocked(fn()=>$admin->memberAction(1,'ban','test')),'self protection');
testCase($read('overview')['metrics']['pending']===2,'open counts');
testCase(count($read('members','Yuki')['rows'])===1,'member search');
testCase(count($read('lines','palm')['rows'])===1,'code search');
runAction(fn()=>$member->report(4,'Spam','Review this line'));
testCase(blocked(fn()=>$member->report(4,'Spam','')),'duplicate reports rejected');
testCase(count($read('open')['rows'])===3,'open queue');
$store->moderate(4,3,'hide','Spam');
testCase(count($read('resolved')['rows'])===1,'resolved queue');
testCase($read('overview')['metrics']['hidden']===1,'hidden count');
$store->moderate(4,3,'undo','Restored');
testCase($read('overview')['metrics']['pending']===3,'reopened');
runAction(fn()=>$admin->memberAction(2,'promote','Review team'));
testCase($member->browse('overview','',0)['metrics']['members']===4,'promoted reviewer');
runAction(fn()=>$admin->memberAction(2,'demote','Return to member'));
testCase(blocked(fn()=>$member->browse('audit','',0)),'demotion takes effect');
runAction(fn()=>$admin->plan('Test season','blank',14,'Launch test'));
testCase(blocked(fn()=>$admin->seasonAction(3,'launch','test')),'active season cannot be replaced silently');
runAction(fn()=>$admin->seasonAction(2,'archive','Complete'));
runAction(fn()=>$admin->seasonAction(3,'launch','Open'));
testCase($store->canvas()['season']['title']==='Test season','new season visible');
testCase(count($read('seasons')['rows'])===3,'seasons retained');
testCase((int)$db->query('SELECT COUNT(*) FROM threads WHERE season_id=3')->fetchColumn()===2,'new discussions ready');
testCase(count($read('audit')['rows'])===7,'combined audit log');
