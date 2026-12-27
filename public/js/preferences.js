const alerts = [
  ["Your daily line is ready", "Continue building Pixel City.", "Now", "playground"],
  ["Yuki liked your palm tree", "Pixel City · #3692", "4m", "history"],
  ["On Fire unlocked", "Seven days in a row.", "1h", "achievements"],
  ["Omar mentioned you", "Can we add a fountain?", "3h", "community"],
  ["You reached level 6", "Junior Developer", "1d", "profile"],
];
let inbox = 0,
  settings = 0;
page("notifications", "Notifications", () => {
  const rows = alerts
    .map(([name, text, time], i) => {
      if ((i === 1 && state.muteLikes) || (i === 3 && state.muteMentions)) return "";
      const seen = state.read.includes(i);
      if ((inbox === 1 && seen) || (inbox === 2 && i !== 3)) return "";
      if (i === 0 && used()) {
        name = "Your line is published";
        text = "Next line at 00:00 UTC.";
      }
      return line(name, text, (seen ? "" : "● ") + time, "read:" + i, name);
    })
    .join("");
  return `${title("Notifications")}${tabs(["All", "Unread", "Mentions"], inbox, "inbox")}
    <div class="panel">${rows || "<p>You’re all caught up.</p>"}</div>
    <div class="row spaced">${btn("readAll", "Mark all as read")}${btn("preferences", "Notification settings")}</div>`;
});
actions.inbox = (i) => {
  inbox = i;
  render();
};
actions.readAll = () => {
  state.read = alerts.map((_, i) => i);
  save();
  render();
};
actions.read = (i) => {
  if (!state.read.includes(i)) state.read.push(i);
  save();
  go(alerts[i][3]);
};
actions.preferences = () => {
  settings = 3;
  go("settings");
};
const toggle = (key, label) =>
  `<label><input name="${key}" type="checkbox" ${state[key] ? "checked" : ""}>${label}</label>`;
function appearance() {
  return `<h2>Appearance</h2><div class="row">${btn("light:1", state.light ? "Light ✓" : "Light", state.light ? "primary" : "")}${btn("light:0", state.light ? "Dark" : "Dark ✓", state.light ? "" : "primary")}</div>
    <label class="spaced">Editor font size<select id="size">${[12, 14, 16, 18, 20].map((size) => `<option value="${size}" ${state.font === size ? "selected" : ""}>${size} px</option>`).join("")}</select></label>
    <code>add("palm", 8, 4)</code>`;
}
page("settings", "Settings", () => {
  const fields = [
    profileFields() +
      '<label>Bio<textarea name="bio" maxlength="180">' +
      esc(state.bio) +
      "</textarea></label>",
    appearance(),
    "<h2>Privacy</h2>" +
      toggle("hideCountry", "Hide country on my profile") +
      toggle("hideWork", "Hide recent work on my profile"),
    "<h2>Notifications</h2><p>Choose which new alerts you receive.</p>" +
      toggle("muteLikes", "Mute likes") +
      toggle("muteMentions", "Mute mentions"),
  ];
  return `${title("Settings")}${tabs(["Account", "Appearance", "Privacy", "Notifications"], settings, "settings")}
    <div class="grid"><form class="panel" id="preferences">${fields[settings]}
      ${settings === 1 ? "" : '<button class="btn primary wide spaced">Save changes</button>'}
    </form><div class="panel">${settings === 1 ? "<h2>Theme preview</h2>" + city() : settings === 0 ? appearance() : "<h2>View changes</h2>" + link(settings === 2 ? "profile" : "notifications", settings === 2 ? "Profile" : "Notifications")}</div></div>
    <div class="row spaced">${link("profile", "View profile")}${state.joined ? btn("logout", "Sign out") : link("signin", "Sign in")}</div>`;
});
actions.settings = (i) => {
  settings = i;
  render();
};
let preferenceQueue = Promise.resolve();
function persistPreferences() {
  const {light,font,hideCountry,hideWork,muteLikes,muteMentions}=state;
  const payload={action:"preferences",light,font,hideCountry,hideWork,muteLikes,muteMentions};
  preferenceQueue=preferenceQueue.then(()=>writeFeature(payload));
  return preferenceQueue;
}
actions.light = (i) => {
  state.light = !!i;
  if(!offline) persistPreferences();
  save();
  document.body.classList.toggle("light", state.light);
  $(".bar img").src = state.light ? "assets/light.svg" : "assets/dark.svg";
  document.querySelectorAll('[data-act^="light:"]').forEach((el, n) => {
    el.classList.toggle("primary", n !== i);
    el.textContent = (n === 0 ? "Light" : "Dark") + (n !== i ? " ✓" : "");
  });
};
pages.settings.mount = () => {
  if ($("#size"))
    $("#size").onchange = (e) => {
      state.font = Number(e.target.value);
      if(!offline) persistPreferences();
      save();
      document.body.style.setProperty("--size", state.font + "px");
    };
  $("#preferences").onsubmit = async (e) => {
    e.preventDefault();
    if (settings === 0 && !offline) {
      if (await persistProfile(e.target)) {
        render();
        toast("Profile saved.");
      }
      return;
    }
    if (settings === 0) updateProfile(e.target);
    for (const box of e.target.querySelectorAll("[type=checkbox]")) state[box.name] = box.checked;
    if(!offline && !(await persistPreferences())) return;
    save();
    render();
    toast(offline ? "Settings saved locally." : "Settings saved.");
  };
};
