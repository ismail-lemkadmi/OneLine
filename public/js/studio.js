const modes = ["HTML", "CSS", "Actions"];
const samples = ["<h1>Hello, world!</h1>", "color: #7541cc;", 'add("star", 2, 8)'];
const hints = [
  "One h1, p, strong, em or button element with plain text.",
  "Try color or background-color with a six-digit hex value, or font-size from 12px to 48px.",
  "Tap the scene to position a palm, star, cat or lamp. Coordinates range from 0 to 10.",
];
const icons = { palm: "🌴", star: "⭐", cat: "🐈", lamp: "🏮" };
let mode = 2,
  drafts = [...samples],
  narrow = false,
  guide = 0;
let snapshot, overlay, viewingDraft = true, serverOffset = 0;
const emptyCanvas = {season:{canvas:{template:"blank"}},lines:[],revision:0};
function sandbox(blank) {
  return `<div class="row between"><h1 id="sceneName">${blank?"Blank Page":"Playground"}</h1><small id="version"></small></div>
    <div class="grid spaced studio">
      <div class="stack">
        <div class="panel">
          <div class="row between">
            <small id="viewLabel">Private preview</small>
            <div class="row">
              ${blank?"":btn("compareLine","See original")}
              ${btn("size",narrow?"Desktop":"Mobile")}
            </div>
          </div>
          <div id="stage" class="world ${narrow?"narrow":""}"></div>
          <div class="row between">
            ${link(blank?"playground":"blank",blank?"Back to season":"Blank practice")}
            ${blank?"":btn("reloadScene","Refresh")}
            ${link("docs","Guide")}
          </div>
          <p id="sceneStatus" role="status"></p>
        </div>
        <div id="contributors"></div>
      </div>
      <div class="panel">
        <div class="row between"><h2>Your daily line</h2><small id="remaining"></small></div>
        ${tabs(modes,mode,"mode")}
        <div class="row between"><label for="code">${modes[mode]}</label><small id="count"></small></div>
        <div class="sourceLine"><span aria-hidden="true">1</span><input id="code" maxlength="200" value="${esc(drafts[mode])}" spellcheck="false" autocomplete="off" aria-describedby="hint error"></div>
        <div class="row between"><button class="accent" data-act="exampleLine">Use example</button><button data-act="clearLine">Clear</button></div>
        <p id="hint">${hints[mode]}</p>
        <p id="error" role="alert"></p>
        <button disabled class="btn primary wide" data-act="publish">Loading…</button>
        <p class="spaced" id="timer"></p>
        ${link(offline?"history":"published",offline?"View history":"Published lines","wide")}
      </div>
    </div>`;
}
function updateQuota() {
  const blank = route === "blank";
  const button = $('[data-act="publish"]');
  const spent = !blank && used();
  const now = new Date(Date.now()+serverOffset);
  const seconds = 86400 - now.getUTCHours()*3600 - now.getUTCMinutes()*60 - now.getUTCSeconds();
  const left = [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60]
    .map(n=>String(n).padStart(2,"0")).join(":");
  $("#timer").textContent = blank?"Practice only · No daily line used":
    (offline?"Local demo":"Public line")+" · Reset in "+left+" (00:00 UTC)";
  $("#remaining").textContent = blank?"Practice":spent?"0 left":"1 left";
  button.textContent = blank?"Try in season ↗":!offline&&!account?"Sign in to publish":
    spent?"Published today":reviewRequired&&account?"Review changes":publishing?"Publishing…":"Publish my line ↗";
  button.disabled = !snapshot || spent || publishing || !viewingDraft || $("#code").getAttribute("aria-invalid")==="true";
}
function preview() {
  const source = $("#code").value;
  drafts[mode] = source;
  $("#count").textContent = source.length+" / 200";
  const edit = parseEdit(modes[mode],source);
  $("#code").setAttribute("aria-invalid",String(!edit));
  $("#error").textContent = edit || !source ? "" : "Unsupported line. Check the example for this mode.";
  $("#viewLabel").textContent = viewingDraft?"Private preview":"Published version";
  const compare = $('[data-act="compareLine"]');
  if (compare) compare.textContent = viewingDraft?"See original":"See my line";
  overlay?.(viewingDraft ? edit : null);
  updateQuota();
  return !!edit;
}
let loadId = 0, reviewRequired = false, edited = false;
async function loadScene(message = "") {
  const stage = $("#stage");
  const ticket = ++loadId;
  const blank = route === "blank";
  const previous = snapshot;
  if (!previous) $("#sceneStatus").textContent = blank?"":"Loading the current season…";
  preview();
  try {
    const data = blank ? emptyCanvas : await readCanvas();
    if (!stage.isConnected || ticket !== loadId) return;
    const {season,lines,revision} = data;
    if (!season) {
      snapshot = overlay = null;
      stage.replaceChildren();
      stage.classList.remove("town");
      $("#sceneName").textContent = "Playground";
      $("#version").textContent = "";
      $("#contributors").replaceChildren();
      $("#sceneStatus").textContent = "No season is open. You can still practice on a blank page.";
      updateQuota();
      return;
    }
    if (!blank && account && !publishing) void checkSession();
    if (previous && (previous.season.id !== season.id || previous.revision !== revision) &&
        edited && !message && !used()) {
      reviewRequired = true;
    }
    if (message) reviewRequired = false;
    if (season.clock) serverOffset = Number(season.clock)*1000-Date.now();
    if (!blank) {
      $("#sceneName").textContent = season.title;
      $("#version").textContent = "Day "+season.dayNumber+" / "+season.duration+" · v"+revision;
      $("#contributors").innerHTML = '<div class="panel"><h3>Latest contributions</h3>'+
        (lines.slice(-3).reverse().map(row=>line(row.author,row.mode+" · "+row.source,"#"+row.seq)).join("") ||
        "<p>Start this season with the first line.</p>")+"</div>";
    }
    snapshot = data;
    overlay = drawCanvas(stage,data);
    $("#sceneStatus").textContent = message || (reviewRequired ?
      "The site changed. Review the new preview before publishing." : "");
    preview();
  } catch (error) {
    if (stage.isConnected && ticket===loadId) {
      $("#sceneStatus").textContent = error.message;
      snapshot = null;
      updateQuota();
      return false;
    }
  }
}
for (const id of ["blank","playground"]) {
  page(id,id==="blank"?"First contribution":"Playground",()=>sandbox(id==="blank"));
  pages[id].mount = () => {
    viewingDraft = true;
    snapshot = overlay = null;
    reviewRequired = false;
    edited = drafts[mode] !== samples[mode];
    if (mode===2) {
      const stage = $("#stage");
      stage.classList.add("placeable");
      stage.onclick = event => {
        if (!viewingDraft || !snapshot) return;
        const bounds = stage.getBoundingClientRect();
        const clamp = n => Math.max(0, Math.min(10, Math.round(n)));
        const x = clamp(((event.clientX-bounds.left)/bounds.width*100-9)/8.2);
        const y = clamp((90-(event.clientY-bounds.top)/bounds.height*100)/8);
        const icon = parseEdit("Actions",$("#code").value)?.icon || "star";
        $("#code").value = 'add("' + icon + '", ' + x + ', ' + y + ')';
        $("#code").oninput();
      };
    }
    $("#code").oninput = () => {
      viewingDraft=true;
      edited=true;
      if (reviewRequired) $("#sceneStatus").textContent = "";
      reviewRequired=false;
      preview();
    };
    if (offline || id==="blank") loadScene();
    else preview();
    const timer = setInterval(updateQuota,1000);
    dispose = () => clearInterval(timer);
  };
}
pages.playground.live = () => loadScene();
actions.reloadScene = () => offline ? loadScene() : refreshLive();
actions.compareLine = () => { viewingDraft=!viewingDraft; preview(); };
actions.exampleLine = () => setLine(samples[mode]);
actions.clearLine = () => setLine("");
function setLine(value) {
  $("#code").value = value;
  $("#code").oninput();
  $("#code").focus();
}
actions.size = (_, button) => {
  narrow = !narrow;
  $("#stage").classList.toggle("narrow",narrow);
  button.textContent = narrow?"Desktop":"Mobile";
};
actions.mode = i => {
  mode = i;
  render();
  $("#code").focus();
};
actions.publish = () => {
  if (!preview() || !snapshot || !viewingDraft || publishing) return;
  if (route==="blank") return go("playground");
  if (used()) return;
  if (!offline) {
    if (!account) {
      try { sessionStorage.setItem("ol.pending",JSON.stringify({mode,source:drafts[mode]})); } catch {}
      return go("signin");
    }
    if (reviewRequired) {
      reviewRequired = false;
      $("#sceneStatus").textContent = "The site changed. Review the refreshed preview and publish again.";
      return;
    }
    return publishToServer(modes[mode],drafts[mode],snapshot);
  }
  state.lines.unshift({date:day(),mode,code:drafts[mode],name:state.name});
  save();
  historyMode = selected = 0;
  go("history");
  toast("Daily line saved to this browser.");
};
page(
  "docs",
  "Documentation",
  () => `
  ${title("Write your first line", "One line per day, up to 200 characters.")}
  ${tabs(modes, guide, "guide")}
  <div class="grid"><div class="panel stack">
    <h2>${["Create a heading", "Change the color", "Place a star"][guide]}</h2>
    <code>${esc(samples[guide])}</code>
    <p>Preview your line as often as you like. Only publishing uses your daily line.</p>
    <h3>Rules</h3><p>${hints[guide]} Scripts and external resources are blocked.</p>
    ${btn("try", "Try in playground ↗", "primary")}
  </div><div class="panel"><h3>Supported examples</h3>
  ${["<p>Welcome!</p>", "font-size: 24px;", 'add("star", 2, 8)'].map((x, i) => line(modes[i], x, "Try →", "example:" + i)).join("")}</div></div>`,
);
actions.guide = (i) => {
  guide = i;
  render();
};
actions.try = () => inspect(guide, samples[guide]);
actions.example = (i) => inspect(i, ["<p>Welcome!</p>", "font-size: 24px;", 'add("star", 2, 8)'][i]);
function inspect(i, code) {
  mode = i;
  drafts[i] = code;
  go("playground");
}
let historyMode = 0,
  selected = 0;
function changes() {
  return [
    ...state.lines,
    ...activity.map(([name, detail, date], i) => ({
      name,
      detail,
      date,
      mode: [0, 1, 2, 2][i],
      code: ["<p>Rooftop café</p>", "color: #3344ff;", 'add("cat", 6, 8)', 'add("lamp", 3, 5)'][i],
    })),
  ]
    .map((item, i) => ({ ...item, version: 3806 + state.lines.length - i }))
    .filter((item) => !historyMode || item.mode === historyMode - 1);
}
page("history", "History", () => {
  const list = changes();
  const current = list[selected] || list[0];
  return `${title("History", "Follow every change to Pixel City.")}
    ${tabs(["All lines", ...modes], historyMode, "filter")}
    <div class="grid"><div class="panel">${list.map((item, i) => line(item.name + " · #" + item.version, item.detail || "Published locally", item.date, "version:" + i, item.name) + (item === current ? "<code>" + esc(item.code) + "</code>" : "")).join("")}</div>
    <div class="panel stack">${city()}<h2>Version ${current.version.toLocaleString("en-US")}</h2>
    <p>${esc(current.detail || current.name + " published a " + modes[current.mode] + " line.")}</p>
    ${btn("inspect", "Inspect in playground")}</div></div>`;
});
actions.filter = (i) => {
  historyMode = i;
  selected = 0;
  render();
};
actions.version = (i) => {
  selected = i;
  render();
};
actions.inspect = () => {
  const item = changes()[selected];
  inspect(item.mode, item.code);
};
