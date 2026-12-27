import fs from 'node:fs';
import path from 'node:path';

export const PATTERNS_DIR = path.resolve(import.meta.dirname, '..', '..', 'public', 'patterns');

function walkJson(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walkJson(full);
    return entry.isFile() && entry.name.endsWith('.json') ? [full] : [];
  });
}

function referencesIn(json) {
  const refs = [];
  if (Array.isArray(json?.items)) {
    for (const item of json.items) if (typeof item?.file === 'string') refs.push(item.file);
  }
  if (Array.isArray(json?.patterns)) {
    for (const file of json.patterns) if (typeof file === 'string') refs.push(file);
  }
  return refs;
}

// The closest index.json that could list `file`: the one in its own folder for pattern files,
// or the parent folder's for index files.
function nearestIndex(file, indexes, patternsDir) {
  let dir = path.dirname(file);
  if (path.basename(file) === 'index.json') dir = path.dirname(dir);
  while (dir.startsWith(patternsDir)) {
    const candidate = path.join(dir, 'index.json');
    if (indexes.has(candidate)) return candidate;
    if (dir === patternsDir) break;
    dir = path.dirname(dir);
  }
  return null;
}

/**
 * Checks public/patterns for indexing mistakes:
 * - JSON files that don't parse
 * - references (items[].file, patterns[]) to files that don't exist, or listed twice
 * - JSON files that their nearest index.json doesn't reference
 */
export function auditPatterns({ patternsDir = PATTERNS_DIR } = {}) {
  const rel = (file) => path.relative(patternsDir, file);
  const problems = [];
  const files = walkJson(patternsDir).sort();
  const indexes = new Set(files.filter((f) => path.basename(f) === 'index.json'));
  const referencedBy = new Map();

  for (const file of files) {
    let json;
    try {
      json = JSON.parse(fs.readFileSync(file, 'utf-8'));
    } catch (err) {
      problems.push({ file: rel(file), message: `invalid JSON: ${err.message}` });
      continue;
    }
    const seen = new Set();
    for (const ref of referencesIn(json)) {
      const target = path.resolve(path.dirname(file), ref);
      if (seen.has(target)) {
        problems.push({ file: rel(file), message: `lists "${ref}" more than once` });
        continue;
      }
      seen.add(target);
      if (!fs.existsSync(target)) {
        problems.push({ file: rel(file), message: `references missing file "${ref}"` });
        continue;
      }
      if (!referencedBy.has(target)) referencedBy.set(target, new Set());
      referencedBy.get(target).add(file);
    }
  }

  const rootIndex = path.join(patternsDir, 'index.json');
  for (const file of files) {
    if (file === rootIndex) continue;
    const index = nearestIndex(file, indexes, patternsDir);
    if (!index) {
      problems.push({ file: rel(file), message: 'has no index.json above it' });
    } else if (!referencedBy.get(file)?.has(index)) {
      problems.push({ file: rel(file), message: `is not referenced by ${rel(index)}` });
    }
  }

  return { files: files.length, problems };
}
