<?php
declare(strict_types=1);

function githubReady(): bool
{
    if (!getenv('GITHUB_CLIENT_ID') || !getenv('GITHUB_CLIENT_SECRET')) return false;
    appOrigin();
    return true;
}

function githubJson(string $url, array $headers, ?array $form=null): array
{
    $headers[] = 'Accept: application/json';
    $headers[] = 'User-Agent: OneLine-OAuth';
    if ($form !== null) $headers[] = 'Content-Type: application/x-www-form-urlencoded';
    $context = stream_context_create(['http'=>[
        'method'=>$form === null ? 'GET' : 'POST',
        'timeout'=>10, 'follow_location'=>0,
        'header'=>$headers, 'content'=>$form === null ? '' : http_build_query($form)
    ]]);
    $body = @file_get_contents($url,false,$context);
    if ($body === false || !preg_match('~^HTTP/\S+ 200 ~',$http_response_header[0] ?? '')) {
        throw new RuntimeException('GitHub unavailable');
    }
    return json_decode($body,true,32,JSON_THROW_ON_ERROR);
}

function githubIdentity(string $code, string $verifier, string $redirect): array
{
    $result = githubJson('https://github.com/login/oauth/access_token',[],[
        'client_id'=>getenv('GITHUB_CLIENT_ID'), 'client_secret'=>getenv('GITHUB_CLIENT_SECRET'),
        'redirect_uri'=>$redirect, 'code'=>$code, 'code_verifier'=>$verifier
    ]);
    $token = $result['access_token'] ?? '';
    if (!is_string($token) || !preg_match('/^[a-zA-Z0-9_]+$/D',$token)) {
        throw new RuntimeException('GitHub exchange failed');
    }
    return githubJson('https://api.github.com/user',['Authorization: Bearer '.$token]);
}
