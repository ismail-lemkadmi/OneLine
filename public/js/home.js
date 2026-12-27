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
    ${link(offline?"history":"published","See contributions")}</div>`);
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
