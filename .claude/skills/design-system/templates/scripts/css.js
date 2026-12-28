// Small CSS reader shared by the builds, the checks and the equivalence script.

// Index of the closing quote of the string that opens at `start`.
function endOfString(css, start) {
  for (let i = start + 1; i < css.length; i++) {
    if (css[i] === '\\') i++;
    else if (css[i] === css[start]) return i;
  }
  return css.length - 1;
}

export function stripComments(css) {
  let out = '';
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '"' || css[i] === "'") {
      const end = endOfString(css, i);
      out += css.slice(i, end + 1);
      i = end;
    } else if (css[i] === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end === -1 ? css.length : end + 1;
      out += ' ';
    } else out += css[i];
  }
  return out;
}

// Tree of nodes: { text } for statements and declarations, { prelude, children } for blocks.
export function parse(css) {
  const source = stripComments(css);
  const root = [];
  const stack = [root];
  let buffer = '';
  let depth = 0;
  const flush = () => {
    if (buffer.trim()) stack.at(-1).push({ text: buffer.trim() });
    buffer = '';
  };
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '"' || c === "'") {
      const end = endOfString(source, i);
      buffer += source.slice(i, end + 1);
      i = end;
      continue;
    }
    if (c === '\\') {
      buffer += c + (source[++i] ?? '');
      continue;
    }
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (depth === 0 && c === '{') {
      const node = { prelude: buffer.trim(), children: [] };
      stack.at(-1).push(node);
      stack.push(node.children);
      buffer = '';
    } else if (depth === 0 && c === '}') {
      flush();
      if (stack.length > 1) stack.pop();
    } else if (depth === 0 && c === ';') flush();
    else buffer += c;
  }
  flush();
  return root;
}

// Splits on commas that are not inside parentheses, brackets or strings.
export function splitList(text) {
  const parts = [];
  let depth = 0;
  let last = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") i = endOfString(text, i);
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) {
      parts.push(text.slice(last, i));
      last = i + 1;
    }
  }
  parts.push(text.slice(last));
  return parts.map((part) => part.trim()).filter(Boolean);
}

export function declaration(text) {
  const match = text.match(/^([-\w]+)\s*:\s*([\s\S]*)$/);
  return match && { property: match[1].startsWith('--') ? match[1] : match[1].toLowerCase(), value: match[2].trim() };
}

// Every style declaration with its selectors. Blocks of @keyframes and @font-face are skipped.
export function declarations(css) {
  const found = [];
  const walk = (nodes, selectors) => {
    for (const node of nodes) {
      if (node.children) {
        if (/^@(?:-\w+-)?(?:keyframes|font-face)/.test(node.prelude)) continue;
        if (node.prelude.startsWith('@')) walk(node.children, selectors);
        else walk(node.children, nest(selectors, splitList(node.prelude)));
      } else {
        const parsed = declaration(node.text);
        if (parsed) found.push({ ...parsed, selectors });
      }
    }
  };
  walk(parse(css), []);
  return found;
}

export function nest(parents, children) {
  if (!parents.length) return children;
  return parents.flatMap((parent) =>
    children.map((child) => (child.includes('&') ? child.replaceAll('&', parent) : `${parent} ${child}`)));
}

export function selectors(css) {
  const found = [];
  const walk = (nodes) => {
    for (const node of nodes) {
      if (!node.children || /^@(?:-\w+-)?(?:keyframes|font-face)/.test(node.prelude)) continue;
      if (!node.prelude.startsWith('@')) found.push(...splitList(node.prelude));
      walk(node.children);
    }
  };
  walk(parse(css));
  return found;
}

export function classNames(css) {
  return selectors(css).flatMap((selector) =>
    [...selector.replace(/\[[^\]]*\]/g, '').matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((match) => match[1]));
}

// @import statements apart from the rest, so they can go first in a joined stylesheet.
export function takeImports(css) {
  const imports = [];
  let rest = '';
  let last = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '"' || css[i] === "'") i = endOfString(css, i);
    else if (css.startsWith('/*', i)) {
      const end = css.indexOf('*/', i + 2);
      i = end === -1 ? css.length : end + 1;
    } else if (css.startsWith('@import', i)) {
      let end = i;
      let depth = 0;
      for (; end < css.length && !(css[end] === ';' && depth === 0); end++) {
        if (css[end] === '"' || css[end] === "'") end = endOfString(css, end);
        else if (css[end] === '(') depth++;
        else if (css[end] === ')') depth--;
      }
      imports.push(`${css.slice(i, end).trim()};`);
      rest += css.slice(last, i);
      last = end + 1;
      i = end;
    }
  }
  return { imports, rest: (rest + css.slice(last)).replace(/^\s*\n/, '') };
}
