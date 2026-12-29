import assert from 'node:assert/strict';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { assemble, build, check, edit, node } from './helpers.js';

const OUTPUTS = ['dist/tokens.css', 'dist/lumbre.css', 'demo/index.html'];
const read = (folder, file) => readFileSync(join(folder, file), 'utf8');

test('the fixture builds and passes its checks', (t) => {
  const result = check(assemble(t));
  assert.equal(result.status, 0, result.text);
});

test('two consecutive builds are identical', (t) => {
  const folder = assemble(t);
  const first = OUTPUTS.map((file) => read(folder, file));
  assert.equal(build(folder).status, 0);
  assert.deepEqual(OUTPUTS.map((file) => read(folder, file)), first);
});

test('the stylesheet and the demo', (t) => {
  const folder = assemble(t);
  const css = read(folder, 'dist/lumbre.css');
  const order = ['@import', ':root,\n[data-theme="day"]', '[data-theme="night"] {', 'body {', '.tag {', '.action {', '.notice {'];
  const positions = order.map((part) => css.indexOf(part));
  assert.ok(positions.every((position) => position >= 0), 'a part is missing');
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
  // A token that reads a variable is resolved again in every theme.
  assert.match(css.slice(css.indexOf('[data-theme="night"] {')), /^[^}]*--glow:/);
  assert.match(css, /^\/\* Lumbre v2\.1\.0\. Archivo generado/);

  const demo = read(folder, 'demo/index.html');
  assert.equal(demo.match(/<iframe [^>]*srcdoc=/g).length, 3);
  assert.ok(demo.includes('data-dark="night" data-light="day"'));
  assert.ok(demo.includes('../dist/lumbre.css'));
  assert.ok(demo.includes('height: 140px'));
});

test('families and fonts are optional', (t) => {
  const folder = assemble(t);
  const tokens = JSON.parse(read(folder, 'tokens/tokens.json'));
  delete tokens.type;
  writeFileSync(join(folder, 'tokens/tokens.json'), JSON.stringify(tokens));
  rmSync(join(folder, 'components/fonts.css'));
  edit(folder, 'components/base.css', '  font-family: var(--font-body);\n', '');
  // The demo page only loses the role that named the deleted family.
  edit(folder, 'design-system.config.json', '    "font": "body",\n', '');
  assert.equal(build(folder).status, 0);
  const result = check(folder);
  assert.equal(result.status, 0, result.text);
});

test('a contrast pair can be limited to some themes', (t) => {
  const folder = assemble(t);
  edit(folder, 'design-system.config.json', '{ "fg": "ink"', '{ "fg": "paper", "bg": "paper", "min": 3, "themes": ["night"] }, { "fg": "ink"');
  assert.equal(build(folder).status, 0);
  const result = check(folder);
  assert.match(result.text, /"paper" on "paper" in theme "night" gives/);
  assert.doesNotMatch(result.text, /"paper" on "paper" in theme "day"/);
});

const demoOf = (t, changelog) => {
  const folder = assemble(t);
  writeFileSync(join(folder, 'CHANGELOG.md'), changelog);
  const result = build(folder);
  assert.equal(result.status, 0, result.text);
  return read(folder, 'demo/index.html').match(/<section class="release">[\s\S]*?<\/section>/)[0];
};
const PUBLISHED = '<p><strong>Versión 2.1.0</strong> · <time datetime="2026-01-10">2026-01-10</time></p>';

test('the demo opens with the published version and its changes', (t) => {
  const demo = read(assemble(t), 'demo/index.html');
  assert.ok(demo.includes(`${PUBLISHED}\n<h2>Últimos cambios</h2>\n<h3>Añadido</h3>\n<ul>\n<li>Componente notice.</li>`));
  assert.ok(demo.indexOf('class="release"') < demo.indexOf('<h3>Color</h3>'));
});

test('unreleased changes are labelled and keep the published version and date', (t) => {
  const notes = demoOf(t, '# Changelog\n\n## [Sin publicar]\n\n- Algo nuevo.\n\n## [2.1.0] - 2026-01-10\n\n- Antes.\n');
  assert.ok(notes.includes(`${PUBLISHED}\n<h2>Cambios sin publicar</h2>`));
  assert.ok(notes.includes('Algo nuevo.'));
  assert.ok(!notes.includes('Antes.'));
});

test('sections without content are skipped, and headings in code or comments are not headings', (t) => {
  const notes = demoOf(t, `## [Sin publicar]

### Añadido
<!-- pending
## 9.9.9
-->

## v2.1.0 (2026-01-10)

\`\`\`md
## not a heading
\`\`\`
- Después del código.
`);
  assert.ok(notes.includes(`${PUBLISHED}\n<h2>Últimos cambios</h2>`));
  assert.ok(notes.includes('<pre><code>## not a heading</code></pre>'));
  assert.ok(notes.includes('<li>Después del código.</li>'));
});

test('the changes keep lists, emphasis, code and web links', (t) => {
  const notes = demoOf(t, `## 2.1.0

Un párrafo
en dos líneas.

- **Uno con \`code\`** que sigue
en otra línea
  - anidado con [enlace](https://example.com/a?b=1&c=2)
- dos

3. tres
`);
  assert.ok(notes.includes('<p><strong>Versión 2.1.0</strong></p>'));
  assert.ok(notes.includes('<p>Un párrafo en dos líneas.</p>'));
  assert.ok(notes.includes(`<ul>
<li><strong>Uno con <code>code</code></strong> que sigue en otra línea
<ul>
<li>anidado con <a href="https://example.com/a?b=1&amp;c=2">enlace</a></li>
</ul></li>
<li>dos</li>
</ul>
<ol start="3">
<li>tres</li>
</ol>`), notes);
});

test('HTML in the changelog is escaped and only web links are links', (t) => {
  const notes = demoOf(t, '## 2.1.0\n\n- <script>alert("x")</script> [a](javascript:alert(1)) [b](docs/b.md) [c](https://e.com/"onclick="x)\n');
  assert.ok(notes.includes('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;'));
  assert.ok(notes.includes('[a](javascript:alert(1)) [b](docs/b.md)'));
  assert.ok(!notes.includes('<script'));
  assert.doesNotMatch(notes, /href="(?!https:)/);
  assert.doesNotMatch(notes, /"onclick="/);
});

test('a changelog without any content fails the build, naming the file', (t) => {
  const folder = assemble(t);
  writeFileSync(join(folder, 'CHANGELOG.md'), '# Changelog\n\n## [Sin publicar]\n\n## 2.1.0\n\n### Añadido\n');
  const result = build(folder);
  assert.notEqual(result.status, 0);
  assert.match(result.text, /CHANGELOG\.md: no "## " section has any content/);
  rmSync(join(folder, 'CHANGELOG.md'));
  assert.match(build(folder).text, /CHANGELOG\.md: file not found/);
});

test('editing the changelog without rebuilding leaves the demo out of date', (t) => {
  const folder = assemble(t);
  edit(folder, 'CHANGELOG.md', 'Componente notice.', 'Otro texto.');
  assert.match(check(folder).text, /demo\/index\.html: out of date/);
});

test('the demo page turns dark only in the dark themes', (t) => {
  const demo = read(assemble(t), 'demo/index.html');
  assert.ok(demo.includes('html[data-theme="night"] { color-scheme: dark; }'));
  assert.ok(!demo.includes('html[data-theme="day"] { color-scheme: dark; }'));
});

// Invalid sources stop the build.
const INVALID = [
  ['a value that would close a block', 'tokens/tokens.json', '"4px"', '"4px } body { color: red"', /tokens\.json: token "corner"/],
  ['a value that would inject markup', 'tokens/tokens.json', '"4px"', '"</style><script>"', /tokens\.json: token "corner"/],
  ['a theme without value', 'tokens/tokens.json', ', "night": "#BEF264"', '', /tokens\.json: token "moss" has no value for theme "night"/],
  ['a repeated token', 'tokens/tokens.json', '"gap-m"', '"gap-s"', /tokens\.json: token "gap-s" is declared twice/],
  ['an unknown config key', 'design-system.config.json', '"prefix"', '"colour": 1, "prefix"', /config\.json: "colour" is not a known key/],
  ['an unknown default theme', 'design-system.config.json', '"defaultTheme": "day"', '"defaultTheme": "dusk"', /config\.json: "defaultTheme"/],
  ['a component out of the order', 'design-system.config.json', '"tag", ', '', /does not list component "tag"/],
  ['an unknown demo role', 'design-system.config.json', '"accentSoft"', '"glint": "ink", "accentSoft"', /config\.json: "demo\.glint" is not a known role/],
  ['a missing demo color', 'design-system.config.json', '    "muted": "ink",\n', '', /config\.json: "demo\.muted" is missing/],
  ['a demo color that is not a token', 'design-system.config.json', '"surface": "paper"', '"surface": "#fff"', /config\.json: "demo\.surface" must name a color token/],
  ['an unknown demo font', 'design-system.config.json', '"font": "body"', '"font": "Georgia"', /config\.json: "demo\.font" must name a family of type\.families/],
  ['an unknown demo radius', 'design-system.config.json', '"radius": "corner"', '"radius": "gap-s"', /config\.json: "demo\.radius" must name a token of the "radius" family/],
  ['an unknown demo shadow', 'design-system.config.json', '"shadow": "lift"', '"shadow": "0 0 1px red"', /config\.json: "demo\.shadow" must name a token of the "shadow" family/],
];

for (const [name, file, from, to, message] of INVALID) {
  test(`the build fails with ${name}`, (t) => {
    const folder = assemble(t);
    edit(folder, file, from, to);
    const result = build(folder);
    assert.notEqual(result.status, 0);
    assert.match(result.text, message);
  });
}

for (const file of ['notice.css', 'README.md', 'preview.html']) {
  test(`the build fails with a component without ${file}`, (t) => {
    const folder = assemble(t);
    rmSync(join(folder, 'components/notice', file));
    const result = build(folder);
    assert.notEqual(result.status, 0);
    assert.ok(result.text.includes(`component "notice" has no ${file}`), result.text);
  });
}

test('the build fails with a stylesheet it would leave out', (t) => {
  const folder = assemble(t);
  writeFileSync(join(folder, 'components/notice/extra.css'), '.extra { color: inherit; }\n');
  assert.match(build(folder).text, /components\/notice\/extra\.css: only notice\.css is built/);
});

// Each check fails and names the file and the token or component.
const FAILING = [
  ['a contrast pair', 'tokens/tokens.json', '"day": "#2B1D10"', '"day": "#C9BFB0"', /config\.json: "ink" on "paper" in theme "day" gives/],
  ['a known contrast that gets worse', 'tokens/tokens.json', '"day": "#A89A8A"', '"day": "#C9BFB0"', /"soft" on "paper" in theme "day" got worse/],
  ['a known contrast that now passes', 'tokens/tokens.json', '"day": "#A89A8A"', '"day": "#5A4A3A"', /"soft" on "paper" in theme "day" passes/],
  ['an undefined variable', 'components/notice/notice.css', 'var(--gap-m)', 'var(--gap-xl)', /notice\.css: var\(--gap-xl\) is not defined/],
  ['a literal color', 'components/tag/tag.css', 'var(--moss)', 'teal', /tag\.css: literal color "teal"/],
  ['a class without example', 'components/tag/tag.css', '.tag {', '.tag-big { padding: 0; }\n.tag {', /tag\.css: class "tag-big" has no example/],
  ['a class without rule', 'components/notice/preview.html', '"notice"', '"notice loud"', /notice\/preview\.html: class "loud" of component "notice"/],
  ['a broken link', 'components/tag/README.md', '../README.md', '../missing.md', /components\/tag\/README\.md: broken link "\.\.\/missing\.md"/],
  ['a version without changelog entry', 'CHANGELOG.md', '## [2.1.0]', '## [2.0.9]', /CHANGELOG\.md: the latest entry is 2\.0\.9.*version 2\.1\.0/],
];

for (const [name, file, from, to, message] of FAILING) {
  test(`the checks fail with ${name}`, (t) => {
    const folder = assemble(t);
    edit(folder, file, from, to);
    assert.equal(build(folder).status, 0);
    const result = check(folder);
    assert.notEqual(result.status, 0);
    assert.match(result.text, message);
  });
}

test('the checks fail with outdated output', (t) => {
  const folder = assemble(t);
  edit(folder, 'components/tag/tag.css', '2px', '3px');
  const result = check(folder);
  assert.notEqual(result.status, 0);
  assert.match(result.text, /dist\/lumbre\.css: out of date/);
});

test('a preview with relative paths gets them resolved from its folder', (t) => {
  const folder = assemble(t);
  edit(folder, 'components/notice/preview.html', '</p>', '</p><img src="logo.svg" alt="">');
  assert.equal(node(folder, 'scripts/build-demo.js').status, 0);
  const demo = read(folder, 'demo/index.html');
  assert.equal(demo.match(/&lt;base href=&quot;\.\.\/components\/notice\/&quot;&gt;/g).length, 1);
  assert.ok(demo.includes('../../dist/lumbre.css'));
});
