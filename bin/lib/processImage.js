import { Jimp, intToRGBA } from 'jimp';
import { basename } from 'path';
import { nearestColor, rgbToHex } from './colors.js';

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
  '$', '=', '★', '+', '&', '#', '◉', '∅', '@', '►', '◢', '▣', '◼', '☻', '♡',
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
];

export async function processImage(file, defaultColors, title) {
  const colors = defaultColors ?? {};
  const chart = [];
  if (typeof colors !== 'object' || Array.isArray(colors)) {
    throw new Error('Color map must be an object keyed by six-digit RGB hex colors');
  }
  const assignments = new Map();
  for (const [hex, entry] of Object.entries(colors)) {
    if (!/^[0-9a-f]{6}$/.test(hex) || !entry?.symbol ||
        typeof entry.symbol !== 'string' || typeof entry.color?.id !== 'string') {
      throw new Error(`Invalid color map entry: ${hex}`);
    }
    if (assignments.has(entry.symbol) && assignments.get(entry.symbol) !== entry.color.id) {
      throw new Error(`Symbol ${entry.symbol} is assigned to multiple DMC colors`);
    }
    assignments.set(entry.symbol, entry.color.id);
  }
  const symbols = SYMBOLS.filter((symbol) => !assignments.has(symbol));

  const image = await Jimp.read(file);

  // start the pattern with an empty row with an extra column at each end
  chart.push(new Array(image.bitmap.width + 2).fill(''));

  image.scan((x, y) => {
    if (x === 0) chart.push(new Array(image.bitmap.width + 2).fill(''));

    const pixelColor = image.getPixelColor(x, y);

    const rgba = intToRGBA(pixelColor);
    if (rgba.a === 0) return;
    const colorAsHex = rgbToHex(rgba.r, rgba.g, rgba.b);
    if (!(colorAsHex in colors)) {
      if (symbols.length === 0) {
        throw new Error(`Symbol limit (${SYMBOLS.length}) exceeded; reduce the sprite palette`);
      }
      const dmcColor = nearestColor(colorAsHex);

      if (!dmcColor) {
        throw new Error(`Failed to find a DMC match for: ${colorAsHex}`);
      }

      colors[colorAsHex] = { color: dmcColor, symbol: symbols.splice(0, 1)[0] };
    }

    chart[y + 1][x + 1] = colors[colorAsHex].symbol;
  });

  // end the pattern with an empty row with an extra column at each end
  chart.push(new Array(image.bitmap.width + 2).fill(''));

  const pattern = {
    title: title ?? getTitle(file),
    colorMap: makeColorMap(colors),
    pattern: chart,
    rawColors: colors,
  };

  return pattern;
}
