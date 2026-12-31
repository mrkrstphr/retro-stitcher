import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { onTestFinished, test } from 'vitest';
import { Jimp } from 'jimp';
import { processImage } from './lib/processImage.js';
import { deltaE2000 } from './lib/colors.js';

const repo = path.resolve(import.meta.dirname, '..');
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value));
const args = ['--system', 'test-system', '--game', 'test-game'];

// Answers the prompts for each image (character, frame name, [replace,] title, category), then confirms.
const answer = (...frames) => [
  ...frames.flatMap(({ character = '', name = '', replace, title = '', category = '' } = {}) => [
    character,
    name,
    ...(replace ? ['y'] : []),
    title,
    category,
  ]),
  '',
];
const first = { character: 'Pixel Guy' };

async function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'retro-import-test-'));
  onTestFinished(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'public'));
  fs.copyFileSync(path.join(repo, 'public/dmc.json'), path.join(root, 'public/dmc.json'));
  const image = new Jimp({ width: 3, height: 1, color: 0 });
  image.setPixelColor(0xcf0053ff, 0, 0);
  image.setPixelColor(0x12345600, 1, 0);
  image.setPixelColor(0xffcbd7ff, 2, 0);
  const png = path.join(root, 'Run 01.png');
  await image.write(png);
  const run = (script, options, answers = []) =>
    spawnSync(process.execPath, [path.join(repo, 'bin', script), ...options], {
      cwd: root,
      encoding: 'utf8',
      timeout: 15000,
      input: answers.map((a) => `${a}\n`).join(''),
    });
  const character = path.join(root, 'public/patterns/test-system/test-game/pixel-guy');
  const palette = path.join(root, 'raw/test-system/test-game/pixel-guy/colormap.json');
  return {
    root,
    png,
    character,
    palette,
    run,
    import: (extra = [], answers = answer(first)) =>
      run('importSprites.js', [png, ...args, ...extra], answers),
  };
}

function snapshot(root) {
  const files = {};
  function visit(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(file);
      else files[path.relative(root, file)] = fs.readFileSync(file).toString('base64');
    }
  }
  visit(root);
  return files;
}

test('imports through the CLI with correct stitches, indexes, artwork, and catalog', async () => {
  const f = await fixture();
  const result = f.import(['--game-title', 'Test Game'], answer({ ...first, title: 'Running' }));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Image 1 of 1.*Run 01\.png, 3×1 px/);
  assert.match(result.stdout, /38;2;207;0;83m/, 'shows a terminal preview');
  assert.match(result.stdout, /Frame name.*\[run-01\]/);
  assert.match(result.stdout, /Title.*\[Run 01\]/);
  assert.match(result.stdout, /Pixel Guy \(new\) — no category: run-01 \(Running\)/);
  const pattern = read(path.join(f.character, 'run-01.json'));
  assert.deepEqual(pattern, {
    title: 'Running',
    colorMap: { $: '150', '=': '151' },
    pattern: [
      ['', '', '', '', ''],
      ['', '$', '', '=', ''],
      ['', '', '', '', ''],
    ],
  });
  assert.deepEqual(read(path.join(f.character, 'index.json')).patterns, ['run-01.json']);
  const catalog = read(path.join(f.root, 'public/catalog.json'));
  const game = catalog.systems[0].games[0];
  assert.equal(game.title, 'Test Game');
  const character = game.characters[0];
  assert.equal(Object.hasOwn(character, 'category'), false);
  assert.equal(
    Object.hasOwn(read(path.join(f.character, '../index.json')).items[0], 'category'),
    false,
  );
  assert.deepEqual(character.variants[0], {
    file: 'run-01.json',
    slug: 'run-01',
    title: 'Running',
    width: 5,
    height: 3,
    stitches: 2,
    colors: 2,
  });
  assert.equal(character.preview, 'previews/test-system/test-game/pixel-guy.svg');
  const preview = fs.readFileSync(path.join(f.root, 'public', character.preview), 'utf8');
  assert.match(preview, /fill="#cf0053"/);
  assert.match(preview, /public\/patterns\/test-system\/test-game\/pixel-guy\/run-01.json/);
  assert.equal(Object.hasOwn(character, 'render'), false);
  assert.ok(!fs.existsSync(path.join(f.root, 'public/renders')));
  assert.deepEqual(Object.keys(read(f.palette)).sort(), ['cf0053', 'ffcbd7']);
});

test('trims transparent padding and keeps disconnected parts in one frame', async () => {
  const f = await fixture();
  const image = new Jimp({ width: 7, height: 6, color: 0 });
  image.setPixelColor(0xcf0053ff, 2, 1);
  image.setPixelColor(0xffcbd7ff, 4, 3);
  await image.write(f.png);
  const result = f.import();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Run 01\.png, 3×3 px/);
  assert.deepEqual(read(path.join(f.character, 'run-01.json')).pattern, [
    ['', '', '', '', ''],
    ['', '$', '', '', ''],
    ['', '', '', '', ''],
    ['', '', '', '=', ''],
    ['', '', '', '', ''],
  ]);
  const original = await Jimp.read(f.png);
  assert.deepEqual([original.bitmap.width, original.bitmap.height], [7, 6]);
});

test('--background auto removes a solid background like the sheet slicer', async () => {
  const f = await fixture();
  const image = new Jimp({ width: 6, height: 5, color: 0x00ff00ff });
  image.setPixelColor(0xcf0053ff, 2, 1);
  image.setPixelColor(0xffcbd7ff, 3, 3);
  await image.write(f.png);
  const result = f.import(['--background', 'auto']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Run 01\.png, 2×3 px/);
  assert.deepEqual(read(path.join(f.character, 'run-01.json')).pattern, [
    ['', '', '', ''],
    ['', '$', '', ''],
    ['', '', '', ''],
    ['', '', '=', ''],
    ['', '', '', ''],
  ]);
  assert.deepEqual(Object.keys(read(f.palette)).sort(), ['cf0053', 'ffcbd7']);
});

test('imports a GIF with transparency like a PNG', async () => {
  const f = await fixture();
  const gif = path.join(f.root, 'Run 01.gif');
  // The fixture sprite as raw bytes: Jimp's GIF encoder quantizes, which shifts the colors.
  fs.writeFileSync(
    gif,
    Buffer.from('R0lGODlhAwABAIEAAAAAAM8AU//L1xI0ViH5BAEAAAAALAAAAAADAAEAAAICDFQAOw==', 'base64'),
  );
  const result = f.run('importSprites.js', [gif, ...args], answer(first));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Run 01\.gif, 3×1 px/);
  assert.deepEqual(read(path.join(f.character, 'run-01.json')).pattern, [
    ['', '', '', '', ''],
    ['', '$', '', '=', ''],
    ['', '', '', '', ''],
  ]);
  assert.deepEqual(Object.keys(read(f.palette)).sort(), ['cf0053', 'ffcbd7']);
});

test('dry run validates actual images and leaves project files untouched', async () => {
  const f = await fixture();
  const before = snapshot(f.root);
  const result = f.import(['--dry-run'], answer({ ...first, category: 'Hero' }));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /no project files written/);
  assert.deepEqual(snapshot(f.root), before);
});

test('category answer assigns a trimmed game-specific label in the index and catalog', async () => {
  const f = await fixture();
  const result = f.import([], answer({ ...first, category: ' World Map & Land ' }));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(read(path.join(f.character, '../index.json')).items[0].category, 'World Map & Land');
  assert.equal(
    read(path.join(f.root, 'public/catalog.json')).systems[0].games[0].characters[0].category,
    'World Map & Land',
  );
});

test('category answer updates an existing character during batch imports but not dry runs', async () => {
  const f = await fixture();
  assert.equal(f.import([], answer({ ...first, category: 'Hero' })).status, 0);
  const images = ['Jump.png', 'Celebrate.png'].map((name) => {
    const file = path.join(f.root, name);
    fs.copyFileSync(f.png, file);
    return file;
  });
  const options = [...images, ...args];
  const answers = answer({ ...first, category: 'Misc' }, {});
  const before = snapshot(f.root);
  let result = f.run('importSprites.js', [...options, '--dry-run'], answers);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Category.*\[Hero\]/);
  assert.match(result.stdout, /Category.*\[Misc\]/);
  assert.deepEqual(snapshot(f.root), before);
  result = f.run('importSprites.js', options, answers);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(read(path.join(f.character, '../index.json')).items[0].category, 'Misc');
  const character = read(path.join(f.root, 'public/catalog.json')).systems[0].games[0]
    .characters[0];
  assert.equal(character.category, 'Misc');
  assert.equal(character.variants.length, 3);
});

test('blank category answers leave new characters unassigned and keep existing categories', async () => {
  const f = await fixture();
  const gameIndex = path.join(f.character, '../index.json');
  let result = f.import([], answer({ ...first, category: '   ' }));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(Object.hasOwn(read(gameIndex).items[0], 'category'), false);
  assert.equal(
    f.import([], answer({ ...first, name: 'run-01', replace: true, category: 'Hero' })).status,
    0,
  );
  result = f.import([], answer({ ...first, name: 'run-01', replace: true }));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Category.*\[Hero\]/);
  assert.equal(read(gameIndex).items[0].category, 'Hero');
});

test('batch and later imports reuse symbols and preserve existing artwork and metadata', async () => {
  const f = await fixture();
  const second = path.join(f.root, 'Jump.png');
  const image = new Jimp({ width: 1, height: 1, color: 0xffcbd7ff });
  await image.write(second);
  let result = f.run('importSprites.js', [f.png, second, ...args], answer(first, {}));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(read(path.join(f.character, 'jump.json')).pattern[1][1], '=');
  const gameIndex = path.join(f.character, '../index.json');
  const index = read(gameIndex);
  index.notes = 'Keep this metadata';
  index.items[0].category = 'Hero';
  write(gameIndex, index);
  const preview = path.join(f.root, 'public/previews/test-system/test-game/pixel-guy.svg');
  const originalPreview = fs.readFileSync(preview, 'utf8');
  const third = path.join(f.root, 'Celebrate.png');
  image.setPixelColor(0x000000ff, 0, 0);
  await image.write(third);
  result = f.run('importSprites.js', [third, ...args], answer(first));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(read(path.join(f.character, 'celebrate.json')).pattern[1][1], '★');
  assert.deepEqual(read(path.join(f.character, 'index.json')).patterns, [
    'run-01.json',
    'jump.json',
    'celebrate.json',
  ]);
  assert.equal(read(gameIndex).notes, 'Keep this metadata');
  assert.equal(read(gameIndex).items[0].category, 'Hero');
  assert.equal(
    read(path.join(f.root, 'public/catalog.json')).systems[0].games[0].characters[0].category,
    'Hero',
  );
  assert.equal(fs.readFileSync(preview, 'utf8'), originalPreview);
});

test('re-imports replace patterns without duplicating the index entry or losing metadata', async () => {
  const f = await fixture();
  assert.equal(f.import().status, 0);
  const gameIndex = path.join(f.character, '../index.json');
  const characterIndex = path.join(f.character, 'index.json');
  const game = read(gameIndex);
  game.notes = 'Keep this game metadata';
  game.items[0].category = 'Hero';
  write(gameIndex, game);
  const character = read(characterIndex);
  character.notes = 'Keep this character metadata';
  write(characterIndex, character);

  const preview = path.join(f.root, 'public/previews/test-system/test-game/pixel-guy.svg');
  const originalPreview = fs.readFileSync(preview, 'utf8');
  await new Jimp({ width: 1, height: 1, color: 0x000000ff }).write(f.png);
  const result = f.import(
    [],
    answer({ ...first, name: 'run-01', replace: true, title: 'Updated Run' }),
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Pixel Guy already has run-01\. Replace it\?/);

  const pattern = read(path.join(f.character, 'run-01.json'));
  assert.equal(pattern.title, 'Updated Run');
  assert.deepEqual(pattern.pattern, [
    ['', '', ''],
    ['', '★', ''],
    ['', '', ''],
  ]);
  assert.deepEqual(read(characterIndex).patterns, ['run-01.json']);
  assert.equal(read(characterIndex).notes, 'Keep this character metadata');
  assert.equal(read(gameIndex).notes, 'Keep this game metadata');
  assert.equal(read(gameIndex).items[0].category, 'Hero');
  assert.equal(
    read(path.join(f.root, 'public/catalog.json')).systems[0].games[0].characters[0].variants[0]
      .title,
    'Updated Run',
  );
  assert.equal(fs.readFileSync(preview, 'utf8'), originalPreview);
});

test('custom palettes retain chosen symbols and DMC assignments', async () => {
  const f = await fixture();
  const palette = path.join(f.root, 'colors.json');
  write(palette, { cf0053: { color: { id: '310' }, symbol: '@' } });
  const result = f.import(['--colorMap', palette]);
  assert.equal(result.status, 0, result.stderr);
  const pattern = read(path.join(f.character, 'run-01.json'));
  assert.equal(pattern.pattern[1][1], '@');
  assert.equal(pattern.colorMap['@'], '310');
  assert.ok(read(palette).ffcbd7);
  assert.ok(!fs.existsSync(f.palette));
});

test('palette generation and legacy conversion emit parseable JSON', async () => {
  const f = await fixture();
  const generated = f.run('generateColorMap.js', [f.png]);
  assert.equal(generated.status, 0, generated.stderr);
  const palette = path.join(f.root, 'colors.json');
  fs.writeFileSync(palette, generated.stdout);
  assert.equal(Object.keys(read(palette)).length, 2);
  for (const flag of ['--colorMap', '--symbolMap']) {
    const converted = f.run('convertImageToCrossStitch.js', [f.png, flag, palette]);
    assert.equal(converted.status, 0, converted.stderr);
    assert.equal(JSON.parse(converted.stdout).pattern[1][1], '$');
  }
});

test('symbol allocation resets between calls and invisible RGB does not use a symbol', async () => {
  const f = await fixture();
  const first = await processImage(f.png);
  const second = await processImage(f.png);
  assert.deepEqual(second, first);
  assert.equal(Object.keys(first.rawColors).length, 2);
});

test('conversion errors, empty sprites, and symbol exhaustion never leave output behind', async () => {
  const f = await fixture();
  const bad = path.join(f.root, 'broken.png');
  fs.writeFileSync(bad, 'not a png');
  const blank = path.join(f.root, 'blank.png');
  await new Jimp({ width: 1, height: 1, color: 0 }).write(blank);
  const many = path.join(f.root, 'many.png');
  const image = new Jimp({ width: 78, height: 1, color: 0 });
  for (let x = 0; x < 78; x++) image.setPixelColor((x << 24) | 0xff, x, 0);
  await image.write(many);
  for (const [file, message] of [
    [bad, /Import failed/],
    [blank, /no visible pixels/],
    [many, /Symbol limit/],
  ]) {
    const before = snapshot(f.root);
    const result = f.run('importSprites.js', [f.png, file, ...args], answer(first, {}));
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, message);
    assert.deepEqual(snapshot(f.root), before);
  }
});

test('the original 15 symbols retain their allocation order', async () => {
  const f = await fixture();
  const image = new Jimp({ width: 15, height: 1, color: 0 });
  for (let x = 0; x < 15; x++) image.setPixelColor((x << 24) | 0xff, x, 0);
  await image.write(f.png);
  const result = f.import();
  assert.equal(result.status, 0, result.stderr);
  const pattern = read(path.join(f.character, 'run-01.json'));
  assert.equal(Object.keys(pattern.colorMap).length, 15);
  assert.equal(pattern.pattern.flat().filter(Boolean).length, 15);
  assert.deepEqual(pattern.pattern[1].slice(1, -1), [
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
  ]);
  assert.ok(pattern.pattern.flat().every((symbol) => symbol === '' || symbol in pattern.colorMap));
});

test('all 77 symbols produce complete stitches at the expanded palette limit', async () => {
  const f = await fixture();
  const image = new Jimp({ width: 77, height: 1, color: 0 });
  for (let x = 0; x < 77; x++) image.setPixelColor((x << 24) | 0xff, x, 0);
  await image.write(f.png);
  const result = f.import();
  assert.equal(result.status, 0, result.stderr);
  const pattern = read(path.join(f.character, 'run-01.json'));
  const stitches = pattern.pattern[1].slice(1, -1);
  assert.equal(Object.keys(pattern.colorMap).length, 77);
  assert.equal(new Set(stitches).size, 77);
  assert.equal(
    stitches.slice(15).join(''),
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
  );
  assert.ok(stitches.every((symbol) => symbol && symbol in pattern.colorMap));
  assert.equal(Object.keys(read(f.palette)).length, 77);
});

test('later imports extend a full legacy palette without changing saved assignments', async () => {
  const f = await fixture();
  const image = new Jimp({ width: 15, height: 1, color: 0 });
  for (let x = 0; x < 15; x++) image.setPixelColor((x << 24) | 0xff, x, 0);
  await image.write(f.png);
  let result = f.import();
  assert.equal(result.status, 0, result.stderr);
  const originalPalette = read(f.palette);
  const originalPattern = fs.readFileSync(path.join(f.character, 'run-01.json'), 'utf8');
  const next = path.join(f.root, 'next.png');
  await new Jimp({ width: 1, height: 1, color: 0x0f0000ff }).write(next);
  const options = [next, ...args];
  const before = snapshot(f.root);
  result = f.run('importSprites.js', [...options, '--dry-run'], answer(first));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(snapshot(f.root), before);
  result = f.run('importSprites.js', options, answer(first));
  assert.equal(result.status, 0, result.stderr);
  const palette = read(f.palette);
  for (const [hex, entry] of Object.entries(originalPalette)) assert.deepEqual(palette[hex], entry);
  assert.equal(palette['0f0000'].symbol, 'A');
  assert.equal(read(path.join(f.character, 'next.json')).pattern[1][1], 'A');
  assert.equal(fs.readFileSync(path.join(f.character, 'run-01.json'), 'utf8'), originalPattern);
  const later = path.join(f.root, 'later.png');
  fs.copyFileSync(next, later);
  result = f.run('importSprites.js', [later, ...args], answer(first));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(read(path.join(f.character, 'later.json')).pattern[1][1], 'A');
  assert.deepEqual(read(f.palette), palette);
});

test('new assignments skip alphanumeric symbols already reserved by custom palettes', async () => {
  const f = await fixture();
  const symbols = ['$', '=', '★', '+', '&', '#', '◉', '∅', '@', '►', '◢', '▣', '◼', '☻', '♡', 'A'];
  const palette = path.join(f.root, 'colors.json');
  const saved = Object.fromEntries(
    symbols.map((symbol, i) => [
      `${i.toString(16).padStart(2, '0')}0000`,
      { color: { id: '310' }, symbol },
    ]),
  );
  write(palette, saved);
  const result = f.import(['--colorMap', palette]);
  assert.equal(result.status, 0, result.stderr);
  const updated = read(palette);
  for (const [hex, entry] of Object.entries(saved)) assert.deepEqual(updated[hex], entry);
  assert.equal(updated.cf0053.symbol, 'B');
  assert.equal(updated.ffcbd7.symbol, 'C');
});

test('malformed palettes and unknown DMC codes are rejected without writes', async () => {
  const f = await fixture();
  const palette = path.join(f.root, 'colors.json');
  for (const value of [
    null,
    [],
    { cf0053: { color: { id: 'not-a-dmc-code' }, symbol: '$' } },
    { cf0053: { color: { id: '150' } } },
  ]) {
    write(palette, value);
    const before = snapshot(f.root);
    const result = f.import(['--colorMap', palette]);
    assert.notEqual(result.status, 0);
    assert.deepEqual(snapshot(f.root), before);
  }
});

test('invalid inputs and conflicting symbols fail without writes', async () => {
  const f = await fixture();
  const palette = path.join(f.root, 'colors.json');
  write(palette, {
    cf0053: { color: { id: '150' }, symbol: '$' },
    ffcbd7: { color: { id: '151' }, symbol: '$' },
  });
  for (const [options, message] of [
    [[f.png, ...args, '--system', '../escape'], /slug/],
    [[f.png, ...args, '--colorMap', palette], /multiple DMC/],
    [[f.png, ...args, '--character', 'pixel-guy'], /Unknown argument/],
    [[path.join(f.root, 'missing.png'), ...args], /not found/],
  ]) {
    const before = snapshot(f.root);
    const result = f.run('importSprites.js', options, answer(first));
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, message);
    assert.deepEqual(snapshot(f.root), before);
  }
});

test('refuses to extend an existing character without its palette', async () => {
  const f = await fixture();
  assert.equal(f.import().status, 0);
  fs.unlinkSync(f.palette);
  const next = path.join(f.root, 'next.png');
  fs.copyFileSync(f.png, next);
  const before = snapshot(f.root);
  const result = f.run('importSprites.js', [next, ...args], answer(first));
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no saved palette/);
  assert.deepEqual(snapshot(f.root), before);
});

test('rolls back files if writing the catalog fails', async () => {
  const f = await fixture();
  fs.mkdirSync(path.join(f.root, 'public/patterns'));
  write(path.join(f.root, 'public/patterns/index.json'), {
    title: 'Systems',
    items: [{ file: 'broken/index.json' }],
  });
  fs.mkdirSync(path.join(f.root, 'public/patterns/broken'));
  write(path.join(f.root, 'public/patterns/broken/index.json'), { title: 'Broken', items: null });
  const before = snapshot(f.root);
  const result = f.import();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Import failed/);
  assert.deepEqual(snapshot(f.root), before);
});

test('CIEDE2000 matches published reference values', () => {
  // Sharma, Wu & Dalal (2005) test data
  for (const [a, b, expected] of [
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 0, 0], [50, -1, 2], 2.3669],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
    [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
  ]) {
    assert.equal(deltaE2000(a, b).toFixed(4), expected.toFixed(4));
  }
});

async function sprite(file, hexes) {
  const image = new Jimp({ width: hexes.length, height: 1, color: 0 });
  hexes.forEach((hex, x) => image.setPixelColor(((parseInt(hex, 16) << 8) | 0xff) >>> 0, x, 0));
  await image.write(file);
  return file;
}

test('distinct source colors get distinct threads, near-identical ones may share', async () => {
  const f = await fixture();
  await sprite(f.png, ['007800', '00b800', '00f800', '000000', '000001']);
  const { rawColors, warnings } = await processImage(f.png);
  const ids = (hexes) => hexes.map((hex) => rawColors[hex].color.id);
  assert.deepEqual(ids(['007800', '00b800', '00f800']), ['905', '703', '704']);
  assert.deepEqual(ids(['000000', '000001']), ['310', '310']);
  assert.ok(warnings.some((w) => w.startsWith('#00f800') && /weak match/.test(w)));
});

test('new colors avoid threads already used by the saved palette', async () => {
  const f = await fixture();
  await sprite(f.png, ['00b800']);
  const saved = {
    '00a000': { color: { id: '703', name: 'Chartreuse', hex: '#7bb547' }, symbol: '$' },
  };
  const { rawColors, warnings } = await processImage(f.png, saved);
  assert.notEqual(rawColors['00b800'].color.id, '703');
  assert.equal(rawColors['00a000'].color.id, '703');
  assert.ok(warnings.some((w) => /nearest thread 703 is used by another color/.test(w)));
});

test('game overrides set new colors and warn when a saved palette disagrees', async () => {
  const f = await fixture();
  const overrides = path.join(f.root, 'raw/test-system/test-game/dmc-overrides.json');
  fs.mkdirSync(path.dirname(overrides), { recursive: true });
  write(overrides, { '#CF0053': '310' });
  let result = f.import();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(read(f.palette).cf0053.color.id, '310');
  assert.equal(read(path.join(f.character, 'run-01.json')).colorMap.$, '310');

  write(overrides, { cf0053: '150' });
  result = f.import([], answer({ ...first, name: 'run-01', replace: true }));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /#cf0053: saved palette uses DMC 310, but overrides say 150/);
  assert.equal(read(f.palette).cf0053.color.id, '310');
});

test('invalid or missing override files fail without writes', async () => {
  const f = await fixture();
  const overrides = path.join(f.root, 'overrides.json');
  for (const [value, message] of [
    [{ cf0053: 'not-a-dmc-code' }, /Unknown DMC color/],
    [{ purple: '310' }, /Invalid override color/],
    [[], /Overrides must be an object/],
  ]) {
    write(overrides, value);
    const before = snapshot(f.root);
    const result = f.import(['--overrides', overrides]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, message);
    assert.deepEqual(snapshot(f.root), before);
  }
  fs.rmSync(overrides);
  const result = f.import(['--overrides', overrides]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Overrides file not found/);
});

test('one run can import images into several characters', async () => {
  const f = await fixture();
  const blob = path.join(f.root, 'blob-walk.png');
  await new Jimp({ width: 1, height: 1, color: 0x000000ff }).write(blob);
  const result = f.run(
    'importSprites.js',
    [f.png, blob, ...args],
    answer({ ...first, category: 'Hero' }, { character: 'Blob', category: 'Enemies' }),
  );
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /Character.*\[Pixel Guy\]/);
  assert.match(result.stdout, /Title.*\[Walk\]/);
  const items = read(path.join(f.character, '../index.json')).items;
  assert.deepEqual(
    items.map((i) => [i.title, i.category]),
    [
      ['Pixel Guy', 'Hero'],
      ['Blob', 'Enemies'],
    ],
  );
  assert.deepEqual(read(path.join(f.character, '../blob/index.json')).patterns, ['blob-walk.json']);
  assert.match(result.stdout, /Imported: Pixel Guy, Blob\./);
});

test('later imports advance filename-based frame names instead of prompting to replace', async () => {
  const f = await fixture();
  assert.equal(f.import().status, 0);
  const second = f.import();
  assert.equal(second.status, 0, second.stderr + second.stdout);
  assert.match(second.stdout, /Frame name.*\[run-02\]/);
  assert.doesNotMatch(second.stdout, /Replace it\?/);
  const third = f.import();
  assert.equal(third.status, 0, third.stderr + third.stdout);
  assert.match(third.stdout, /Frame name.*\[run-03\]/);
  assert.deepEqual(read(path.join(f.character, 'index.json')).patterns, [
    'run-01.json',
    'run-02.json',
    'run-03.json',
  ]);
});

test('unnumbered filename defaults advance with a numeric suffix', async () => {
  const f = await fixture();
  const idle = path.join(f.root, 'Idle.png');
  fs.copyFileSync(f.png, idle);
  const run = () => f.run('importSprites.js', [idle, ...args], answer(first));
  assert.equal(run().status, 0);
  const result = run();
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /Frame name.*\[idle-2\]/);
  assert.doesNotMatch(result.stdout, /Replace it\?/);
  assert.deepEqual(read(path.join(f.character, 'index.json')).patterns, [
    'idle.json',
    'idle-2.json',
  ]);
});

test('names already used in the batch are asked again, and existing characters match by title', async () => {
  const f = await fixture();
  const result = f.run(
    'importSprites.js',
    [f.png, f.png, ...args],
    [...answer(first).slice(0, -1), 'pixel guy', 'run-01', '', '', '', ''],
  );
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /run-01 is already used for another frame of Pixel Guy/);
  assert.match(result.stdout, /Frame name.*\[run-02\]/);
  assert.deepEqual(read(path.join(f.character, 'index.json')).patterns, [
    'run-01.json',
    'run-02.json',
  ]);
});

test('skipped images, declined imports, and unanswered prompts write nothing', async () => {
  const f = await fixture();
  const before = snapshot(f.root);
  for (const [answers, status, message] of [
    [['-'], 0, /Every frame was skipped/],
    [[...answer(first).slice(0, -1), 'n'], 0, /Cancelled/],
    [answer(first).slice(0, 2), 1, /Input ended/],
  ]) {
    const result = f.import([], answers);
    assert.equal(result.status, status, result.stderr + result.stdout);
    assert.match(result.stdout + result.stderr, message);
    assert.deepEqual(snapshot(f.root), before);
  }
});

test('legacy converters accept overrides and keep warnings out of stdout', async () => {
  const f = await fixture();
  await sprite(f.png, ['00f800']);
  const overrides = path.join(f.root, 'overrides.json');
  write(overrides, { '00f800': '702' });
  const converted = f.run('convertImageToCrossStitch.js', [f.png, '--overrides', overrides]);
  assert.equal(converted.status, 0, converted.stderr);
  assert.deepEqual(JSON.parse(converted.stdout).colorMap, { $: '702' });
  const plain = f.run('generateColorMap.js', [f.png]);
  assert.equal(plain.status, 0, plain.stderr);
  assert.equal(JSON.parse(plain.stdout)['00f800'].color.id, '704');
  assert.match(plain.stderr, /weak match/);
});

test('rematch updates palettes, patterns, and previews from source images', async () => {
  const f = await fixture();
  assert.equal(f.import().status, 0);
  const raw = path.dirname(f.palette);
  fs.copyFileSync(f.png, path.join(raw, 'run-01.png'));
  const palette = read(f.palette);
  palette.cf0053.color = { id: '310', name: 'Black', hex: '#000000' };
  write(f.palette, palette);
  const patternFile = path.join(f.character, 'run-01.json');
  const pattern = read(patternFile);
  pattern.colorMap.$ = '310';
  write(patternFile, pattern);
  const rematch = (...extra) =>
    f.run('rematchColors.js', ['--system', 'test-system', '--game', 'test-game', ...extra]);

  const before = snapshot(f.root);
  let result = rematch('--dry-run');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /\$ 310 → 150/);
  assert.deepEqual(snapshot(f.root), before);

  result = rematch();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(read(f.palette).cf0053.color.id, '150');
  assert.deepEqual(read(patternFile).colorMap, { $: '150', '=': '151' });
  assert.deepEqual(read(patternFile).pattern, pattern.pattern);
  const preview = fs.readFileSync(
    path.join(f.root, 'public/previews/test-system/test-game/pixel-guy.svg'),
    'utf8',
  );
  assert.match(preview, /fill="#cf0053"/);
  assert.match(preview, /from public\/patterns\/test-system\/test-game\/pixel-guy\/run-01.json/);

  fs.rmSync(path.join(raw, 'run-01.png'));
  result = rematch();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /run-01.json has no source PNG/);
});
