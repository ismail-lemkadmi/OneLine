"""Use a fresh *_test database and two independent browser sessions."""
import os
import secrets
import socket
import subprocess
import time
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

os.chdir(Path(__file__).resolve().parents[1])
if not os.environ.get("DB_NAME", "").endswith("_test"):
    raise SystemExit("Use a fresh *_test database")
subprocess.run(["php", "database/install.php", "--seed"], check=True)
tokens = [secrets.token_hex(32) for _ in range(2)]
subprocess.run(["php", "-r", """
require "app/database.php";
$db=database();
$stmt=$db->prepare("INSERT INTO sessions(member_id,token_digest,expires_at) VALUES (?,?,UTC_TIMESTAMP()+INTERVAL 10 MINUTE)");
foreach ([1,2] as $id) $stmt->execute([$id,hash('sha256',trim(fgets(STDIN)),true)]);
"""],input="\n".join(tokens),text=True,check=True)
with socket.socket() as sock:
    sock.bind(("127.0.0.1",0))
    addr = f"127.0.0.1:{sock.getsockname()[1]}"
url = "http://" + addr
server = subprocess.Popen(["php","-S",addr,"-t","public"],env=dict(os.environ,APP_URL=url),
                          stderr=subprocess.DEVNULL)
errors = []

def editor(token,width):
    context = browser.new_context(viewport={"width":width,"height":860})
    context.add_cookies([dict(name="oneline_local",value=token,url=url,httpOnly=True)])
    page = context.new_page()
    page.set_default_timeout(4500)
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(url+"/#playground")
    page.wait_for_selector("#sample p")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert page.inner_text("#sample p") == "Rooftop café"
    assert page.eval_on_selector("#sample","e => e.style.color")=="rgb(51, 68, 255)"
    return page

def action(page,name):
    page.click(f'[data-act="{name}"]')

try:
    for _ in range(60):
        try:
            urlopen(url,timeout=2).close()
            break
        except URLError:
            time.sleep(.05)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        first = editor(tokens[0],1040)
        second = editor(tokens[1],360)
        action(first,"mode:0")
        first.fill("#code","<h1>From Ismail</h1>")
        first.wait_for_selector("#sample h1")
        assert "From Ismail" not in second.inner_text("#stage")
        action(first,"compareLine")
        assert "From Ismail" not in first.inner_text("#stage")
        assert first.is_disabled('[data-act="publish"]')
        action(first,"compareLine")
        second.locator("#stage").click(position={"x":10,"y":10})
        assert second.input_value("#code")=='add("star", 0, 10)'
        second.fill("#code",'add("star", 2, 9)')
        action(first,"publish")
        first.wait_for_selector("#published code")
        action(second,"publish")
        second.wait_for_selector("#sceneStatus:has-text('site changed')")
        assert second.input_value("#code")=='add("star", 2, 9)'
        assert second.inner_text("#sample h1")=="From Ismail"
        action(second,"publish")
        second.wait_for_selector("#published code")
        first.goto(url+"/#watch")
        first.wait_for_selector("#publicSite h1")
        assert first.inner_text("#publicSite h1")=="From Ismail"
        assert first.locator("#publicSite .sticker").count()==2
        assert "⭐" in first.inner_text("#publicSite")
        first.goto(url+"/#playground")
        first.reload()
        first.wait_for_selector('button:disabled:has-text("Published today")')
        assert not errors,errors
        print("PASS two authors, private comparison, stale retry, shared site and daily quota")
        browser.close()
finally:
    server.terminate()
    server.wait()
