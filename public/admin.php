<?php
declare(strict_types=1);
require_once __DIR__.'/../app/auth.php';
require_once __DIR__.'/../app/models/Administration.php';
ini_set('display_errors','0');
header('Cache-Control: no-store');
header('Content-Type: application/json; charset=utf-8');

try {
    $db=database();
    $member=currentMember($db,getenv('APP_URL') ? browserToken() : '');
    if (!$member || !$member['setup']) {
        http_response_code(401);
        exit('{"error":"Sign in first."}');
    }
    $admin=new Administration($db,(int)$member['id']);
    if ($_SERVER['REQUEST_METHOD']==='GET') {
        $page=filter_var($_GET['page'] ?? 0,FILTER_VALIDATE_INT);
        $search=$_GET['search'] ?? '';
        if ($page===false || $page<0 || $page>1000000 || !is_string($search) || strlen($search)>400)
            throw new InvalidArgumentException();
        $db->beginTransaction();
        $result=$admin->browse($_GET['view'] ?? 'overview',trim($search),$page);
    } elseif ($_SERVER['REQUEST_METHOD']==='POST') {
        verifyBrowserWrite();
        $input=json_decode(file_get_contents('php://input',false,null,0,8192),true,8,JSON_THROW_ON_ERROR);
        $event=$input['action'] ?? '';
        $id=$input['id'] ?? 0;
        $reason=trim($input['reason'] ?? '');
        if (!is_int($id) || ($event!=='plan' && $id<1) || !preg_match('/^.{1,500}$/usD',$reason)) {
            throw new InvalidArgumentException();
        }
        $db->beginTransaction();
        match ($event) {
            'report'=>$admin->report($id,$reason,$input['details'] ?? ''),
            'ban','unban','promote','demote'=>$admin->memberAction($id,$event,$reason),
            'plan'=>$admin->plan($input['title'] ?? '',$input['template'] ?? '',$input['days'] ?? 0,$reason),
            'launch','archive'=>$admin->seasonAction($id,$event,$reason),
            default=>throw new InvalidArgumentException()
        };
        $result=['saved'=>true];
    } else {
        http_response_code(405);
        exit;
    }
    $db->commit();
    echo json_encode($result,JSON_THROW_ON_ERROR);
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    [$code,$message]=match(true) {
        $e instanceof DomainException=>[403,'Operation not permitted.'],
        $e instanceof InvalidArgumentException,$e instanceof JsonException,$e instanceof TypeError=>[422,'Check the fields or refresh this view.'],
        $e instanceof LogicException=>[409,$e->getMessage()],
        $e instanceof PDOException && ($e->errorInfo[1] ?? null)===1062=>[409,'State changed. Refresh and retry.'],
        default=>[503,'Service unavailable. Please retry.']
    };
    http_response_code($code);
    echo json_encode(['error'=>$message]);
}
