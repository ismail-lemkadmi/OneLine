<?php
// PHP development server fixture. Never included by public routes.
declare(strict_types=1);
if (PHP_SAPI !== 'cli-server' || !str_ends_with((string)getenv('DB_NAME'), '_test')
    || getenv('GITHUB_CLIENT_ID') !== 'test-only') exit;
if (parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH) !== '/oauth.php') return false;
require_once __DIR__.'/../app/oauth.php';

oauth(function (string $code,string $verifier,string $redirect): array {
    $challenge = rtrim(strtr(base64_encode(hash('sha256',$verifier,true)),'+/','-_'),'=');
    if ($redirect !== appOrigin().'/oauth.php' || !hash_equals($challenge,$code)) {
        throw new RuntimeException('Test provider rejected the code');
    }
    return ['id'=>123456,'login'=>'sam-dev'];
});
