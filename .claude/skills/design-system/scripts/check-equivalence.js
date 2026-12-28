// Proves that a reorganized design system keeps the tokens and CSS rules of the original.
//
//   node check-equivalence.js <before> <after> [--css-before a.css,b.css] [--css-after …] [--accept file.json]
//
// <before> and <after> are two copies of the design system. The stylesheet of a side is the one
// given, dist/<slug>.css when it has a design-system.config.json, or its only .css file.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { themeBlocks } from '../templates/scripts/build-tokens.js';
import { declaration, nest, parse, splitList } from '../templates/scripts/css.js';
import { readTokens } from '../templates/scripts/system.js';

const read = (file) => readFileSync(file, 'utf8');

// Spacing, quotes and hex case do not change what a value means.
function normalize(text) {
  return text
    .replace(/\s+/g, ' ')
    .replace(/'((?:[^'"\\]|\\.)*)'/g, '"$1"')
    .replace(/ ?([(),]) ?/g, (match, c) => (c === '(' && match.startsWith(' ') ? ' (' : c === ')' && match.endsWith(' ') ? ') ' : c))
    .replace(/#[0-9a-f]{3,8}\b/gi, (hex) => hex.toLowerCase())
    .trim();
}

const normalizeSelector = (selector) => normalize(selector).replace(/ ?([>+~]) ?/g, ' $1 ');

// ":root", "html" and "[data-theme=x]" hold variables; returns the theme ('' for the root).
function themeScope(selector) {
  if (/^(:root|html)$/.test(selector)) return '';
  return selector.match(/^(?::root|html)?\[data-theme=["']?([\w-]+)["']?\]$/)?.[1];
}

function findStylesheets(folder) {
  if (existsSync(join(folder, 'design-system.config.json'))) {
    const { slug } = JSON.parse(read(join(folder, 'design-system.config.json')));
    return [`dist/${slug}.css`];
  }
  const found = readdirSync(folder, { recursive: true })
    .filter((file) => file.endsWith('.css') && !/(^|\/)(node_modules|\.\w[^/]*)\//.test(file))
    .sort();
  if (found.length === 1) return found;
  throw new Error(`${folder}: ${found.length} stylesheets (${found.join(', ')}); give them in order with --css-before or --css-after`);
}

function readTokensFile(folder) {
  const file = ['tokens/tokens.json', 'tokens.json'].map((name) => join(folder, name)).find(existsSync);
  if (!file) return null;
  try {
    return readTokens(JSON.parse(read(file)));
  } catch {
    return null; // Another format: only the variables in its CSS are compared.
  }
}

// The default theme of a side: the configured one, or the first of its tokens.
function defaultThemeOf(folder, tokens) {
  const config = join(folder, 'design-system.config.json');
  return existsSync(config) ? JSON.parse(read(config)).defaultTheme : tokens.themes[0].id;
}

// Splits a stylesheet into atomic rules (one context, one selector, one declaration) and the
// variables of each theme scope.
function flatten(css) {
  const rules = [];
  const variables = [];
  const add = (context, selector, property, value) => rules.push({ context, selector, property, value });
  const serialize = (node) =>
    node.children
      ? `${normalizeSelector(node.prelude)} { ${node.children.map(serialize).join(' ')} }`
      : `${normalize(node.text)};`;

  const walk = (nodes, context, selectors) => {
    for (const node of nodes) {
      if (!node.children) {
        const parsed = declaration(node.text);
        if (!parsed) add(context, '', '', normalize(node.text));
        else for (const selector of selectors.length ? selectors : ['']) {
          const theme = themeScope(selector);
          if (theme !== undefined && !context && parsed.property.startsWith('--'))
            variables.push({ theme, name: parsed.property.slice(2), value: normalize(parsed.value) });
          else add(context, selector, parsed.property, normalize(parsed.value));
        }
      } else if (/^@(-\w+-)?(keyframes|font-face)/.test(node.prelude)) {
        // Their content only makes sense as a whole.
        add(context, normalizeSelector(node.prelude), '', serialize(node));
      } else if (node.prelude.startsWith('@')) {
        walk(node.children, [context, normalize(node.prelude).replace(/ ?: ?/g, ':')].filter(Boolean).join(' '), selectors);
      } else {
        walk(node.children, context, nest(selectors, splitList(node.prelude).map(normalizeSelector)));
      }
    }
  };
  walk(parse(css), '', []);
  return { rules, variables };
}

function readSide(folder, given) {
  const files = given ? given.split(',') : findStylesheets(folder);
  const css = files.map((file) => read(join(folder, file))).join('\n');
  const tokens = readTokensFile(folder);
  const fromCss = flatten(css);
  // Tokens first, so what the stylesheet declares wins, as it would in a browser.
  const fromTokens = tokens ? flatten(themeBlocks(tokens, defaultThemeOf(folder, tokens)).join('\n')).variables : [];
  return {
    rules: fromCss.rules,
    variables: [...fromTokens, ...fromCss.variables],
    themes: tokens?.themes.map(({ id }) => id) ?? [],
  };
}

function resolveThemes({ variables }, themes) {
  return new Map((themes.length ? themes : ['']).map((theme) => {
    const values = new Map();
    for (const scope of ['', theme])
      for (const item of variables) if (item.theme === scope) values.set(item.name, item.value);
    return [theme, values];
  }));
}

function compareVariables(before, after, report) {
  const themes = [...new Set([before, after].flatMap((side) =>
    [...side.themes, ...side.variables.map((item) => item.theme).filter(Boolean)]))];
  const old = resolveThemes(before, themes);
  const next = resolveThemes(after, themes);
  for (const [theme, values] of old) {
    const label = theme ? ` in theme "${theme}"` : '';
    for (const [name, value] of values) {
      if (!next.get(theme).has(name)) report(`lost token: --${name}${label}`);
      else if (next.get(theme).get(name) !== value)
        report(`changed token: --${name}${label}: ${value} -> ${next.get(theme).get(name)}`);
    }
    for (const name of next.get(theme).keys()) if (!values.has(name)) report(`new token: --${name}${label}`);
  }
  return new Set([...old.values()].flatMap((values) => [...values.keys()])).size;
}

const describe = ({ context, selector, property, value }) => {
  const body = property ? `${selector} { ${property}: ${value} }` : value;
  return context ? `${context} ${body}` : body;
};

export function specificity(selector) {
  const total = [0, 0, 0];
  // :is, :not and :has count as their most specific argument, :where as nothing.
  const rest = selector.replace(/:(where|is|not|has)\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g, (_, fn, list) => {
    if (fn !== 'where') {
      const best = splitList(list).map(specificity).sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2])[0];
      best?.forEach((n, i) => (total[i] += n));
    }
    return '';
  });
  const count = (pattern, index, text) => text.replace(pattern, () => (total[index]++, ' '));
  let left = count(/\[[^\]]*\]/g, 1, rest);
  left = count(/::[\w-]+(\([^)]*\))?/g, 2, left);
  left = count(/#[\w-]+/g, 0, left);
  left = count(/[.:][\w-]+(\([^)]*\))?/g, 1, left);
  count(/(?<![\w-])[a-zA-Z][\w-]*/g, 2, left);
  return total;
}

const overlaps = (a, b) => a === b || a.startsWith(`${b}-`) || b.startsWith(`${a}-`);

function compareRules(before, after, report) {
  const key = (rule) => JSON.stringify([rule.context, rule.selector, rule.property, rule.value]);
  const positions = new Map();
  after.forEach((rule, index) => positions.set(key(rule), [...(positions.get(key(rule)) ?? []), index]));

  const kept = [];
  for (const rule of before) {
    const index = positions.get(key(rule))?.shift();
    if (index === undefined) report(`lost rule: ${describe(rule)}`);
    else kept.push({ ...rule, index, weight: specificity(rule.selector).join() });
  }
  for (const indexes of positions.values()) for (const index of indexes) report(`new rule: ${describe(after[index])}`);

  // Pairs that fight for the same property with the same weight must keep their order.
  let pairs = [];
  for (let i = 0; i < kept.length; i++)
    for (let j = i + 1; j < kept.length; j++) {
      const [a, b] = [kept[i], kept[j]];
      if (a.index > b.index && a.property && b.property && a.weight === b.weight
        && overlaps(a.property, b.property) && !(a.property === b.property && a.value === b.value))
        pairs.push([a, b]);
    }
  // One line per moved declaration: the one involved in most pairs first.
  while (pairs.length) {
    const counts = new Map();
    for (const rule of pairs.flat()) counts.set(rule, (counts.get(rule) ?? 0) + 1);
    const moved = [...counts].sort((x, y) => y[1] - x[1])[0][0];
    const others = pairs.filter((pair) => pair.includes(moved)).map((pair) => describe(pair.find((rule) => rule !== moved)));
    report(`changed order: ${describe(moved)} swapped with: ${others.join(' | ')}`);
    pairs = pairs.filter((pair) => !pair.includes(moved));
  }
}

export function compare(beforeFolder, afterFolder, { cssBefore, cssAfter } = {}) {
  const before = readSide(beforeFolder, cssBefore);
  const after = readSide(afterFolder, cssAfter);
  const differences = [];
  const report = (line) => differences.push(line);
  const tokens = compareVariables(before, after, report);
  compareRules(before.rules, after.rules, report);
  return { differences, tokens, rules: before.rules.length };
}

if (import.meta.main) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { 'css-before': { type: 'string' }, 'css-after': { type: 'string' }, accept: { type: 'string' } },
    });
    if (positionals.length !== 2) throw new Error('usage: check-equivalence.js <before> <after> [--accept file.json]');
    const accepted = values.accept ? JSON.parse(read(values.accept)) : [];
    if (!Array.isArray(accepted) || !accepted.every((item) => item.difference && item.reason))
      throw new Error(`${values.accept}: must be a list of { difference, reason }`);

    const result = compare(resolve(positionals[0]), resolve(positionals[1]),
      { cssBefore: values['css-before'], cssAfter: values['css-after'] });
    const reasons = new Map(accepted.map((item) => [item.difference, item.reason]));
    const pending = result.differences.filter((line) => !reasons.has(line));

    console.log(`Compared ${result.tokens} tokens and ${result.rules} declarations of the original.`);
    for (const line of result.differences.filter((item) => reasons.has(item)))
      console.log(`accepted: ${line}\n  reason: ${reasons.get(line)}`);
    for (const { difference } of accepted)
      if (!result.differences.includes(difference)) console.log(`unused accepted entry: ${difference}`);
    for (const line of pending) console.log(line);
    console.log(pending.length ? `NOT EQUIVALENT: ${pending.length} differences` : 'EQUIVALENT');
    process.exitCode = pending.length ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
