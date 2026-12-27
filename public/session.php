<?php
declare(strict_types=1);
ini_set('display_errors','0');
require_once __DIR__.'/../app/auth.php';
require_once __DIR__.'/../app/github.php';
header('Content-Type: application/json');
header('Cache-Control: no-store');
try {
    $configured = githubReady();
    $token = getenv('APP_URL') ? browserToken() : '';
    $member = null;
    if ($_SERVER['REQUEST_METHOD']==='POST') {
        verifyBrowserWrite();
        $db = database();
        $data = json_decode(file_get_contents('php://input',false,null,0,4096),true,8,JSON_THROW_ON_ERROR);
        if (($data['action'] ?? null)==='logout') {
            revokeToken($db,$token);
            setcookie(cookieName(),'',cookieOptions()+['expires'=>1]);
            $token = '';
        } elseif (($data['action'] ?? null)==='profile') {
            $member = currentMember($db,$token);
            if (!$member) {
                http_response_code(401);
                exit('{"error":"Sign in again"}');
            }
            saveProfile($db,(int)$member['id'],$data);
        } else throw new InvalidArgumentException();
    } elseif ($_SERVER['REQUEST_METHOD']!=='GET') {
        http_response_code(405);
        exit;
    }
    if ($token !== '') $member = currentMember($db ?? database(),$token);
    echo json_encode(['configured'=>$configured,'member'=>$member],JSON_THROW_ON_ERROR);
} catch (JsonException|InvalidArgumentException $e) {
    http_response_code(422);
    echo '{"error":"Check your profile fields."}';
} catch (Throwable $e) {
    http_response_code(503);
    echo '{"error":"Account service unavailable."}';
}
