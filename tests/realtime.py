"""Run in a fresh *_test DB. Set TEST_POLL=1 to exercise a single PHP worker."""
import os
import signal
import socket
import subprocess
import time
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

os.chdir(Path(__file__).resolve().parents[1])
if not os.environ.get("DB_NAME", "").endswith("_test"):
    raise SystemExit("Expected a fresh *_test database")
subprocess.run(["php","database/install.php","--seed"],check=True)
poll = os.environ.get("TEST_POLL") == "1"
with socket.socket() as sock:
    sock.bind(("127.0.0.1",0))
    addr = f"127.0.0.1:{sock.getsockname()[1]}"
url = "http://"+addr
env = dict(os.environ, APP_URL=url, ONELINE_SSE="0" if poll else "1")
if not poll:
    env["PHP_CLI_SERVER_WORKERS"]="8"
else:
    env.pop("PHP_CLI_SERVER_WORKERS",None)
server = subprocess.Popen(["php","-S",addr,"-t","public"],env=env,
                          stderr=subprocess.DEVNULL,start_new_session=True)
errors = []

def run(code):
    subprocess.run(["php","-r", """require 'app/database.php';
        require 'app/models/SeasonStore.php'; $db=database(); $store=new SeasonStore($db);
        """ + code],check=True)

def open_page(route,width):
    page = browser.new_page(viewport={"width":width,"height":850})
    page.set_default_timeout(9000)
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.goto(url+"/#"+route,wait_until="domcontentloaded",timeout=20000)
    page.wait_for_selector(".liveStatus.connected")
    assert page.inner_text(".liveStatus")==("Auto" if poll else "Live")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    return page

try:
    for _ in range(80):
        try:
            urlopen(url,timeout=2).close()
            break
        except URLError:
            time.sleep(.05)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        watch = open_page("watch",360)
        edit = open_page("playground",1040)
        edit.fill("#code",'add("lamp", 3, 8)')
        edit.evaluate('document.querySelector("#code").setSelectionRange(5,9)')
        run("""$store->publish(1,2,'HTML','<h1>Fresh line</h1>');""")
        watch.wait_for_selector("#publicSite h1")
        edit.wait_for_selector("#sample h1")
        assert watch.inner_text("#publicSite h1")=="Fresh line"
        assert edit.input_value("#code")=='add("lamp", 3, 8)'
        assert edit.evaluate("document.activeElement.id==='code' && document.activeElement.selectionStart===5 && document.activeElement.selectionEnd===9")
        assert "🏮" not in watch.inner_text("#publicSite")
        assert "🏮" in edit.inner_text("#stage")
        run("""$store->moderate(4,1,'hide','test');""")
        watch.wait_for_selector("#publicSite .notes:not([style*=color])",state="attached")
        run("""$store->moderate(4,1,'undo','test');""")
        watch.wait_for_selector("#publicSite .notes[style*='rgb(51, 68, 255)']",state="attached")
        watch.context.set_offline(True)
        watch.wait_for_selector(".liveStatus:has-text('Offline')")
        run("""$store->publish(2,2,'HTML','<strong>Missed change</strong>');""")
        edit.wait_for_selector("#sample strong")
        watch.context.set_offline(False)
        watch.wait_for_selector("#publicSite strong")
        assert watch.inner_text("#publicSite strong")=="Missed change"
        watch.goto(url+"/#home")
        edit.goto(url+"/#published")
        watch.wait_for_selector("#summary a")
        edit.wait_for_selector("#published code")
        run("""$store->publish(3,2,'HTML','<p>Last change</p>');""")
        from playwright.sync_api import expect
        expect(watch.locator("#summary dd").nth(2)).to_have_text("6",timeout=15000)
        edit.wait_for_selector("#published code:has-text('Last change')")
        run("""$db->exec("UPDATE seasons SET status='archived' WHERE id=2");""")
        watch.wait_for_selector("#summary:has-text('No season')")
        edit.wait_for_selector("#published:has-text('No season')")
        run("""$db->exec("UPDATE seasons SET status='active' WHERE id=2");""")
        watch.wait_for_selector("#summary a")
        edit.wait_for_selector("#published code:has-text('Last change')")
        edit.goto(url+"/#docs")
        edit.wait_for_selector(".liveStatus",state="detached")
        assert not errors,errors
        browser.close()
        print("PASS", "poll" if poll else "SSE", "two browsers, private draft, visibility, reconnect, totals, closure and route cleanup")
finally:
    os.killpg(server.pid,signal.SIGTERM)
    server.wait()
