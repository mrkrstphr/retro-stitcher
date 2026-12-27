import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Jimp, intToRGBA } from 'jimp';
import { hideBin } from 'yargs/helpers';
import yargs from 'yargs/yargs';
import { assignThreads, readOverrides, rgbToHex } from './lib/colors.js';
import { writeCatalog } from './lib/catalog.js';

const argv = yargs(hideBin(process.argv))
  .scriptName('rematchColors')
  .usage('$0 --system <slug> --game <slug> [--character <slug>..]')
  .option('system', { type: 'string', demandOption: true })
  .option('game', { type: 'string', demandOption: true })
  .option('character', {
    type: 'string',
    array: true,
    describe: 'Limit to these characters (default: all)',
  })
  .option('overrides', {
    type: 'string',
    requiresArg: true,
    describe: 'Game-wide DMC overrides (default raw/<system>/<game>/dmc-overrides.json)',
  })
  .option('dry-run', { type: 'boolean', default: false, describe: 'Show changes without writing' })
  .strict()
  .help()
  .parseSync();

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const subdirs = (dir) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort()
    : [];

// Returns which source colors each symbol stands for, or null when the image
// does not line up with the pattern grid (one blank cell of border).
async function alignImage(file, pattern) {
  const image = await Jimp.read(file);
  const { width, height } = image.bitmap;
  const grid = pattern.pattern;
  if (grid.length !== height + 2 || grid.some((row) => row.length !== width + 2)) return null;
  const symbols = new Map();
  let aligned = true;
  image.scan((x, y) => {
    const rgba = intToRGBA(image.getPixelColor(x, y));
    const symbol = grid[y + 1][x + 1];
    if (rgba.a === 0) {
      if (symbol) aligned = false;
      return;
    }
    if (!symbol) {
      aligned = false;
      return;
    }
    if (!symbols.has(symbol)) symbols.set(symbol, new Set());
    symbols.get(symbol).add(rgbToHex(rgba.r, rgba.g, rgba.b));
  });
  return aligned ? symbols : null;
}

async function main() {
  const root = process.cwd();
  const publicDir = path.join(root, 'public');
  const { system, game } = argv;
  for (const slug of [system, game, ...(argv.character ?? [])]) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error(`Invalid slug: ${slug}`);
  }
  const rawGame = path.join(root, 'raw', system, game);
  const publicGame = path.join(publicDir, 'patterns', system, game);
  const overridesFile = path.resolve(argv.overrides ?? path.join(rawGame, 'dmc-overrides.json'));
  if (argv.overrides !== undefined && !fs.existsSync(overridesFile)) {
    throw new Error(`Overrides file not found: ${argv.overrides}`);
  }
  const overrides = fs.existsSync(overridesFile) ? readOverrides(overridesFile) : {};

  // Patterns can be imported with another character's palette, so every
  // palette in the game is re-matched and available for lookups.
  const palettes = new Map();
  for (const name of subdirs(rawGame)) {
    const file = path.join(rawGame, name, 'colormap.json');
    if (!fs.existsSync(file)) continue;
    const palette = read(file);
    const before = Object.fromEntries(Object.entries(palette).map(([hex, e]) => [hex, e.color.id]));
    const matches = assignThreads(Object.keys(palette), { overrides });
    for (const [hex, entry] of Object.entries(palette)) entry.color = matches.get(hex).color;
    palettes.set(name, { file, palette, before });
  }
  if (!palettes.size) throw new Error(`No palettes found under ${path.relative(root, rawGame)}`);
  const sourceImages = (slug) =>
    subdirs(rawGame)
      .map((name) => path.join(rawGame, name, `${slug}.png`))
      .filter((file) => fs.existsSync(file));

  const characters =
    argv.character ?? [...new Set([...palettes.keys(), ...subdirs(publicGame)])].sort();
  const pending = new Map();
  let skipped = 0;
  const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'retro-stitcher-rematch-'));
  try {
    for (const character of characters) {
      const changes = [];
      const own = palettes.get(character);
      if (own) {
        for (const [hex, entry] of Object.entries(own.palette)) {
          if (own.before[hex] !== entry.color.id)
            changes.push(`#${hex} ${own.before[hex]} → ${entry.color.id}`);
        }
        pending.set(own.file, json(own.palette));
      }

      const characterDir = path.join(publicGame, character);
      const indexFile = path.join(characterDir, 'index.json');
      const patternFiles = fs.existsSync(indexFile) ? read(indexFile).patterns : [];
      for (const name of patternFiles) {
        const file = path.join(characterDir, name);
        const rel = path.relative(root, file);
        const pattern = read(file);
        let found = null;
        for (const image of sourceImages(path.basename(name, '.json'))) {
          const symbols = await alignImage(image, pattern);
          if (!symbols) continue;
          const candidates = [own, ...palettes.values()].filter(Boolean);
          const source = candidates.find(({ palette }) =>
            [...symbols].every(([symbol, hexes]) =>
              [...hexes].every((hex) => palette[hex]?.symbol === symbol),
            ),
          );
          if (source) {
            found = { image, symbols, source };
            break;
          }
        }
        if (!found) {
          console.warn(
            `Warning: ${rel} has no source PNG in raw/ that lines up with a saved palette; skipped`,
          );
          skipped++;
          continue;
        }
        const { palette } = found.source;
        const bySymbol = new Map(
          Object.values(palette).map((entry) => [entry.symbol, entry.color.id]),
        );
        for (const [symbol, id] of Object.entries(pattern.colorMap)) {
          const next = bySymbol.get(symbol);
          if (next === undefined) continue;
          if (next !== id) {
            changes.push(`${name}: ${symbol} ${id} → ${next}`);
            pattern.colorMap[symbol] = next;
          }
        }
        pending.set(file, json(pattern));
      }

      const previewFile = path.join(publicDir, 'previews', system, game, `${character}.svg`);
      if (fs.existsSync(previewFile)) {
        const source = /Generated by bin\/patternToPreview\.js from (\S+)( \(flipped\))?/.exec(
          fs.readFileSync(previewFile, 'utf8'),
        );
        const sourceFile = source && path.resolve(root, source[1]);
        if (!sourceFile || !pending.has(sourceFile)) {
          console.warn(
            `Warning: the pattern behind ${path.relative(root, previewFile)} was not updated; preview left as is`,
          );
        } else {
          const sample = path.join(staging, `${character}.json`);
          const output = path.join(staging, `${character}.svg`);
          fs.writeFileSync(sample, pending.get(sourceFile));
          const result = spawnSync(
            process.execPath,
            [
              path.join(import.meta.dirname, 'patternToPreview.js'),
              sample,
              '--output',
              output,
              ...(source[2] ? ['--flip'] : []),
            ],
            { cwd: root, encoding: 'utf8' },
          );
          if (result.status !== 0)
            throw new Error(`Preview generation failed: ${result.stderr || result.error}`);
          pending.set(previewFile, fs.readFileSync(output, 'utf8').replace(sample, source[1]));
        }
      }
      console.log(`${character}:${changes.length ? '' : ' no thread changes'}`);
      changes.forEach((change) => console.log(`  ${change}`));
    }
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }

  const changed = [...pending].filter(
    ([file, contents]) => fs.readFileSync(file, 'utf8') !== contents,
  );
  changed.forEach(([file]) => console.log(`Update ${path.relative(root, file)}`));
  if (argv.dryRun) {
    console.log(
      `Dry run: ${changed.length} file(s) would change, ${skipped} pattern(s) skipped; nothing written.`,
    );
    return;
  }
  const originals = new Map();
  try {
    for (const [file, contents] of changed) {
      originals.set(file, fs.readFileSync(file));
      fs.writeFileSync(file, contents);
    }
    const catalogFile = path.join(publicDir, 'catalog.json');
    if (fs.existsSync(catalogFile)) originals.set(catalogFile, fs.readFileSync(catalogFile));
    writeCatalog({ publicDir });
  } catch (error) {
    for (const [file, original] of originals) fs.writeFileSync(file, original);
    throw error;
  }
  console.log(`Updated ${changed.length} file(s), skipped ${skipped} pattern(s). Catalog rebuilt.`);
}

main().catch((error) => {
  console.error(`Rematch failed: ${error.message}`);
  process.exitCode = 1;
});
