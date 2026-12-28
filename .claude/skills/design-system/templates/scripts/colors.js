// Reads token colors: what a name or a literal resolves to in a theme, and contrast ratios.

const NAMED = { white: [255, 255, 255, 1], black: [0, 0, 0, 1] };
const COLOR = /#[0-9a-fA-F]{3,8}\b|(?:rgb|hsl)a?\([^()]*\)|\b(?:white|black)\b/g;

export function parseColor(text) {
  const value = text.trim().toLowerCase();
  if (NAMED[value]) return NAMED[value];
  const hex = value.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/)?.[1];
  if (hex) {
    const full = hex.length < 6 ? [...hex].map((c) => c + c).join('') : hex;
    const [r, g, b, a = 255] = full.match(/../g).map((part) => parseInt(part, 16));
    return [r, g, b, a / 255];
  }
  const [, fn, body] = value.match(/^(rgb|hsl)a?\(([^()]*)\)$/) ?? [];
  if (!fn) return null;
  const parts = body.split(/[\s,/]+/).filter(Boolean);
  const number = (part, scale) => (part.endsWith('%') ? (parseFloat(part) / 100) * scale : parseFloat(part));
  const alpha = parts[3] === undefined ? 1 : number(parts[3], 1);
  let channels;
  if (fn === 'rgb') channels = parts.slice(0, 3).map((part) => number(part, 255));
  else {
    const h = parseFloat(parts[0]);
    const s = parseFloat(parts[1]) / 100;
    const l = parseFloat(parts[2]) / 100;
    channels = [0, 8, 4].map((n) => {
      const k = (n + h / 30) % 12;
      return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    });
  }
  return [...channels, alpha].every(Number.isFinite) && channels.length === 3 ? [...channels, alpha] : null;
}

export function luminance([r, g, b]) {
  const [x, y, z] = [r, g, b].map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
}

export function ratio(foreground, background) {
  const [r, g, b, alpha] = foreground;
  const mixed = [r, g, b].map((channel, i) => channel * alpha + background[i] * (1 - alpha));
  const [low, high] = [luminance(mixed), luminance(background)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

// The colors of a side of a pair: a token or a literal color. A gradient gives all its stops.
export function colorsOf(reference, theme, values, depth = 0) {
  const own = values[theme].get(reference);
  const value = own ?? reference;
  const variable = value.match(/^var\(--([\w-]+)\)$/);
  if (variable && depth < 10) return colorsOf(variable[1], theme, values, depth + 1);
  if (parseColor(value)) return [parseColor(value)];
  if (!value.includes('gradient(')) return null;
  const stops = value
    .replace(/var\(--([\w-]+)\)/g, (_, name) => values[theme].get(name) ?? '')
    .match(COLOR);
  return stops?.map(parseColor) ?? null;
}

// The tokens of each theme by name, to resolve references.
export const themeValues = (tokens) => Object.fromEntries(tokens.themes.map(({ id }) => [id, new Map([
  ...tokens.colors.map((token) => [token.name, token.value[id]]),
  ...tokens.others.flatMap((family) => family.tokens.map((token) => [token.name, String(token.value)])),
])]));
