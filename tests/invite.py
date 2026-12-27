"""Test invitation controls without contacting a server or sending an invitation."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1] / "public"
def serve(route):
    path = urlparse(route.request.url).path.lstrip("/") or "index.html"
    if path == "session.php":
        return route.fulfill(json={"configured":True,"member":None})
    if path == "events.php":
        return route.fulfill(content_type="text/event-stream",body="event: polling\ndata: closed\n\n")
    if path == "api.php":
        return route.fulfill(json={"season":None})
    file = (root / path).resolve()
    if file.is_relative_to(root) and file.is_file() and file.suffix != ".php":
        return route.fulfill(path=file)
    return route.abort()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    for width in [360,1040]:
        p = browser.new_page(viewport={"width":width,"height":800})
        p.set_default_timeout(4000)
        p.route("**/*",serve)
        p.goto("https://oneline.test/?private=1#home")
        invite = p.get_by_role("button",name="Invite a friend")
        invite.wait_for()
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.evaluate("""() => {
            Object.defineProperty(navigator, 'share', {writable:true,value:data=>window.inviteURL=data.url});
            Object.defineProperty(navigator, 'clipboard', {value:{writeText:text=>window.copied=text}});
        }""")
        invite.click()
        assert p.evaluate("window.inviteURL")=="https://oneline.test/"
        p.evaluate("() => {navigator.share=async()=>{throw new DOMException('cancel','AbortError')}}")
        invite.click()
        assert not p.evaluate("window.copied")
        p.evaluate("navigator.share=undefined")
        invite.click()
        assert p.evaluate("window.copied")=="https://oneline.test/"
        p.get_by_text("View site",exact=True).click()
        p.locator("#publicSite").wait_for(state="attached")
        p.evaluate("() => {navigator.clipboard.writeText=()=>{throw new Error()}}")
        with p.expect_event("dialog") as dialog:
            p.once("dialog",lambda d:d.dismiss())
            invite.click()
        assert dialog.value.default_value=="https://oneline.test/"
        p.close()
    browser.close()
print("PASS mobile and desktop invites, cancellation, clipboard and manual copy")
