<?php
declare(strict_types=1);

require_once __DIR__.'/database.php';

function appOrigin(): string
{
    $origin = rtrim(getenv('APP_URL') ?: '', '/');
    if (!preg_match('~^(?:https://[a-z0-9.-]+|http://(?:localhost|127\.0\.0\.1))(?::[0-9]{1,5})?$~iD', $origin)) {
        throw new RuntimeException('Configure APP_URL');
    }
    return $origin;
}

function cookieOptions(): array
{
    return ['path'=>'/', 'secure'=>str_starts_with(strtolower(appOrigin()),'https:'),
        'httponly'=>true, 'samesite'=>'Lax'];
}

function cookieName(): string
{
    return cookieOptions()['secure'] ? '__Host-oneline' : 'oneline_local';
}

function browserToken(): string
{
    $value = $_COOKIE[cookieName()] ?? '';
    return is_string($value) && preg_match('/^[a-f0-9]{64}$/D',$value) ? $value : '';
}

function verifyBrowserWrite(): void
{
    if (($_SERVER['HTTP_ORIGIN'] ?? '') !== appOrigin()
        || ($_SERVER['HTTP_X_ONELINE'] ?? '') !== '1') {
        http_response_code(403);
        exit('{"error":"Invalid request origin"}');
    }
}

function currentMember(PDO $db, string $token): ?array
{
    if ($token === '') return null;
    $q = $db->prepare('SELECT m.id,m.display_name AS name,m.country,m.bio,m.experience,m.role,
        m.onboarded_at IS NOT NULL AS setup,
        p.theme,p.font_size,p.hide_country,p.hide_work,p.mute_likes,p.mute_mentions,
        (SELECT MAX(utc_day) FROM contributions WHERE member_id=m.id) AS lastDay
        FROM sessions s JOIN members m ON m.id=s.member_id JOIN preferences p ON p.member_id=m.id
        WHERE s.token_digest=? AND s.revoked_at IS NULL AND s.expires_at>UTC_TIMESTAMP(6) AND m.enabled=1');
    $q->execute([hash('sha256',$token,true)]);
    return $q->fetch() ?: null;
}

function revokeToken(PDO $db, string $token): void
{
    if ($token !== '') {
        $db->prepare('UPDATE sessions SET revoked_at=UTC_TIMESTAMP(6) WHERE token_digest=? AND revoked_at IS NULL')
           ->execute([hash('sha256',$token,true)]);
    }
}

function signIn(PDO $db, array $identity): bool
{
    if (!is_int($identity['id'] ?? null) || $identity['id'] < 1 ||
        !is_string($identity['login'] ?? null) || !preg_match('/^[a-z0-9-]{1,39}$/iD',$identity['login'])) {
        throw new RuntimeException('Invalid GitHub identity');
    }
    $old = browserToken();
    $token = bin2hex(random_bytes(32));
    $db->beginTransaction();
    try {
        // Stable GitHub IDs survive username changes. Never overwrite an existing role or profile.
        $db->prepare('INSERT INTO members(github_id,display_name) VALUES (?,?)
            ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)')
           ->execute([$identity['id'],substr($identity['login'],0,24)]);
        $id = (int)$db->lastInsertId();
        $q = $db->prepare('SELECT enabled,onboarded_at FROM members WHERE id=? FOR UPDATE');
        $q->execute([$id]);
        $account = $q->fetch();
        if (!$account || !$account['enabled']) throw new DomainException('Disabled');
        $db->prepare('INSERT INTO preferences(member_id) VALUES (?) ON DUPLICATE KEY UPDATE member_id=member_id')
           ->execute([$id]);
        revokeToken($db,$old);
        $db->prepare('INSERT INTO sessions(member_id,token_digest,expires_at)
            VALUES (?,?,UTC_TIMESTAMP(6)+INTERVAL 7 DAY)')->execute([$id,hash('sha256',$token,true)]);
        $db->commit();
    } catch (Throwable $e) {
        $db->rollBack();
        throw $e;
    }
    setcookie(cookieName(),$token,cookieOptions()+['expires'=>time()+604800]);
    return $account['onboarded_at'] !== null;
}

function profileField(array $data, string $key, int $max): string
{
    $value = $data[$key] ?? '';
    if (!is_string($value) || !preg_match('/^[^\x00-\x1F]{0,'.$max.'}$/uD',$value)) {
        throw new InvalidArgumentException();
    }
    return trim($value);
}

function saveProfile(PDO $db, int $id, array $data): void
{
    $name = profileField($data,'name',24);
    if (!preg_match('/\S/u',$name)) throw new InvalidArgumentException();
    $country = profileField($data,'country',40);
    $bio = profileField($data,'bio',180);
    $experience = profileField($data,'experience',50);
    $db->prepare('UPDATE members SET display_name=?,country=?,bio=?,experience=?,
        onboarded_at=COALESCE(onboarded_at,UTC_TIMESTAMP(6)) WHERE id=? AND enabled=1')
        ->execute([$name,$country,$bio,$experience,$id]);
}
