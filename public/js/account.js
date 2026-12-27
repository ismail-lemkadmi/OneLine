page(
  "signin",
  "Sign in",
  () => `<div class="grid equal auth">${city()}
  <div class="stack center"><img width="68" src="assets/icon.svg" alt="">
    ${title("Join OneLine", "Sign in to publish your daily line and keep track of what you build.")}
    ${offline ? btn("join", "Try offline demo", "primary wide") :
      configured ? '<a class="btn primary wide" href="/oauth.php?start=1">Continue with GitHub ↗</a>' :
      '<p>GitHub sign-in is not configured on this server.</p>'}
    ${sessionError ? '<p role="alert">'+esc(sessionError)+'</p>' : ""}
    <a href="#watch">Prefer to look around? View the shared site →</a>
  </div></div>`,
);
actions.join = () => {
  if (!offline) return;
  state.joined = true;
  save();
  go(state.setup ? "dashboard" : "onboarding");
};
actions.logout = async () => {
  if (!offline) {
    try {
      await requestAccount({action:"logout"});
      location.replace("/#signin");
      location.reload();
    } catch { toast("Unable to sign out. Please try again."); }
    return;
  }
  state.joined = false;
  save();
  go("signin");
};
const profileFields =
  () => `<label>Display name<input name="name" value="${esc(state.name)}" required maxlength="24" pattern=".*\\S.*"></label>
  <label>Country · optional<input name="country" maxlength="40" value="${esc(state.country)}"></label>`;
const levels = ["Learning to code", "Building projects", "Professional developer", "Prefer not to say"];
page(
  "onboarding",
  "Onboarding",
  () => `<div class="grid equal auth">${city()}<div>
  <small>Set up your profile</small>
  ${title("How should we credit you?")}
  <form id="setup" class="spaced">${profileFields()}
    <label>Experience · optional<select name="experience">${levels.map((x) => `<option ${state.experience === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
    <button class="btn primary wide">Enter OneLine →</button>
  </form></div></div>`,
);
function updateProfile(form) {
  for (const [key, value] of new FormData(form)) state[key] = value.trim();
  save();
}
document.addEventListener("submit", async (event) => {
  if (event.target.id !== "setup") return;
  event.preventDefault();
  if (!offline) {
    if (await persistProfile(event.target)) go(restorePending() ? "playground" : "dashboard");
    return;
  }
  state.setup = state.joined = true;
  updateProfile(event.target);
  go("dashboard");
});
page(
  "dashboard",
  "Dashboard",
  () => `
  ${title("Welcome back, " + esc(state.name), used() ? "Published today. Your next line unlocks at 00:00 UTC." : "Your line is ready. Where will it go today?")}
  ${stats({ Streak: "7 days", Level: "06", "Total XP": 840 + state.lines.length * 10 })}
  <div class="grid spaced"><div class="stack">${city()}
    <div class="row between"><h2>Pixel City</h2><small>Day 08 / 30</small></div>
    ${link("playground", used() ? "Preview another line" : "Write today’s line ↗", "primary wide")}
    ${link("docs", "Read the guide")}</div>${feed()}</div>`,
);
