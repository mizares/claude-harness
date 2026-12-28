import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as checks from './checks.js';
import { loadSystem } from './system.js';

const NAMES = {
  contrast: 'contrast pairs pass, or are listed as known',
  variables: 'every var() used is defined',
  literals: 'no literal colors outside the allowed ones',
  classes: 'every class has an example and every class in an example exists',
  links: 'relative links work',
  output: 'committed output equals a fresh build',
  version: 'version matches the latest changelog entry',
};

let system;
test('sources are valid and every component is complete', () => {
  system = loadSystem();
});

for (const [check, name] of Object.entries(NAMES)) {
  test(name, (t) => {
    if (!system) return t.skip('invalid sources');
    const problems = checks[check](system);
    assert.ok(!problems.length, `\n${problems.join('\n')}`);
  });
}
