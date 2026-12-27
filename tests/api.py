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
from playwright.sync_api import sync_playwright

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
server = subprocess.Popen(['php', '-S', addr, '-t', 'public'], stderr=subprocess.DEVNULL)

def api(status, token=None, **payload):
    headers = {'Content-Type':'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    req = Request(url+'api.php', json.dumps(payload).encode() if payload else None, headers)
    try:
        response = urlopen(req, timeout=5)
    except HTTPError as error:
        response = error
    with response:
        body = json.load(response)
        assert response.status == status, (status,response.status,body)
        return body

try:
    for _ in range(60):
        try:
            assert api(200)['stats']['total'] == 3
            break
        except URLError:
            time.sleep(.05)
    payload = dict(action='publish', season=2, mode='HTML', source='<h1>Test line</h1>', member_id=4)
    api(401, **payload)
    api(401, secrets.token_hex(32), **payload)
    assert api(201,member,**payload)['revision'] == 4
    api(409,member,**payload)
    assert api(200)['recent'][0]['author'] == 'Ismail'
    api(200,member,action='vote',poll=1,choice=2)
    review = dict(action='moderate',report=1,decision='hide',reason='test')
    api(403,member,**review)
    api(200,moderator,**review)
    assert api(200)['stats']['total']==3
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(viewport={'width':360,'height':800})
        page.set_default_timeout(5000)
        page.goto(url)
        page.click('#summary a')
        page.wait_for_selector('#published code')
        assert '<h1>Test line</h1>' in page.inner_text('#published')
        assert page.locator('#published h1').count()==0
        for width in (360,1040):
            page.set_viewport_size({'width':width,'height':800})
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        browser.close()
    print('PASS PHP API, identity, session checks and browser readback')
finally:
    server.terminate()
    server.wait()
