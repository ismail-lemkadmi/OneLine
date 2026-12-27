<?php
declare(strict_types=1);
require_once __DIR__.'/../app/auth.php';
require_once __DIR__.'/../app/models/Features.php';

ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function featureId(mixed $id): int
{
    if (!is_int($id) || $id<1) throw new InvalidArgumentException();
    return $id;
}

try {
    $db=database();
    $token=getenv('APP_URL') ? browserToken() : '';
    $member=currentMember($db,$token);
    $viewer=($member['setup'] ?? false) ? (int)$member['id'] : null;
    $features=new Features($db,$viewer);
    if ($_SERVER['REQUEST_METHOD']==='GET') {
        $season=(int)($_GET['season'] ?? 0);
        $db->beginTransaction();
        $result=match($_GET['view'] ?? '') {
            'profile'=>$features->profile(),
            'museum'=>$features->seasons(),
            'history'=>$features->history($season),
            'leaderboard'=>$features->rankings($season,(string)($_GET['filter'] ?? 'global')),
            'community'=>$features->community(),
            'notifications'=>$features->notifications(),
            default=>throw new InvalidArgumentException()
        };
        $db->commit();
    } elseif ($_SERVER['REQUEST_METHOD']==='POST') {
        $id=$features->member();
        verifyBrowserWrite();
        $input=json_decode(file_get_contents('php://input',false,null,0,8192),true,8,JSON_THROW_ON_ERROR);
        $db->beginTransaction();
        switch ($input['action'] ?? null) {
            case 'sync':
                $features->syncProgress();
                break;
            case 'like':
                if (!is_bool($input['liked'] ?? null)) throw new InvalidArgumentException();
                $features->react(featureId($input['line'] ?? null),$input['liked']);
                break;
            case 'post':
                $features->post(featureId($input['thread'] ?? null),$input['body'] ?? '');
                break;
            case 'read':
                $features->markRead(featureId($input['id'] ?? null));
                break;
            case 'readAll':
                $features->markRead(null);
                break;
            case 'preferences':
                $keys=['light','hideCountry','hideWork','muteLikes','muteMentions'];
                foreach ($keys as $key) if (!is_bool($input[$key] ?? null)) throw new InvalidArgumentException();
                if (!in_array($input['font'] ?? null,[12,14,16,18,20],true)) throw new InvalidArgumentException();
                $db->prepare('UPDATE preferences SET theme=?,font_size=?,hide_country=?,hide_work=?,mute_likes=?,mute_mentions=? WHERE member_id=?')
                   ->execute([$input['light']?'light':'dark',$input['font'],(int)$input['hideCountry'],(int)$input['hideWork'],
                       (int)$input['muteLikes'],(int)$input['muteMentions'],$id]);
                break;
            default: throw new InvalidArgumentException();
        }
        $db->commit();
        $result=['saved'=>true];
    } else {
        http_response_code(405);
        exit;
    }
    echo json_encode($result,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    $code=match(true) {
        $e instanceof DomainException=>401,
        $e instanceof InvalidArgumentException,$e instanceof JsonException,$e instanceof TypeError=>422,
        default=>503
    };
    http_response_code($code);
    echo json_encode(['error'=>match($code) {
        401=>'Sign in to continue.',422=>'Check your input and try again.',default=>'Service unavailable. Please retry.'
    }]);
}
