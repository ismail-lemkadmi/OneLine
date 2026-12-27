// Online staff screens. The API authenticates every read and every mutation.
if (!offline) {
  const labels = {
    overview: "Overview",
    open: "Reports",
    resolved: "Resolved",
    lines: "Code",
    members: "Members",
    seasons: "Seasons",
    audit: "Audit log",
  };
  let view = "overview",
    search = "",
    offset = 0,
    selectedReport = 0;
  const rootAdmin = () => account?.role === "admin";
  const sections = () => Object.keys(labels).filter((key) => key !== "members" || rootAdmin());
  const command = (op, id, label, style = "") =>
    `<button type="button" class="btn ${style}" data-op="${op}" data-id="${id}">${esc(label)}</button>`;
  const timestamp = (value) => String(value).slice(0, 16);
  const empty = (text) => `<div class="panel"><p>${esc(text)}</p></div>`;

  async function mutate(payload) {
    const moderation = payload.action === "moderate";
    const response = await fetch(moderation ? "api.php" : "admin.php", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-OneLine": "1" },
      body: JSON.stringify(payload),
    });
    if (response.status === 401) {
      location.replace("/#signin");
      location.reload();
      return;
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to save.");
  }

  // All decisions require explicit confirmation and a reason.
  function confirmAction(op, id, context) {
    const titles = {
      report: "Report line",
      hide: "Hide line",
      dismiss: "Dismiss report",
      undo: "Undo decision",
      ban: "Ban member",
      unban: "Unban member",
      promote: "Make moderator",
      demote: "Remove moderator role",
      plan: "Plan season",
      launch: "Launch season",
      archive: "Archive season",
    };
    if (!Object.hasOwn(titles, op)) return;
    const notes = {
      ban: "This signs the member out on every device and blocks future sign-ins.",
      unban: "The member will need to sign in again.",
      promote: "This grants review access and ends all existing sessions.",
      demote: "Review access will be removed and existing sessions revoked.",
      launch: "This starts the season now and opens two community threads.",
      archive: "Publishing closes immediately. This season stays in the museum.",
      hide: "Public views will no longer show this contribution.",
      undo: "The report will reopen. Other active hides still apply.",
    };
    const dialog = document.createElement("dialog");
    dialog.className = "staffDialog";
    dialog.setAttribute("aria-labelledby", "decisionTitle");
    dialog.innerHTML = `<form><small>ONE LINE / ${esc(context)}</small><h2 id="decisionTitle">${titles[op]}</h2>
      ${notes[op] ? `<p>${notes[op]}</p>` : ""}
      ${
        op === "plan"
          ? `<label>Season name<input name="title" required maxlength="100"></label>
        <label>Starting canvas<select name="template"><option value="city">Pixel City</option><option value="blank">Blank page</option></select></label>
        <label>Duration in days<input name="days" type="number" min="1" max="365" required value="30"></label>`
          : ""
      }
      <label>Reason<input name="reason" maxlength="${op === "report" ? 120 : 500}" required pattern=".*\\S.*"></label>
      ${op === "report" ? '<label>Details (optional)<textarea name="details" maxlength="500"></textarea></label>' : ""}
      <p role="alert"></p>
      <div class="row between"><button type="button" class="btn">Cancel</button>
        <button type="submit" class="btn primary">${titles[op]}</button></div></form>`;
    main.append(dialog);
    const form = dialog.querySelector("form");
    const cancel = form.querySelector('[type="button"]');
    cancel.onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    dialog.oncancel = (e) => {
      if (cancel.disabled) e.preventDefault();
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fields = Object.fromEntries(new FormData(form));
      const payload = ["hide", "dismiss", "undo"].includes(op)
        ? { action: "moderate", decision: op, report: id, reason: fields.reason }
        : { action: op, id, ...fields };
      if (op === "plan") payload.days = Number(fields.days);
      for (const input of form.elements) input.disabled = true;
      try {
        await mutate(payload);
        if (!dialog.isConnected) return;
        dialog.close();
        toast(op === "report" ? "Report sent for review." : "Saved to the audit log.");
        if (route === "admin") {
          selectedReport = 0;
          if (op === "report") change("open");
          else {
            offset = 0;
            render();
          }
        }
      } catch (error) {
        dialog.querySelector('[role="alert"]').textContent = error.message;
        for (const input of form.elements) input.disabled = false;
      }
    };
    dialog.showModal();
  }

  actions.flagLine = (id) => confirmAction("report", id, "Line #" + id);
  function change(next) {
    view = next;
    search = "";
    offset = 0;
    selectedReport = 0;
    render();
  }
  actions.staffTab = (i) => change(sections()[i]);
  actions.staffPage = (i) => {
    offset = i;
    selectedReport = 0;
    render();
  };
  actions.staffRefresh = () => render();

  function overview({ metrics: m, days }) {
    const peak = Math.max(1, ...days.map((d) => d.total));
    const chart = Array.from({ length: 7 }, (_, i) => {
      const day = new Date(Date.now() - (6 - i) * 86400000).toISOString().slice(0, 10);
      const count = days.find((d) => d.utc_day === day)?.total || 0;
      return `<div class="dayBar" title="${day}"><b>${count}</b><span style="height:${Math.max(2, (count / peak) * 108)}px"></span><small>${day.slice(5)}</small></div>`;
    }).join("");
    return `${stats({ Members: m.members, "Visible lines": m.visible, "Open reports": m.pending })}
      <div class="grid spaced">
        <section class="panel"><small>Last 7 days / UTC</small><h2>Published lines</h2>
          <div class="dayChart">${chart}</div>
          <p>${m.today} today · ${m.builders} contributors this week</p></section>
        <div class="panel stack"><small>Current season</small><h2>${esc(m.active || "Between seasons")}</h2>
          <p>${m.hidden} hidden lines · ${m.banned} banned accounts · ${m.reported} total reports</p>
          ${btn("staffTab:1", "Review reports →", "primary")}${btn("staffTab:3", "Browse code")}</div>
      </div>`;
  }

  function queue(rows) {
    if (!rows.length)
      return empty(view === "open" ? "No reports waiting for review." : "No resolved reports.");
    const item = rows.find((r) => r.id === selectedReport) || rows[0];
    return `<div class="grid equal">
      <section class="panel"><h2>${view === "open" ? "Report queue" : "Resolved cases"}</h2>
        ${rows.map((r) => line("#" + r.id + " · " + r.mode, r.reason, r.id === item.id ? "Selected" : timestamp(r.submitted_at), "staffCase:" + r.id, r.author)).join("")}
      </section>
      <section class="panel stack review" data-context="Report #${item.id}">
        <small>Report #${item.id} / Line #${item.contribution_id}</small>
        <h2>${esc(item.reason)}</h2>
        <p>Reported by ${esc(item.reporter)} · ${timestamp(item.submitted_at)} UTC</p>
        ${item.details ? `<p>${esc(item.details)}</p>` : ""}
        <small>${esc(item.title)} · v${item.seq} · ${esc(item.author)} · ${item.hidden_at ? "Hidden" : "Visible"}</small>
        <code>${esc(item.source)}</code>
        <details><summary>Compare versions</summary><p>Previous visible line in this season</p>
          <code>${esc(item.previous || "Initial canvas")}</code>
          <p>Selected line</p><code>${esc(item.source)}</code></details>
        ${
          view === "resolved"
            ? `<p>${esc(item.action)} · ${esc(item.decision_reason)}</p>${command("undo", item.id, "Undo decision")}`
            : `<div class="row">${command("dismiss", item.id, "Dismiss")}${command("hide", item.id, "Hide line", "danger")}</div>`
        }
      </section></div>`;
  }

  function panelRow(r) {
    if (view === "members") {
      const protectedMember = r.role === "admin" || r.id === account.id;
      return `<div class="panel row between" data-context="Member #${r.id} · ${esc(r.display_name)}">
        <div><small>#${r.id} / ${r.role} · ${r.enabled ? "Active" : "Banned"}</small><h3>${esc(r.display_name)}</h3>
          <p>${r.total} contributions · Joined ${r.joined_at.slice(0, 10)}</p></div>
        <div class="row">${
          protectedMember
            ? "<small>Protected</small>"
            : !r.enabled
              ? command("unban", r.id, "Unban")
              : (r.role === "member"
                  ? command("promote", r.id, "Make moderator")
                  : command("demote", r.id, "Remove moderator")) + command("ban", r.id, "Ban", "danger")
        }</div></div>`;
    }
    if (view === "lines")
      return `<div class="panel stack" data-context="Line #${r.id}">
      <div class="row between"><small>#${r.id} · ${esc(r.title)} · ${r.mode} · ${r.utc_day}</small>
      <strong>${esc(r.author)}</strong></div><code>${esc(r.source)}</code>
      <div class="row between"><span>${r.reports} reports · ${r.hidden_at ? "Hidden" : "Visible"}</span>
      ${r.hidden_at ? "" : command("report", r.id, "Flag for review")}</div></div>`;
    if (view === "seasons")
      return `<div class="panel row between" data-context="Season #${r.number} · ${esc(r.title)}">
      <div><small>Season ${r.number} / ${r.status} / ${esc(r.template)}</small><h3>${esc(r.title)}</h3>
      <p>${
        r.status === "planned"
          ? Math.round((Date.parse(r.ends_at + "Z") - Date.parse(r.starts_at + "Z")) / 86400000) +
            " days from launch"
          : timestamp(r.starts_at) + " → " + timestamp(r.ends_at) + " UTC"
      } · ${r.total} lines</p></div>
      ${!rootAdmin() ? "" : r.status === "planned" ? command("launch", r.id, "Launch", "primary") : r.status === "active" ? command("archive", r.id, "Archive", "danger") : ""}</div>`;
    return `<div class="panel"><small>${timestamp(r.happened)} UTC · ${esc(r.actor)} (#${r.actor_id})</small>
      <h3>${esc(r.event)} · ${esc(r.target)}</h3><p>${esc(r.reason)}</p></div>`;
  }

  function list(data) {
    const searchable = ["members", "lines"].includes(view);
    const reports = ["open", "resolved"].includes(view);
    return `${
      searchable
        ? `<form class="row staffSearch"><input aria-label="Search" name="query" value="${esc(search)}" maxlength="100"
      placeholder="${view === "lines" ? "Code, author or line ID" : "Display name or member ID"}"><button class="btn">Search</button></form>`
        : ""
    }
      ${view === "seasons" && rootAdmin() ? command("plan", 0, "Plan season +", "primary") : ""}
      <div class="stack spaced">${reports ? queue(data.rows) : data.rows.map(panelRow).join("") || empty("No entries found.")}</div>
      <div class="row between">${offset ? btn("staffPage:" + (offset - 1), "← Previous") : ""}<small>Page ${offset + 1}</small>
        ${data.more ? btn("staffPage:" + (offset + 1), "Next →") : ""}</div>`;
  }

  pages.admin.label = "Admin panel";
  remotePage("admin", async () => {
    const keys = sections();
    if (!keys.includes(view)) view = "overview";
    const params = new URLSearchParams({ view, page: offset, search });
    const data = await featureRequest("", null, "admin.php?" + params);
    return (node) => {
      node.innerHTML = `<div class="row between"><div><small>${rootAdmin() ? "Administrator" : "Moderator"}</small>
        <h1>Admin panel</h1></div>${btn("staffRefresh", "Refresh")}</div>
        ${tabs(
          keys.map((k) => labels[k]),
          keys.indexOf(view),
          "staffTab",
        )}
        <div id="staffBody">${view === "overview" ? overview(data) : list(data)}</div>`;
      node.onclick = (e) => {
        const el = e.target.closest("[data-op]");
        if (el)
          confirmAction(
            el.dataset.op,
            Number(el.dataset.id),
            el.closest("[data-context]")?.dataset.context || "Seasons",
          );
      };
      actions.staffCase = (id) => {
        selectedReport = id;
        $("#staffBody").innerHTML = list(data);
        if (innerWidth < 761) $(".review").scrollIntoView({ block: "start" });
      };
      const form = node.querySelector(".staffSearch");
      if (form)
        form.onsubmit = (e) => {
          e.preventDefault();
          search = form.elements.query.value.trim();
          offset = 0;
          render();
        };
    };
  });
}
