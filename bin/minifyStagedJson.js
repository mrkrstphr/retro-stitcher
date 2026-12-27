#!/usr/bin/env node
// Minifies JSON files staged under public/patterns.
// Operates on the index (staged blob) rather than the working tree so partially
// staged files are handled correctly. The working tree copy is only rewritten
// when it matched the staged content, so unstaged edits are never lost.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { MINIFIED_DIR, minifyJson, shouldMinify } from './lib/minifyJson.js';

const git = (args, input) =>
  execFileSync('git', args, { input, encoding: 'utf8', maxBuffer: 1 << 30 });

const staged = git([
  'diff',
  '--cached',
  '--name-only',
  '--diff-filter=ACMR',
  '-z',
  '--',
  MINIFIED_DIR,
])
  .split('\0')
  .filter((p) => shouldMinify(p));

let changed = 0;
let failed = false;

for (const path of staged) {
  const [mode] = git(['ls-files', '-s', '--', path]).split(' ');
  const original = git(['show', `:${path}`]);
  let minified;
  try {
    minified = minifyJson(original);
  } catch (err) {
    console.error(`minify-json: invalid JSON in ${path}: ${err.message}`);
    failed = true;
    continue;
  }
  if (minified === original) continue;

  const sha = git(['hash-object', '-w', '--stdin', '--path', path], minified).trim();
  git(['update-index', '--cacheinfo', `${mode},${sha},${path}`]);

  if (existsSync(path) && readFileSync(path, 'utf8') === original) {
    writeFileSync(path, minified);
  }
  changed++;
}

if (failed) process.exit(1);
if (changed) console.log(`minify-json: minified ${changed} staged file(s) in ${MINIFIED_DIR}`);
