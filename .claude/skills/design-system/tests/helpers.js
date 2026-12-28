// Assembles the fixture as a design system would be: its sources plus the copied templates.

import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SKILL = fileURLToPath(new URL('../', import.meta.url));
export const ORIGINAL = join(SKILL, 'tests/fixture-original');
export const EQUIVALENCE = join(SKILL, 'scripts/check-equivalence.js');

export function node(cwd, ...args) {
  // Without this, a nested `node --test` reports to the outer runner instead of exiting.
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const { status, stdout, stderr } = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8' });
  return { status, text: stdout + stderr };
}

export const BUILDS = ['scripts/build-tokens.js', 'scripts/build-components.js', 'scripts/build-demo.js'];

export function build(folder) {
  for (const script of BUILDS) {
    const result = node(folder, script);
    if (result.status !== 0) return result;
  }
  return { status: 0, text: '' };
}

export const check = (folder) => node(folder, '--test', 'scripts/design-system.test.js');

export function temporary(t) {
  const folder = mkdtempSync(join(tmpdir(), 'design system '));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

// A built copy of the fixture. The space in the folder name is on purpose.
export function assemble(t) {
  const folder = temporary(t);
  cpSync(join(SKILL, 'tests/fixture'), folder, { recursive: true });
  cpSync(join(SKILL, 'templates/scripts'), join(folder, 'scripts'), { recursive: true });
  cpSync(join(SKILL, 'templates/package.json'), join(folder, 'package.json'));
  const result = build(folder);
  if (result.status !== 0) throw new Error(result.text);
  return folder;
}

export function edit(folder, file, from, to) {
  const path = join(folder, file);
  const text = readFileSync(path, 'utf8');
  if (!text.includes(from)) throw new Error(`${file} does not contain ${from}`);
  writeFileSync(path, text.replace(from, () => to));
}
