"""Use a fresh *_test database and four independent signed-in browser sessions."""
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
subprocess.run(["php","database/bootstrap-admin.php","900000000001"],check=True)
tokens = [secrets.token_hex(32) for _ in range(4)]
subprocess.run(["php", "-r", """
require "app/database.php";
$db=database();
$stmt=$db->prepare("INSERT INTO sessions(member_id,token_digest,expires_at) VALUES (?,?,UTC_TIMESTAMP()+INTERVAL 10 MINUTE)");
foreach ([1,2,3,4] as $id) $stmt->execute([$id,hash('sha256',trim(fgets(STDIN)),true)]);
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
        admin,user,other,mod=[editor(token,width) for token,width in zip(tokens,[1040,360,1040,360])]
        guest=browser.new_context()
        assert guest.request.get(url+"/admin.php").status==401
        assert user.context.request.get(url+"/admin.php").status==403
        assert mod.context.request.get(url+"/admin.php?view=members").status==403
        assert admin.context.request.post(url+"/admin.php",data={"action":"ban","id":2,"reason":"x"}).status==403

        def tab(page,name):
            page.locator(".tabs").get_by_text(name,exact=True).click()
            page.wait_for_selector("#staffBody")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),name
            assert not errors,errors

        def confirm(page,reason="Review test"):
            page.fill("dialog [name=reason]",reason)
            page.click("dialog [type=submit]")
            page.wait_for_selector("dialog",state="detached")
            page.wait_for_selector("#remote:not([aria-busy])")

        def decide(page,op,id):
            page.click(f'[data-op="{op}"][data-id="{id}"]')
            confirm(page)

        visit(user,"history")
        action(user,"flagLine:4")
        confirm(user,"Review the palm")
        visit(mod,"admin")
        assert not mod.locator(".tabs").get_by_text("Members").count()
        tab(mod,"Reports")
        action(mod,"staffCase:3")
        expect(mod,"Review the palm")
        mod.click("summary")
        expect(mod,"Previous visible line")
        decide(mod,"hide",3)
        assert not any(x["source"].startswith("add(") for x in guest.request.get(url+"/api.php?view=canvas").json()["lines"])
        tab(mod,"Resolved")
        decide(mod,"undo",3)
        assert len(guest.request.get(url+"/api.php?view=canvas").json()["lines"])==3
        tab(mod,"Reports")
        decide(mod,"dismiss",1)
        tab(mod,"Code")
        mod.fill(".staffSearch input","palm")
        mod.click(".staffSearch button")
        expect(mod,"1 reports")
        tab(mod,"Audit log")
        expect(mod,"undo")
        visit(admin,"admin")
        tab(admin,"Members")
        assert not admin.locator('[data-op="ban"][data-id="1"]').count()
        admin.click('[data-op="ban"][data-id="2"]')
        admin.click("dialog [type=button]")
        assert user.context.request.get(url+"/session.php").json()["member"]
        decide(admin,"ban",2)
        assert user.context.request.get(url+"/session.php").json()["member"] is None
        decide(admin,"unban",2)
        assert user.context.request.get(url+"/session.php").json()["member"] is None
        decide(admin,"promote",3)
        assert other.context.request.get(url+"/session.php").json()["member"] is None
        decide(admin,"demote",3)
        tab(admin,"Seasons")
        admin.click('[data-op="plan"]')
        admin.fill('dialog [name=title]',"Next World")
        admin.select_option('dialog [name=template]',"blank")
        confirm(admin)
        decide(admin,"archive",2)
        decide(admin,"launch",3)
        assert guest.request.get(url+"/api.php").json()["season"]["title"]=="Next World"
        tab(admin,"Audit log")
        expect(admin,"launch")
        for tab_name in ["Overview","Reports","Resolved","Code","Members","Seasons","Audit log"]:
            admin.set_viewport_size({"width":360,"height":800})
            tab(admin,tab_name)
        assert not errors,errors
        browser.close()
        print("PASS admin API, reporting, roles, ban and session revocation, seasons, audit and mobile")
finally:
    server.terminate()
    server.wait()
