const CHECKER = [
  [91, 111, 154],
  [104, 124, 168],
];

/** Picks the largest whole-pixel scale (up to 4) that fits the terminal. */
export function fitScale(width, height, columns = 80, rows = 40) {
  for (let scale = 4; scale > 1; scale--) {
    if (width * scale <= columns && Math.ceil((height * scale) / 2) <= rows) return scale;
  }
  return 1;
}

/**
 * Renders an image as 24-bit ANSI half blocks: each character cell shows two
 * vertically stacked pixels, so `scale` columns by `scale` half-rows draw one
 * square sprite pixel. Transparent pixels show as a checkerboard.
 */
export function renderSprite(image, { scale = 1 } = {}) {
  const { width, height } = image.bitmap;
  const color = (x, y) => {
    const sx = Math.floor(x / scale);
    const sy = Math.floor(y / scale);
    if (sy >= height) return null;
    const value = image.getPixelColor(sx, sy) >>> 0;
    if ((value & 0xff) === 0) return CHECKER[(sx + sy) % 2];
    return [value >>> 24, (value >>> 16) & 0xff, (value >>> 8) & 0xff];
  };
  const lines = [];
  for (let y = 0; y < height * scale; y += 2) {
    let line = '';
    let fg;
    let bg;
    for (let x = 0; x < width * scale; x++) {
      const top = color(x, y).join(';');
      const bottom = color(x, y + 1)?.join(';') ?? null;
      if (top !== fg) line += `\x1b[38;2;${(fg = top)}m`;
      if (bottom !== bg) line += (bg = bottom) === null ? '\x1b[49m' : `\x1b[48;2;${bottom}m`;
      line += '▀';
    }
    lines.push(`${line}\x1b[0m`);
  }
  return lines.join('\n');
}
