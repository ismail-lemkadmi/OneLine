<?php
declare(strict_types=1);
require __DIR__.'/../database/install.php';
require __DIR__.'/../app/models/Features.php';
require __DIR__.'/../app/auth.php';
function checkFeature(bool $ok,string $case): void {
    if (!$ok) throw new RuntimeException($case);
    echo "PASS $case\n";
}
if (!str_ends_with((string)getenv('DB_NAME'),'_test')) exit(1);
$db=database();
installSchema($db,true);
$first=new Features($db,1);
$second=new Features($db,2);
$guest=new Features($db,null);
$store=new SeasonStore($db);
checkFeature($first->profile()['metrics']['xp']===20,'profile counts both seasons');
checkFeature(count($guest->seasons())===2,'museum');
checkFeature(count($guest->history(1)['lines'])===1,'archive');
checkFeature(count($guest->rankings(0,'global')['rows'])===3,'current rankings');
checkFeature(count($first->rankings(0,'country')['rows'])===2,'country');
checkFeature(count($guest->community()['polls'][0]['choices'])===2,'poll');
$db->beginTransaction();
$first->post(1,'Hello @Yuki @2');
$first->react(2,true);
$first->react(2,true);
$db->commit();
checkFeature(count($second->notifications())===2,'one like and one mention');
$first->markRead($second->notifications()[0]['id']);
checkFeature(!$second->notifications()[0]['read_at'],'inbox ownership');
$second->markRead(null);
checkFeature((bool)$second->notifications()[0]['read_at'],'read all');
checkFeature($second->profile()['metrics']['likes']===1,'like count');
$db->exec('UPDATE preferences SET mute_mentions=1,hide_country=1,hide_work=1 WHERE member_id=2');
$first->post(1,'Muted @Yuki');
checkFeature(count($second->notifications())===2,'muted mention');
checkFeature($guest->history(2)['lines'][0]['author']==='Anonymous','hidden attribution');
checkFeature(count($guest->rankings(0,'global')['rows'])===2,'ranking privacy');
$store->moderate(4,1,'hide','test');
checkFeature(count($guest->history(2)['lines'])===2,'hidden history');
checkFeature(count($guest->rankings(0,'global')['rows'])===1,'hidden ranking');
$store->publish(4,2,'HTML','<p>Hello!</p>');
$fourth=new Features($db,4);
checkFeature($fourth->profile()['metrics']['streak']===1,'UTC streak');
checkFeature($fourth->notifications()[0]['kind']==='award','automatic award');
checkFeature(count($fourth->profile()['badges'])===5,'badge catalogue');

foreach ([1,2] as $n) {
    $db->beginTransaction();
    $first->syncProgress();
    $db->commit();
}
checkFeature(count(array_filter($first->notifications(),fn($n)=>$n['kind']==='reminder'))===1,'daily reminder deduplicated');
for ($days=2;$days<=10;$days++) {
    $db->prepare("INSERT INTO contributions(member_id,season_id,mode,source,published_at)
        VALUES(4,1,'HTML','<p>Fixture</p>',UTC_DATE()-INTERVAL ? DAY)")->execute([$days]);
}
Progress::unlock($db,4,true);
checkFeature($fourth->profile()['metrics']['level']===2,'level from visible XP');
checkFeature($fourth->notifications()[0]['kind']==='level','level notification');
