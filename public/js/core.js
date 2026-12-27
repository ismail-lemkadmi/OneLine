const $ = (selector) => document.querySelector(selector);
const pages = {};
const actions = {};
const defaults = {
  name: "Ismail",
  country: "Morocco",
  experience: "Learning to code",
  bio: "One line at a time.",
  posts: [],
  read: [],
  lines: [],
  decisions: {},
  font: 14,
};
const storageKey = "oneline.demo.v1";
let state = { ...defaults };
try {
  if (location.protocol === "file:") Object.assign(state, JSON.parse(localStorage.getItem(storageKey)));
} catch {}
let route, notice, dispose;
function save() {
  if (!offline) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    toast("Storage unavailable. Changes last until reload.");
  }
}
function toast(message) {
  $("#status").textContent = message;
  clearTimeout(notice);
  notice = setTimeout(() => ($("#status").textContent = ""), 3100);
}
function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
const day = () => new Date(Date.now()+serverOffset).toISOString().slice(0, 10);
const used = () => offline ? state.lines.some((item) => item.date === day()) : account?.lastDay === day();
const go = (id) => (location.hash = id);
const link = (id, label, style = "") => `<a class="btn ${style}" href="#${id}">${label}</a>`;
const btn = (action, label, style = "") =>
  `<button class="btn ${style}" data-act="${action}">${label}</button>`;
const title = (name, info = "") => `<h1>${name}</h1>${info ? "<p>" + info + "</p>" : ""}`;
const stats = (entries) =>
  "<dl>" +
  Object.entries(entries)
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
    .join("") +
  "</dl>";
const city = () =>
  `<div class="city"><img src="assets/city.jpg" alt="Pixel City, a seaside town with blue doors, a café and a sunbathing cat">${offline?'<b class="tag">Yuki</b><b class="tag">'+esc(state.name.slice(0,9))+'</b>':""}</div>`;
const avatar = (name) => `<span class="avatar">${esc(name.slice(0, 2).toUpperCase())}</span>`;
function line(name, detail, time = "", action = "", mark = name) {
  const tag = action ? "button" : "div";
  return `<${tag} class="line" ${action ? 'data-act="' + action + '"' : ""}>${avatar(mark)}<span class="grow"><strong>${esc(name)}</strong><span class="muted">${esc(detail)}</span></span><small>${esc(time)}</small></${tag}>`;
}
function tabs(labels, selected, action) {
  return (
    '<div class="tabs">' +
    labels
      .map(
        (label, i) =>
          `<button aria-pressed="${selected === i}" data-act="${action}:${i}">${esc(label)}</button>`,
      )
      .join("") +
    "</div>"
  );
}
const activity = [
  ["Yuki", "Added a rooftop café", "2m"],
  ["Omar", "Painted the shutters", "8m"],
  ["Lina", "Added a giant cat", "15m"],
  ["Aziz", "Lit the street lamps", "21m"],
];
const feed = () =>
  '<div class="panel"><h3>Season activity</h3>' + activity.map((a) => line(...a)).join("") + "</div>";
const page = (id, label, view) => (pages[id] = { label, view });
