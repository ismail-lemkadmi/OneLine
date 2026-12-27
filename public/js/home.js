page(
  "home",
  "One website. One line a day.",
  () => `
  <section class="hero">
    <div>
      <div class="season">● &nbsp; Season 02 &nbsp; / &nbsp; Pixel City</div>
      <h1>One website.<br>One line<br><span>a day.</span></h1>
      <p>Build a website with developers around the world. Add one line of code every day and see what grows.</p>
      <div class="actions">${link("playground", "Start coding ↗", "primary")}${link("watch", "Watch live")}</div>
    </div>
    ${city()}
  </section>
  <div id="summary">  ${stats({ Developers: "1,248", Countries: 42, "Lines added": (3806 + state.lines.length).toLocaleString("en-US") })}</div>`,
);
page(
  "watch",
  "Watch live",
  () => `
  ${title("Pixel City", "Simulated activity · Season 02")}
  <div class="grid"><div class="stack">${city()}<div class="row between"><strong id="event"></strong>${btn("pause", "Pause")}</div></div>
  <div class="stack">${feed()}${link("playground", "Start coding ↗", "primary")}</div></div>`,
);
pages.watch.mount = () => {
  let index = 0,
    paused = false;
  const step = () => {
    if (paused) return;
    const [name, detail] = activity[index++ % activity.length];
    $("#event").textContent = name + " · " + detail;
  };
  step();
  const timer = setInterval(step, 2500);
  dispose = () => clearInterval(timer);
  actions.pause = (_, el) => (el.textContent = (paused = !paused) ? "Resume" : "Pause");
};
