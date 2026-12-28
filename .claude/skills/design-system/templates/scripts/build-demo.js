// Writes demo/index.html: the tokens in every theme and each component preview in its own frame.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { escapeHtml as escape, latestChanges, renderMarkdown, sections } from './changelog.js';
import { colorsOf, luminance, themeValues } from './colors.js';
import { loadSystem } from './system.js';

const LABELS = {
  en: { theme: 'Theme', color: 'Color', type: 'Typography', components: 'Components', token: 'Token', value: 'Value', usage: 'Usage',
    version: 'Version', latest: 'Latest changes', unreleased: 'Unreleased changes' },
  es: { theme: 'Tema', color: 'Color', type: 'Tipografía', components: 'Componentes', token: 'Token', value: 'Valor', usage: 'Uso',
    version: 'Versión', latest: 'Últimos cambios', unreleased: 'Cambios sin publicar' },
};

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

const PAGE_SCRIPT = `<script>
const frames = [...document.querySelectorAll('iframe')];
const theme = document.querySelector('#theme');
const apply = (frame) => frame.contentWindow.postMessage({ theme: theme.value }, '*');
const applyAll = () => {
  document.documentElement.dataset.theme = theme.value;
  frames.forEach(apply);
};
theme.addEventListener('change', applyAll);
addEventListener('message', (event) => {
  const frame = frames.find((item) => item.contentWindow === event.source);
  if (frame && event.data?.height) frame.style.height = event.data.height + 'px';
});
frames.forEach((frame) => frame.addEventListener('load', () => apply(frame)));
applyAll();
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

const sample = (key, name) => {
  const style = {
    gradient: `background: var(--${name})`,
    shadow: `box-shadow: var(--${name})`,
    radius: `border: 1px solid; border-radius: var(--${name})`,
    spacing: `background: currentColor; min-width: 0; width: var(--${name}); height: 8px`,
  }[key];
  return style ? `<div class="sample" style="${style}"></div>` : '';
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

export function buildDemo(system) {
  const { config, tokens, components } = system;
  const labels = LABELS[config.language];

  const colors = tokens.colors.map((token) => `<figure>
<div class="swatch" style="background: var(--${token.name})"></div>
<figcaption><code>--${token.name}</code><br>${tokens.themes.map(({ id }) => `${escape(id)}: ${escape(token.value[id])}`).join('<br>')}<br>${escape(token.usage)}</figcaption>
</figure>`).join('\n');

  const type = tokens.groups.map((group) => `<h3>${escape(group.name)}</h3>
${group.styles.map((style) => `<p style="${escape(typeStyle(style, group.family))}">${escape(style.name)}</p>
<small>${escape(typeStyle(style, group.family))}${style.usage ? `. ${escape(style.usage)}` : ''}</small>`).join('\n')}`).join('\n');

  const families = tokens.others.map((family) => `<h2>${escape(family.key)}</h2>
<div class="scroll"><table>
<tr><th>${labels.token}</th><th>${labels.value}</th><th>${labels.usage}</th><th></th></tr>
${family.tokens.map((token) => `<tr><td><code>--${token.name}</code></td><td>${escape(token.value)}</td><td>${escape(token.usage)}</td><td>${sample(family.key, token.name)}</td></tr>`).join('\n')}
</table></div>`).join('\n');

  const frames = components.map((component) => {
    const height = component.preview.match(/^\s*<!--[^>]*?\bheight=(\d+)/)?.[1] ?? 320;
    return `<h3 id="${component.name}">${component.name}</h3>
<iframe title="${component.name}" style="height: ${height}px" srcdoc="${escape(frameDocument(component, config))}"></iframe>`;
  }).join('\n');

  return `<!doctype html>
<html lang="${config.language}" data-theme="${config.defaultTheme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(config.name)} v${tokens.version}</title>
<link rel="stylesheet" href="../dist/tokens.css">
<style>
html { color-scheme: light; }
${darkThemes(system).map((id) => `html[data-theme="${id}"] { color-scheme: dark; }\n`).join('')}body { margin: 0; padding: 16px; font-family: system-ui, sans-serif; background: Canvas; color: CanvasText; }
.release { max-width: 72ch; overflow-wrap: anywhere; }
.release pre { overflow-x: auto; }
header { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; }
nav a { margin-right: 12px; color: inherit; }
.colors { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 16px; }
figure { margin: 0; font-size: 12px; overflow-wrap: anywhere; }
.swatch { height: 56px; border: 1px solid color-mix(in srgb, CanvasText 20%, transparent); }
.scroll { overflow-x: auto; }
table { border-collapse: collapse; font-size: 13px; width: 100%; }
th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid color-mix(in srgb, CanvasText 15%, transparent); }
.sample { min-width: 48px; height: 24px; }
iframe { width: 100%; border: 1px solid color-mix(in srgb, CanvasText 20%, transparent); }
</style>
</head>
<body>
<header>
<h1>${escape(config.name)} <small>v${tokens.version}</small></h1>
<label>${labels.theme}
<select id="theme">
${tokens.themes.map(({ id, name }) => `<option value="${id}"${id === config.defaultTheme ? ' selected' : ''}>${escape(name)}</option>`).join('\n')}
</select></label>
</header>
<nav>${components.map(({ name }) => `<a href="#${name}">${name}</a>`).join(' ')}</nav>
${releaseNotes(system, labels)}
<h2>${labels.color}</h2>
<div class="colors">
${colors}
</div>
${type ? `<h2>${labels.type}</h2>\n${type}` : ''}
${families}
<h2>${labels.components}</h2>
${frames}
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
