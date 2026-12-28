// Writes dist/<slug>.css: fonts, tokens, base and components, in that order.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { header, tokensCss } from './build-tokens.js';
import { takeImports } from './css.js';
import { loadSystem, TOKENS_FILE } from './system.js';

export function buildStylesheet(system) {
  const parts = [system.fonts, tokensCss(system), system.base, ...system.components.map(({ css }) => css)]
    .filter((css) => css !== null)
    .map(takeImports);
  const imports = parts.flatMap((part) => part.imports);
  return [
    header(system, `${TOKENS_FILE} + components/`),
    ...(imports.length ? [`${imports.join('\n')}\n`] : []),
    ...parts.map((part) => part.rest).filter((css) => css.trim()),
  ].join('\n');
}

if (import.meta.main) {
  const system = loadSystem();
  const file = `dist/${system.config.slug}.css`;
  mkdirSync(join(system.root, 'dist'), { recursive: true });
  writeFileSync(join(system.root, file), buildStylesheet(system));
  console.log(file);
}
