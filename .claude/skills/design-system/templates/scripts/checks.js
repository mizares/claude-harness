// Checks of a design system. Each one returns a list of problems that name file and token or component.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildStylesheet } from './build-components.js';
import { buildDemo } from './build-demo.js';
import { buildTokensFile, tokensCss } from './build-tokens.js';
import { latestVersion } from './changelog.js';
import { colorsOf, parseColor, ratio, themeValues } from './colors.js';
import { classNames, declarations } from './css.js';
import { CONFIG_FILE, TOKENS_FILE } from './system.js';

// Stylesheets written by hand, with their path.
const stylesheets = ({ fonts, base, components }) => [
  ...(fonts === null ? [] : [['components/fonts.css', fonts]]),
  ...(base === null ? [] : [['components/base.css', base]]),
  ...components.map(({ name, css }) => [`components/${name}/${name}.css`, css]),
];

const withoutHidden = (html) => html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ');
const styleBlocks = (html) => [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)].map((m) => m[1]).join('\n');
const attributes = (html, name) =>
  [...withoutHidden(html).matchAll(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'gi'))].map((m) => m[1] ?? m[2]);
const previewCss = (preview) =>
  `${styleBlocks(preview)}\n${attributes(preview, 'style').map((style) => `x { ${style} }`).join('\n')}`;

export function contrast({ config, tokens }) {
  const problems = [];
  const values = themeValues(tokens);
  const { pairs, known } = config.contrast;
  const listed = new Set();

  for (const { id } of tokens.themes) {
    for (const { fg, bg, min, themes } of pairs) {
      if (themes && !themes.includes(id)) continue;
      const label = `${CONFIG_FILE}: "${fg}" on "${bg}" in theme "${id}"`;
      const front = colorsOf(fg, id, values);
      const back = colorsOf(bg, id, values);
      if (!front || !back || back.some((color) => color[3] < 1)) {
        problems.push(`${label} cannot be computed: each side must be a token or a color (hex, rgb, hsl), and the background opaque`);
        continue;
      }
      const current = Math.min(...front.flatMap((f) => back.map((b) => ratio(f, b))));
      const entry = known.find((item) => item.fg === fg && item.bg === bg && item.theme === id);
      if (entry) listed.add(entry);
      if (current >= min) {
        if (entry) problems.push(`${label} passes with ${current.toFixed(2)}:1; remove it from "contrast.known"`);
      } else if (!entry) problems.push(`${label} gives ${current.toFixed(2)}:1, below ${min}:1`);
      else if (Number(current.toFixed(2)) < Number(Number(entry.ratio).toFixed(2)))
        problems.push(`${label} got worse: ${current.toFixed(2)}:1, listed as ${entry.ratio}:1`);
    }
  }
  for (const entry of known)
    if (!listed.has(entry))
      problems.push(`${CONFIG_FILE}: "contrast.known" lists "${entry.fg}" on "${entry.bg}" in theme "${entry.theme}", which is not a checked pair`);
  return problems;
}

// Variables

// A var() with a fallback works without a definition, so only the others are required.
const required = (css) => [...css.matchAll(/var\(\s*--([\w-]+)\s*\)/g)].map((match) => match[1]);
const defined = (css) => declarations(css).filter((d) => d.property.startsWith('--')).map((d) => d.property.slice(2));

export function variables(system) {
  const { components } = system;
  const sheets = stylesheets(system);
  const previews = components.map(({ name, preview }) => [`components/${name}/preview.html`, previewCss(preview)]);
  const known = new Set([tokensCss(system), ...sheets.map(([, css]) => css), ...previews.map(([, css]) => css)].flatMap(defined));
  return [[TOKENS_FILE, tokensCss(system)], ...sheets, ...previews].flatMap(([file, css]) =>
    [...new Set(required(css))].filter((name) => !known.has(name)).map((name) => `${file}: var(--${name}) is not defined`));
}

// Literal colors

const LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*(?:\([^()]*\)[^()]*)*\)|(?<![-\w])(?:aliceblue|antiquewhite|aqua|aquamarine|azure|beige|bisque|black|blanchedalmond|blue|blueviolet|brown|burlywood|cadetblue|chartreuse|chocolate|coral|cornflowerblue|cornsilk|crimson|cyan|darkblue|darkcyan|darkgoldenrod|darkgray|darkgreen|darkgrey|darkkhaki|darkmagenta|darkolivegreen|darkorange|darkorchid|darkred|darksalmon|darkseagreen|darkslateblue|darkslategray|darkslategrey|darkturquoise|darkviolet|deeppink|deepskyblue|dimgray|dimgrey|dodgerblue|firebrick|floralwhite|forestgreen|fuchsia|gainsboro|ghostwhite|gold|goldenrod|gray|green|greenyellow|grey|honeydew|hotpink|indianred|indigo|ivory|khaki|lavender|lavenderblush|lawngreen|lemonchiffon|lightblue|lightcoral|lightcyan|lightgoldenrodyellow|lightgray|lightgreen|lightgrey|lightpink|lightsalmon|lightseagreen|lightskyblue|lightslategray|lightslategrey|lightsteelblue|lightyellow|lime|limegreen|linen|magenta|maroon|mediumaquamarine|mediumblue|mediumorchid|mediumpurple|mediumseagreen|mediumslateblue|mediumspringgreen|mediumturquoise|mediumvioletred|midnightblue|mintcream|mistyrose|moccasin|navajowhite|navy|oldlace|olive|olivedrab|orange|orangered|orchid|palegoldenrod|palegreen|paleturquoise|palevioletred|papayawhip|peachpuff|peru|pink|plum|powderblue|purple|rebeccapurple|red|rosybrown|royalblue|saddlebrown|salmon|sandybrown|seagreen|seashell|sienna|silver|skyblue|slateblue|slategray|slategrey|snow|springgreen|steelblue|tan|teal|thistle|tomato|turquoise|violet|wheat|white|whitesmoke|yellow|yellowgreen)(?![-\w(])/gi;

export function literals(system) {
  return stylesheets(system).flatMap(([file, css]) => {
    const allowed = system.config.allowedLiterals[file] ?? [];
    return declarations(css).flatMap(({ property, value }) => {
      // Token names and quoted names are not colors.
      const plain = value.replace(/var\(\s*--[\w-]+/g, 'var(').replace(/(["'])(?!data:)(?:\\.|(?!\1).)*\1/g, '""');
      return (plain.match(LITERAL) ?? [])
        .filter((literal) => !allowed.includes(literal))
        .map((literal) => `${file}: literal color "${literal}" in "${property}"`);
    });
  });
}

// Classes and examples

export function classes(system) {
  const { config, components } = system;
  const sheets = stylesheets(system);
  const styled = new Set(sheets.flatMap(([, css]) => classNames(css)));
  const used = new Set();
  const problems = [];

  for (const { name, preview } of components) {
    const own = new Set(classNames(styleBlocks(preview)));
    for (const item of new Set(attributes(preview, 'class').flatMap((value) => value.split(/\s+/)).filter(Boolean))) {
      used.add(item);
      // With a prefix, other classes belong to the preview itself.
      if (!item.startsWith(config.prefix) || styled.has(item) || own.has(item) || config.classExceptions[item]) continue;
      problems.push(`components/${name}/preview.html: class "${item}" of component "${name}" has no CSS rule`);
    }
  }
  for (const [file, css] of sheets)
    for (const item of new Set(classNames(css)))
      if (!used.has(item) && !config.classExceptions[item])
        problems.push(`${file}: class "${item}" has no example in any preview.html`);
  return problems;
}

// Documents

function markdownFiles(root, folder = '') {
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = folder ? `${folder}/${entry.name}` : entry.name;
    if (entry.isDirectory())
      return ['node_modules', '.git', '.claude', 'archive'].includes(entry.name) ? [] : markdownFiles(root, path);
    return entry.name.endsWith('.md') ? [path] : [];
  });
}

export function links({ root }) {
  return markdownFiles(root).flatMap((file) => {
    const text = readFileSync(join(root, file), 'utf8').replace(/^(```|~~~)[\s\S]*?^\1/gm, '').replace(/`[^`\n]*`/g, '');
    return [...text.matchAll(/\]\(\s*(<[^>]*>|[^)\s]+)/g)]
      .map((match) => match[1].replace(/^<|>$/g, ''))
      .filter((link) => !/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(link))
      .filter((link) => !existsSync(join(root, dirname(file), decodeURI(link.split('#')[0]))))
      .map((link) => `${file}: broken link "${link}"`);
  });
}

// Committed output

export function output(system) {
  const expected = {
    'dist/tokens.css': buildTokensFile(system),
    [`dist/${system.config.slug}.css`]: buildStylesheet(system),
    'demo/index.html': buildDemo(system),
  };
  return Object.entries(expected).flatMap(([file, content]) => {
    const path = join(system.root, file);
    return existsSync(path) && readFileSync(path, 'utf8') === content ? [] : [`${file}: out of date, run npm run build`];
  });
}

export function version({ changelog, tokens }) {
  if (changelog === null) return ['CHANGELOG.md: file not found'];
  const latest = latestVersion(changelog);
  if (latest === tokens.version) return [];
  return [`CHANGELOG.md: the latest entry is ${latest ?? 'missing'}, but ${TOKENS_FILE} has version ${tokens.version}`];
}
