"""Run with a new *_test database. GitHub authorization never leaves the browser."""
import os
import socket
import subprocess
import time
import tempfile
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import urlopen
from urllib.error import URLError
from playwright.sync_api import sync_playwright

os.chdir(Path(__file__).resolve().parents[1])
if not os.environ.get("DB_NAME", "").endswith("_test"):
    raise SystemExit("Expected a fresh *_test database")
subprocess.run(["php", "database/install.php", "--seed"], check=True)
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    addr = f"127.0.0.1:{sock.getsockname()[1]}"
url = "http://" + addr
env = dict(os.environ, APP_URL=url, GITHUB_CLIENT_ID="test-only", GITHUB_CLIENT_SECRET="fixture")
sessions = tempfile.TemporaryDirectory()
server = subprocess.Popen(["php","-d","session.save_path="+sessions.name, "-S", addr, "-t", "public", "tests/oauth-router.php"],
                          env=env, stderr=subprocess.DEVNULL)

def sql(statement):
    subprocess.run(["php", "-r", 'require "app/database.php"; database()->exec($argv[1]);', statement], check=True)

def github(location):
    global callback
    q = parse_qs(urlsplit(location).query)
    assert q["redirect_uri"] == [url+"/oauth.php"]
    assert q["code_challenge_method"] == ["S256"]
    assert "client_secret" not in q
    params = {"state":q["state"][0], "code":q["code_challenge"][0]}
    if scenario == "invalid":
        params["state"] = "wrong"
    if scenario == "cancelled":
        params["error"] = "access_denied"
    callback = url+"/oauth.php?"+urlencode(params)
    page.goto(callback)

def login(kind="success"):
    global scenario
    scenario = kind
    page.goto(url+"/#signin")
    target = page.get_by_text("Continue with GitHub").get_attribute("href")
    response = context.request.get(url+target, max_redirects=0)
    assert response.status==303
    location = response.headers["location"]
    assert location.startswith("https://github.com/login/oauth/authorize?")
    github(location)

try:
    for _ in range(60):
        try:
            urlopen(url, timeout=2).close()
            break
        except URLError:
            time.sleep(.05)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        context = browser.new_context(viewport={"width":360,"height":810})

        page = context.new_page()
        page.set_default_timeout(4000)
        errors = []
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(url+"/#dashboard")
        page.wait_for_selector("text=Join OneLine")
        page.evaluate('localStorage.setItem("oneline.demo.v1",JSON.stringify({joined:true,setup:true}))')
        page.goto(url+"/#admin")
        page.reload()
        page.wait_for_selector("text=Join OneLine")
        login("invalid")

        page.wait_for_selector("text=sign-in link expired")
        login("cancelled")
        page.wait_for_selector("text=Sign-in cancelled")
        login()
        page.wait_for_selector("#setup")
        cookie = next(c for c in context.cookies() if c["name"]=="oneline_local")
        assert cookie["httpOnly"] and cookie["sameSite"]=="Lax"
        assert "oneline_local" not in page.evaluate("document.cookie")
        page.fill("#setup [name=name]","Sam")
        page.click("#setup button")
        page.wait_for_selector("text=Welcome back, Sam")
        page.reload()
        page.wait_for_selector("text=Welcome back, Sam")
        page.goto(url+"/#admin")
        page.wait_for_function('location.hash==="#dashboard"')
        assert context.request.post(url+"/session.php",data={"action":"logout"}).status==403
        assert context.request.post(url+"/api.php",data={"action":"vote"}).status==403
        page.goto(url+"/#playground")
        page.click('[data-act="mode:0"]')
        page.fill("#code","<p>Sam</p>")
        page.click('[data-act="publish"]')
        page.wait_for_selector("#published code")
        assert "<p>Sam</p>" in page.inner_text("#published")
        page.goto(url+"/#playground")
        page.reload()
        page.wait_for_selector('button:disabled:has-text("Published today")')
        page.click("#menu")
        page.click("#drawer [data-act=logout]")
        page.wait_for_selector("text=Join OneLine")
        old = {"Cookie":"oneline_local="+cookie["value"]}
        assert context.request.get(url+"/session.php",headers=old).json()["member"] is None
        page.goto(callback)
        page.wait_for_selector("text=sign-in link expired")
        login()
        page.wait_for_selector("text=Welcome back, Sam")
        assert next(c for c in context.cookies() if c["name"]=="oneline_local")["value"] != cookie["value"]
        sql("UPDATE sessions SET created_at=NOW()-INTERVAL 2 DAY,expires_at=NOW()-INTERVAL 1 DAY")
        page.reload()
        page.wait_for_selector("text=Join OneLine")
        sql("UPDATE members SET enabled=0 WHERE github_id=123456")
        login()
        page.wait_for_selector("text=This account is disabled")
        assert not errors,errors
        browser.close()
        print("PASS state, cancellation, PKCE, onboarding, role, CSRF, publish, logout, replay, return, expiry and disabled account")
finally:
    server.terminate()
    server.wait()
    sessions.cleanup()
