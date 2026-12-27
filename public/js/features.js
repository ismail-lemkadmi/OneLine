// Offline pages keep the design fixtures. HTTP pages always load from the signed-in session.
async function featureRequest(view, data = null, endpoint = "features.php") {
  const options = { cache: "no-store" };
  if (data)
    Object.assign(options, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-OneLine": "1" },
      body: JSON.stringify(data),
    });
  const res = await fetch(endpoint + (view ? "?view=" + view : ""), options);
  if (res.status === 429) throw new Error("Too many requests. Try again in a minute.");
  if (res.status === 401) {
    location.replace("/#signin");
    location.reload();
    throw new Error("Please sign in again.");
  }
  if (!res.ok)
    throw new Error(
      res.status === 422 ? "Check your input and try again." : "Unable to complete the request.",
    );
  return res.json();
}

function remotePage(id, load) {
  const current = pages[id];
  current.view = () => '<section id="remote" aria-busy="true"><p>Loading…</p></section>';
  current.mount = async () => {
    const node = $("#remote");
    try {
      const show = await load();
      if (node.isConnected) show(node);
    } catch {
      if (node.isConnected)
        node.innerHTML = title(current.label, "Could not load this page.") + btn("retryPage", "Retry");
    } finally {
      node.removeAttribute("aria-busy");
    }
  };
}
actions.retryPage = () => render();

async function writeFeature(payload, element, endpoint) {
  if (!account) {
    go("signin");
    return false;
  }
  if (element) element.disabled = true;
  try {
    await featureRequest("", payload, endpoint);
    return true;
  } catch (error) {
    toast(error.message);
    return false;
  } finally {
    if (element) element.disabled = false;
  }
}

function progressPanel(m) {
  return `<div class="panel stack">
    <h2>Level ${m.level}</h2><progress max="100" value="${m.xp % 100}" aria-label="Level progress"></progress>
    <p>${m.xp} XP · ${100 - (m.xp % 100)} XP to the next level</p>
    ${link("achievements", "Achievements")}${link("settings", "Edit profile")}${link("notifications", "Notifications")}
  </div>`;
}

if (!offline) {
  remotePage("dashboard", async () => {
    const [{ metrics: m }, scene] = await Promise.all([featureRequest("profile"), readCanvas()]);
    return (node) => {
      const season = scene.season;
      node.innerHTML =
        title(
          "Welcome back, " + esc(state.name),
          used() ? "Your next line opens at 00:00 UTC." : "Your daily line is ready.",
        ) +
        stats({ Streak: m.streak + " days", Level: m.level, "Total XP": m.xp }) +
        `<div class="grid spaced"><div class="stack">${
          season
            ? `<div class="world publishedWorld" id="dashboardWorld"></div>
        <div class="row between"><h2>${esc(season.title)}</h2><small>Day ${season.dayNumber} / ${season.duration}</small></div>
        ${link("playground", used() ? "Preview another line" : "Write today’s line ↗", "primary")}`
            : link("museum", "Explore the museum")
        }</div>
        <div class="stack"><div class="panel"><h2>Season activity</h2>
        ${
          scene.lines
            ?.slice(-4)
            .reverse()
            .map((l) => line(l.author, l.mode + " · " + l.source, "#" + l.seq))
            .join("") || "<p>No recent lines.</p>"
        }
        </div>${link("profile", "My profile")}</div></div>`;
      if (season) drawCanvas($("#dashboardWorld"), scene);
    };
  });

  remotePage("profile", async () => {
    const { metrics: m, work } = await featureRequest("profile");
    return (node) => {
      node.innerHTML = `<div class="row">${avatar(state.name)}<div>
        ${title(esc(state.name), ["Member " + account.id, state.hideCountry ? "" : esc(state.country), esc(state.experience)].filter(Boolean).join(" · "))}
        </div></div><p>${esc(state.bio)}</p>
        ${stats({ Lines: m.lines, Likes: m.likes, Streak: m.streak + " days" })}
        <div class="grid spaced"><div class="panel"><h2>Recent work</h2>
        ${
          state.hideWork
            ? "<p>Recent work is hidden by your privacy settings.</p>"
            : work
                .map((l) => line(l.title, l.source, l.utc_day, "myWork:" + l.id, state.name))
                .join("") || "<p>Your published lines will appear here.</p>"
        }
        ${link("history", "Contribution history")}</div>${progressPanel(m)}</div>`;
      actions.myWork = (id) => openHistory(work.find((l) => l.id === id).season_id, id);
    };
  });

  remotePage("achievements", async () => {
    const { metrics, badges } = await featureRequest("profile");
    const count = badges.filter((b) => b.unlocked_at).length;
    const next = badges.find((b) => !b.unlocked_at);
    return (node) =>
      (node.innerHTML =
        title("Achievements", count + " unlocked · " + (badges.length - count) + " in progress") +
        `<div class="grid"><div class="panel">${badges
          .map((b) =>
            line(
              b.title,
              b.description,
              b.unlocked_at ? "Done" : metrics[b.metric] + "/" + b.target,
              "",
              b.unlocked_at ? "✓" : String(b.target),
            ),
          )
          .join("")}</div>
        <div class="panel">${
          next
            ? `<small>Next milestone</small><h2>${esc(next.title)}</h2>
          <progress max="${next.target}" value="${metrics[next.metric]}" aria-label="Progress"></progress>
          <p>${metrics[next.metric]} / ${next.target} · ${esc(next.description)}</p>`
            : "<h2>All badges unlocked</h2>"
        }
          ${link("dashboard", "Dashboard")}</div></div>`);
  });

  remotePage("notifications", async () => {
    const messages = await featureRequest("notifications");
    const names = {
      like: "liked your line",
      mention: "mentioned you",
      award: "Badge unlocked",
      level: "Level up",
      reminder: "Your daily line is ready",
    };
    return (node) => {
      const rows = messages.filter((item) =>
        inbox === 1 ? !item.read_at : inbox === 2 ? item.kind === "mention" : true,
      );
      node.innerHTML =
        title("Notifications") +
        tabs(["All", "Unread", "Mentions"], inbox, "inbox") +
        `<div class="panel">${
          rows
            .map((item) =>
              line(
                [item.actor, names[item.kind]].filter(Boolean).join(" "),
                item.badge || item.created_at.slice(0, 16) + " UTC",
                item.read_at ? "Read" : "● New",
                "read:" + item.id,
                item.actor || "OL",
              ),
            )
            .join("") || "<p>You’re all caught up.</p>"
        }</div>
          <div class="row spaced">${btn("readAll", "Mark all as read")}${btn("preferences", "Notification settings")}</div>`;
      actions.read = async (id, el) => {
        const item = messages.find((item) => item.id === id);
        if (!(await writeFeature({ action: "read", id }, el)) || !node.isConnected) return;
        if (item.kind === "like") openHistory(item.season_id, item.contribution_id);
        else if (item.kind === "mention") openDiscussion(item.thread_id, item.post_id);
        else go({ award: "achievements", level: "profile" }[item.kind] || "playground");
      };
    };
  });
  actions.readAll = async (_, el) => {
    if ((await writeFeature({ action: "readAll" }, el)) && el.isConnected) render();
  };
}
