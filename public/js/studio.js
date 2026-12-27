const modes = ["HTML", "CSS", "Actions"];
const samples = ["<h1>Hello, world!</h1>", "color: #7541cc;", 'add("palm", 8, 4)'];
const hints = [
  "One h1, p, strong, em or button element with plain text.",
  "Try color or background-color with a six-digit hex value, or font-size from 12px to 48px.",
  "Add a palm, star, cat or lamp at x and y coordinates from 0 to 10.",
];
const icons = { palm: "🌴", star: "⭐", cat: "🐈", lamp: "🏮" };
let mode = 2,
  drafts = [...samples],
  narrow = false,
  guide = 0;
function sandbox(blank) {
  return `<div class="row between"><h1>${blank ? "Blank Page" : "Pixel City"}</h1><small>Day ${blank ? "01" : "08"} / 30</small></div>
    <div class="grid spaced">
      <div class="stack">
        <div class="panel">
          <div class="row between"><small>● Private preview</small>${btn("size", narrow ? "Desktop" : "Mobile")}</div>
          <div id="stage" class="${narrow ? "narrow" : ""}">${blank ? "" : city()}<div id="sample"></div></div>
          <div class="row between">${link(blank ? "playground" : "blank", blank ? "Pixel City →" : "Day 01 · Blank Page")}${link("docs", "Guide")}</div>
        </div>
        ${blank ? "<p>Try a single heading on a blank canvas. This practice area does not use your daily line.</p>" : feed()}
      </div>
      <div class="panel">
        <div class="row between"><h2>Your daily line</h2><small>${blank ? "Practice" : used() ? "0 left" : "1 left"}</small></div>
        ${tabs(modes, mode, "mode")}
        <label for="code">${modes[mode]} · <span id="count"></span></label>
        <input id="code" maxlength="200" value="${esc(drafts[mode])}" spellcheck="false" autocomplete="off">
        <p id="hint">${hints[mode]}</p>
        <p id="error" role="alert"></p>
        ${btn("publish", blank ? "Try in Pixel City ↗" : !offline && !account ? "Sign in to publish" : used() ? "Published today" : "Publish my line ↗", "primary wide")}
        <p class="spaced">${blank ? "Practice only" : offline ? "Demo · Local save · Daily reset at 00:00 UTC" : "Public line · Daily reset at 00:00 UTC"}</p>
        ${link(offline ? "history" : "published", offline ? "View history" : "Published lines", "wide")}
      </div>
    </div>`;
}
function preview() {
  const code = $("#code").value;
  drafts[mode] = code;
  $("#count").textContent = code.length + " / 200";
  const target = $("#sample");
  target.replaceChildren();
  target.removeAttribute("style");
  const text = code.trim();
  let valid = false;
  // Parse only the published demo grammar. Never interpret user input as markup or script.
  if (mode === 0) {
    const match = text.match(/^<(h1|p|strong|em|button)>([^<>]+)<\/\1>$/i);
    if (match) {
      const child = document.createElement(match[1]);
      child.textContent = match[2];
      if (match[1].toLowerCase() === "button") child.className = "btn primary";
      target.append(child);
      valid = true;
    }
  } else if (mode === 1) {
    const rule =
      text.match(/^(color|background-color)\s*:\s*(#[a-f0-9]{6});?$/i) ||
      text.match(/^(font-size)\s*:\s*((?:1[2-9]|[23]\d|4[0-8])px);?$/i);
    target.textContent = "Hello, world!";
    if (rule) {
      target.style.setProperty(rule[1].toLowerCase(), rule[2]);
      valid = true;
    }
  } else {
    const match = text.match(/^add\("(palm|star|cat|lamp)",\s*(10|\d),\s*(10|\d)\);?$/);
    if (match) {
      target.textContent = icons[match[1]];
      target.style.cssText = "background:transparent;padding:0;font-size:36px;";
      target.style.left = 10 + 8 * Number(match[2]) + "%";
      target.style.top = 90 - 8 * Number(match[3]) + "%";
      valid = true;
    }
  }
  $("#error").textContent = valid ? "" : "Unsupported line. Follow the example in the guide.";
  $("[data-act=publish]").disabled = !valid || (route === "playground" && used());
  return valid;
}
for (const id of ["blank", "playground"]) {
  page(id, id === "blank" ? "First contribution" : "Playground", () => sandbox(id === "blank"));
  pages[id].mount = () => {
    $("#code").oninput = preview;
    preview();
  };
}
actions.size = (_, button) => {
  narrow = !narrow;
  $("#stage").classList.toggle("narrow", narrow);
  button.textContent = narrow ? "Desktop" : "Mobile";
};
actions.mode = (i) => {
  mode = i;
  render();
  $("#code").focus();
};
actions.publish = () => {
  if (!preview()) return;
  if (route === "blank") return go("playground");
  if (used()) return;
  if (!offline) {
    if (!account) return go("signin");
    return publishToServer(modes[mode], drafts[mode]);
  }
  state.lines.unshift({ date: day(), mode, code: drafts[mode], name: state.name });
  save();
  historyMode = 0;
  selected = 0;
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
    <h2>${["Create a heading", "Change the color", "Plant a palm"][guide]}</h2>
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
