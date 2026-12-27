import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { onTestFinished, test } from 'vitest';
import { Jimp } from 'jimp';
import { cropSprite, findSprites, mergeSprites, spriteGap } from './lib/findSprites.js';
import { renderSprite } from './lib/terminalPreview.js';

const repo = path.resolve(import.meta.dirname, '..');
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const RED = 0xff0000ff;
const BLUE = 0x0000ffff;
const GREEN = 0x00ff00ff;

function sheet(width, height, background, pixels) {
  const image = new Jimp({ width, height, color: background });
  for (const [x, y, color] of pixels) image.setPixelColor(color, x, y);
  return image;
}

function snapshot(root) {
  const files = {};
  const visit = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(file);
      else files[path.relative(root, file)] = fs.readFileSync(file).toString('base64');
    }
  };
  visit(root);
  return files;
}

test('finds sprites in reading order, joining overlapping pieces only', () => {
  // Row 1: a 2x2 block, and a tall sprite with a detached dot inside its box.
  // Row 2: a sprite that starts lower than row 1 but further left.
  const image = sheet(12, 10, 0, [
    [6, 0, RED],
    [6, 1, RED],
    [6, 2, RED],
    [8, 0, RED],
    [8, 2, RED],
    [7, 1, BLUE],
    [1, 1, RED],
    [2, 1, RED],
    [1, 2, RED],
    [2, 2, RED],
    [0, 7, BLUE],
    [1, 8, BLUE],
    [10, 6, BLUE],
  ]);
  const sprites = findSprites(image);
  assert.deepEqual(
    sprites.map(({ x, y, width, height }) => [x, y, width, height]),
    [
      [1, 1, 2, 2],
      [6, 0, 3, 3],
      [10, 6, 1, 1],
      [0, 7, 2, 2],
    ],
  );
  assert.equal(findSprites(image, { gap: 2 }).length, 4);
  assert.equal(findSprites(image, { gap: 3 }).length, 1);
});

test("crops copy only the sprite's own pixels and drop a solid background", () => {
  const image = sheet(6, 4, GREEN, [
    [1, 1, RED],
    [1, 2, RED],
    [2, 2, RED],
    [4, 1, BLUE],
    [4, 3, BLUE],
  ]);
  const sprites = findSprites(image, { gap: -1 });
  assert.equal(sprites.length, 3);
  const crop = cropSprite(image, sprites[0]);
  assert.equal(crop.bitmap.width, 2);
  assert.equal(crop.getPixelColor(0, 0) >>> 0, RED);
  assert.equal(crop.getPixelColor(1, 0) >>> 0, 0);
  assert.equal(findSprites(image, { background: 'transparent' }).length, 1);
  assert.equal(findSprites(image, { background: '#00ff00' }).length, 3);
  assert.throws(() => findSprites(image, { background: 'green' }), /Background/);
});

test('a tall sprite reaching into the next row does not interleave the rows', () => {
  // Row 1 at y 0-1, row 2 at y 4-5, and a tall sprite at x 8 spanning y 1-5.
  const pixels = [];
  for (const [x0, y0] of [
    [0, 0],
    [4, 0],
    [0, 4],
    [4, 4],
  ]) {
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ])
      pixels.push([x0 + dx, y0 + dy, RED]);
  }
  for (let y = 1; y <= 5; y++) pixels.push([8, y, BLUE]);
  const order = findSprites(sheet(10, 6, 0, pixels), { background: 'transparent' }).map(
    ({ x, y }) => [x, y],
  );
  assert.deepEqual(order, [
    [0, 0],
    [4, 0],
    [0, 4],
    [4, 4],
    [8, 1],
  ]);
});

test('several background colors can be treated as empty space', () => {
  const CYAN = 0x5fcde4ff;
  const NAVY = 0x0060b8ff;
  const image = sheet(8, 3, 0, [
    [0, 0, NAVY],
    [1, 0, CYAN],
    [0, 1, CYAN],
    [1, 1, RED],
    [2, 1, NAVY],
    [5, 1, RED],
    [6, 1, CYAN],
  ]);
  assert.equal(findSprites(image).length, 2);
  const sprites = findSprites(image, { background: '#0060b8, #5fcde4' });
  assert.deepEqual(
    sprites.map(({ x, y, width, height }) => [x, y, width, height]),
    [
      [1, 1, 1, 1],
      [5, 1, 1, 1],
    ],
  );
  assert.equal(cropSprite(image, sprites[0]).getPixelColor(0, 0) >>> 0, RED);
});

test('merged sprites cover both pieces and nothing in between', () => {
  const image = sheet(7, 3, GREEN, [
    [1, 1, RED],
    [5, 2, BLUE],
  ]);
  const [a, b] = findSprites(image);
  assert.equal(spriteGap(a, b), 3);
  const merged = mergeSprites(a, b);
  assert.deepEqual([merged.x, merged.y, merged.width, merged.height], [1, 1, 5, 2]);
  const crop = cropSprite(image, merged);
  assert.equal(crop.getPixelColor(0, 0) >>> 0, RED);
  assert.equal(crop.getPixelColor(4, 1) >>> 0, BLUE);
  assert.equal(crop.getPixelColor(2, 0) >>> 0, 0, 'background between pieces stays transparent');
});
test('terminal preview draws two pixels per cell with a checkerboard for transparency', () => {
  const image = sheet(1, 2, 0, [[0, 0, RED]]);
  const preview = renderSprite(image);
  assert.match(preview, /38;2;255;0;0m/);
  assert.match(preview, /48;2;104;124;168m▀/);
  assert.equal(renderSprite(image, { scale: 3 }).split('\n').length, 3);
});

async function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'retro-slice-test-'));
  onTestFinished(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'public'));
  fs.copyFileSync(path.join(repo, 'public/dmc.json'), path.join(root, 'public/dmc.json'));
  const file = path.join(root, 'sheet.png');
  await sheet(10, 4, GREEN, [
    [1, 1, RED],
    [2, 2, BLUE],
    [5, 1, BLUE],
    [5, 2, RED],
    [9, 3, RED],
  ]).write(file);
  const run = (answers, ...extra) =>
    spawnSync(
      process.execPath,
      [
        path.join(repo, 'bin/sliceSpritesheet.js'),
        file,
        '--system',
        'test-system',
        '--game',
        'test-game',
        '--game-title',
        'Test Game',
        ...extra,
      ],
      { cwd: root, encoding: 'utf8', input: answers.map((a) => `${a}\n`).join(''), timeout: 30000 },
    );
  const dir = path.join(root, 'public/patterns/test-system/test-game');
  return { root, run, dir, raw: path.join(root, 'raw/test-system/test-game') };
}

const answers = ['Pixel Guy', '', '', 'Hero', '', 'Jump', '', '', '-', ''];

test('asks for each frame, then imports characters and saves the source PNGs', async () => {
  const f = await fixture();
  const result = f.run(answers);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /Found .*3.* sprites/);
  assert.match(result.stdout, /Frame 3 of 3/);
  assert.match(
    result.stdout,
    /Pixel Guy \(new\) — Hero: pixel-guy-1 \(Pixel Guy 1\), jump \(Jump\)/,
  );
  assert.deepEqual(read(path.join(f.dir, 'pixel-guy/index.json')), {
    title: 'Pixel Guy',
    patterns: ['pixel-guy-1.json', 'jump.json'],
  });
  const item = read(path.join(f.dir, 'index.json')).items[0];
  assert.equal(item.category, 'Hero');
  assert.equal(read(path.join(f.dir, 'pixel-guy/jump.json')).title, 'Jump');
  const source = await Jimp.read(path.join(f.raw, 'pixel-guy/pixel-guy-1.png'));
  assert.equal(source.bitmap.width, 2);
  assert.equal(source.getPixelColor(1, 0) >>> 0, 0, 'background is removed');
  assert.ok(fs.existsSync(path.join(f.raw, 'pixel-guy/colormap.json')));
  assert.ok(!fs.existsSync(path.join(f.raw, 'pixel-guy/frame-3.png')));
});

test('later runs reuse existing characters, numbering, and categories', async () => {
  const f = await fixture();
  assert.equal(f.run(answers).status, 0);
  const result = f.run([
    'pixel guy',
    '',
    '',
    '',
    'Pixel Guy',
    'pixel-guy-1',
    'y',
    '',
    '',
    'Blob',
    '',
    '',
    'Enemies',
    '',
  ]);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /Frame name.*\[pixel-guy-2\]/);
  assert.match(result.stdout, /Category.*\[Hero\]/);
  assert.match(result.stdout, /already has pixel-guy-1/);
  assert.deepEqual(read(path.join(f.dir, 'pixel-guy/index.json')).patterns, [
    'pixel-guy-1.json',
    'jump.json',
    'pixel-guy-2.json',
  ]);
  const items = read(path.join(f.dir, 'index.json')).items;
  assert.deepEqual(
    items.map((i) => [i.title, i.category]),
    [
      ['Pixel Guy', 'Hero'],
      ['Blob', 'Enemies'],
    ],
  );
});

test('frame names and titles continue the last ones used, across characters and runs', async () => {
  const f = await fixture();
  const first = f.run([
    'Blooper',
    'blooper-castle-1',
    '',
    'Enemies',
    '',
    '',
    'Castle Swim 2',
    '',
    'Bullet Bill',
    '',
    '',
    '',
    '',
  ]);
  assert.equal(first.status, 0, first.stderr + first.stdout);
  assert.match(first.stdout, /Title.*\[Castle 1\]/);
  assert.match(first.stdout, /Frame name.*\[blooper-castle-2\]/);
  assert.match(first.stdout, /Frame name.*\[bullet-bill-castle-1\]/);
  assert.match(
    first.stdout,
    /Bullet Bill \(new\) — Enemies: bullet-bill-castle-1 \(Castle Swim 1\)/,
  );
  const titles = (slug) =>
    read(path.join(f.dir, slug, 'index.json')).patterns.map(
      (file) => read(path.join(f.dir, slug, file)).title,
    );
  assert.deepEqual(titles('blooper'), ['Castle 1', 'Castle Swim 2']);
  assert.deepEqual(titles('bullet-bill'), ['Castle Swim 1']);

  const second = f.run(['Blooper', '', '', '', '-', '-', '']);
  assert.equal(second.status, 0, second.stderr + second.stdout);
  assert.match(second.stdout, /Frame name.*\[blooper-castle-3\]/);
  assert.match(second.stdout, /Title.*\[Castle Swim 3\]/);
});

test('+ joins the frame with the nearest unanswered piece before naming it', async () => {
  const f = await fixture();
  const result = f.run(['+', 'Pixel Guy', '', '', 'Hero', '-', '']);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /Joined the piece at x 5, y 1/);
  assert.match(result.stdout, /Frame 1 of 2.*\(x 1, y 1, 5×2 px\)/);
  assert.match(result.stdout, /Frame 2 of 2/);
  const source = await Jimp.read(path.join(f.raw, 'pixel-guy/pixel-guy-1.png'));
  assert.deepEqual([source.bitmap.width, source.bitmap.height], [5, 2]);
  assert.equal(source.getPixelColor(4, 1) >>> 0, RED);
});
test('pattern JSON is written minified, like the pre-commit hook leaves it', async () => {
  const f = await fixture();
  assert.equal(f.run(answers).status, 0);
  const patterns = path.join(f.root, 'public/patterns');
  const files = Object.keys(snapshot(patterns)).filter((file) => file.endsWith('.json'));
  assert.ok(files.length >= 6);
  for (const file of files) {
    const text = fs.readFileSync(path.join(patterns, file), 'utf8');
    assert.equal(text, JSON.stringify(JSON.parse(text)), file);
  }
  assert.match(fs.readFileSync(path.join(f.raw, 'pixel-guy/colormap.json'), 'utf8'), /\n  "/);
});

test('dry runs, declined imports, and unanswered frames write nothing', async () => {
  const f = await fixture();
  const before = snapshot(f.root);
  for (const [input, extra, status, message] of [
    [answers, ['--dry-run'], 0, /Dry run finished/],
    [[...answers.slice(0, -1), 'n'], [], 0, /Cancelled/],
    [answers.slice(0, 4), [], 1, /Input ended/],
  ]) {
    const result = f.run(input, ...extra);
    assert.equal(result.status, status, result.stderr + result.stdout);
    assert.match(result.stdout + result.stderr, message);
    assert.deepEqual(snapshot(f.root), before);
  }
});
