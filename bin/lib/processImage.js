import { Jimp, intToRGBA } from 'jimp';
import { basename } from 'path';
import { assignThreads, rgbToHex, WEAK_MATCH_DELTA_E } from './colors.js';

function getTitle(filename) {
  return basename(filename).substring(0, basename(filename).lastIndexOf('.'));
}

function makeColorMap(colors) {
  const map = {};

  Object.values(colors).forEach((color) => {
    map[color.symbol] = color.color.id;
  });

  return map;
}

const SYMBOLS = [
  '$',
  '=',
  '★',
  '+',
  '&',
  '#',
  '◉',
  '∅',
  '@',
  '►',
  '◢',
  '▣',
  '◼',
  '☻',
  '♡',
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
];

const describe = (color) => `${color.id}${color.name ? ` ${color.name}` : ''}`;

export async function processImage(file, defaultColors, title, { overrides = {} } = {}) {
  const colors = defaultColors ?? {};
  const chart = [];
  const warnings = [];
  if (typeof colors !== 'object' || Array.isArray(colors)) {
    throw new Error('Color map must be an object keyed by six-digit RGB hex colors');
  }
  const assignments = new Map();
  for (const [hex, entry] of Object.entries(colors)) {
    if (
      !/^[0-9a-f]{6}$/.test(hex) ||
      !entry?.symbol ||
      typeof entry.symbol !== 'string' ||
      typeof entry.color?.id !== 'string'
    ) {
      throw new Error(`Invalid color map entry: ${hex}`);
    }
    if (assignments.has(entry.symbol) && assignments.get(entry.symbol) !== entry.color.id) {
      throw new Error(`Symbol ${entry.symbol} is assigned to multiple DMC colors`);
    }
    assignments.set(entry.symbol, entry.color.id);
  }
  const symbols = SYMBOLS.filter((symbol) => !assignments.has(symbol));

  const image = await Jimp.read(file);
  const pixelHex = (x, y) => {
    const rgba = intToRGBA(image.getPixelColor(x, y));
    return rgba.a === 0 ? null : rgbToHex(rgba.r, rgba.g, rgba.b);
  };

  const seen = new Set();
  image.scan((x, y) => {
    const hex = pixelHex(x, y);
    if (hex) seen.add(hex);
  });
  const newColors = [...seen].filter((hex) => !(hex in colors));
  if (newColors.length > symbols.length) {
    throw new Error(`Symbol limit (${SYMBOLS.length}) exceeded; reduce the sprite palette`);
  }

  for (const hex of seen) {
    const override = overrides[hex];
    if (hex in colors && override && override.id !== colors[hex].color.id) {
      warnings.push(
        `#${hex}: saved palette uses DMC ${colors[hex].color.id}, but overrides say ` +
          `${override.id}. Edit the palette to apply the override.`,
      );
    }
  }

  const taken = Object.entries(colors).map(([hex, entry]) => ({ hex, id: entry.color.id }));
  const matches = assignThreads(newColors, { taken, overrides });
  for (const hex of newColors) {
    const match = matches.get(hex);
    if (!match?.color) throw new Error(`Failed to find a DMC match for: ${hex}`);
    colors[hex] = { color: match.color, symbol: symbols.shift() };
    if (match.override) continue;
    const notes = [];
    if (match.nearest) {
      notes.push(`nearest thread ${match.nearest.color.id} is used by another color`);
    }
    if (match.deltaE > WEAK_MATCH_DELTA_E) notes.push('weak match');
    if (notes.length) {
      warnings.push(
        `#${hex} → DMC ${describe(match.color)} (ΔE ${match.deltaE.toFixed(1)}): ` +
          `${notes.join('; ')}.`,
      );
    }
  }

  // start the pattern with an empty row with an extra column at each end
  chart.push(new Array(image.bitmap.width + 2).fill(''));

  image.scan((x, y) => {
    if (x === 0) chart.push(new Array(image.bitmap.width + 2).fill(''));
    const hex = pixelHex(x, y);
    if (hex) chart[y + 1][x + 1] = colors[hex].symbol;
  });

  // end the pattern with an empty row with an extra column at each end
  chart.push(new Array(image.bitmap.width + 2).fill(''));

  const pattern = {
    title: title ?? getTitle(file),
    colorMap: makeColorMap(colors),
    pattern: chart,
    rawColors: colors,
    warnings,
  };

  return pattern;
}
