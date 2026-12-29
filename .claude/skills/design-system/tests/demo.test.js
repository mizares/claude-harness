import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { colorGroups } from '../templates/scripts/build-demo.js';
import { assemble, build, check, edit } from './helpers.js';

const read = (folder, file) => readFileSync(join(folder, file), 'utf8');
const rebuild = (folder) => {
  const result = build(folder);
  assert.equal(result.status, 0, result.text);
  return read(folder, 'demo/index.html');
};
const all = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1]);
const styleOf = (demo) => demo.match(/<style>\n([\s\S]*?)<\/style>/)[1];
const indexOf = (demo) => demo.match(/<nav class="index"[\s\S]*?<\/nav>/)[0];
const listed = (demo) => ({
  page: all(demo, /<section class="component card" id="component-([^"]+)"/g),
  index: all(indexOf(demo), /href="#component-([^"]+)"/g),
});
const group = (folder, component, name) => {
  const file = join(folder, 'components', component, 'preview.html');
  writeFileSync(file, `<!-- @dsCard group="${name}" -->\n${readFileSync(file, 'utf8').replace(/^<!-- @dsCard[^>]*-->\n/, '')}`);
};

test('the demo page takes its look from the roles, with the fonts first', (t) => {
  const style = styleOf(read(assemble(t), 'demo/index.html'));
  assert.ok(style.startsWith('@import url("https://fonts.example.com/'), style.slice(0, 80));
  for (const role of ['--_background: var(--paper)', '--_text: var(--ink)', '--_accent: var(--ember)', '--_accent-soft: var(--paper)',
    '--_border: var(--moss)', '--_font: var(--font-body)', '--_radius: var(--corner)', '--_shadow: var(--lift)'])
    assert.ok(style.includes(`${role};`), role);
});

test('the fonts keep their @import before any other rule', (t) => {
  const folder = assemble(t);
  const file = join(folder, 'components/fonts.css');
  writeFileSync(file, `@font-face { font-family: Extra; src: url(extra.woff2); }\n${readFileSync(file, 'utf8')}`);
  const style = styleOf(rebuild(folder));
  assert.ok(style.startsWith('@import url('));
  assert.ok(style.indexOf('@font-face') > 0 && style.indexOf('@font-face') < style.indexOf('color-scheme'));
});

test('without the demo key the page uses system colors and font', (t) => {
  const folder = assemble(t);
  const config = JSON.parse(read(folder, 'design-system.config.json'));
  delete config.demo;
  writeFileSync(join(folder, 'design-system.config.json'), JSON.stringify(config));
  const style = styleOf(rebuild(folder));
  for (const part of ['--_background: Canvas;', '--_text: CanvasText;', '--_accent: LinkText;', '--_font: system-ui, sans-serif;'])
    assert.ok(style.includes(part), part);
  assert.ok(!style.includes('--_shadow:'));
  assert.ok(!style.includes('var(--paper)'));
  const result = check(folder);
  assert.equal(result.status, 0, result.text);
});

test('components are grouped as their previews say, those without a group last', (t) => {
  const folder = assemble(t);
  group(folder, 'action', 'Actions');
  group(folder, 'notice', 'Actions');
  const demo = rebuild(folder);
  assert.deepEqual(listed(demo), { page: ['action', 'notice', 'tag'], index: ['action', 'notice', 'tag'] });
  assert.deepEqual(all(indexOf(demo), /<summary>([^<]*)<\/summary>/g), ['Acciones', 'Otros']);
  assert.deepEqual(all(demo, /<div class="component-group">\n<h3>([^<]*)<\/h3>/g), ['Acciones', 'Otros']);
  assert.ok(demo.includes('height: 320px'));
});

test('groups follow the component order, and their names are escaped', (t) => {
  const folder = assemble(t);
  group(folder, 'tag', 'Zeta <b>');
  group(folder, 'action', 'Alfa');
  group(folder, 'notice', 'Zeta <b>');
  const demo = rebuild(folder);
  assert.deepEqual(listed(demo), { page: ['tag', 'notice', 'action'], index: ['tag', 'notice', 'action'] });
  assert.deepEqual(all(indexOf(demo), /<summary>([^<]*)<\/summary>/g), ['Zeta &lt;b&gt;', 'Alfa']);
  assert.ok(!demo.includes('<b>'));
});

test('without any group the components are one flat list', (t) => {
  const demo = read(assemble(t), 'demo/index.html');
  assert.deepEqual(listed(demo), { page: ['tag', 'action', 'notice'], index: ['tag', 'action', 'notice'] });
  assert.ok(!indexOf(demo).includes('<details'));
  assert.ok(!demo.includes('class="component-group"'));
});

test('every index link points to one element of the page', (t) => {
  const demo = read(assemble(t), 'demo/index.html');
  const ids = all(demo, /<[a-z][a-z0-9]*[^<>]*? id="([^"]+)"/g);
  assert.equal(new Set(ids).size, ids.length);
  const links = all(demo, /href="#([^"]+)"/g);
  assert.ok(links.includes('token-color') && links.includes('token-type') && links.includes('token-shadow'));
  for (const link of links) assert.ok(ids.includes(link), link);
});

const controlOf = (demo) => demo.match(/<div class="themes"[\s\S]*?<\/div>/)?.[0];
const editJson = (folder, file, change) => {
  const data = JSON.parse(read(folder, file));
  change(data);
  writeFileSync(join(folder, file), JSON.stringify(data));
};
const textButtons = (demo) => all(controlOf(demo), /<button type="button" data-choice="([^"]+)" aria-pressed/g);

test('a light and dark pair gets a single icon button named after its action', (t) => {
  const control = controlOf(read(assemble(t), 'demo/index.html'));
  assert.equal(control.match(/<button /g).length, 1);
  assert.ok(control.includes('data-icon="moon" aria-label="Cambiar a Night" title="Cambiar a Night"'), control);
  assert.equal(control.match(/<svg [^>]*aria-hidden="true"/g).length, 2);
  assert.ok(!control.includes('aria-pressed'));
});

test('the icon button starts from a dark default theme', (t) => {
  const folder = assemble(t);
  editJson(folder, 'design-system.config.json', (config) => { config.defaultTheme = 'night'; });
  assert.ok(controlOf(rebuild(folder)).includes('data-icon="sun" aria-label="Cambiar a Day" title="Cambiar a Day"'));
});

test('two themes without a recognizable dark one get one button per theme', (t) => {
  const folder = assemble(t);
  editJson(folder, 'design-system.config.json', (config) => { config.contrast = { pairs: [], known: [] }; });
  assert.deepEqual(textButtons(rebuild(folder)), ['day', 'night']);
});

test('three themes get one button per theme', (t) => {
  const folder = assemble(t);
  editJson(folder, 'tokens/tokens.json', (tokens) => {
    tokens.color.themes.push({ id: 'dusk', name: 'Dusk' });
    for (const token of tokens.color.tokens) token.value.dusk = token.value.night;
  });
  assert.deepEqual(textButtons(rebuild(folder)), ['day', 'night', 'dusk']);
});

test('with a single theme there is no theme control', (t) => {
  const folder = assemble(t);
  const tokens = JSON.parse(read(folder, 'tokens/tokens.json'), (key, value) => (key === 'night' ? undefined : value));
  tokens.color.themes = tokens.color.themes.filter(({ id }) => id !== 'night');
  writeFileSync(join(folder, 'tokens/tokens.json'), JSON.stringify(tokens));
  const demo = rebuild(folder);
  assert.equal(controlOf(demo), undefined);
  assert.ok(!demo.includes('<button type="button" data-choice'));
  assert.ok(!demo.includes('class="toggle"'));
});

const groupsOf = (...names) => colorGroups(names.map((name) => ({ name })), 'Rest')
  .map(({ title, tokens }) => [title, tokens.map(({ name }) => name)]);

test('colors are grouped after the prefix they all share', () => {
  assert.deepEqual(groupsOf('c-sea', 'c-sea-deep', 'c-sun', 'c-sun-soft'), [
    ['Sea', ['c-sea', 'c-sea-deep']],
    ['Sun', ['c-sun', 'c-sun-soft']],
  ]);
});

test('single colors join a last general group', () => {
  assert.deepEqual(groupsOf('paper', 'sea-a', 'ink', 'sea-b'), [
    ['Sea', ['sea-a', 'sea-b']],
    ['Rest', ['paper', 'ink']],
  ]);
});

test('without a group of two colors there is one list', () => {
  assert.deepEqual(groupsOf('paper', 'ink'), [[null, ['paper', 'ink']]]);
  assert.deepEqual(groupsOf('c-paper', 'c-ink'), [[null, ['c-paper', 'c-ink']]]);
});

// Neutral images, written in the temporary copy of the fixture.
const IMAGE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 1"><rect width="4" height="1"/></svg>';
const LOGOS = [
  { name: 'Wide', files: { day: 'art/wide-day.svg', night: 'art/wide-night.svg' } },
  { name: 'Mark', files: { day: 'art/mark-day.svg', night: 'art/mark-night.svg' } },
];
const FAVICON = 'art/tab.svg';
function withLogos(t, change = () => {}) {
  const folder = assemble(t);
  const demo = { logos: structuredClone(LOGOS), favicon: FAVICON };
  mkdirSync(join(folder, 'art'));
  for (const file of [FAVICON, ...LOGOS.flatMap(({ files }) => Object.values(files))]) writeFileSync(join(folder, file), IMAGE);
  change(demo, folder);
  editJson(folder, 'design-system.config.json', (config) => Object.assign(config.demo, demo));
  return folder;
}
const titleOf = (demo) => demo.match(/<h1>([\s\S]*?)<\/h1>/)[1];
const logosOf = (demo) => demo.match(/<section id="logos">[\s\S]*?<\/section>/)?.[0];

test('the bar shows the first logo, one image per theme', (t) => {
  const demo = rebuild(withLogos(t));
  assert.equal(titleOf(demo), '<img data-logo="day" src="../art/wide-day.svg" alt="Lumbre">'
    + '<img data-logo="night" src="../art/wide-night.svg" alt="Lumbre"> <small>v2.1.0</small>');
  for (const theme of ['day', 'night'])
    assert.ok(styleOf(demo).includes(`html[data-theme="${theme}"] .bar h1 img[data-logo="${theme}"] { display: block; }`), theme);
  assert.ok(demo.includes('<link rel="icon" href="../art/tab.svg">'));
});

test('the logo section has every file on the surface of its theme, before the tokens', (t) => {
  const folder = withLogos(t);
  const demo = rebuild(folder);
  const section = logosOf(demo);
  const files = LOGOS.flatMap((logo) => Object.values(logo.files)).map((file) => `../${file}`);
  assert.deepEqual(all(section, /<img src="([^"]+)"/g), files);
  assert.deepEqual(all(section, /<a href="([^"]+)" download /g), files);
  assert.deepEqual(all(section, /<code>([^<]+)<\/code>/g), ['wide-day.svg', 'wide-night.svg', 'mark-day.svg', 'mark-night.svg']);
  assert.deepEqual(all(section, /data-theme="([^"]+)" style="background: var\(--paper\)"/g), ['day', 'night', 'day', 'night']);
  assert.ok(demo.indexOf('class="release"') < demo.indexOf('id="logos"') && demo.indexOf('id="logos"') < demo.indexOf('id="tokens"'));
  assert.ok(indexOf(demo).indexOf('href="#logos">Logos<') < indexOf(demo).indexOf('href="#token-color"'));
  const result = check(folder);
  assert.equal(result.status, 0, result.text);
});

test('without logos and favicon the page keeps the text name', (t) => {
  const demo = read(assemble(t), 'demo/index.html');
  assert.equal(titleOf(demo), 'Lumbre <small>v2.1.0</small>');
  assert.equal(logosOf(demo), undefined);
  assert.ok(!demo.includes('rel="icon"'));
  assert.ok(!demo.includes('href="#logos"'));
  assert.ok(!styleOf(demo).includes('.logo'));
});

const INVALID = [
  ['an empty list', (demo) => { demo.logos = []; }, '"demo.logos" must be a non-empty list'],
  ['a logo without name', (demo) => { delete demo.logos[1].name; }, '"demo.logos[1].name" must be a non-empty text'],
  ['a missing theme', (demo) => { delete demo.logos[0].files.night; }, '"demo.logos[0].files.night" is missing'],
  ['an unknown theme', (demo) => { demo.logos[0].files.dusk = FAVICON; }, '"demo.logos[0].files.dusk" is not a theme'],
  ['a missing file', (demo) => { demo.logos[0].files.day = 'art/none.svg'; }, '"demo.logos[0].files.day" names no file'],
  ['a name in another case', (demo) => { demo.favicon = 'art/Tab.svg'; }, '"demo.favicon" names no file'],
  ['a folder', (demo) => { demo.favicon = 'art'; }, '"demo.favicon" names no file'],
  ['a path outside the root', (demo) => { demo.logos[0].files.day = '../art/wide-day.svg'; }, '"demo.logos[0].files.day" must be a relative path'],
  ['an absolute path', (demo, folder) => { demo.favicon = join(folder, FAVICON); }, '"demo.favicon" must be a relative path'],
  ['a URL', (demo) => { demo.favicon = 'https://example.com/tab.svg'; }, '"demo.favicon" must be a relative path'],
  ['a backslash', (demo) => { demo.favicon = 'art\\tab.svg'; }, '"demo.favicon" must be a relative path'],
];
for (const [what, change, message] of INVALID) {
  test(`the build fails naming the key for ${what}`, (t) => {
    const result = build(withLogos(t, change));
    assert.notEqual(result.status, 0);
    assert.ok(result.text.includes(message), result.text);
  });
}

test('logo names and paths are escaped', (t) => {
  const file = 'art/a "b" & #1.svg';
  const demo = rebuild(withLogos(t, (roles, folder) => {
    writeFileSync(join(folder, file), IMAGE);
    roles.logos = [{ name: '<i>"x"', files: { day: file, night: file } }];
    roles.favicon = file;
  }));
  const url = '../art/a%20%22b%22%20%26%20%231.svg';
  assert.ok(demo.includes(`<link rel="icon" href="${url}">`));
  assert.ok(titleOf(demo).includes(`src="${url}"`));
  assert.ok(logosOf(demo).includes('<code>a &quot;b&quot; &amp; #1.svg</code>'));
  assert.ok(logosOf(demo).includes('&lt;i&gt;&quot;x&quot; · Day'));
  assert.ok(!demo.includes('<i>'));
});
