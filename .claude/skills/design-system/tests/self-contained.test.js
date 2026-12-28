import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { test } from 'node:test';
import { SKILL } from './helpers.js';

const files = readdirSync(SKILL, { recursive: true })
  .map((file) => join(SKILL, file))
  .filter((file) => statSync(file).isFile() && !file.endsWith('.DS_Store'));

// Built from pieces so that this file does not contain them.
const BRAND = [
  ['miz', 'ares'], ['m', 'z-'], ['trob', 'bit'], ['popp', 'ins'], ['goth', 'am'], ['pixel', 'ify'], ['rub', 'ik'],
  ['#01', 'beff'], ['#4a', '56ff'], ['#00', '66ff'], ['#12', '324c'], ['#0a', '1929'],
  ['#c8', 'a24a'], ['#a7', '52a1'], ['#87', '3a82'], ['#f3', 'e7c9'], ['#0b', '0a0e'],
].map((pieces) => pieces.join(''));

test('no file carries a brand name, color or font', () => {
  const traces = files.flatMap((file) => {
    const text = `${relative(SKILL, file)}\n${readFileSync(file, 'utf8')}`.toLowerCase();
    return BRAND.filter((word) => text.includes(word)).map((word) => `${relative(SKILL, file)}: ${word}`);
  });
  assert.deepEqual(traces, []);
});

test('no script imports anything outside the skill', () => {
  const outside = files.filter((file) => file.endsWith('.js')).flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/^\s*(?:import|export)\b[^'"\n]*?from\s+['"]([^'"]+)['"]/gm)]
      .map((match) => match[1])
      .filter((name) => !name.startsWith('node:')
        && !(name.startsWith('.') && resolve(file, '..', name).startsWith(SKILL)))
      .map((name) => `${relative(SKILL, file)}: ${name}`));
  assert.deepEqual(outside, []);
});
