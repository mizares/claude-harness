// Reads CHANGELOG.md: its "## " sections, and the Markdown of one of them as safe HTML.

export const escapeHtml = (text) =>
  String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const FENCE = /^( *)(`{3,}|~{3,})/;
const HEADING = /^ {0,3}(#{1,6}) +(.*)$/;
const ITEM = /^( *)([-*+]|\d{1,9}[.)])(?: +(.*))?$/;

const closes = (line, fence) => {
  const mark = line.trim();
  return mark.startsWith(fence) && mark === mark[0].repeat(mark.length);
};

// Comments and link definitions are invisible in Markdown, so they are left out.
export function sections(text) {
  const found = [];
  let fence = null;
  let comment = false;
  for (let line of text.split(/\r?\n/)) {
    if (fence) {
      if (closes(line, fence)) fence = null;
    } else {
      if (comment) {
        if (!line.includes('-->')) continue;
        comment = false;
        line = line.slice(line.indexOf('-->') + 3);
        if (!line.trim()) continue;
      }
      if (line.trimStart().startsWith('<!--')) {
        const end = line.indexOf('-->');
        comment = end < 0;
        line = comment ? '' : line.slice(end + 3);
        if (!line.trim()) continue;
      }
      if (/^ {0,3}\[[^\]]+\]:\s*\S+/.test(line)) continue;
      const heading = line.match(/^## +(.*)$/)?.[1];
      if (heading !== undefined) {
        found.push({
          version: heading.match(/\d+\.\d+\.\d+(?:-[\w.]*\w)?/)?.[0] ?? null,
          date: heading.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] ?? null,
          lines: [],
        });
        continue;
      }
      fence = line.match(FENCE)?.[2] ?? null;
    }
    found.at(-1)?.lines.push(line);
  }
  return found;
}

// The first heading with a version number is the latest release.
export const latestVersion = (text) => sections(text).find((section) => section.version)?.version ?? null;

// A section with only subheadings has nothing to show.
export const latestChanges = (list) =>
  list.find(({ lines }) => lines.some((line) => line.trim() && !HEADING.test(line))) ?? null;

const bold = (html) => html.replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '<strong>$1</strong>');

// The text is escaped first; only http(s) links become links.
function inline(text) {
  const kept = [];
  const keep = (html) => `\0${kept.push(html) - 1}\0`;
  const restore = (html) => html.replace(/\0(\d+)\0/g, (_, index) => restore(kept[index]));
  const marked = escapeHtml(text.replaceAll('\0', ''))
    .replace(/(`+)(.+?)\1/g, (_, ticks, code) => keep(`<code>${code.trim()}</code>`))
    .replace(/(?<!!)\[((?:[^[\]]|\[[^\]]*\])*)\]\(\s*(https?:\/\/(?:[^\s()]|\([^\s()]*\))+)(?:\s+&quot;.*?&quot;)?\s*\)/gi,
      (_, label, url) => keep(`<a href="${url}">${bold(label)}</a>`));
  return restore(bold(marked));
}

const indentOf = (line) => line.length - line.trimStart().length;

// Subheadings, paragraphs, nested lists and fenced code; anything else stays as text.
export function renderMarkdown(source) {
  const lines = source.map((line) => line.replaceAll('\t', '    '));
  const out = [];
  let paragraph = [];
  const flush = () => {
    if (paragraph.length) out.push(`<p>${inline(paragraph.join(' '))}</p>`);
    paragraph = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const fence = line.match(FENCE);
    const heading = line.match(HEADING);
    const item = line.match(ITEM);
    if (!line.trim()) {
      flush();
      i++;
    } else if (fence) {
      flush();
      const code = [];
      for (i++; i < lines.length && !closes(lines[i], fence[2]); i++)
        code.push(lines[i].slice(Math.min(indentOf(lines[i]), fence[1].length)));
      i++;
      out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
    } else if (heading) {
      flush();
      const level = heading[1].length > 3 ? 4 : 3;
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      i++;
    } else if (item) {
      flush();
      i = list(lines, i, out);
    } else {
      paragraph.push(line.trim());
      i++;
    }
  }
  flush();
  return out.join('\n');
}

// Writes the list that starts at a line and returns the line that follows it.
function list(lines, start, out) {
  const [, indent, marker] = lines[start].match(ITEM);
  const ordered = /\d/.test(marker);
  const nested = (line) => indentOf(line) >= indent.length + 2;
  const items = [];
  let i = start;
  while (i < lines.length) {
    const item = lines[i].match(ITEM);
    if (!item || nested(lines[i]) || /\d/.test(item[2]) !== ordered) break;
    const rest = [];
    for (i++; i < lines.length; i++) {
      const line = lines[i];
      // A line without indent still continues the text right above it.
      const lazy = lines[i - 1].trim() && !ITEM.test(line) && !HEADING.test(line) && !FENCE.test(line);
      if (line.trim() && !nested(line) && !lazy) break;
      rest.push(line);
    }
    const margin = Math.min(...rest.filter((line) => line.trim() && nested(line)).map(indentOf));
    const body = [item[3] ?? '', ...rest.map((line) => line.slice(Math.min(indentOf(line), margin)))];
    items.push(`<li>${renderMarkdown(body).replace(/^<p>([\s\S]*?)<\/p>/, '$1')}</li>`);
  }
  const first = parseInt(marker, 10);
  const tag = ordered ? 'ol' : 'ul';
  out.push(`<${tag}${ordered && first !== 1 ? ` start="${first}"` : ''}>\n${items.join('\n')}\n</${tag}>`);
  return i;
}
