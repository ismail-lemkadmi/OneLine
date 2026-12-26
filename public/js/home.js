const menu = document.querySelector('#menu');
const nav = document.querySelector('#links');
const modal = document.querySelector('dialog');
const content = document.querySelector('#content');
const events = ['Yuki added a rooftop café.', 'Omar painted the shutters.', 'Ismail planted a palm tree.'];
let timer;

function toggleMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  nav.classList.toggle('open', open);
}

menu.onclick = () => {
  const open = !nav.classList.contains('open');
  toggleMenu(open);
  if (open) {
    nav.querySelector(window.innerWidth > 900 ? '.extra' : 'button').focus();
  }
};
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    toggleMenu(false);
    menu.focus();
  }
});
document.addEventListener('focusin', event => {
  if (!event.target.closest('header')) toggleMenu(false);
});
matchMedia('(max-width: 900px)').onchange = () => toggleMenu(false);

function setupEditor() {
  const line = content.querySelector('input');
  const result = content.querySelector('output');
  line.oninput = () => {
    // Only text is inserted into an allowlisted element. Never execute input.
    const match = line.value.trim().match(/^<(h1|p|strong|em)>([^<>]*)<\/\1>$/i);
    if (!match) {
      result.textContent = 'Use one supported tag and its closing tag.';
      return;
    }
    const element = document.createElement(match[1]);
    element.textContent = match[2];
    result.replaceChildren(element);
  };
  line.oninput();
}

function setupReplay() {
  const pause = content.querySelector('#pause');
  let index = 0;
  function next() {
    content.querySelector('#event').textContent = events[index];
    index = (index + 1) % events.length;
  }
  next();
  timer = setInterval(next, 2500);
  pause.onclick = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
      pause.textContent = 'Resume';
    } else {
      timer = setInterval(next, 2500);
      pause.textContent = 'Pause';
    }
  };
}

modal.onclose = () => clearInterval(timer);
document.addEventListener('click', event => {
  const trigger = event.target.closest('[data-open]');
  if (!event.target.closest('header') || trigger) {
    if (nav.classList.contains('open') && trigger) menu.focus();
    toggleMenu(false);
  }
  if (!trigger) return;
  const id = trigger.dataset.open;
  document.querySelector('#heading').textContent = id === 'editor' ? 'Playground' : trigger.textContent;
  content.replaceChildren(document.getElementById(id).content.cloneNode(true));
  if (id === 'editor') setupEditor();
  if (id === 'watch') setupReplay();
  if (id === 'history') {
    for (const change of events) {
      const item = document.createElement('li');
      item.textContent = change;
      content.querySelector('ol').append(item);
    }
  }
  if (!modal.open) modal.showModal();
  content.querySelector('input')?.focus();
});
