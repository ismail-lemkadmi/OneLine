// Client-side sample queue. No server privileges or remote actions.
const reports = [
  [3801, "CSS", "Overlapping content", "1m", "font-size: 128px;", "font-size: 24px;"],
  [3772, "HTML", "Spam", "9m", "<p>Follow me!</p>", "<p>Welcome!</p>"],
  [3752, "Text", "Off-topic", "3h", "Buy now", "Pixel City"],
];
let reportId = 3801,
  compare = false;
page("admin", "Moderation", () => {
  const queue = reports.filter(([id]) => !state.decisions[id]);
  const hidden = Object.values(state.decisions).filter((value) => value === "Hidden").length;
  const report = queue.find((row) => row[0] === reportId) || queue[0];
  return `${title("Moderation", "Demo queue · Decisions only affect this browser.")}
    ${stats({ Open: queue.length, Resolved: 24 + reports.length - queue.length, Hidden: 2 + hidden })}
    <div class="grid spaced"><div class="stack"><div class="panel"><h2>Report queue</h2>
      ${queue.map(([id, type, reason, time], i) => line("#" + id + " · " + type, reason, time, "report:" + id, report[0] === id ? "✓" : "0" + (i + 1))).join("") || "<p>No open reports.</p>"}
    </div>${
      reports.length === queue.length
        ? ""
        : '<div class="panel"><h2>Recent decisions</h2>' +
          reports
            .filter(([id]) => state.decisions[id])
            .map(([id]) => line("#" + id, state.decisions[id], "Undo", "undo:" + id))
            .join("") +
          "</div>"
    }
    </div><div class="panel stack">${
      report
        ? `
      <h2>Review selected line</h2><small>Report #${report[0]}</small>
      <code>${esc(report[4])}</code>
      ${compare ? "<small>Previous version</small><code>" + esc(report[5]) + "</code>" : "<p>Compare the previous version before hiding this change.</p>"}
      ${btn("compare", compare ? "Close comparison" : "Compare versions")}
      <div class="row">${btn("keep:" + report[0], "Dismiss")}${compare ? btn("hide:" + report[0], "Hide line", "primary") : ""}</div>`
        : "<h2>Queue cleared</h2>"
    }</div></div>`;
});
actions.report = (id) => {
  reportId = id;
  compare = false;
  render();
};
actions.compare = () => {
  compare = !compare;
  render();
};
function decide(id, outcome) {
  if (outcome) state.decisions[id] = outcome;
  else delete state.decisions[id];
  compare = false;
  save();
  render();
  toast("Demo report #" + id + " · " + (outcome || "Restored"));
}
actions.undo = (id) => decide(id);
actions.keep = (id) => decide(id, "Dismissed");
actions.hide = (id) => decide(id, "Hidden");
