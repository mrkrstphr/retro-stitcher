import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { onTestFinished, test } from 'vitest';
import { buildCatalog } from './lib/catalog.js';
import { gameEntriesFor, groupGameEntries } from '../app/catalog.ts';

test('catalog carries optional game-index categories without changing sprite IDs or URLs', () => {
  const publicDir = fs.mkdtempSync(path.join(os.tmpdir(), 'retro-categories-'));
  onTestFinished(() => fs.rmSync(publicDir, { recursive: true, force: true }));
  const write = (file, value) => {
    const target = path.join(publicDir, 'patterns', file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify(value));
  };
  write('index.json', { items: [{ file: 'gb/index.json' }] });
  write('gb/index.json', { title: 'Game Boy', items: [{ file: 'game/index.json' }] });
  const categories = [' Hero ', undefined, 'Enemies', 'Hero', 'Misc', '', 42];
  write('gb/game/index.json', {
    title: 'Game',
    items: categories.map((category, i) => ({
      title: `Sprite ${i}`,
      file: `sprite-${i}/index.json`,
      category,
    })),
  });
  categories.forEach((_, i) => {
    write(`gb/game/sprite-${i}/index.json`, { patterns: ['stand.json'] });
    write(`gb/game/sprite-${i}/stand.json`, {
      title: 'Stand',
      colorMap: { X: '310' },
      pattern: [['X']],
    });
  });

  const { catalog, warnings } = buildCatalog({ publicDir });
  assert.deepEqual(warnings, []);
  const system = catalog.systems[0];
  const game = system.games[0];
  assert.deepEqual(
    game.characters.map((c) => c.category),
    ['Hero', undefined, 'Enemies', 'Hero', 'Misc', undefined, undefined],
  );
  assert.equal(Object.hasOwn(game.characters[1], 'category'), false);
  const entries = gameEntriesFor(system, game);
  assert.equal(entries[0].url, '/system/gb/game/sprite-0');
  assert.equal(entries[0].key, 'gb/game/sprite-0');
  assert.deepEqual(
    groupGameEntries(entries).map((group) => ({
      title: group.title,
      ids: group.entries.map((entry) => entry.id),
    })),
    [
      { title: 'Hero', ids: ['sprite-0', 'sprite-3'] },
      { title: 'Misc', ids: ['sprite-1', 'sprite-4', 'sprite-5', 'sprite-6'] },
      { title: 'Enemies', ids: ['sprite-2'] },
    ],
  );
});

test('uncategorized and empty games retain the flat grid', () => {
  assert.deepEqual(groupGameEntries([]), []);
  assert.deepEqual(groupGameEntries([{ id: 'mario' }, { id: 'luigi' }]), []);
});

test('category names are game-specific labels, not a fixed vocabulary or object keys', () => {
  const entries = [
    { id: 'a', title: 'A', category: '__proto__' },
    { id: 'b', title: 'B', category: 'World Map & Land' },
    { id: 'c', title: 'C', category: '__proto__' },
  ];
  assert.deepEqual(groupGameEntries(entries), [
    { title: '__proto__', entries: [entries[0], entries[2]] },
    { title: 'World Map & Land', entries: [entries[1]] },
  ]);
});
