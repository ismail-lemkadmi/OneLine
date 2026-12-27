// Public, server-backed data stays separate from the browser's practice account.
let serverSeason;
async function fetchSeason() {
  const response = await fetch("api.php", { cache: "no-store", signal: AbortSignal.timeout(12000) });
  if (!response.ok || !response.headers.get("Content-Type")?.includes("application/json")) {
    throw new Error("Season unavailable");
  }
  return response.json();
}

function seasonMarkup(data) {
  if (!data.season) return "<p>No season is open right now.</p>";
  const { season, stats: counts, recent } = data;
  const rows = recent.map(item =>
    line(item.author, item.mode + " · " + item.utc_day, "#" + item.seq) +
    "<code>" + esc(item.source) + "</code>"
  ).join("");
  return `<div class="row between"><h2>${esc(season.title)}</h2>
    <small>Season ${Number(season.number)} · Database</small></div>
    ${stats({Developers: Number(counts.builders), Countries: Number(counts.countries), "Lines added": Number(counts.total)})}
    <div class="row spaced">${link("watch","View shared site")}${link("playground","Open playground")}</div><div class="panel spaced"><h2>Recent contributions</h2>${rows || "<p>No contributions yet.</p>"}</div>`;
}

if (location.protocol === "http:" || location.protocol === "https:") {
  page("published", "Published lines", () => `
    <div class="row between"><h1>Published lines</h1>${btn("refresh", "Refresh")}</div>
    <p>Shared data from the server. Private previews stay in your browser.</p>
    <section id="published" aria-live="polite">Loading…</section>`);
  actions.refresh = () => refreshLive();
  pages.published.live = async () => {
    const output = $("#published");
    try {
      const data = await fetchSeason();
      if (!output.isConnected) return;
      serverSeason = data;
      output.innerHTML = seasonMarkup(serverSeason);
    } catch {
      output.textContent = "Unable to load the shared season. Retrying…";
      return false;
    }
  };
  pages.home.live = async () => {
    const output = $("#summary");
    try {
      const data = await fetchSeason();
      if (!output.isConnected) return;
      serverSeason = data;
      if (!serverSeason.season) {
        $(".season").textContent = "Between seasons";
        output.textContent = "No season is open right now.";
        return;
      }
      const { season, stats: counts } = serverSeason;
      if (output !== $("#summary")) return;
      $(".season").textContent = "●  Season " + String(season.number).padStart(2,"0") + " / " + season.title;
      output.innerHTML = stats({Developers: Number(counts.builders), Countries: Number(counts.countries),
        "Lines added": Number(counts.total)}) + '<div class="row spaced">' +
        link("published", "View published lines →") + '<small>Server data</small></div>';
    } catch {
      output.textContent = "Season unavailable. Retrying…";
      return false;
    }
  };
}

let publishing = false;
async function publishToServer(mode, source, base) {
  if (publishing) return;
  publishing = true;
  const button = $('[data-act="publish"]');
  button.disabled = true;
  try {
    const { season } = base;
    if (!season) return toast("No season is open.");
    const response = await fetch("api.php", {
      method: "POST",
      headers: {"Content-Type":"application/json", "X-OneLine":"1"},
      body: JSON.stringify({action:"publish",season:season.id,base:base.revision,mode,source})
    });
    if (response.status === 401) {
      location.replace("/#signin");
      location.reload();
      return;
    }
    const result = await response.json();
    if (result.stale) {
      const message = "The site changed. Review the refreshed preview and publish again.";
      if (route === "playground") await loadScene(message);
      return toast(message);
    }
    if (response.ok || response.status === 409) account.lastDay = day();
    if (!response.ok) return toast(result.error || "Unable to publish.");
    toast("Published revision #" + result.revision);
    if (route === "playground") go("published");
  } catch {
    toast("Check published lines before retrying.");
  } finally {
    publishing = false;
    if (route === "playground" || route === "blank") updateQuota();
  }
}
