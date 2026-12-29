// Reads a design system from disk and validates it. The builds and the checks start here.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const TOKENS_FILE = 'tokens/tokens.json';
export const CONFIG_FILE = 'design-system.config.json';

const CONFIG_KEYS = [
  'name', 'slug', 'language', 'defaultTheme', 'prefix',
  'componentOrder', 'allowedLiterals', 'contrast', 'classExceptions',
];
const OPTIONAL_KEYS = ['demo'];
// Roles of the demo page. The colors come together: mixed with system colors, text could not be read.
export const DEMO_COLORS = ['background', 'surface', 'text', 'muted', 'accent', 'accentSoft', 'border'];
const NAME = /^[A-Za-z0-9][\w-]*$/;
const TYPE_PROPERTIES = ['fontSize', 'lineHeight', 'fontWeight', 'letterSpacing'];

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// Returns why a value cannot be written as a CSS declaration value, or null.
export function unsafeValue(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? null : 'is not a finite number';
  if (typeof value !== 'string' || !value.trim()) return 'must be a non-empty string or a number';
  if (/[{}<>\n\r\\]|\/\*/.test(value)) return 'contains a character that is not allowed ({ } < > \\ /* or a line break)';
  let quote = '';
  let depth = 0;
  for (const c of value) {
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth++;
    else if (c === ')' && --depth < 0) return 'has unbalanced parentheses';
    else if (c === ';' && depth === 0) return 'contains ";"';
  }
  if (quote) return 'has an unclosed quote';
  return depth ? 'has unbalanced parentheses' : null;
}

// Groups the tokens: colors per theme, and every other family with a single value.
export function readTokens(tokens) {
  const problems = [];
  const fail = (what, problem) => problems.push(`${TOKENS_FILE}: ${what} ${problem}`);
  const seen = new Set();
  const list = (value, what) => {
    if (value === undefined) return [];
    if (Array.isArray(value) && value.every(isObject)) return value;
    fail(what, 'must be a list of objects');
    return [];
  };
  const claim = (name) => {
    if (typeof name !== 'string' || !NAME.test(name)) fail(`token "${name}"`, 'has an invalid name');
    else if (seen.has(name)) fail(`token "${name}"`, 'is declared twice');
    else seen.add(name);
  };
  const check = (name, value) => {
    const problem = unsafeValue(value);
    if (problem) fail(`token "${name}"`, problem);
  };

  if (!isObject(tokens)) throw new Error(`${TOKENS_FILE}: must be an object`);
  if (typeof tokens.name !== 'string' || !tokens.name) fail('"name"', 'is missing');
  if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(tokens.version ?? '')) fail('"version"', 'must be a version such as 1.0.0');

  const themes = list(tokens.color?.themes, 'color.themes').map((theme) => ({ id: theme.id, name: theme.name ?? theme.id }));
  if (!themes.length) fail('color.themes', 'needs at least one theme');
  for (const { id } of themes) if (!NAME.test(id ?? '')) fail(`theme "${id}"`, 'has an invalid id');

  const colors = list(tokens.color?.tokens, 'color.tokens');
  for (const { name, value } of colors) {
    claim(name);
    if (!isObject(value)) {
      fail(`token "${name}"`, 'needs a value per theme');
      continue;
    }
    for (const { id } of themes) {
      if (value[id] === undefined) fail(`token "${name}"`, `has no value for theme "${id}"`);
      else check(name, value[id]);
    }
    for (const key of Object.keys(value))
      if (!themes.some(({ id }) => id === key)) fail(`token "${name}"`, `has a value for unknown theme "${key}"`);
  }

  const families = Object.entries(tokens.type?.families ?? {});
  for (const [key, value] of families) {
    claim(`font-${key}`);
    check(`font-${key}`, value);
  }

  const groups = list(tokens.type?.groups, 'type.groups').map((group) => {
    if (group.family !== undefined && !families.some(([key]) => key === group.family))
      fail(`type group "${group.name}"`, `uses unknown family "${group.family}"`);
    const styles = list(group.styles, `type group "${group.name}" styles`);
    for (const style of styles) {
      if (typeof style.name !== 'string' || !style.name) fail(`type group "${group.name}"`, 'has a style without name');
      if (style.fontSize === undefined) fail(`type style "${style.name}"`, 'has no fontSize');
      for (const property of TYPE_PROPERTIES) if (style[property] !== undefined) check(style.name, style[property]);
    }
    return { name: group.name, family: group.family, styles };
  });

  const others = [];
  for (const [key, section] of Object.entries(tokens)) {
    if (['name', 'version', 'color', 'type'].includes(key)) continue;
    if (!isObject(section) || !Array.isArray(section.tokens)) {
      fail(`"${key}"`, 'must have a "tokens" list');
      continue;
    }
    const entries = list(section.tokens, `${key}.tokens`);
    for (const { name, value } of entries) {
      claim(name);
      check(name, value);
    }
    others.push({ key, tokens: entries });
  }

  if (problems.length) throw new Error(problems.join('\n'));
  return { name: tokens.name, version: tokens.version, themes, colors, families, groups, others };
}

export function readJson(root, file) {
  if (!existsSync(join(root, file))) throw new Error(`${file}: file not found`);
  try {
    return JSON.parse(readFileSync(join(root, file), 'utf8'));
  } catch (error) {
    throw new Error(`${file}: invalid JSON (${error.message})`);
  }
}

// Why a path does not name a file of the system, or null.
function fileProblem(root, path) {
  if (typeof path !== 'string' || !path) return 'must be a path';
  const parts = path.split('/');
  if (/\\|^[a-z][a-z0-9+.-]*:/i.test(path) || parts.some((part) => ['', '.', '..'].includes(part)))
    return 'must be a relative path inside the system, with "/" and without "." or ".."';
  // By exact name: a case-insensitive disk would accept a path that fails once published.
  let current = root;
  for (const part of parts) {
    if (!statSync(current).isDirectory() || !readdirSync(current).includes(part)) return `names no file: ${path}`;
    current = join(current, part);
  }
  return existsSync(current) && statSync(current).isFile() ? null : `names no file: ${path}`;
}

function checkLogos(root, logos, themes, fail) {
  if (!Array.isArray(logos) || !logos.length) return fail('demo.logos', 'must be a non-empty list');
  for (const [index, logo] of logos.entries()) {
    const key = `demo.logos[${index}]`;
    if (!isObject(logo)) {
      fail(key, 'must be an object with "name" and "files"');
      continue;
    }
    for (const item of Object.keys(logo)) if (!['name', 'files'].includes(item)) fail(`${key}.${item}`, 'is not a known key');
    if (typeof logo.name !== 'string' || !logo.name.trim()) fail(`${key}.name`, 'must be a non-empty text');
    if (!isObject(logo.files)) {
      fail(`${key}.files`, 'must have one path per theme');
      continue;
    }
    for (const item of Object.keys(logo.files))
      if (!themes.some(({ id }) => id === item)) fail(`${key}.files.${item}`, `is not a theme of ${TOKENS_FILE}`);
    for (const { id } of themes) {
      const problem = Object.hasOwn(logo.files, id) ? fileProblem(root, logo.files[id]) : 'is missing';
      if (problem) fail(`${key}.files.${id}`, problem);
    }
  }
}

// Roles only accept names of existing tokens, so no free CSS enters the page through them.
function checkDemo(root, demo, tokens, fail) {
  if (!isObject(demo)) return fail('demo', 'must be an object');
  const family = (key) => tokens.others.find((item) => item.key === key)?.tokens.map(({ name }) => name) ?? [];
  const colors = [tokens.colors.map(({ name }) => name), 'a color token'];
  const roles = {
    ...Object.fromEntries(DEMO_COLORS.map((role) => [role, colors])),
    font: [tokens.families.map(([key]) => key), 'a family of type.families'],
    radius: [family('radius'), 'a token of the "radius" family'],
    shadow: [family('shadow'), 'a token of the "shadow" family'],
  };
  const { logos, favicon, ...named } = demo;
  if (logos !== undefined) checkLogos(root, logos, tokens.themes, fail);
  const problem = favicon === undefined ? null : fileProblem(root, favicon);
  if (problem) fail('demo.favicon', problem);
  for (const [role, value] of Object.entries(named)) {
    if (!Object.hasOwn(roles, role)) fail(`demo.${role}`, 'is not a known role');
    else if (!roles[role][0].includes(value)) fail(`demo.${role}`, `must name ${roles[role][1]}`);
  }
  for (const role of DEMO_COLORS) if (demo[role] === undefined) fail(`demo.${role}`, 'is missing');
}

function readConfig(root, tokens) {
  const { themes } = tokens;
  const config = readJson(root, CONFIG_FILE);
  const problems = [];
  const fail = (key, problem) => problems.push(`${CONFIG_FILE}: "${key}" ${problem}`);
  if (!isObject(config)) throw new Error(`${CONFIG_FILE}: must be an object`);

  for (const key of Object.keys(config)) if (![...CONFIG_KEYS, ...OPTIONAL_KEYS].includes(key)) fail(key, 'is not a known key');
  for (const key of CONFIG_KEYS) if (config[key] === undefined) fail(key, 'is missing');
  if (problems.length) throw new Error(problems.join('\n'));

  if (typeof config.name !== 'string' || !config.name || config.name.includes('*/')) fail('name', 'must be a text without "*/"');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(config.slug) || config.slug === 'tokens') fail('slug', 'must be kebab-case and not "tokens"');
  if (!['es', 'en'].includes(config.language)) fail('language', 'must be "es" or "en"');
  if (!themes.some(({ id }) => id === config.defaultTheme)) fail('defaultTheme', `is not a theme of ${TOKENS_FILE}`);
  if (typeof config.prefix !== 'string') fail('prefix', 'must be a string, possibly empty');
  if (config.componentOrder !== 'alphabetical' && !Array.isArray(config.componentOrder))
    fail('componentOrder', 'must be "alphabetical" or a list of component folders');
  if (!isObject(config.allowedLiterals) || !Object.values(config.allowedLiterals).every(Array.isArray))
    fail('allowedLiterals', 'must map each file to a list of literal colors');
  if (!isObject(config.classExceptions) || !Object.values(config.classExceptions).every((reason) => typeof reason === 'string' && reason))
    fail('classExceptions', 'must map each class to a reason');
  const { pairs, known, ...unknown } = isObject(config.contrast) ? config.contrast : {};
  for (const key of Object.keys(unknown)) fail(`contrast.${key}`, 'is not a known key');
  if (!Array.isArray(pairs) || !pairs.every((pair) => isObject(pair) && pair.fg && pair.bg && pair.min > 0
    && (pair.themes === undefined || (Array.isArray(pair.themes) && pair.themes.length
      && pair.themes.every((id) => themes.some((theme) => theme.id === id))))))
    fail('contrast.pairs', 'must be a list of { fg, bg, min }, with an optional "themes" list of theme ids');
  if (!Array.isArray(known) || !known.every((entry) => isObject(entry) && entry.fg && entry.bg && entry.theme && entry.ratio > 0))
    fail('contrast.known', 'must be a list of { fg, bg, theme, ratio }');
  if (config.demo !== undefined) checkDemo(root, config.demo, tokens, fail);

  if (problems.length) throw new Error(problems.join('\n'));
  return config;
}

const readOptional = (root, file) => (existsSync(join(root, file)) ? readFileSync(join(root, file), 'utf8') : null);

function readComponents(root, order) {
  const folder = join(root, 'components');
  const names = existsSync(folder)
    ? readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()
    : [];
  const problems = [];

  for (const name of names) if (!NAME.test(name)) problems.push(`components/${name}: invalid component folder name`);

  if (order !== 'alphabetical') {
    for (const name of names)
      if (!order.includes(name)) problems.push(`${CONFIG_FILE}: "componentOrder" does not list component "${name}"`);
    for (const [index, name] of order.entries()) {
      if (!names.includes(name)) problems.push(`${CONFIG_FILE}: "componentOrder" lists "${name}", which has no folder`);
      else if (order.indexOf(name) !== index) problems.push(`${CONFIG_FILE}: "componentOrder" lists "${name}" twice`);
    }
  }

  const components = (order === 'alphabetical' ? names : order.filter((name) => names.includes(name))).map((name) => {
    const files = { css: `${name}.css`, guide: 'README.md', preview: 'preview.html' };
    const component = { name };
    for (const [key, file] of Object.entries(files)) {
      component[key] = readOptional(root, `components/${name}/${file}`);
      if (component[key] === null) problems.push(`components/${name}: component "${name}" has no ${file}`);
    }
    for (const file of readdirSync(join(folder, name)))
      if (file.endsWith('.css') && file !== files.css)
        problems.push(`components/${name}/${file}: only ${files.css} is built for component "${name}"`);
    return component;
  });

  if (problems.length) throw new Error(problems.join('\n'));
  return components;
}

export function loadSystem(root = ROOT) {
  const tokens = readTokens(readJson(root, TOKENS_FILE));
  const config = readConfig(root, tokens);
  return {
    root,
    config,
    tokens,
    components: readComponents(root, config.componentOrder),
    // By exact name: a case-insensitive disk would also open "changelog.md".
    changelog: readdirSync(root).includes('CHANGELOG.md') ? readOptional(root, 'CHANGELOG.md') : null,
    fonts: readOptional(root, 'components/fonts.css'),
    base: readOptional(root, 'components/base.css'),
  };
}
