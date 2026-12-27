page(
  "home",
  "One website. One line a day.",
  () => `
  <section class="hero">
    <div>
      <div class="season">${offline?"● &nbsp; Season 02 &nbsp; / &nbsp; Pixel City":"OneLine"}</div>
      <h1>One website.<br>One line<br><span>a day.</span></h1>
      <p>Build a website with developers around the world. Add one line of code every day and see what grows.</p>
      <div class="actions">${link("playground", "Start coding ↗", "primary")}${link("watch", "View site")}</div>
      ${inviteButton()}
    </div>
    ${city()}
  </section>
  <div id="summary">  ${offline ? stats({ Developers: "1,248", Countries: 42, "Lines added": (3806 + state.lines.length).toLocaleString("en-US") }) : "Loading season…"}</div>`,
);
page("watch", "Shared site", () => `
  <div class="row between"><h1 id="sharedTitle">Shared site</h1>${btn("refreshSite","Refresh")}</div>
  <p id="sharedStatus" role="status">Loading…</p>
  <div class="world publishedWorld" id="publicSite"></div>
  <div class="row spaced">${link("playground","Add a line ↗","primary")}
    ${link(offline?"history":"published","See contributions")}</div>
  ${inviteButton()}`);
pages.watch.mount = () => { if (offline) pages.watch.live(); };
actions.refreshSite = () => offline ? pages.watch.live() : refreshLive();
pages.watch.live = async () => {
  const site = $("#publicSite");
  try {
    const data = await readCanvas();
    if (!site.isConnected) return;
    if (!data.season) {
      site.replaceChildren();
      site.classList.remove("town");
      $("#sharedTitle").textContent = "Shared site";
      $("#sharedStatus").textContent = "No season is open.";
      return;
    }
    $("#sharedTitle").textContent = data.season.title;
    $("#sharedStatus").textContent = "Version "+data.revision+" · "+data.lines.length+" visible lines";
    drawCanvas(site,data);
  } catch (error) {
    if (site.isConnected) $("#sharedStatus").textContent = error.message;
    return false;
  }
};

function inviteButton() {
  return offline ? "" : '<button type="button" class="invite" data-act="invite">Invite a friend ↗</button>';
}

actions.invite = async () => {
  // Share only the public home page, never a private route or query string.
  const url = new URL("/", location.origin).href;
  if (navigator.share) {
    try {
      await navigator.share({ title: "OneLine", text: "What would you add to our shared website in one line?", url });
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast("Invite link copied.");
  } catch {
    window.prompt("Copy this OneLine invite link", url);
  }
};
