// Writes demo/index.html: the tokens in every theme and each component preview in its own frame,
// with a top bar and an index of the whole page.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { escapeHtml as escape, latestChanges, renderMarkdown, sections } from './changelog.js';
import { colorsOf, luminance, themeValues } from './colors.js';
import { takeImports } from './css.js';
import { PAGE_SCRIPT, pageStyle } from './demo-page.js';
import { loadSystem } from './system.js';

const LABELS = {
  en: { theme: 'Theme', switchTo: 'Switch to', color: 'Color', type: 'Typography', tokens: 'Tokens', components: 'Components', token: 'Token', value: 'Value',
    usage: 'Usage', logos: 'Logos', download: 'Download', version: 'Version', latest: 'Latest changes', unreleased: 'Unreleased changes', skip: 'Skip to content',
    index: 'Index', sections: 'Sections', filter: 'Filter', none: 'No matches', general: 'General', other: 'Other',
    families: { spacing: 'Spacing', radius: 'Radius', shadow: 'Shadows', gradient: 'Gradients', motion: 'Motion' },
    groups: {} },
  es: { theme: 'Tema', switchTo: 'Cambiar a', color: 'Color', type: 'Tipografía', tokens: 'Tokens', components: 'Componentes', token: 'Token', value: 'Valor',
    usage: 'Uso', logos: 'Logos', download: 'Descargar', version: 'Versión', latest: 'Últimos cambios', unreleased: 'Cambios sin publicar', skip: 'Saltar al contenido',
    index: 'Índice', sections: 'Secciones', filter: 'Filtrar', none: 'Sin resultados', general: 'General', other: 'Otros',
    families: { spacing: 'Espaciado', radius: 'Radios', shadow: 'Sombras', gradient: 'Degradados', motion: 'Movimiento' },
    groups: { Actions: 'Acciones', Forms: 'Formularios', Status: 'Estado', Surfaces: 'Superficies', Lists: 'Listas',
      Navigation: 'Navegación', Brand: 'Marca' } },
};

// Families and groups are free names, so only the usual ones have a label.
const labelOf = (labels, name) => (Object.hasOwn(labels, name) ? labels[name] : name);

// Runs inside each frame: applies the chosen theme and reports the height of the content.
const FRAME_SCRIPT = `<script>
addEventListener('message', (event) => {
  if (event.data?.theme) document.documentElement.dataset.theme = event.data.theme;
});
const report = () => {
  // The root box also holds the margins that collapse through the body.
  const height = document.documentElement.getBoundingClientRect().height;
  parent.postMessage({ height: Math.ceil(height) }, '*');
};
let width = innerWidth;
addEventListener('load', () => { report(); document.fonts.ready.then(report); });
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; report(); } });
</script>`;

const RELATIVE_REFERENCE = /(?:\s(?:src|href)\s*=\s*["']|url\(\s*["']?)(?![a-z][a-z0-9+.-]*:|#|\/|["')])/i;

// A preview may be a whole document or a fragment; either way it gets the stylesheet and a theme.
export function frameDocument({ preview, name }, { slug, defaultTheme }) {
  const whole = /<html[\s>]|<!doctype/i.test(preview);
  const source = whole ? preview : `<!doctype html>\n<html><head></head><body>\n${preview}\n</body></html>`;
  const inHead = [
    '<meta charset="utf-8">',
    // Without a base, the relative paths of a preview would resolve from demo/.
    RELATIVE_REFERENCE.test(preview) ? `<base href="../components/${name}/">\n<link rel="stylesheet" href="../../dist/${slug}.css">`
      : `<link rel="stylesheet" href="../dist/${slug}.css">`,
    FRAME_SCRIPT,
  ].join('\n');

  const anchor = [/<head(\s[^>]*)?>/i, /<html(\s[^>]*)?>/i, /<!doctype[^>]*>/i].find((pattern) => pattern.test(source));
  return source
    .replace(anchor, (tag) => `${tag}\n${inHead}`)
    .replace(/<html(?![^>]*\sdata-theme)(?=[\s>])/i, (tag) => `${tag} data-theme="${defaultTheme}"`);
}

const typeStyle = (style, family) => {
  const size = typeof style.fontSize === 'number' ? `${style.fontSize}px` : style.fontSize;
  return [
    family && `font-family: var(--font-${family})`,
    `font-size: ${size}`,
    style.lineHeight !== undefined && `line-height: ${style.lineHeight}`,
    style.fontWeight !== undefined && `font-weight: ${style.fontWeight}`,
    style.letterSpacing !== undefined && `letter-spacing: ${style.letterSpacing}`,
  ].filter(Boolean).join('; ');
};

const SAMPLES = {
  gradient: (name) => `background: var(--${name})`,
  shadow: (name) => `box-shadow: var(--${name}); border-radius: var(--_control)`,
  radius: (name) => `border: 1px solid; border-radius: var(--${name}); height: 56px`,
  spacing: (name) => `background: currentColor; width: var(--${name}); height: 8px`,
};

// The version, its date and the latest changes, as the changelog tells them.
function releaseNotes({ changelog, tokens }, labels) {
  const list = sections(changelog ?? '');
  const changes = latestChanges(list);
  if (!changes) throw new Error(`CHANGELOG.md: ${changelog === null ? 'file not found' : 'no "## " section has any content'}`);
  const date = list.find((section) => section.version === tokens.version)?.date;
  // Changes without a version number are not part of the published one.
  const title = !changes.version ? labels.unreleased
    : changes.version === tokens.version ? labels.latest : `${labels.latest} (${changes.version})`;
  return `<section class="release">
<p><strong>${labels.version} ${tokens.version}</strong>${date ? ` · <time datetime="${date}">${date}</time>` : ''}</p>
<h2>${title}</h2>
${renderMarkdown(changes.lines)}
</section>`;
}

// Theme ids are free, so the declared contrast pairs tell the dark themes apart. The background they
// repeat most is the page surface (buttons invert it), and a theme is dark when what is drawn on it
// is lighter.
function darkThemes({ config, tokens }) {
  const values = themeValues(tokens);
  const light = (colors) => colors.reduce((sum, color) => sum + luminance(color), 0) / colors.length;
  return tokens.themes.map(({ id }) => id).filter((id) => {
    const pairs = config.contrast.pairs.filter(({ themes }) => !themes || themes.includes(id));
    const uses = (bg) => pairs.filter((pair) => pair.bg === bg).length;
    const most = Math.max(0, ...pairs.map(({ bg }) => uses(bg)));
    return pairs.filter(({ bg }) => uses(bg) === most).reduce((votes, { fg, bg }) => {
      const [front, back] = [colorsOf(fg, id, values), colorsOf(bg, id, values)];
      return front && back ? votes + Math.sign(light(back) - light(front)) : votes;
    }, 0) < 0;
  });
}

// Colors by family: the segment all names share is dropped, and the next one gives the group.
// Groups of one color join a last general one. Without a group of two or more, there is one list.
export function colorGroups(colors, general) {
  const parts = colors.map(({ name }) => name.split('-'));
  const skip = parts.every(([first]) => first === parts[0][0]) ? 1 : 0;
  const families = new Map();
  colors.forEach((token, i) => {
    const key = parts[i][skip] ?? '';
    families.set(key, [...(families.get(key) ?? []), token]);
  });
  const named = [...families].filter(([key, list]) => key && list.length > 1);
  if (!named.length) return [{ title: null, tokens: colors }];
  const grouped = new Set(named.flatMap(([, list]) => list));
  const rest = colors.filter((token) => !grouped.has(token));
  const groups = named.map(([key, list]) => ({ title: key[0].toUpperCase() + key.slice(1), tokens: list }));
  return rest.length ? [...groups, { title: general, tokens: rest }] : groups;
}

// Components by the group their preview names, in order of first appearance; those without one go last.
function componentGroups(components, labels) {
  const groups = new Map();
  for (const component of components) {
    const match = component.preview.match(/^\s*<!--[^>]*?\sgroup=(?:"([^"]*)"|'([^']*)')/);
    const name = (match?.[1] ?? match?.[2] ?? '').trim();
    groups.set(name, [...(groups.get(name) ?? []), component]);
  }
  const without = groups.get('');
  groups.delete('');
  const named = [...groups].map(([name, list]) => ({ title: labelOf(labels.groups, name), components: list }));
  if (!without) return named;
  return [...named, { title: named.length ? labels.other : null, components: without }];
}

const colorCard = (token, themes, labels) => `<figure class="color card">
<div class="swatch" style="background: var(--${token.name})"></div>
<figcaption><code>--${token.name}</code>
<dl>${themes.map(({ id, name }) => `<div><dt>${escape(name)}</dt><dd>${escape(token.value[id])}</dd></div>`).join('')}</dl>${token.usage ? `
<details><summary>${labels.usage}</summary><p>${escape(token.usage)}</p></details>` : ''}
</figcaption>
</figure>`;

const colorSection = ({ colors, themes }, labels) => colorGroups(colors, labels.general)
  .map(({ title, tokens }) => `${title === null ? '' : `<h4 class="subhead">${escape(title)}</h4>\n`}<div class="colors">
${tokens.map((token) => colorCard(token, themes, labels)).join('\n')}
</div>`).join('\n');

const typeSection = (groups) => groups.map((group) => `<h4 class="subhead">${escape(group.name)}</h4>
<div class="styles card">
${group.styles.map((style) => `<div class="style">
<p style="${escape(typeStyle(style, group.family))}">${escape(style.name)}</p>
<small>${escape(typeStyle(style, group.family))}${style.usage ? `. ${escape(style.usage)}` : ''}</small>
</div>`).join('\n')}
</div>`).join('\n');

function familyTable({ key, tokens }, labels) {
  const sample = Object.hasOwn(SAMPLES, key) ? SAMPLES[key] : null;
  return `<div class="table card"><table>
<tr class="columns"><th>${labels.token}</th><th>${labels.value}</th><th>${labels.usage}</th>${sample ? '<td></td>' : ''}</tr>
${tokens.map((token) => `<tr><td><code>--${token.name}</code></td><td class="value">${escape(token.value)}</td><td>${escape(token.usage)}</td>${sample ? `<td><div class="sample" style="${sample(token.name)}"></div></td>` : ''}</tr>`).join('\n')}
</table></div>`;
}

// Files of the system as URLs from demo/.
const fileUrl = (path) => escape(`../${path.split('/').map(encodeURIComponent).join('/')}`);

// The first logo takes the place of the name in the top bar, one image per theme; the styles show one.
function barTitle({ config, tokens }) {
  const logo = config.demo?.logos?.[0];
  if (!logo) return escape(config.name);
  return tokens.themes
    .map(({ id }) => `<img data-logo="${id}" src="${fileUrl(logo.files[id])}" alt="${escape(config.name)}">`)
    .join('');
}

// Every logo in every theme, each on the surface of that theme.
function logoSection({ config, tokens }, labels) {
  const { logos, surface } = config.demo ?? {};
  if (!logos) return '';
  const cards = logos.flatMap(({ name, files }) => tokens.themes.map((theme) => {
    const url = fileUrl(files[theme.id]);
    const file = escape(files[theme.id].split('/').at(-1));
    const title = `${escape(name)} · ${escape(theme.name)}`;
    return `<figure class="logo card">
<div class="logo-sample" data-theme="${theme.id}" style="background: var(--${surface})"><img src="${url}" alt="${escape(config.name)}, ${title}"></div>
<figcaption><strong>${title}</strong>
<code>${file}</code>
<a href="${url}" download aria-label="${labels.download} ${file}">${labels.download}</a>
</figcaption>
</figure>`;
  }));
  return `<section id="logos">
<h2>${labels.logos}</h2>
<div class="logos">
${cards.join('\n')}
</div>
</section>
`;
}

// The token sections, in the order of the page and of the index.
function tokenSections({ tokens }, labels) {
  return [
    { id: 'token-color', title: labels.color, html: colorSection(tokens, labels) },
    ...(tokens.groups.length ? [{ id: 'token-type', title: labels.type, html: typeSection(tokens.groups) }] : []),
    ...tokens.others.map((family) => ({
      id: `token-${family.key.replace(/\s/g, '_')}`,
      title: labelOf(labels.families, family.key),
      html: familyTable(family, labels),
    })),
  ];
}

// One component with its preview. The level of its heading depends on whether there are groups.
function componentSection(component, config, level) {
  const height = component.preview.match(/^\s*<!--[^>]*?\bheight=(\d+)/)?.[1] ?? 320;
  return `<section class="component card" id="component-${component.name}">
<h${level} class="name">${component.name}</h${level}>
<iframe title="${component.name}" style="height: ${height}px" srcdoc="${escape(frameDocument(component, config))}"></iframe>
</section>`;
}

const componentList = (groups, config) => groups.map(({ title, components }) => (title === null
  ? components.map((component) => componentSection(component, config, 3)).join('\n')
  : `<div class="component-group">
<h3>${escape(title)}</h3>
${components.map((component) => componentSection(component, config, 4)).join('\n')}
</div>`)).join('\n');

const indexLinks = (entries) => `<ul>
${entries.map(({ id, title }) => `<li><a href="#${escape(id)}">${escape(title)}</a></li>`).join('\n')}
</ul>`;

function pageIndex(families, groups, labels, logos) {
  const components = groups.map(({ title, components: list }) => {
    const entries = indexLinks(list.map(({ name }) => ({ id: `component-${name}`, title: name })));
    return title === null ? entries : `<details>\n<summary>${escape(title)}</summary>\n${entries}\n</details>`;
  }).join('\n');
  return `<nav class="index" id="index" tabindex="-1" aria-label="${labels.index}" data-filter="${labels.filter}" data-none="${labels.none}">
<div class="index-list">
${logos ? `<div class="index-part">
${indexLinks([{ id: 'logos', title: labels.logos }])}
</div>
` : ''}<div class="index-part">
<p class="index-title">${labels.tokens}</p>
${indexLinks(families)}
</div>
<div class="index-part">
<p class="index-title">${labels.components}</p>
${components}
</div>
</div>
</nav>`;
}

// Line icons in the current text color; the button that holds them carries the name.
const icon = (name, shapes) => `<svg class="${name}" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${shapes}</svg>`;
const ICONS = [
  icon('moon', '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>'),
  icon('sun', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
].join('');

// The moon offers the dark theme while the light one is active, and the sun the way back.
function themeToggle(themes, dark, { defaultTheme }, labels) {
  const night = themes.find(({ id }) => id === dark);
  const day = themes.find(({ id }) => id !== dark);
  const active = defaultTheme === dark;
  const action = (theme) => escape(`${labels.switchTo} ${theme.name}`);
  const name = action(active ? day : night);
  return `<div class="themes" hidden>
<button type="button" class="toggle" data-dark="${night.id}" data-light="${day.id}" data-to-dark="${action(night)}" data-to-light="${action(day)}" data-icon="${active ? 'sun' : 'moon'}" aria-label="${name}" title="${name}">${ICONS}</button>
</div>`;
}

// A light and dark pair gets one button; other sets, one per theme. A single theme leaves nothing to choose.
function themeControl({ themes }, dark, config, labels) {
  if (themes.length < 2) return '';
  if (themes.length === 2 && dark.length === 1) return themeToggle(themes, dark[0], config, labels);
  return `<div class="themes" role="group" aria-label="${labels.theme}" hidden>
${themes.map(({ id, name }) => `<button type="button" data-choice="${id}" aria-pressed="${id === config.defaultTheme}">${escape(name)}</button>`).join('\n')}
</div>`;
}

export function buildDemo(system) {
  const { config, tokens, components, fonts } = system;
  const labels = LABELS[config.language];
  const families = tokenSections(system, labels);
  const dark = darkThemes(system);
  const groups = componentGroups(components, labels);
  const { logos, favicon } = config.demo ?? {};
  // An @import only counts before every other rule.
  const { imports, rest } = takeImports(fonts ?? '');
  const fontRules = [...imports, rest.trim()].filter(Boolean).join('\n').replace(/<\/(?=style)/gi, '<\\/');

  return `<!doctype html>
<html lang="${config.language}" data-theme="${config.defaultTheme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(config.name)} v${tokens.version}</title>
<link rel="stylesheet" href="../dist/tokens.css">
${favicon ? `<link rel="icon" href="${fileUrl(favicon)}">\n` : ''}<style>
${fontRules ? `${fontRules}\n` : ''}html { color-scheme: light; }
${dark.map((id) => `html[data-theme="${id}"] { color-scheme: dark; }\n`).join('')}${pageStyle(config.demo, tokens.themes)}
</style>
</head>
<body>
<a class="skip" href="#content">${labels.skip}</a>
<header class="bar">
<button type="button" class="menu" aria-expanded="false" aria-controls="index" hidden>${labels.index}</button>
<h1>${barTitle(system)} <small>v${tokens.version}</small></h1>
<nav class="top" aria-label="${labels.sections}"><a href="#tokens">${labels.tokens}</a><a href="#components">${labels.components}</a></nav>
${themeControl(tokens, dark, config, labels)}
</header>
<div class="layout">
${pageIndex(families, groups, labels, Boolean(logos))}
<main id="content" tabindex="-1">
${releaseNotes(system, labels)}
${logoSection(system, labels)}<section id="tokens">
<h2>${labels.tokens}</h2>
${families.map(({ id, title, html }) => `<section class="family" id="${escape(id)}">
<h3>${escape(title)}</h3>
${html}
</section>`).join('\n')}
</section>
<section id="components">
<h2>${labels.components}</h2>
${componentList(groups, config)}
</section>
</main>
</div>
${PAGE_SCRIPT}
</body>
</html>
`;
}

if (import.meta.main) {
  const system = loadSystem();
  mkdirSync(join(system.root, 'demo'), { recursive: true });
  writeFileSync(join(system.root, 'demo/index.html'), buildDemo(system));
  console.log('demo/index.html');
}
