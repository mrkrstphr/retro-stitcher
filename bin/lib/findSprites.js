const HEX = /^#?([0-9a-f]{6})$/i;

/** Colors treated as empty space, as opaque RGBA integers. Transparent pixels are always empty. */
function parseBackground(image, background) {
  const colors = new Set();
  for (const value of String(background)
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)) {
    if (value === 'transparent') continue;
    if (value === 'auto') {
      const corner = image.bitmap.data.readUInt32BE(0) >>> 0;
      if ((corner & 0xff) !== 0) colors.add(corner);
      continue;
    }
    const match = HEX.exec(value);
    if (!match) {
      throw new Error(
        'Background must be "auto", "transparent", or hex colors like #00ff00 (comma-separated)',
      );
    }
    colors.add(((parseInt(match[1], 16) << 8) | 0xff) >>> 0);
  }
  return colors;
}

const box = (sprite) => ({
  x0: sprite.x,
  y0: sprite.y,
  x1: sprite.x + sprite.width - 1,
  y1: sprite.y + sprite.height - 1,
});

// Empty pixels between two boxes on each axis; negative when the boxes overlap on that axis.
function boxGap(a, b) {
  const gapX = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1) - 1;
  const gapY = Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1) - 1;
  return Math.max(gapX, gapY);
}

/** Empty pixels between two sprites' bounding boxes (negative when they overlap). */
export const spriteGap = (a, b) => boxGap(box(a), box(b));

/**
 * Orders boxes like reading text. A box joins a row when at least half its height
 * overlaps the row's first (topmost) box. Rows never grow, so a tall sprite that
 * reaches into the next row cannot pull the two rows together.
 */
function readingOrder(boxes) {
  const rows = [];
  for (const item of [...boxes].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)) {
    const row = rows.find(
      ({ y0, y1 }) =>
        (Math.min(y1, item.y1) - Math.max(y0, item.y0) + 1) * 2 >= item.y1 - item.y0 + 1,
    );
    if (row) row.items.push(item);
    else rows.push({ y0: item.y0, y1: item.y1, items: [item] });
  }
  return rows.flatMap((row) => row.items.sort((a, b) => a.x0 - b.x0));
}

/**
 * Finds the sprites on a sheet. Pixels that touch (including diagonally) form a
 * piece; pieces whose bounding boxes overlap, or sit within `gap` empty pixels of
 * each other, form one sprite. Sprites are returned in reading order.
 */
export function findSprites(image, { gap = -1, background = 'auto' } = {}) {
  const { width: W, height: H, data } = image.bitmap;
  const empty = parseBackground(image, background);
  const isEmpty = (i) => data[i * 4 + 3] === 0 || empty.has(data.readUInt32BE(i * 4) >>> 0);
  const labels = new Int32Array(W * H).fill(-1);
  const pieces = [];
  for (let start = 0; start < W * H; start++) {
    if (labels[start] !== -1 || isEmpty(start)) continue;
    const id = pieces.length;
    const piece = { x0: W, y0: H, x1: -1, y1: -1 };
    const stack = [start];
    labels[start] = id;
    while (stack.length) {
      const i = stack.pop();
      const x = i % W;
      const y = (i - x) / W;
      piece.x0 = Math.min(piece.x0, x);
      piece.x1 = Math.max(piece.x1, x);
      piece.y0 = Math.min(piece.y0, y);
      piece.y1 = Math.max(piece.y1, y);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const n = ny * W + nx;
          if (labels[n] !== -1 || isEmpty(n)) continue;
          labels[n] = id;
          stack.push(n);
        }
    }
    pieces.push(piece);
  }

  const groups = pieces.map((piece, id) => ({ ...piece, ids: [id] }));
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < groups.length && !merged; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const a = groups[i];
        const b = groups[j];
        if (boxGap(a, b) > gap) continue;
        groups[i] = {
          x0: Math.min(a.x0, b.x0),
          y0: Math.min(a.y0, b.y0),
          x1: Math.max(a.x1, b.x1),
          y1: Math.max(a.y1, b.y1),
          ids: [...a.ids, ...b.ids],
        };
        groups.splice(j, 1);
        merged = true;
        break;
      }
    }
  }

  return readingOrder(groups).map((group) => {
    const width = group.x1 - group.x0 + 1;
    const height = group.y1 - group.y0 + 1;
    const owned = new Set(group.ids);
    const mask = new Uint8Array(width * height);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        if (owned.has(labels[(group.y0 + y) * W + group.x0 + x])) mask[y * width + x] = 1;
      }
    return { x: group.x0, y: group.y0, width, height, mask };
  });
}

/** Trims a standalone image to all foreground pixels, keeping disconnected parts together. */
export function trimSprite(image, { background = 'transparent' } = {}) {
  const [sprite] = findSprites(image, { gap: Infinity, background });
  return sprite && cropSprite(image, sprite);
}

/** Combines two sprites into one covering both bounding boxes. */
export function mergeSprites(a, b) {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const width = Math.max(a.x + a.width, b.x + b.width) - x;
  const height = Math.max(a.y + a.height, b.y + b.height) - y;
  const mask = new Uint8Array(width * height);
  for (const s of [a, b]) {
    for (let sy = 0; sy < s.height; sy++)
      for (let sx = 0; sx < s.width; sx++) {
        if (s.mask[sy * s.width + sx]) mask[(s.y - y + sy) * width + s.x - x + sx] = 1;
      }
  }
  return { x, y, width, height, mask };
}

/** Copies a sprite's own pixels to a new transparent image of its bounding box. */
export function cropSprite(image, sprite) {
  const out = new image.constructor({ width: sprite.width, height: sprite.height, color: 0 });
  for (let y = 0; y < sprite.height; y++)
    for (let x = 0; x < sprite.width; x++) {
      if (!sprite.mask[y * sprite.width + x]) continue;
      out.setPixelColor(image.getPixelColor(sprite.x + x, sprite.y + y), x, y);
    }
  return out;
}
