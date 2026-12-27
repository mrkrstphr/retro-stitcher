import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { hideBin } from 'yargs/helpers';
import yargs from 'yargs/yargs';
import { processImage } from './lib/processImage.js';
import { readOverrides } from './lib/colors.js';
import { writeCatalog } from './lib/catalog.js';
import { shouldMinify } from './lib/minifyJson.js';

const argv = yargs(hideBin(process.argv))
  .scriptName('importSprites')
  .usage('$0 <images..> --system <slug> --game <slug> --character <slug>')
  .option('system', { type: 'string', demandOption: true })
  .option('game', { type: 'string', demandOption: true })
  .option('character', { type: 'string', demandOption: true })
  .option('system-title', { type: 'string', describe: 'Display title for a new system' })
  .option('game-title', { type: 'string', describe: 'Display title for a new game' })
  .option('character-title', { type: 'string', describe: 'Display title for a new character' })
  .option('category', { type: 'string', requiresArg: true, describe: 'Set or update the character category in the game index' })
  .option('title', { type: 'string', array: true, describe: 'Pattern title; repeat once per image, in order' })
  .option('colorMap', { type: 'string', describe: 'Shared palette to load and extend' })
  .option('overrides', { type: 'string', requiresArg: true, describe: 'Game-wide DMC overrides (default raw/<system>/<game>/dmc-overrides.json)' })
  .option('dry-run', { type: 'boolean', default: false, describe: 'Validate and list changes without writing' })
  .demandCommand(1)
  .strict()
  .help()
  .parseSync();

const pretty = (value) => `${JSON.stringify(value, null, 2)}\n`;
const displayTitle = (slug) => slug.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function main() {
  const root = process.cwd();
  const publicDir = path.join(root, 'public');
  const dmc = JSON.parse(fs.readFileSync(path.join(publicDir, 'dmc.json'), 'utf8'));
  const ids = ['system', 'game', 'character'].map((key) => {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(argv[key])) {
      throw new Error(`--${key} must be a lowercase, hyphen-separated slug`);
    }
    return argv[key];
  });
  if (argv.title !== undefined && argv.title.length !== argv._.length) {
    throw new Error('--title must be given exactly once per image');
  }
  if (argv.category !== undefined && (typeof argv.category !== 'string' || !argv.category.trim())) {
    throw new Error('--category must be a non-empty label');
  }
  const [system, game, character] = ids;
  const characterDir = path.join(publicDir, 'patterns', ...ids);
  const paletteFile = path.resolve(argv.colorMap ?? path.join('raw', ...ids, 'colormap.json'));
  const overridesFile = path.resolve(argv.overrides ?? path.join('raw', system, game, 'dmc-overrides.json'));
  if (argv.overrides !== undefined && !fs.existsSync(overridesFile)) {
    throw new Error(`Overrides file not found: ${argv.overrides}`);
  }
  const overrides = fs.existsSync(overridesFile) ? readOverrides(overridesFile) : {};
  // Matches the pre-commit hook's output so rewriting an unchanged file leaves it unchanged.
  const json = (file, value) => (shouldMinify(file, root) ? JSON.stringify(value) : pretty(value));
  const pending = new Map();
  const plan = (file, contents) => {
    if (pending.has(file)) throw new Error(`Conflicting output paths: ${file}`);
    pending.set(file, contents);
  };
  const readIndex = (file, title, list) => {
    if (!fs.existsSync(file)) return { title, [list]: [] };
    const index = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(index[list])) throw new Error(`Invalid ${list} in ${file}`);
    return index;
  };
  const indexPaths = [
    path.join(publicDir, 'patterns', 'index.json'),
    path.join(publicDir, 'patterns', system, 'index.json'),
    path.join(publicDir, 'patterns', system, game, 'index.json'),
    path.join(characterDir, 'index.json'),
  ];
  const titles = [
    'Systems',
    argv.systemTitle ?? displayTitle(system),
    argv.gameTitle ?? displayTitle(game),
    argv.characterTitle ?? displayTitle(character),
  ];
  const indexes = indexPaths.map((file, i) => readIndex(file, titles[i], i === 3 ? 'patterns' : 'items'));
  if (indexes[3].patterns.length && !fs.existsSync(paletteFile)) {
    throw new Error('Existing character has no saved palette. Supply --colorMap to preserve its symbols.');
  }
  let palette = fs.existsSync(paletteFile) ? JSON.parse(fs.readFileSync(paletteFile, 'utf8')) : {};
  if (!palette || typeof palette !== 'object' || Array.isArray(palette)) {
    throw new Error('Color map must be an object');
  }
  for (const [hex, entry] of Object.entries(palette)) {
    if (!entry?.color?.id || !Object.hasOwn(dmc, entry.color.id)) {
      throw new Error(`Unknown DMC color in palette entry ${hex}`);
    }
  }
  const variants = argv._.map((input, i) => {
    const file = path.resolve(String(input));
    if (path.extname(file).toLowerCase() !== '.png') throw new Error(`Expected a PNG: ${input}`);
    const name = path.basename(file, path.extname(file));
    const slug = slugify(name);
    if (!slug || slug === 'index') throw new Error(`Invalid sprite filename: ${input}`);
    const output = path.join(characterDir, `${slug}.json`);
    return { file, output, slug, title: argv.title?.[i] ?? displayTitle(name) };
  });
  if (new Set(variants.map((v) => v.output)).size !== variants.length) {
    throw new Error('Sprite filenames resolve to duplicate pattern names');
  }
  if (variants.some((v) => v.file === paletteFile)) throw new Error('Palette path conflicts with an input image');
  for (const variant of variants) {
    const { rawColors, warnings, ...pattern } = await processImage(
      variant.file, palette, variant.title, { overrides },
    );
    palette = rawColors;
    for (const warning of warnings) console.warn(`Warning (${path.basename(variant.file)}): ${warning}`);
    if (!pattern.pattern.some((row) => row.some(Boolean))) {
      throw new Error(`Sprite contains no visible pixels: ${variant.file}`);
    }
    plan(variant.output, json(variant.output, pattern));
    const patternFile = `${variant.slug}.json`;
    if (!indexes[3].patterns.includes(patternFile)) indexes[3].patterns.push(patternFile);
  }
  for (let i = 0; i < 3; i++) {
    const file = `${ids[i]}/index.json`;
    const existing = indexes[i].items.find((item) => item.file === file);
    if (!existing) indexes[i].items.push({ title: indexes[i + 1].title, file });
  }
  const charEntry = indexes[2].items.find((item) => item.file === `${character}/index.json`);
  if (argv.category !== undefined) charEntry.category = argv.category.trim();
  const previewFile = path.join(publicDir, 'previews', `${ids.join('/')}.svg`);
  const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'retro-stitcher-import-'));
  try {
    if (!fs.existsSync(previewFile)) {
      const sample = path.join(staging, 'pattern.json');
      fs.writeFileSync(sample, pending.get(variants[0].output));
      const output = path.join(staging, 'preview.svg');
      const result = spawnSync(process.execPath, [
        path.join(import.meta.dirname, 'patternToPreview.js'), sample, '--output', output,
      ], { cwd: root, encoding: 'utf8' });
      if (result.status !== 0) throw new Error(`Artwork generation failed: ${result.stderr || result.error}`);
      const svg = fs.readFileSync(output, 'utf8')
        .replace(sample, path.relative(root, variants[0].output));
      plan(previewFile, svg);
    }
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
  indexPaths.forEach((file, i) => {
    const contents = json(file, indexes[i]);
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== contents) plan(file, contents);
  });
  plan(paletteFile, json(paletteFile, palette));
  const catalogFile = path.join(publicDir, 'catalog.json');
  if (pending.has(catalogFile)) throw new Error('Palette path conflicts with the catalog');
  for (const file of pending.keys()) {
    console.log(`${fs.existsSync(file) ? 'Update' : 'Create'} ${path.relative(root, file)}`);
  }
  console.log(`${fs.existsSync(catalogFile) ? 'Update' : 'Create'} public/catalog.json`);
  if (argv.dryRun) {
    console.log(`Dry run: ${variants.length} pattern(s) validated; no project files written.`);
    return;
  }
  const originals = new Map();
  try {
    for (const [file, contents] of pending) {
      const original = fs.existsSync(file) ? fs.readFileSync(file) : null;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      if (original !== null) originals.set(file, original);
      fs.writeFileSync(file, contents, { flag: original === null ? 'wx' : 'w' });
      if (original === null) originals.set(file, null);
    }
    originals.set(catalogFile, fs.existsSync(catalogFile) ? fs.readFileSync(catalogFile) : null);
    writeCatalog({ publicDir });
  } catch (error) {
    for (const [file, original] of [...originals].reverse()) {
      if (original === null) fs.rmSync(file, { force: true });
      else fs.writeFileSync(file, original);
    }
    throw error;
  }
  console.log(`Imported ${variants.length} pattern(s). Catalog updated.`);
}

main().catch((error) => {
  console.error(`Import failed: ${error.message}`);
  process.exitCode = 1;
});
