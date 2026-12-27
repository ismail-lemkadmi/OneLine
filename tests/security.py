"""Integration test against a new, empty *_test database. No real account is required."""
import json
import os
import secrets
import socket
import subprocess
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

os.chdir(Path(__file__).resolve().parents[1])
if not os.environ.get('DB_NAME', '').endswith('_test'):
    raise SystemExit('Use a new *_test database')
subprocess.run(['php', 'database/install.php', '--seed'], check=True)
member, moderator = secrets.token_hex(32), secrets.token_hex(32)
subprocess.run(['php', '-r', """
require "app/database.php";
$db=database();
$q=$db->prepare("INSERT INTO sessions(member_id,token_digest,expires_at) VALUES (?,?,UTC_TIMESTAMP()+INTERVAL 5 MINUTE)");
foreach(json_decode(stream_get_contents(STDIN),true) as $id=>$token)
    $q->execute([$id,hash('sha256',$token,true)]);
"""], input=json.dumps({1:member,4:moderator}), text=True, check=True)

with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    addr = '127.0.0.1:' + str(sock.getsockname()[1])
url = 'http://' + addr + '/'
origin = url.rstrip('/')
server = subprocess.Popen(['php','-S',addr,'-t','public'],
                          env=dict(os.environ, APP_URL=origin), stderr=subprocess.DEVNULL)

def send(route, body=None, token=member, kind='application/json', source=origin):
    headers = {'Cookie':'oneline_local='+token,'Origin':source,'X-OneLine':'1','Content-Type':kind}
    try:
        response = urlopen(Request(url+route,body,headers),timeout=4)
    except HTTPError as error:
        response = error
    with response:
        data = response.read()
        assert response.headers['X-Content-Type-Options']=='nosniff'
        assert response.headers['Referrer-Policy']=='no-referrer'
        assert response.headers['X-Frame-Options']=='DENY'
        assert 'no-store' in response.headers['Cache-Control']
        assert 'X-Powered-By' not in response.headers
        if response.status >= 400:
            assert not set(json.loads(data)) - {'error'}
        return response.status, response.headers

try:
    for _ in range(60):
        try:
            assert send('session.php')[0]==200
            break
        except URLError:
            time.sleep(.05)
    else:
        raise RuntimeError('Server did not start')
    for route in ['api.php','session.php','features.php','admin.php']:
        assert send(route,b'{}',source='https://other.invalid')[0]==403
        assert send(route,b'{}',kind='text/plain')[0]==415
        limit = 4096 if route=='session.php' else 8192
        assert send(route,b'{}'.ljust(limit+1))[0]==413
        for body in [b'[]',b'null',b'{',b'{}'.ljust(limit)]:
            assert send(route,body)[0] == (400 if route=='api.php' else 422)
    print('PASS response headers, origin, media type, bounded JSON and safe error format')
    # Reset fixture counters. A minute boundary can occur during the loop.
    subprocess.run(['php','-r',"""require 'app/database.php';
        database()->exec('DELETE FROM write_limits');"""],check=True)
    for attempt in range(1,122):
        status, headers = send('api.php' if attempt%2 else 'features.php', b'{}')
        if status==429:
            assert attempt>=61 and 1<=int(headers['Retry-After'])<=60
            break
        assert status in (400,422)
    else:
        raise AssertionError('Missing shared write limit')
    assert send('api.php',b'{}',moderator)[0]==400
    assert send('session.php',b'{"action":"logout"}')[0]==200
    assert send('api.php',b'{}')[0]==401
    print('PASS shared write limit, independent accounts and logout during cooldown')
finally:
    server.terminate()
    server.wait()
