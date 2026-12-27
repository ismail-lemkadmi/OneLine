<?php
declare(strict_types=1);

require_once __DIR__.'/../app/auth.php';
require_once __DIR__.'/../app/models/SeasonStore.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
ini_set('display_errors', '0');

function respond(int $code, array $body): never
{
    http_response_code($code);
    echo json_encode($body, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    exit;
}

function positiveId(mixed $value): int
{
    if (!is_int($value) || $value < 1) {
        throw new InvalidArgumentException();
    }
    return $value;
}

try {
    $db = database();
    $store = new SeasonStore($db);
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        respond(200, ($_GET['view'] ?? '') === 'canvas' ? $store->canvas() : $store->overview());
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        header('Allow: GET, POST');
        respond(405, ['error'=>'Method not allowed']);
    }

    // Browser demo identities never grant write access.
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (preg_match('/^Bearer ([a-f0-9]{64})$/D', $header, $match)) {
        $token = $match[1];
    } elseif ($header === '' && getenv('APP_URL') && browserToken() !== '') {
        verifyBrowserWrite();
        $token = browserToken();
    } else {
        respond(401, ['error'=>'Session required']);
    }
    $account = currentMember($db,$token);
    if (!$account) respond(401,['error'=>'Invalid session']);
    if (!$account['setup']) respond(403,['error'=>'Complete onboarding']);
    $member = (int)$account['id'];

    $input = json_decode(file_get_contents('php://input',false,null,0,8193),true,8,JSON_THROW_ON_ERROR);
    if (!is_array($input)) throw new InvalidArgumentException();
    switch ($input['action'] ?? null) {
        case 'publish':
            $base = $input['base'] ?? null;
            if ($base !== null && (!is_int($base) || $base < 0)) throw new InvalidArgumentException();
            $seq = $store->publish($member,positiveId($input['season'] ?? null),
                $input['mode'] ?? '', $input['source'] ?? '', $base);
            respond(201, ['revision'=>$seq]);
        case 'vote':
            $store->vote($member,positiveId($input['poll'] ?? null),positiveId($input['choice'] ?? null));
            respond(200, ['saved'=>true]);
        case 'moderate':
            $store->moderate($member,positiveId($input['report'] ?? null),
                $input['decision'] ?? '',$input['reason'] ?? '');
            respond(200, ['saved'=>true]);
        default:
            throw new InvalidArgumentException();
    }
} catch (DomainException $e) {
    if ($e->getMessage()==='Revision changed') respond(409,['error'=>'Revision changed','stale'=>true]);
    respond($e->getMessage()==='Moderator required'?403:422,['error'=>$e->getMessage()]);
} catch (InvalidArgumentException|JsonException|TypeError $e) {
    respond(400,['error'=>'Invalid request']);
} catch (PDOException $e) {
    if (($e->errorInfo[1] ?? null)===1062) respond(409,['error'=>'Already published today']);
    if (in_array($e->errorInfo[1] ?? null,[1452,1406,3819],true)) respond(422,['error'=>'Invalid data']);
    respond(503,['error'=>'Database unavailable']);
}
