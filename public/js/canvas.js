// Each line describes one allowed edit. User text never enters an HTML or script parser.
function parseEdit(kind, source) {
  if (typeof source !== "string" || Array.from(source).length > 200 || /[\0\r\n]/.test(source)) return null;
  const value = source.trim();
  if (kind === "HTML") {
    const m = value.match(/^<(h1|p|strong|em|button)>([^<>]+)<\/\1>$/i);
    return m && { tag: m[1].toLowerCase(), text: m[2] };
  }
  if (kind === "CSS") {
    const m = value.match(/^(color|background-color)\s*:\s*(#[a-f0-9]{6});?$/i) ||
      value.match(/^(font-size)\s*:\s*((?:1[2-9]|[23]\d|4[0-8])px);?$/i);
    return m && { property: m[1].toLowerCase(), value: m[2] };
  }
  if (kind === "Actions") {
    const m = value.match(/^add\("(palm|star|cat|lamp)",\s*(10|\d),\s*(10|\d)\);?$/);
    return m && { icon: m[1], x: Number(m[2]), y: Number(m[3]) };
  }
  return null;
}

async function readCanvas() {
  if (offline) {
    const lines = state.lines.slice().reverse().map((entry, index) => ({
      seq: index + 1, author: entry.name, source: entry.code, mode: modes[entry.mode]
    }));
    return {season:{title:"Pixel City",canvas:{template:"city"},dayNumber:8,duration:30},
      lines,revision:lines.length};
  }
  const response = await fetch("api.php?view=canvas", {cache:"no-store",signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw new Error("Cannot load this season.");
  return response.json();
}

function textNode(edit) {
  const child = document.createElement(edit.tag);
  child.textContent = edit.text;
  if (edit.tag === "button") {
    child.type = "button";
    child.disabled = true;
  }
  return child;
}

function sticker(edit) {
  const node = document.createElement("span");
  node.className = "sticker";
  node.dataset.cell = edit.x + "," + edit.y;
  node.textContent = icons[edit.icon];
  node.title = edit.icon + " (" + edit.x + ", " + edit.y + ")";
  node.style.left = 9 + 8.2 * edit.x + "%";
  node.style.top = 90 - 8 * edit.y + "%";
  return node;
}

// Build the shared layer once. Keystrokes only replace a private overlay.
function drawCanvas(stage, data) {
  stage.replaceChildren();
  stage.classList.toggle("town", data.season.canvas?.template === "city");
  const notes = document.createElement("div");
  notes.className = "notes";
  if (stage.id === "stage") notes.id = "sample";
  const cells = new Map();
  const styles = new Map();
  for (const item of data.lines) {
    const edit = parseEdit(item.mode,item.source);
    if (!edit) continue;
    if (edit.tag) {
      const node = textNode(edit);
      node.title = item.author + " · #" + item.seq;
      notes.append(node);
    } else if (edit.property) {
      styles.set(edit.property,edit.value);
    } else {
      cells.set(edit.x + "," + edit.y,edit);
    }
  }
  for (const edit of cells.values()) stage.append(sticker(edit));
  stage.append(notes);
  let covered;
  function overlay(draft) {
    if (covered) covered.hidden = false;
    stage.querySelectorAll(".draft").forEach(node => node.remove());
    notes.removeAttribute("style");
    for (const [key,value] of styles) notes.style.setProperty(key,value);
    if (draft?.property) notes.style.setProperty(draft.property,draft.value);
    if (draft?.tag || draft?.icon) {
      if (draft.icon) {
        covered = stage.querySelector('[data-cell="' + draft.x + ',' + draft.y + '"]');
        if (covered) covered.hidden = true;
      }
      const node = draft.tag ? textNode(draft) : sticker(draft);
      node.classList.add("draft");
      (draft.tag ? notes : stage).append(node);
    }
    if (!notes.childElementCount && (styles.size || draft?.property)) {
      const example = document.createElement("span");
      example.className = "draft";
      example.textContent = "Hello, world!";
      notes.append(example);
    }
    notes.scrollTop = notes.scrollHeight;
  }
  overlay(null);
  return overlay;
}
