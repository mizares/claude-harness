// Writes dist/tokens.css from tokens/tokens.json.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadSystem, TOKENS_FILE } from './system.js';

const HEADER = {
  en: (title, sources) => `/* ${title}. Generated from ${sources} with \`npm run build\`. Do not edit by hand. */`,
  es: (title, sources) => `/* ${title}. Archivo generado desde ${sources} con \`npm run build\`. No editar a mano. */`,
};

export const header = ({ config, tokens }, sources) =>
  HEADER[config.language](`${config.name} v${tokens.version}`, sources);

const block = (selector, declarations) =>
  `${selector} {\n${declarations.map(([name, value]) => `  --${name}: ${value};`).join('\n')}\n}\n`;

// The default theme also applies to :root. A value that reads a variable is repeated in every
// theme block, so it resolves against the colors of that theme.
export function themeBlocks(tokens, defaultTheme) {
  const shared = [
    ...tokens.families.map(([key, value]) => [`font-${key}`, value]),
    ...tokens.others.flatMap((family) => family.tokens.map((token) => [token.name, token.value])),
  ];
  const derived = shared.filter(([, value]) => String(value).includes('var('));
  const themes = [...tokens.themes].sort((a, b) => (b.id === defaultTheme) - (a.id === defaultTheme));

  return themes.map(({ id }) => {
    const colors = tokens.colors.map((token) => [token.name, token.value[id]]);
    const attribute = `[data-theme="${id}"]`;
    return id === defaultTheme
      ? block(`:root,\n${attribute}`, [...colors, ...shared])
      : block(attribute, [...colors, ...derived]);
  });
}

export const tokensCss = (system) => themeBlocks(system.tokens, system.config.defaultTheme).join('\n');

export const buildTokensFile = (system) => `${header(system, TOKENS_FILE)}\n\n${tokensCss(system)}`;

if (import.meta.main) {
  const system = loadSystem();
  mkdirSync(join(system.root, 'dist'), { recursive: true });
  writeFileSync(join(system.root, 'dist/tokens.css'), buildTokensFile(system));
  console.log('dist/tokens.css');
}
