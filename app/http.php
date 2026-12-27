<?php
declare(strict_types=1);

ini_set('display_errors','0');
header_remove('X-Powered-By');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header('Cross-Origin-Resource-Policy: same-origin');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'");

function rejectWrite(int $status, string $message): never
{
    http_response_code($status);
    exit(json_encode(['error'=>$message], JSON_THROW_ON_ERROR));
}

function readJsonObject(int $limit = 8192): array
{
    $type = explode(';', $_SERVER['CONTENT_TYPE'] ?? '', 2)[0];
    if (strtolower(trim($type)) !== 'application/json') {
        rejectWrite(415, 'Send application/json.');
    }
    $body = file_get_contents('php://input', false, null, 0, $limit + 1);
    if ($body === false) rejectWrite(400, 'Unable to read request.');
    if (strlen($body) > $limit) rejectWrite(413, 'Request too large.');
    $value = json_decode($body, true, 8, JSON_THROW_ON_ERROR);
    if (!is_array($value) || !str_starts_with(ltrim($body), '{')) {
        throw new InvalidArgumentException();
    }
    return $value;
}

// One row per account across sessions and workers. Commit before business logic
// so rejected actions still count and never hold a lock during the action.
function countWrite(PDO $db, int $member): void
{
    $db->beginTransaction();
    try {
        $q = $db->prepare('INSERT INTO write_limits(member_id,minute_id,requests)
            VALUES (?,UNIX_TIMESTAMP() DIV 60,1)
            ON DUPLICATE KEY UPDATE
            requests=IF(minute_id=UNIX_TIMESTAMP() DIV 60,LEAST(requests+1,61),1),
            minute_id=UNIX_TIMESTAMP() DIV 60');
        $q->execute([$member]);
        $q = $db->prepare('SELECT requests,60-MOD(UNIX_TIMESTAMP(),60) AS retry_seconds
            FROM write_limits WHERE member_id=?');
        $q->execute([$member]);
        $row = $q->fetch();
        $db->commit();
    } catch (Throwable $e) {
        $db->rollBack();
        throw $e;
    }
    if ($row['requests'] > 60) {
        header('Retry-After: '.$row['retry_seconds']);
        rejectWrite(429, 'Too many requests. Try again in a minute.');
    }
}
