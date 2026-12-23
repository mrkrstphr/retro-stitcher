import fs from 'fs';
import path from 'path';

const PUBLIC_DIR = path.resolve(import.meta.dirname, '..', '..', 'public');
export const CATALOG_FILE = path.join(PUBLIC_DIR, 'catalog.json');

function dirOf(file) {
  return file.substring(0, file.indexOf('/'));
}

function readJson(file, warnings) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch (err) {
    warnings.push(`Skipping ${path.relative(PUBLIC_DIR, file)}: ${err.code || err.message}`);
    return null;
  }
}

function summarizeVariant(file, pattern) {
  const rows = pattern.pattern;
  let stitches = 0;
  const used = new Set();
  for (const row of rows) {
    for (const symbol of row) {
      if (symbol && symbol in pattern.colorMap) {
        stitches++;
        used.add(symbol);
      }
    }
  }
  return {
    file,
    slug: file.replace(/\.json$/, ''),
    title: pattern.title,
    width: rows[0]?.length ?? 0,
    height: rows.length,
    stitches,
    colors: used.size,
    dmc: [...used].map((symbol) => pattern.colorMap[symbol]),
  };
}

/**
 * Walks public/patterns (systems -> games -> characters -> variant files) and builds one
 * flat-enough catalog the site can use for browsing, search, and stats without nested fetches.
 * Entries that point at missing or invalid files are skipped with a warning so work-in-progress
 * folders don't break the build.
 */
export function buildCatalog({ publicDir = PUBLIC_DIR } = {}) {
  const PATTERNS_DIR = path.join(publicDir, 'patterns');
  const warnings = [];
  const root = readJson(path.join(PATTERNS_DIR, 'index.json'), warnings);
  const systems = [];

  for (const systemItem of root?.items ?? []) {
    const systemId = dirOf(systemItem.file);
    const systemIndex = readJson(path.join(PATTERNS_DIR, systemItem.file), warnings);
    if (!systemIndex) continue;

    const games = [];
    for (const gameItem of systemIndex.items) {
      const gameId = dirOf(gameItem.file);
      const gameIndex = readJson(path.join(PATTERNS_DIR, systemId, gameItem.file), warnings);
      if (!gameIndex) continue;

      const characters = [];
      for (const charItem of gameIndex.items) {
        const charId = dirOf(charItem.file);
        const charDir = path.join(PATTERNS_DIR, systemId, gameId, charId);
        const sheet = readJson(path.join(PATTERNS_DIR, systemId, gameId, charItem.file), warnings);
        if (!sheet) continue;

        const variants = [];
        for (const file of sheet.patterns) {
          const pattern = readJson(path.join(charDir, file), warnings);
          if (pattern?.pattern?.length) variants.push(summarizeVariant(file, pattern));
        }
        if (variants.length === 0) continue;

        let render = charItem.render ?? null;
        if (render && !fs.existsSync(path.join(publicDir, render))) {
          warnings.push(`Missing render ${render} for ${systemId}/${gameId}/${charId}`);
          render = null;
        }

        // Gridless previews live at a fixed path per character (see bin/patternToPreview.js).
        const previewPath = `previews/${systemId}/${gameId}/${charId}.svg`;
        const preview = fs.existsSync(path.join(publicDir, previewPath)) ? previewPath : null;

        const dmc = [...new Set(variants.flatMap((v) => v.dmc))];
        characters.push({
          id: charId,
          title: charItem.title,
          ...(typeof charItem.category === 'string' && charItem.category.trim()
            ? { category: charItem.category.trim() }
            : {}),
          render,
          preview,
          width: Math.max(...variants.map((v) => v.width)),
          height: Math.max(...variants.map((v) => v.height)),
          colors: dmc.length,
          dmc,
          variants: variants.map(({ dmc: _dmc, ...v }) => v),
        });
      }

      if (characters.length > 0) games.push({ id: gameId, title: gameIndex.title, characters });
    }

    if (games.length > 0) systems.push({ id: systemId, title: systemIndex.title, games });
  }

  return { catalog: { systems }, warnings };
}

export function writeCatalog({ quiet = false, publicDir = PUBLIC_DIR } = {}) {
  const catalogFile = path.join(publicDir, 'catalog.json');
  const { catalog, warnings } = buildCatalog({ publicDir });
  const json = JSON.stringify(catalog);
  const existing = fs.existsSync(catalogFile) ? fs.readFileSync(catalogFile, 'utf-8') : null;
  if (existing !== json) fs.writeFileSync(catalogFile, json);
  if (!quiet) for (const warning of warnings) console.warn(`[catalog] ${warning}`);
  return catalog;
}
