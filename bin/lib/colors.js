import fs from 'fs';
import path from 'path';

export function hexToRgb(hex) {
  var shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
  hex = hex.replace(shorthandRegex, function (m, r, g, b) {
    return r + r + g + g + b + b;
  });

  var result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
      }
    : null;
}

export function rgbToHex(r, g, b) {
  var hex = ((r << 16) | (g << 8) | b).toString(16);
  return hex.padStart(6, '0');
}

// Matches scoring above this CIEDE2000 distance are reported as weak.
export const WEAK_MATCH_DELTA_E = 8;
// Source colors closer than this are treated as the same color (roughly one
// just-noticeable difference), so they may share a thread.
export const SAME_COLOR_DELTA_E = 2.3;

const dmcCache = new Map();

export function loadDmc(file = './public/dmc.json') {
  const key = path.resolve(file);
  if (!dmcCache.has(key)) {
    const colors = Object.values(JSON.parse(fs.readFileSync(key, 'utf8')));
    dmcCache.set(
      key,
      colors.map((color) => ({ color, lab: hexToLab(color.hex) })),
    );
  }
  return dmcCache.get(key);
}

function srgbToLinear(channel) {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

// sRGB (D65) to CIE L*a*b*
export function hexToLab(hex) {
  const { r, g, b } = hexToRgb(hex);
  const [lr, lg, lb] = [r, g, b].map(srgbToLinear);
  const x = (lr * 0.4124564 + lg * 0.3575761 + lb * 0.1804375) / 0.95047;
  const y = lr * 0.2126729 + lg * 0.7151522 + lb * 0.072175;
  const z = (lr * 0.0193339 + lg * 0.119192 + lb * 0.9503041) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const [fx, fy, fz] = [x, y, z].map(f);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

// CIEDE2000 color difference (Sharma, Wu & Dalal 2005)
export function deltaE2000([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cbar7 = ((C1 + C2) / 2) ** 7;
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + 25 ** 7)));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const hue = (b, a) => (b === 0 && a === 0 ? 0 : (Math.atan2(b, a) / rad + 360) % 360);
  const h1p = hue(b1, a1p);
  const h2p = hue(b2, a2p);
  const chromaZero = C1p * C2p === 0;

  let dhp = chromaZero ? 0 : h2p - h1p;
  if (dhp > 180) dhp -= 360;
  else if (dhp < -180) dhp += 360;
  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * rad) / 2);

  const Lbarp = (L1 + L2) / 2;
  const Cbarp = (C1p + C2p) / 2;
  let hbarp = h1p + h2p;
  if (!chromaZero) {
    if (Math.abs(h1p - h2p) > 180) hbarp += hbarp < 360 ? 360 : -360;
    hbarp /= 2;
  }
  const T =
    1 -
    0.17 * Math.cos((hbarp - 30) * rad) +
    0.24 * Math.cos(2 * hbarp * rad) +
    0.32 * Math.cos((3 * hbarp + 6) * rad) -
    0.2 * Math.cos((4 * hbarp - 63) * rad);
  const SL = 1 + (0.015 * (Lbarp - 50) ** 2) / Math.sqrt(20 + (Lbarp - 50) ** 2);
  const SC = 1 + 0.045 * Cbarp;
  const SH = 1 + 0.015 * Cbarp * T;
  const Cbarp7 = Cbarp ** 7;
  const RT =
    -2 *
    Math.sqrt(Cbarp7 / (Cbarp7 + 25 ** 7)) *
    Math.sin(60 * Math.exp(-(((hbarp - 275) / 25) ** 2)) * rad);
  const l = dLp / SL;
  const c = dCp / SC;
  const h = dHp / SH;
  return Math.sqrt(l * l + c * c + h * h + RT * c * h);
}

export function colorDistance(hexA, hexB) {
  return deltaE2000(hexToLab(hexA), hexToLab(hexB));
}

// All DMC threads ordered from closest to farthest by CIEDE2000.
export function rankDmc(colorHex, dmc = loadDmc()) {
  const lab = hexToLab(colorHex);
  return dmc
    .map(({ color, lab: threadLab }) => ({ color, deltaE: deltaE2000(lab, threadLab) }))
    .sort((a, b) => a.deltaE - b.deltaE);
}

export function nearestColor(colorHex) {
  return rankDmc(colorHex)[0]?.color;
}

export function normalizeHex(hex) {
  const cleaned = String(hex).replace(/^#/, '').toLowerCase();
  return /^[0-9a-f]{6}$/.test(cleaned) ? cleaned : null;
}

// Reads `{ "00f800": "704" }`, a map of source colors to DMC IDs.
export function readOverrides(file, dmc = loadDmc()) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`Overrides must be an object of hex colors to DMC IDs: ${file}`);
  }
  const byId = new Map(dmc.map(({ color }) => [color.id, color]));
  const overrides = {};
  for (const [key, id] of Object.entries(raw)) {
    const hex = normalizeHex(key);
    if (!hex) throw new Error(`Invalid override color "${key}" in ${file}`);
    if (!byId.has(String(id)))
      throw new Error(`Unknown DMC color "${id}" for override ${key} in ${file}`);
    overrides[hex] = byId.get(String(id));
  }
  return overrides;
}

/**
 * Picks threads for a set of new source colors as a group, so distinct source
 * colors never share a thread. `taken` lists source colors that already have
 * threads; `overrides` maps hex to a DMC color object and always wins.
 * Colors whose fallback costs the most choose first.
 */
export function assignThreads(hexes, { taken = [], overrides = {}, dmc = loadDmc() } = {}) {
  const used = taken.map(({ hex, id }) => ({ id, lab: hexToLab(hex) }));
  const assignments = new Map();
  const pending = [];
  for (const hex of hexes) {
    const override = overrides[hex];
    if (override) {
      assignments.set(hex, { color: override, override: true });
      used.push({ id: override.id, lab: hexToLab(hex) });
    } else {
      pending.push({ hex, lab: hexToLab(hex), ranked: rankDmc(hex, dmc) });
    }
  }
  const available = (item, id) =>
    !used.some((u) => u.id === id && deltaE2000(u.lab, item.lab) > SAME_COLOR_DELTA_E);

  while (pending.length) {
    let pick = null;
    for (const [index, item] of pending.entries()) {
      const [first, second] = item.ranked.filter((c) => available(item, c.color.id)).slice(0, 2);
      const choice = first ?? item.ranked[0];
      const regret = (second?.deltaE ?? Infinity) - choice.deltaE;
      if (!pick || regret > pick.regret) pick = { index, item, choice, regret };
    }
    const { index, item, choice } = pick;
    pending.splice(index, 1);
    const nearest = item.ranked[0];
    assignments.set(item.hex, {
      color: choice.color,
      deltaE: choice.deltaE,
      nearest: nearest.color.id === choice.color.id ? undefined : nearest,
    });
    used.push({ id: choice.color.id, lab: item.lab });
  }
  return assignments;
}

export function hexToJimpColor(hex) {
  if (typeof hex === 'number') {
    return (hex << 8) | 0xff;
  }

  if (typeof hex !== 'string') {
    console.warn(`Invalid hex color type: ${typeof hex}`, hex);
    return 0x00000000;
  }

  const cleaned = hex.replace('#', '');
  const r = parseInt(cleaned.substring(0, 2), 16);
  const g = parseInt(cleaned.substring(2, 4), 16);
  const b = parseInt(cleaned.substring(4, 6), 16);

  return ((r << 24) | (g << 16) | (b << 8) | 0xff) >>> 0;
}
