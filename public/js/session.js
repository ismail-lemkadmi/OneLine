const offline = location.protocol === "file:";
const restricted = new Set(["dashboard","profile","settings","onboarding","notifications","achievements","admin"]);
let account = null;
let configured = false;
let initialized = offline;
let sessionError = "";
const signInErrors = {
  expired: "This sign-in link expired. Please try again.",
  invalid: "GitHub did not return a valid code.",
  cancelled: "Sign-in cancelled. You can try again.",
  disabled: "This account is disabled.",
  unavailable: "Sign-in is temporarily unavailable.",
  config: "GitHub sign-in needs server configuration."
};

async function requestAccount(payload) {
  const response = await fetch("session.php", payload ? {
    method: "POST",
    headers: {"Content-Type":"application/json", "X-OneLine":"1"},
    body: JSON.stringify(payload)
  } : {cache:"no-store"});
  if (response.status === 401) {
    location.replace("/#signin");
    location.reload();
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Account unavailable");
  return data;
}

function applySession(data) {
  configured = data.configured;
  account = data.member;
  state = structuredClone(defaults);
  Object.assign(state, {
    light:account?.theme==="light",font:account?.font_size||14,
    hideCountry:!!account?.hide_country,hideWork:!!account?.hide_work,
    muteLikes:!!account?.mute_likes,muteMentions:!!account?.mute_mentions,
    joined: !!account,
    setup: !!account?.setup,
    name: account?.name || "Guest",
    country: account?.country || "",
    experience: account?.experience || "Learning to code",
    bio: account?.bio || ""
  });
}

function canVisit(id) {
  if (offline) return true;
  if (id === "admin") return ["moderator","admin"].includes(account?.role);
  return !restricted.has(id) || !!account;
}

function resolvePage(id) {
  if (offline) return id;
  if (!canVisit(id)) return account ? "dashboard" : "signin";
  if (account && !account.setup) return "onboarding";
  if (account && ["signin","onboarding"].includes(id)) return "dashboard";
  return id;
}

function restorePending() {
  try {
    const item = JSON.parse(sessionStorage.getItem("ol.pending"));
    sessionStorage.removeItem("ol.pending");
    if (!item || !Number.isInteger(item.mode) || !parseEdit(modes[item.mode],item.source)) return false;
    mode = item.mode;
    drafts[mode] = item.source;
    return true;
  } catch { return false; }
}

async function boot() {
  if (!offline) {
    const reason = new URLSearchParams(location.hash.split("?")[1]).get("error");
    if (Object.hasOwn(signInErrors,reason)) sessionError = signInErrors[reason];
    try {
      applySession(await requestAccount());
    } catch {
      applySession({configured:false,member:null});
      sessionError = "Account service unavailable. Please reload.";
    }
    if (account?.setup) {
      try {
        await featureRequest("",{action:"sync"});
      } catch {
        toast("Could not refresh your rewards. Please try again later.");
      }
    }
    if (account?.setup && location.hash === "#dashboard" && restorePending()) {
      history.replaceState(null,"","#playground");
    }
    initialized = true;
  }
  render();
}

async function persistProfile(form) {
  const fields = Object.fromEntries(new FormData(form));
  try {
    const result = await requestAccount({
      action:"profile", experience:state.experience, bio:state.bio, ...fields
    });
    account = result.member;
    Object.assign(state,fields,{name:account.name,setup:true});
    return true;
  } catch (error) {
    toast(error.message);
    return false;
  }
}

// Avoid showing a cached private screen after a logout in another tab.
window.addEventListener("pageshow", event => {
  if (!offline && event.persisted) location.reload();
});
async function checkSession() {
  if (offline || !initialized || document.hidden) return;
  try {
    const data = await requestAccount();
    if (account?.id !== data.member?.id || account?.role !== data.member?.role ||
        account?.setup !== data.member?.setup) {
      location.reload();
    } else if (account) {
      account.lastDay = data.member.lastDay;
    }
  } catch {
    // Transport errors are not logouts. Preserve a draft until the next verified check.
    if (account && route !== "playground" && route !== "blank") location.reload();
  }
}
document.addEventListener("visibilitychange", checkSession);
if (!offline) setInterval(checkSession, 60000);
