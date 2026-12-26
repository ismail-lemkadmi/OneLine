function archive(d = 30) {
  return `<div class="archive"><b>Hello,${d > 6 ? " <em>world!</em>" : ""}</b>${d > 19 ? "<mark>made by 642 humans</mark>" : ""}</div>`;
}
page(
  "museum",
  "Museum",
  () => `
  ${title("Museum", "Explore the websites we built together.")}
  <div class="grid equal"><div class="panel">${archive()}<h2>The Blank Page</h2>
    <p>Season 01 · 8,142 lines</p>${link("season", "Explore season →", "primary wide")}</div>
    <div class="panel"><div class="spaced">${city()}</div><h2>Pixel City</h2><p>Season 02 · In progress</p>
    ${link("watch", "Watch live ↗", "wide")}</div></div>`,
);
const builders = [
  ["Yuki", "Japan", 1420, 190],
  ["Omar", "Morocco", 1360, 230],
  ["Lina", "Brazil", 1120, 170],
  ["Aziz", "Tunisia", 980, 90],
  ["Aya", "Egypt", 780, 120],
];
page(
  "season",
  "Season details",
  () => `
  ${title("The Blank Page", "Season 01 · Archived")}
  <div class="grid"><div class="stack"><div class="panel"><div id="replay">${archive()}</div>
    <div class="row between">${btn("replay", "▶ Replay season")}<small id="day">Day 30 / 30</small></div>
  </div>${stats({ Builders: 642, Lines: "8,142", Countries: 31 })}</div>
  <div class="panel"><h2>Top contributors</h2>${builders
    .slice(0, 4)
    .map(([n, c, x]) => line(n, c, x + " XP"))
    .join("")}${link("museum", "Back to museum")}</div></div>`,
);
actions.replay = (_, button) => {
  let d = 0;
  button.disabled = true;
  function step() {
    d++;
    $("#replay").innerHTML = archive(d);
    $("#day").textContent = "Day " + d + " / 30";
    if (d === 30) {
      dispose();
      button.disabled = false;
    }
  }
  const tick = setInterval(step, 180);
  dispose = () => clearInterval(tick);
  step();
};
let rank = 0;
page("leaderboard", "Leaderboard", () => {
  const country = state.country || "Unspecified";
  const score = rank === 2 ? 3 : 2;
  const me = [state.name, country, 840 + 10 * state.lines.length, 80 + 10 * state.lines.length];
  const rows = [...builders, me]
    .filter((row) => rank !== 1 || row[1] === country)
    .sort((a, b) => b[score] - a[score]);
  const pos = rows.indexOf(me);
  return `${title("Leaderboard", "Season 02 · Ranked by XP")}
    ${tabs(["Global", country, "This week"], rank, "rank")}
    <div class="grid"><div class="panel">${rows.map((r, i) => line(r[0] + (r === me ? " (you)" : ""), r[1], r[score] + " XP", "", String(i + 1))).join("")}</div>
    <div class="panel"><small>Your position</small><h1 class="accent">#${String(pos + 1).padStart(2, "0")}</h1>
    <p>${me[score]} XP ${pos ? "· " + (rows[pos - 1][score] - me[score]) + " XP to tie " + esc(rows[pos - 1][0]) : "· Leading this ranking"}</p>
    ${link("profile", "View profile")}</div></div>`;
});
actions.rank = (i) => {
  rank = i;
  render();
};
let topic = 0;
function poll() {
  const sum = 184 + Number(state.vote !== undefined);
  return `<div class="panel"><h2>Next season</h2>${["Retro internet", "Build a game"]
    .map((x, i) => {
      const percent = Math.round((((i ? 70 : 114) + Number(state.vote === i)) * 100) / sum);
      return `<button class="line" aria-pressed="${state.vote === i}" data-act="vote:${i}">${state.vote === i ? "✓ " : ""}${x} · ${percent}%</button><progress aria-label="${x}" max="100" value="${percent}"></progress>`;
    })
    .join("")}<p class="spaced">${sum} votes · 3 days left</p></div>`;
}
page("community", "Community", () => {
  const messages =
    topic === 0
      ? [
          ["Yuki", "A night market on the promenade?", "14m"],
          ["Omar", "I can add lanterns tomorrow.", "9m"],
          ["Lina", "Save a place for the cat!", "2m"],
        ]
      : [["Aya", "Could we build an underwater town?", "1h"]];
  return `${title("Community", "Plan tomorrow’s line with the other builders.")}
    ${tabs(["Pixel City", "Ideas", "Polls"], topic, "topic")}
    ${
      topic === 2
        ? poll()
        : `<div class="grid"><div class="panel">
      <h2>${topic ? "Pitch a season" : "What should we build next?"}</h2>
      ${messages.map((m) => line(...m)).join("")}
      ${state.posts
        .filter((post) => post.topic === topic)
        .map((post) => line(post.name, post.text, "Local"))
        .join("")}
      <form id="reply" class="spaced"><label>Write a reply<input name="text" required maxlength="240" pattern=".*\\S.*" placeholder="Share your idea…"></label>
        <button class="btn primary wide">Post reply</button></form>
    </div>${poll()}</div>`
    }`;
});
pages.community.mount = () => {
  if (!$("#reply")) return;
  $("#reply").onsubmit = (e) => {
    e.preventDefault();
    state.posts.push({ topic, name: state.name, text: e.target.elements.text.value.trim() });
    save();
    render();
    $("#reply input").focus();
    toast("Reply saved locally.");
  };
};
actions.topic = (i) => {
  topic = i;
  render();
};
actions.vote = (i) => {
  state.vote = i;
  save();
  render();
  toast("Your local vote has been updated.");
};
page(
  "profile",
  "Profile",
  () => `
  <div class="row">${avatar(state.name)}<div>${title(esc(state.name), "@" + esc(state.name.toLowerCase().replaceAll(" ", "")) + (state.country && !state.hideCountry ? " · " + esc(state.country) : ""))}</div></div>
  <p>${esc(state.bio)}</p>
  ${stats({ Lines: 32 + state.lines.length, Likes: 147, Streak: "7 days" })}
  <div class="grid spaced"><div class="panel" ${state.hideWork ? "hidden" : ""}><h2>Recent work</h2>
    ${state.lines.map((item) => line(item.name, item.code, item.date, "recent:" + state.lines.indexOf(item))).join("")}
    ${line(state.name, "Added a palm tree", "1d")}${line("The Blank Page", "Styled the welcome button", "1w")}${line("The Blank Page", "Added a footer", "2w")}
    ${link("history", "All contributions")}</div>
    <div class="panel stack"><h2>Level 06</h2><progress max="1000" value="${840 + state.lines.length * 10}" aria-label="Experience"></progress>
    <p>${840 + state.lines.length * 10} XP · Junior Developer</p>${link("achievements", "Achievements")}${link("settings", "Edit profile")}${link("notifications", "Notifications")}</div></div>`,
);
actions.recent = (i) => {
  historyMode = 0;
  selected = i;
  go("history");
};
page(
  "achievements",
  "Achievements",
  () => `
  ${title("Achievements", "3 unlocked · 2 in progress")}
  <div class="grid"><div class="panel">
    ${line("First Line", "Publish your first line.", "Done", "", "01")}
    ${line("On Fire", "Contribute for seven days.", "Done", "", "07")}
    ${line("Crowd Favorite", "Receive 100 likes.", "Done", "", "♥")}
    ${line("Daily Builder", "Reach a 30-day streak.", "7/30", "", "30")}
    ${line("World Builder", "Join five seasons.", "2/5", "", "05")}
  </div><div class="panel"><small>Next milestone</small><h1 class="accent">7 / 30</h1>
    <progress max="30" value="7" aria-label="Day streak"></progress><p>Keep your streak alive to earn the Daily Builder badge.</p>
    ${link("dashboard", "Dashboard")}</div></div>`,
);
