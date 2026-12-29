// Styles and script of the demo page.

import { DEMO_COLORS } from './system.js';

// Without the "demo" key, the page takes the colors and the font of the system.
const NEUTRAL = {
  background: 'Canvas',
  surface: 'Canvas',
  text: 'CanvasText',
  muted: 'color-mix(in srgb, CanvasText 72%, Canvas)',
  accent: 'LinkText',
  accentSoft: 'color-mix(in srgb, LinkText 14%, Canvas)',
  border: 'color-mix(in srgb, CanvasText 20%, Canvas)',
  font: 'system-ui, sans-serif',
  radius: '8px',
};

const variable = (role) => `--_${role.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

// The roles become variables on html, so they resolve again when the theme changes.
function roleVariables(demo = {}) {
  return [...DEMO_COLORS, 'font', 'radius', 'shadow'].flatMap((role) => {
    const token = demo[role];
    const value = token === undefined ? NEUTRAL[role] : `var(--${role === 'font' ? `font-${token}` : token})`;
    return value ? [`  ${variable(role)}: ${value};`] : [];
  }).join('\n');
}

// The logo of the active theme in the bar, and the samples of the logo section.
function logoStyle(themes) {
  const active = themes.map(({ id }) => `html[data-theme="${id}"] .bar h1 img[data-logo="${id}"] { display: block; }`);
  return `
.bar h1 { display: flex; flex-wrap: wrap; align-items: center; column-gap: 8px; }
.bar h1 small { margin-left: 0; }
.bar h1 img { display: none; min-width: 0; max-width: 100%; height: 36px; object-fit: contain; object-position: left center; }
${active.join('\n')}
.logos { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); gap: 12px; margin-top: 16px; }
.logo { padding: 8px; font-size: 12px; overflow-wrap: anywhere; }
.logo-sample { padding: 24px 16px; border: 1px solid var(--_border); border-radius: var(--_control); }
.logo-sample img { display: block; width: 100%; height: 64px; object-fit: contain; }
.logo figcaption { display: grid; justify-items: start; gap: 2px; padding: 8px 4px 0; }
.logo a { display: inline-flex; align-items: center; min-height: 44px; }`;
}

export function pageStyle(demo, themes) {
  // With a shadow the cards have no visible border; the transparent one stays for forced colors.
  const elevation = demo?.shadow ? '\n.release, .card, .index { border-color: transparent; box-shadow: var(--_shadow); }' : '';
  return `html {
${roleVariables(demo)}
  --_control: min(var(--_radius), 10px);
  --_bar: 57px;
  scroll-padding-top: calc(var(--_bar) + 16px);
  background: var(--_background);
  color: var(--_text);
  font-family: var(--_font);
  line-height: 1.5;
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
body { margin: 0; font-size: 14px; overflow-wrap: break-word; }
h1, h2, h3, h4, p, figure, dl, dd { margin: 0; }
a { color: var(--_accent); }
code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.92em; overflow-wrap: anywhere; }
:focus-visible { outline: 2px solid var(--_accent); outline-offset: 2px; }
.skip { position: absolute; top: -100px; left: 8px; z-index: 5; display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; background: var(--_surface); border: 1px solid var(--_border); border-radius: var(--_control); }
.skip:focus { top: 8px; }

.bar { position: sticky; top: 0; z-index: 4; display: flex; flex-wrap: wrap; align-items: center; column-gap: 12px; padding: 6px 16px; background: var(--_surface); border-bottom: 1px solid var(--_border); }
.bar h1 { min-width: 0; color: var(--_muted); font-size: 15px; font-weight: 500; overflow-wrap: anywhere; }
.bar h1 small { margin-left: 4px; font-size: 12px; font-weight: 400; }
.top { display: flex; flex-wrap: wrap; }
.top a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 10px; border-radius: var(--_control); font-weight: 500; text-decoration: none; }
.top a:hover { text-decoration: underline; }
button { min-width: 44px; min-height: 44px; padding: 0 12px; background: transparent; color: inherit; border: 1px solid var(--_border); border-radius: var(--_control); font: inherit; cursor: pointer; }
.themes { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; margin-left: auto; }
.themes button { border-color: transparent; }
.themes button[aria-pressed="true"] { background: var(--_accent-soft); border-color: var(--_accent); font-weight: 600; }
.themes .toggle { display: inline-flex; align-items: center; justify-content: center; width: 44px; padding: 0; border-color: var(--_border); }
.themes .toggle:hover { background: var(--_accent-soft); }
.toggle[data-icon="moon"] .sun, .toggle[data-icon="sun"] .moon { display: none; }
@media (max-width: 639.98px) {
  html { --_bar: 101px; }
  .bar { column-gap: 8px; padding: 6px 12px; }
  /* A long name takes two lines beside the buttons before they move to another row. */
  .bar h1 { flex: 1 1 72px; line-height: 1.3; }
  .themes button { padding: 0 8px; }
  .top { order: 1; width: 100%; }
}

.layout { max-width: 1440px; margin: 0 auto; padding: 16px; }
.index { display: flex; flex-direction: column; gap: 4px; margin-bottom: 24px; padding: 8px; background: var(--_surface); border: 1px solid var(--_border); border-radius: var(--_radius); }
.index input { flex: none; width: 100%; min-height: 44px; padding: 0 12px; background: var(--_surface); color: var(--_text); border: 1px solid var(--_border); border-radius: var(--_control); font: inherit; font-size: 16px; }
.index-list { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.index-title { padding: 12px 12px 4px; color: var(--_muted); font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
.index ul { margin: 0; padding: 0; list-style: none; }
.index a { display: flex; align-items: center; min-height: 44px; padding: 4px 12px; border-radius: var(--_control); color: var(--_text); text-decoration: none; overflow-wrap: anywhere; }
.index details a { padding-left: 28px; }
.index a:hover, .index summary:hover { background: var(--_accent-soft); }
.index a[aria-current] { background: var(--_accent-soft); font-weight: 600; }
.index a:focus-visible, .index summary:focus-visible { outline-offset: -2px; }
summary { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 12px; border-radius: var(--_control); list-style: none; cursor: pointer; }
summary::-webkit-details-marker { display: none; }
summary::before { content: ""; flex: none; width: 6px; height: 6px; border: solid var(--_muted); border-width: 0 1.5px 1.5px 0; transform: rotate(-45deg); }
details[open] > summary::before { transform: rotate(45deg); }
.index summary { font-weight: 600; }
.none { padding: 8px 12px; color: var(--_muted); }
.none:empty { padding: 0; }

main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 56px; min-width: 0; padding-bottom: 32px; }
/* Containers that take focus from the script or the skip link: no ring around them. */
main:focus, .index:focus { outline: none; }
#tokens, #components { display: grid; grid-template-columns: minmax(0, 1fr); gap: 40px; }
.family, .component-group { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
main h2 { font-size: 24px; font-weight: 700; line-height: 1.25; }
main h3 { font-size: 17px; font-weight: 600; line-height: 1.35; }
.subhead { margin-top: 4px; color: var(--_muted); font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
.release, .card { min-width: 0; background: var(--_surface); border: 1px solid var(--_border); border-radius: var(--_radius); }

.release { max-width: 80ch; padding: 20px 24px; overflow-wrap: anywhere; }
.release > p:first-child { color: var(--_muted); font-size: 13px; }
.release > p:first-child strong { color: var(--_text); }
.release h2 { margin-top: 4px; font-size: 18px; }
.release h3, .release h4 { margin-top: 16px; font-size: 14px; }
.release p + p, .release li > p { margin-top: 8px; }
.release ul, .release ol { margin: 8px 0 0; padding-left: 20px; }
.release li + li { margin-top: 6px; }
.release pre { overflow-x: auto; overflow-wrap: normal; }

.colors { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 160px), 1fr)); align-items: start; gap: 12px; }
.color { padding: 8px; font-size: 12px; overflow-wrap: anywhere; }
.swatch { height: 56px; border: 1px solid var(--_border); border-radius: var(--_control); }
.color figcaption { padding: 8px 4px 0; }
.color figcaption > code { display: block; font-weight: 600; }
.color dl { margin-top: 6px; color: var(--_muted); font-variant-numeric: tabular-nums; }
.color dl div { display: flex; flex-wrap: wrap; justify-content: space-between; column-gap: 8px; }
.color details { margin: 4px -4px -4px; }
.color summary { gap: 8px; padding: 0 4px; color: var(--_muted); }
.color details p { padding: 0 4px 8px; color: var(--_muted); }

.styles { padding: 4px 20px; }
.style { display: grid; grid-template-columns: minmax(0, 1fr); align-items: center; gap: 4px 24px; padding: 14px 0; }
.style + .style { border-top: 1px solid var(--_border); }
.style > p { overflow-wrap: anywhere; }
.style small { color: var(--_muted); font-size: 12px; }
@media (min-width: 768px) {
  .style { grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); }
}

.table { overflow-x: auto; padding: 4px 16px; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th { color: var(--_muted); font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
th, td { padding: 10px 16px 10px 0; text-align: left; vertical-align: middle; }
th:last-child, td:last-child { padding-right: 0; }
tr + tr { border-top: 1px solid var(--_border); }
td.value { color: var(--_muted); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.sample { width: 96px; max-width: 160px; height: 28px; color: var(--_accent); }
@media (max-width: 639.98px) {
  table, tbody, tr, td { display: block; }
  .columns { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  tbody tr { padding: 12px 0; }
  .columns + tr { border-top: 0; }
  td { padding: 0; }
  td:empty { display: none; }
  td:last-child:not(:empty) { margin-top: 4px; }
}

.component { overflow: hidden; }
.component > .name { padding: 12px 16px; border-bottom: 1px solid var(--_border); font-size: 14px; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
iframe { display: block; width: 100%; border: 0; }

@media (min-width: 1024px) {
  .layout { display: grid; grid-template-columns: 248px minmax(0, 1fr); align-items: start; gap: 32px; padding: 24px; }
  .index { position: sticky; top: calc(var(--_bar) + 24px); max-height: calc(100vh - var(--_bar) - 48px); margin: 0; }
  .index input { font-size: 14px; }
  .menu { display: none; }
}
/* Only with the script: without it the index stays on the page. */
@media (max-width: 1023.98px) {
  .js .index { display: none; position: fixed; top: calc(var(--_bar) + 8px); left: 8px; z-index: 3; width: min(320px, calc(100% - 16px)); max-height: calc(100vh - var(--_bar) - 16px); max-height: calc(100dvh - var(--_bar) - 16px); margin: 0; }
  .js .index.open { display: flex; border-color: var(--_border); }
}
@media (prefers-reduced-motion: no-preference) {
  button, summary, .index a { transition: background-color 120ms ease-out; }
}${elevation}${demo?.logos ? logoStyle(themes) : ''}`;
}

export const PAGE_SCRIPT = String.raw`<script>
const root = document.documentElement;
const frames = [...document.querySelectorAll('iframe')];
const bar = document.querySelector('.bar');
const menu = document.querySelector('.menu');
const index = document.querySelector('.index');
const list = index.querySelector('.index-list');
const links = [...list.querySelectorAll('a')];
const groups = [...list.querySelectorAll('details')];
const targets = links.map((link) => document.getElementById(link.getAttribute('href').slice(1)));
const wide = matchMedia('(min-width: 1024px)');

// Theme
const themes = document.querySelector('.themes');
const choices = [...document.querySelectorAll('[data-choice]')];
const toggle = document.querySelector('.toggle');
const apply = (frame) => frame.contentWindow.postMessage({ theme: root.dataset.theme }, '*');
const choose = (theme) => {
  root.dataset.theme = theme;
  choices.forEach((button) => button.setAttribute('aria-pressed', button.dataset.choice === theme));
  if (toggle) {
    const active = theme === toggle.dataset.dark;
    const name = active ? toggle.dataset.toLight : toggle.dataset.toDark;
    toggle.dataset.icon = active ? 'sun' : 'moon';
    toggle.setAttribute('aria-label', name);
    toggle.title = name;
  }
  frames.forEach(apply);
};
toggle?.addEventListener('click', () => choose(root.dataset.theme === toggle.dataset.dark ? toggle.dataset.light : toggle.dataset.dark));
choices.forEach((button) => button.addEventListener('click', () => choose(button.dataset.choice)));
if (themes) themes.hidden = false;

// Current section
let current = -1;
let chosen = -1;
let saved = null;
let pending = false;
const reveal = (link) => {
  const box = list.getBoundingClientRect();
  const item = link.getBoundingClientRect();
  if (!item.height) return;
  // Only the panel scrolls, never the page.
  if (item.top < box.top) list.scrollTop -= box.top - item.top;
  else if (item.bottom > box.bottom) list.scrollTop += item.bottom - box.bottom;
};
const mark = (next) => {
  if (next === current) return;
  links[current]?.removeAttribute('aria-current');
  current = next;
  const link = links[current];
  if (!link) return;
  link.setAttribute('aria-current', 'true');
  const group = link.closest('details');
  if (group) {
    group.open = true;
    saved?.set(group, true);
  }
  reveal(link);
};
const update = () => {
  pending = false;
  const edge = bar.offsetHeight + 24;
  // The first section still below the bar, once its start is in the upper half of the screen.
  let next = targets.findIndex((target) => target.getBoundingClientRect().bottom > edge);
  if (next < 0) next = targets.length - 1;
  else if (targets[next].getBoundingClientRect().top > innerHeight / 2) next--;
  // At the end of the page the last sections cannot reach the bar.
  if (scrollY > 0 && innerHeight + scrollY >= root.scrollHeight - 2) {
    const box = targets[chosen]?.getBoundingClientRect();
    next = box && box.top < innerHeight && box.bottom > edge ? chosen : targets.length - 1;
  }
  mark(next);
};
const schedule = () => {
  if (!pending) requestAnimationFrame(update);
  pending = true;
};
addEventListener('scroll', schedule, { passive: true });
addEventListener('resize', schedule);
addEventListener('hashchange', () => {
  chosen = links.findIndex((link) => link.getAttribute('href') === decodeURI(location.hash));
  schedule();
});

// Frames
addEventListener('message', (event) => {
  const frame = frames.find((item) => item.contentWindow === event.source);
  if (frame && event.data?.height) {
    frame.style.height = event.data.height + 'px';
    schedule();
  }
});
frames.forEach((frame) => frame.addEventListener('load', () => apply(frame)));

// Filter
const field = document.createElement('input');
field.type = 'search';
field.id = 'index-filter';
field.autocomplete = 'off';
field.placeholder = index.dataset.filter;
field.setAttribute('aria-label', index.dataset.filter);
const none = document.createElement('p');
none.className = 'none';
none.setAttribute('role', 'status');
index.prepend(field);
list.append(none);
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const filter = () => {
  const query = plain(field.value.trim());
  if (query && !saved) saved = new Map(groups.map((group) => [group, group.open]));
  let found = 0;
  links.forEach((link) => {
    const match = plain(link.textContent).includes(query);
    link.parentElement.hidden = !match;
    if (match) found++;
  });
  list.querySelectorAll('details, .index-part').forEach((part) => { part.hidden = !part.querySelector('li:not([hidden])'); });
  if (query) groups.forEach((group) => { group.open = !group.hidden; });
  else if (saved) {
    groups.forEach((group) => { group.open = saved.get(group); });
    saved = null;
    const group = links[current]?.closest('details');
    if (group) group.open = true;
  }
  none.textContent = found ? '' : index.dataset.none;
  list.scrollTop = 0;
  if (!query && links[current]) reveal(links[current]);
};
field.addEventListener('input', filter);

// Index on small screens
const show = (open) => {
  index.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', open);
};
menu.addEventListener('click', () => {
  const open = !index.classList.contains('open');
  show(open);
  if (!open) return;
  index.focus({ preventScroll: true });
  if (links[current]) reveal(links[current]);
});
list.addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (!link) return;
  chosen = links.indexOf(link);
  if (!wide.matches) show(false);
  schedule();
});
addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (field.value && index.contains(event.target)) {
    event.preventDefault();
    field.value = '';
    filter();
  } else if (index.classList.contains('open')) {
    show(false);
    menu.focus();
  }
});
wide.addEventListener('change', () => show(false));
menu.hidden = false;

new ResizeObserver(() => {
  root.style.setProperty('--_bar', bar.offsetHeight + 'px');
  schedule();
}).observe(bar);
root.classList.add('js');
choose(root.dataset.theme);
update();
</script>`;
