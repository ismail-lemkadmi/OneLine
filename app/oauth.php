<?php
declare(strict_types=1);
require_once __DIR__.'/auth.php';
require_once __DIR__.'/github.php';

function returnTo(string $page): never
{
    header('Location: /#'.$page,true,303);
    exit;
}

function oauth(callable $identity): never
{
    header('Cache-Control: no-store');
    header('Referrer-Policy: no-referrer');
    try {
        if (!githubReady() || $_SERVER['REQUEST_METHOD'] !== 'GET') returnTo('signin?error=config');
        $callback = appOrigin().'/oauth.php';
        $options = cookieOptions();
        session_name($options['secure']?'__Host-olflow':'olflow');
        session_set_cookie_params($options+['lifetime'=>600]);
        if (!session_start(['use_strict_mode'=>1,'use_only_cookies'=>1])) throw new RuntimeException();
        if (isset($_GET['start'])) {
            session_regenerate_id(true);
            $verifier = bin2hex(random_bytes(32));
            $nonce = bin2hex(random_bytes(32));
            $_SESSION = ['nonce'=>$nonce,'verifier'=>$verifier,'expiry'=>time()+600];
            session_write_close();
            $params = [
                'client_id'=>getenv('GITHUB_CLIENT_ID'),'redirect_uri'=>$callback,
                'scope'=>'','state'=>$nonce,'code_challenge_method'=>'S256',
                'code_challenge'=>rtrim(strtr(base64_encode(hash('sha256',$verifier,true)),'+/','-_'),'=')
            ];
            header('Location: https://github.com/login/oauth/authorize?'.http_build_query($params),true,303);
            exit;
        }
        $flow = $_SESSION;
        $_SESSION = [];
        session_write_close();
        setcookie(session_name(),'', $options+['expires'=>1]);
        if (($flow['expiry'] ?? 0)<=time() || !is_string($_GET['state'] ?? null)
            || !hash_equals($flow['nonce'],$_GET['state'])) returnTo('signin?error=expired');
        if (isset($_GET['error'])) returnTo('signin?error=cancelled');
        $code = $_GET['code'] ?? '';
        if (!is_string($code) || $code==='' || strlen($code)>512) returnTo('signin?error=invalid');
        $account = $identity($code,$flow['verifier'],$callback);
        returnTo(signIn(database(),$account)?'dashboard':'onboarding');
    } catch (DomainException $e) {
        returnTo('signin?error=disabled');
    } catch (Throwable $e) {
        returnTo('signin?error=unavailable');
    }
}
