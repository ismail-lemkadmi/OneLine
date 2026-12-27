let archiveSeason = 0,
  historySeason = 0,
  focusedLine = 0,
  historyFilter = 0,
  rankFilter = "global";
function openHistory(season, id = 0) {
  historySeason = season;
  focusedLine = id;
  historyFilter = 0;
  if (route === "history") render();
  else go("history");
}
function rankList(rows) {
  return (
    rows
      .map((r, i) =>
        line(r.name + (r.mine ? " (you)" : ""), r.country || "—", r.xp + " XP", "", String(i + 1)),
      )
      .join("") || "<p>No public contributions in this ranking yet.</p>"
  );
}

if (!offline) {
  remotePage("history", async () => {
    const { seasons, season, lines } = await featureRequest("history&season=" + historySeason);
    const list = lines.filter((l) => !historyFilter || l.mode === modes[historyFilter - 1]).reverse();
    const current = list.find((item) => item.id === focusedLine) || list[0];
    return (node) => {
      node.innerHTML =
        title("History", "Browse the visible lines in publication order, newest first.") +
        (seasons.length
          ? `<label>Season<select id="seasonSelect">${seasons.map((s) => `<option value="${s.id}" ${season?.id === s.id ? "selected" : ""}>${esc(s.title)}</option>`).join("")}</select></label>`
          : "") +
        tabs(["All lines", ...modes], historyFilter, "historyMode") +
        (current
          ? `<div class="grid equal"><div class="panel historyList">${list
              .map(
                (item) =>
                  line(
                    item.author + " · #" + item.seq,
                    item.mode + " · " + item.utc_day,
                    item.likes + " ♥",
                    "chooseLine:" + item.id,
                    item.author,
                  ) + (item === current ? "<code>" + esc(item.source) + "</code>" : ""),
              )
              .join("")}</div>
        <div class="panel stack">
          <h2>Version ${current.seq}</h2><div class="world historyPreview"></div>
          <p>${esc(current.author)} · ${esc(current.mode)} · ${current.utc_day}</p>
          ${current.mine ? "" : account ? btn("reaction", current.liked ? "Unlike" : "Like ♥") : link("signin", "Sign in to like")}
          ${account && !current.mine ? btn("flagLine:" + current.id, "Report line") : ""}
          ${btn("inspectLine", "Inspect in playground")}</div></div>`
          : "<p>No visible lines for this selection.</p>");
      if ($("#seasonSelect")) $("#seasonSelect").onchange = (e) => openHistory(Number(e.target.value));
      if (!current) return;
      drawCanvas($(".historyPreview"), { season, lines: lines.filter((l) => l.seq <= current.seq) });
      const active = node.querySelector('[data-act="chooseLine:' + current.id + '"]');
      active.setAttribute("aria-current", "true");
      active.classList.add("accent");
      if (focusedLine) node.querySelector(".historyList").scrollTop = active.offsetTop - 12;
      actions.inspectLine = () => inspect(modes.indexOf(current.mode), current.source);
      actions.reaction = async (_, el) => {
        if (
          (await writeFeature({ action: "like", line: current.id, liked: !current.liked }, el)) &&
          el.isConnected
        ) {
          focusedLine = current.id;
          render();
        }
      };
    };
  });
  actions.chooseLine = (id) => {
    focusedLine = id;
    render();
  };
  actions.historyMode = (i) => {
    historyFilter = i;
    focusedLine = 0;
    render();
  };

  remotePage("museum", async () => {
    const seasons = await featureRequest("museum");
    return (node) => {
      node.innerHTML =
        title("Museum", "Explore the websites we built together.") +
        `<div class="grid equal">${
          seasons
            .map(
              (s) => `<div class="panel stack">
        <div class="world historyPreview" id="cover${s.id}"></div>
        <h2>${esc(s.title)}</h2>
        <p>Season ${s.number} · ${s.total} lines · ${s.status === "active" ? "In progress" : "Archived"}</p>
        ${btn("viewSeason:" + s.id, "Explore season →", "primary wide")}
        ${s.status === "active" ? link("watch", "Shared site") : ""}</div>`,
            )
            .join("") || "<p>No seasons yet.</p>"
        }</div>`;
      for (const s of seasons) {
        const cover = $("#cover" + s.id);
        featureRequest("history&season=" + s.id)
          .then((data) => {
            if (cover.isConnected && data.season) drawCanvas(cover, data);
          })
          .catch(() => (cover.textContent = "Preview unavailable"));
      }
    };
  });
  actions.viewSeason = (id) => {
    archiveSeason = id;
    go("season");
  };
  remotePage("season", async () => {
    const { season, lines } = await featureRequest("history&season=" + archiveSeason);
    if (!season)
      return (node) => (node.innerHTML = title("Season unavailable") + link("museum", "Museum"));
    const { rows } = await featureRequest("leaderboard&season=" + season.id);
    return (node) => {
      node.innerHTML =
        title(esc(season.title), "Season " + season.number + " · " + season.status) +
        `<div class="grid"><div class="stack"><div class="panel">
        <div class="world historyPreview" id="replay"></div>
        <div class="row between">${lines.length ? btn("playSeason", "▶ Replay season") : ""}<small id="frame"></small></div>
        ${lines.length ? `<input type="range" id="scrub" aria-label="Replay position" value="${lines.length}" min="0" max="${lines.length}">` : ""}
        </div>${stats({ Builders: season.builders, Lines: season.total, Countries: season.countries })}</div>
        <div class="panel stack"><h2>Top contributors</h2>${rankList(rows.slice(0, 5))}
        ${btn("seasonHistory", "All lines")}${link("museum", "Back to museum")}</div></div>`;
      let cursor = lines.length,
        timer;
      function frame() {
        drawCanvas($("#replay"), { season, lines: lines.slice(0, cursor) });
        $("#frame").textContent = cursor + " / " + lines.length + " lines";
        if ($("#scrub")) $("#scrub").value = cursor;
      }
      function stop() {
        clearInterval(timer);
        timer = null;
        if ($("#scrub"))
          $('[data-act="playSeason"]').textContent =
            cursor === lines.length ? "▶ Replay season" : "▶ Continue";
      }
      frame();
      actions.seasonHistory = () => openHistory(season.id);
      actions.playSeason = (_, el) => {
        if (timer) return stop();
        if (cursor === lines.length) cursor = 0;
        frame();
        el.textContent = "Pause";
        timer = setInterval(() => {
          cursor = Math.min(lines.length, cursor + Math.ceil(lines.length / 80));
          frame();
          if (cursor === lines.length) stop();
        }, 550);
      };
      if ($("#scrub"))
        $("#scrub").oninput = (e) => {
          cursor = Number(e.target.value);
          stop();
          frame();
        };
      dispose = () => clearInterval(timer);
    };
  });

  remotePage("leaderboard", async () => {
    const { rows, country } = await featureRequest("leaderboard&filter=" + rankFilter);
    const me = rows.findIndex((r) => r.mine);
    const filters = country ? ["global", "country", "week"] : ["global", "week"];
    return (node) => {
      node.innerHTML =
        title("Leaderboard", "Active season · 10 XP per visible line") +
        tabs(
          filters.map((x) => (x === "country" ? country : x === "week" ? "This week" : "Global")),
          filters.indexOf(rankFilter),
          "ranking",
        ) +
        `<div class="grid"><div class="panel">${rankList(rows)}</div>
        <div class="panel"><small>Your position</small><h2 class="accent">${me < 0 ? "Unranked" : "#" + (me + 1)}</h2>
        <p>${me >= 0 ? rows[me].xp + " XP" : account ? "No public lines in this selection." : "Sign in to see your position."}</p>
        ${account ? link("profile", "View profile") : link("signin", "Sign in")}</div></div>`;
      actions.ranking = (i) => {
        rankFilter = filters[i];
        render();
      };
    };
  });
}
