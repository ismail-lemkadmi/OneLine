let discussion = 0,
  postFocus = 0;
function openDiscussion(thread, post = 0) {
  discussion = thread;
  postFocus = post;
  go("community");
}
function pollCard(item) {
  const total = item.choices.reduce((n, c) => n + Number(c.votes), 0);
  const choices = item.choices
    .map((c) => {
      const percent = total ? Math.round((c.votes * 100) / total) : 0;
      return `<button class="line" aria-pressed="${!!c.mine}" data-act="castVote:${item.id}" data-choice="${c.position}"
      ${item.open ? "" : "disabled"}>${c.mine ? "✓ " : ""}${esc(c.label)} · ${percent}%</button>
      <progress max="100" value="${percent}" aria-label="${esc(c.label)}"></progress>`;
    })
    .join("");
  return `<div class="panel"><h2>${esc(item.question)}</h2>${choices}
    <p class="spaced">${total} votes · ${item.open ? "Closes " + item.closes_at.slice(0, 16) + " UTC" : "Closed"}</p></div>`;
}
if (!offline) {
  const draftsByThread = new Map();
  remotePage("community", async () => {
    const data = await featureRequest("community");
    const { threads = [], polls = [], season } = data;
    const cards = polls.map(pollCard).join("") || "<p>No polls yet.</p>";
    const thread = discussion === -1 ? null : threads.find((t) => t.id === discussion) || threads[0];
    const ids = [...threads.map((t) => t.id), -1];
    return (node) => {
      if (!season) {
        node.innerHTML = title("Community", "No season is open.");
        return;
      }
      node.innerHTML =
        title("Community", "Plan the next line with other builders.") +
        tabs(
          [...threads.map((t) => (t.category === "ideas" ? "Ideas" : season.title)), "Polls"],
          ids.indexOf(thread?.id ?? -1),
          "discussion",
        ) +
        (thread
          ? `<div class="grid"><div class="panel"><h2>${esc(thread.title)}</h2>
          ${thread.posts.map((p) => `<div id="post${p.id}">${line(p.name, p.body, p.published_at.slice(5, 16), account && account.id !== p.member_id ? "mention:" + p.member_id : "", p.name)}</div>`).join("") || "<p>Start the conversation.</p>"}
          ${
            account
              ? `<form id="reply" class="spaced"><label>Reply · Select a name to mention someone
            <input name="text" required maxlength="240" placeholder="Share an idea…" autocomplete="off"></label>
            <button class="btn primary wide">Post reply</button></form>`
              : link("signin", "Sign in to reply")
          }</div>
          <div class="stack">${cards}</div></div>`
          : cards);
      actions.discussion = (i) => {
        discussion = ids[i];
        render();
      };
      if (postFocus) {
        const target = $("#post" + postFocus);
        target?.classList.add("accent");
        target?.scrollIntoView({ block: "center" });
        postFocus = 0;
      }
      const form = $("#reply");
      if (!form) return;
      const input = form.elements.text;
      input.value = draftsByThread.get(thread.id) || "";
      input.oninput = () => draftsByThread.set(thread.id, input.value);
      actions.mention = (id) => {
        const prefix = "@" + id + " ";
        if (input.value.length + prefix.length <= 240) input.value = prefix + input.value;
        input.oninput();
        input.focus();
      };
      form.onsubmit = async (e) => {
        e.preventDefault();
        if (!input.value.trim()) return toast("Write a reply first.");
        if (
          await writeFeature(
            { action: "post", thread: thread.id, body: input.value },
            form.querySelector("button"),
          )
        ) {
          draftsByThread.delete(thread.id);
          if (node.isConnected) {
            render();
            toast("Reply posted.");
          }
        }
      };
    };
  });
  actions.castVote = async (id, el) => {
    if (
      (await writeFeature(
        { action: "vote", poll: id, choice: Number(el.dataset.choice) },
        el,
        "api.php",
      )) &&
      el.isConnected
    ) {
      render();
      toast("Vote recorded.");
    }
  };
}
