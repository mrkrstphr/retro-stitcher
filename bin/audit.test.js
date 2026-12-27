import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { onTestFinished, test } from 'vitest';
import { auditPatterns } from './lib/audit.js';

function setup(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'retro-audit-'));
  onTestFinished(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [file, value] of Object.entries(files)) {
    const target = path.join(dir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, typeof value === 'string' ? value : JSON.stringify(value));
  }
  return dir;
}

const pattern = { title: 'Stand', colorMap: { X: '310' }, pattern: [['X']] };

test('a fully indexed tree has no problems', () => {
  const dir = setup({
    'index.json': { items: [{ file: 'gb/index.json' }] },
    'gb/index.json': { items: [{ file: 'game/index.json' }] },
    'gb/game/index.json': { items: [{ file: 'hero/index.json' }] },
    'gb/game/hero/index.json': { patterns: ['stand.json'] },
    'gb/game/hero/stand.json': pattern,
  });
  assert.deepEqual(auditPatterns({ patternsDir: dir }), { files: 5, problems: [] });
});

test('reports missing, duplicate, unindexed, and invalid files', () => {
  const dir = setup({
    'index.json': { items: [{ file: 'gb/index.json' }] },
    'gb/index.json': { items: [{ file: 'game/index.json' }, { file: 'gone/index.json' }] },
    'gb/game/index.json': { items: [{ file: 'hero/index.json' }] },
    'gb/game/hero/index.json': { patterns: ['stand.json', 'stand.json', 'jump.json'] },
    'gb/game/hero/stand.json': pattern,
    'gb/game/hero/stnad.json': '',
    'gb/game/villain/index.json': { patterns: ['idle.json'] },
    'gb/game/villain/idle.json': pattern,
  });
  const { problems } = auditPatterns({ patternsDir: dir });
  assert.deepEqual(
    problems.map(({ file, message }) => `${file}: ${message.replace(/:.*/, '')}`),
    [
      'gb/game/hero/index.json: lists "stand.json" more than once',
      'gb/game/hero/index.json: references missing file "jump.json"',
      'gb/game/hero/stnad.json: invalid JSON',
      'gb/index.json: references missing file "gone/index.json"',
      'gb/game/hero/stnad.json: is not referenced by gb/game/hero/index.json',
      'gb/game/villain/index.json: is not referenced by gb/game/index.json',
    ],
  );
});
