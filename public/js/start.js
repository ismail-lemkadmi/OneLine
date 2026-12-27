const main = $("main");
$("#skipContent").addEventListener("click", () => main.focus());
const primaryRoutes = ["playground", "history", "museum", "leaderboard", "community"];
const menuLink = (id) =>
  `<a href="#${id}" ${route === id ? 'aria-current="page"' : ""}>${pages[id].label}</a>`;
function render() {
  if (!initialized) return;
  const activeAction = document.activeElement?.dataset.act;
  dispose?.();
  dispose = null;
  const requested = location.hash.slice(1).split("?")[0];
  if (requested === "blank" && route !== "blank") mode = 0;
  route = resolvePage(Object.hasOwn(pages, requested) ? requested : "home");
  if (!offline && route !== requested && requested) history.replaceState(null, "", "#" + route);
  const guest = !state.joined;
  const available = Object.keys(pages).filter((id) => canVisit(id) && !["home", "onboarding", "signin"].includes(id));
  document.body.classList.toggle("light", !!state.light);
  document.body.style.setProperty("--size", Number(state.font) + "px");
  document.title = "OneLine — " + pages[route].label;
  $("header").innerHTML = `<div class="wrap bar">
    <a href="#home"><img width="128" src="assets/${state.light ? "light" : "dark"}.svg" alt="OneLine home"></a>
    <nav aria-label="Main">${primaryRoutes
      .filter((id) => pages[id])
      .map(menuLink)
      .join("")}</nav>
    <a class="login" aria-label="${guest ? "Sign in" : "Dashboard"}" href="#${guest ? "signin" : "dashboard"}">${guest ? "Sign in" : avatar(state.name)}</a>
    <button id="menu" aria-label="Navigation" aria-expanded="false" aria-controls="drawer"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path stroke="currentColor" stroke-width="2" d="M2 4h16M2 10h16M2 16h16"/></svg></button>
    <div id="drawer" class="panel">${available.map(menuLink).join("")}${guest ? "" : btn("logout", "Sign out")}</div></div>`;
  main.className = route === "home" ? "wrap home" : "wrap";
  main.innerHTML = pages[route].view();
  $("footer").innerHTML = (offline ? "Demo · Local changes " : "OneLine · All times UTC ") + (pages.docs ? menuLink("docs") : "");
  const page = pages[route];
  page.mount?.();
  if (!offline && page.live) {
    const clean = dispose;
    const stop = connectLive(page.live);
    dispose = () => { stop(); clean?.(); };
  }
  if (activeAction) {
    const replacement = [...main.querySelectorAll("[data-act]")].find(
      (el) => el.dataset.act === activeAction,
    );
    replacement?.focus({ preventScroll: true });
  }
}
function toggleMenu(open) {
  $("#menu").setAttribute("aria-expanded", String(open));
  $("#drawer").classList.toggle("open", open);
}
document.addEventListener("click", (event) => {
  if (event.target.closest("#menu")) return toggleMenu(!$("#drawer").classList.contains("open"));
  toggleMenu(false);
  const el = event.target.closest("[data-act]");
  if (!el) return;
  const [key, arg] = el.dataset.act.split(":");
  actions[key]?.(Number(arg), el);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && $("#drawer").classList.contains("open")) {
    toggleMenu(false);
    $("#menu").focus();
  }
});
document.addEventListener("focusin", (e) => {
  if (!e.target.closest("#drawer,#menu")) toggleMenu(false);
});
window.addEventListener("hashchange", () => {
  if (location.hash === "#settings" && route === "profile") settings = 0;
  render();
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
});
boot();
