import assert from 'node:assert/strict';
import { cpSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { assemble, edit, EQUIVALENCE, node, ORIGINAL, temporary } from './helpers.js';

const compare = (before, after, ...options) => node(before, EQUIVALENCE, before, after, ...options);

test('the reorganized fixture is equivalent to the original', (t) => {
  const result = compare(ORIGINAL, assemble(t));
  assert.equal(result.status, 0, result.text);
});

const CHANGES = [
  ['a changed value', 'tokens/tokens.json', '"6px"', '"7px"', /changed token: --gap-s in theme "day": 6px -> 7px/],
  ['a changed value in one theme', 'tokens/tokens.json', '"#BEF264"', '"#BEF265"', /changed token: --moss in theme "night"/],
  ['a lost rule', 'components/action/action.css', 'box-shadow: var(--lift);', '', /lost rule: \.action:hover \{ box-shadow/],
  ['a lost condition', 'components/action/action.css', '(prefers-reduced-motion: reduce)', '(max-width: 40em)', /lost rule: @media \(prefers-reduced-motion:reduce\)/],
  ['an altered order', 'design-system.config.json', '["tag", "action", "notice"]', '["action", "tag", "notice"]', /changed order: .*\.action-tag \{ padding/],
];

for (const [name, file, from, to, message] of CHANGES) {
  test(`equivalence detects ${name}`, (t) => {
    const folder = assemble(t);
    edit(folder, file, from, to);
    assert.equal(node(folder, 'scripts/build-components.js').status, 0);
    const result = compare(ORIGINAL, folder);
    assert.equal(result.status, 1, result.text);
    assert.match(result.text, message);
  });
}

test('accepted differences are listed with their reason', (t) => {
  const folder = assemble(t);
  edit(folder, 'components/action/action.css', 'box-shadow: var(--lift);', '');
  node(folder, 'scripts/build-components.js');
  const lines = compare(ORIGINAL, folder).text.split('\n').filter((line) => line.startsWith('lost rule'));
  const file = join(folder, 'accepted.json');
  writeFileSync(file, JSON.stringify(lines.map((difference) => ({ difference, reason: 'agreed' }))));

  const result = compare(ORIGINAL, folder, '--accept', file);
  assert.equal(result.status, 0, result.text);
  assert.match(result.text, /accepted: lost rule: .*\n {2}reason: agreed/);
});

test('an original with another token format is compared through its variables', (t) => {
  const original = temporary(t);
  cpSync(ORIGINAL, original, { recursive: true });
  writeFileSync(join(original, 'tokens.json'), '{ "paper": { "value": "#FFFBF2" } }');
  writeFileSync(join(original, 'vars.css'), `:root { --paper: #FFFBF2; }\n[data-theme="night"] { --paper: #000000; }\n`);
  const result = compare(original, assemble(t), '--css-before', 'vars.css,bundle.css');
  assert.equal(result.status, 1, result.text);
  assert.match(result.text, /changed token: --paper in theme "night": #000000 -> #1d1712/);
  assert.doesNotMatch(result.text, /lost/);
});
