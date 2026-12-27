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
    return page

def visit(page,route):
    page.goto(url+"/#"+route)
    page.wait_for_selector("main h1")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),route
    assert not errors,errors

def action(page,key):
    page.click(f'[data-act="{key}"]')

def expect(page,text):
    page.get_by_text(text,exact=False).first.wait_for()
    assert not errors,errors

try:
    for _ in range(60):
        try:
            urlopen(url,timeout=2).close()
            break
        except URLError:
            time.sleep(.05)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        first=editor(tokens[0],1040)
        second=editor(tokens[1],360)
        guest=browser.new_page()
        guest.set_default_timeout(4000)
        visit(first,"dashboard")
        expect(first,"Welcome back, Ismail")
        visit(second,"profile")
        expect(second,"Yuki")
        visit(first,"achievements")
        expect(first,"1 unlocked")
        visit(first,"museum")
        action(first,"viewSeason:1")
        expect(first,"The Blank Page")
        action(first,"playSeason")
        first.wait_for_selector("#replay h1")
        action(first,"seasonHistory")
        expect(first,"Hello, world!")
        first.select_option("#seasonSelect","2")
        action(first,"historyMode:1")
        expect(first,"Rooftop café")
        action(first,"reaction")
        expect(first,"Unlike")
        visit(second,"notifications")
        expect(second,"Ismail liked your line")
        action(second,"readAll")
        action(second,"inbox:1")
        expect(second,"caught up")
        visit(first,"community")
        first.fill("#reply input","@Yuki <b>New idea</b>")
        first.click("#reply button")
        expect(first,"New idea")
        assert not first.locator("#remote .line b").count()
        first.click('[data-choice="1"]')
        expect(first,"3 votes")
        first.click('[data-choice="2"]')
        first.wait_for_selector('[data-choice="2"][aria-pressed=true]')
        first.reload()
        first.wait_for_selector('[data-choice="2"][aria-pressed=true]')
        expect(first,"3 votes")
        second.reload()
        action(second,"inbox:2")
        expect(second,"Ismail mentioned you")
        second.locator('[data-act^="read:"]').first.click()
        expect(second,"New idea")
        visit(second,"settings")
        action(second,"settings:2")
        second.check("[name=hideCountry]")
        second.check("[name=hideWork]")
        second.click("#preferences button")
        expect(second,"Settings saved.")
        action(second,"settings:3")
        second.check("[name=muteLikes]")
        with second.expect_response("**/features.php") as saved:
            second.click("#preferences button")
        assert saved.value.ok
        action(second,"settings:1")
        with second.expect_response("**/features.php") as saved:
            action(second,"light:1")
        assert saved.value.ok
        with second.expect_response("**/features.php") as saved:
            second.select_option("#size","18")
        assert saved.value.ok
        second.reload()
        second.wait_for_selector("body.light")
        assert second.eval_on_selector("#size","e=>e.value")=="18"
        action(second,"settings:3")
        assert second.is_checked("[name=muteLikes]")
        visit(guest,"history")
        expect(guest,"Anonymous")
        visit(guest,"leaderboard")
        assert "Yuki" not in guest.inner_text("main")
        assert guest.request.get(url+"/features.php?view=notifications").status==401
        assert guest.request.get(url+"/features.php?view=profile").status==401
        visit(first,"leaderboard")
        action(first,"ranking:1")
        expect(first,"Omar")
        action(first,"ranking:2")
        first.wait_for_selector('[data-act="ranking:2"][aria-pressed=true]')
        for page in [first,second]:
            for route in ["dashboard","profile","achievements","notifications","museum","season","community","history","leaderboard","settings"]:
                visit(page,route)
                assert "Could not load" not in page.inner_text("main"),route
        assert not errors,errors
        browser.close()
        print("PASS online feature pages, archive, likes, replies, vote replacement, inbox, privacy, preferences and mobile")
finally:
    server.terminate()
    server.wait()
