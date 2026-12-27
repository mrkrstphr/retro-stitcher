#!/usr/bin/env node
// Audits public/patterns for indexing mistakes: invalid JSON, references to missing files,
// duplicate references, and JSON files their nearest index.json doesn't list.
// Exits non-zero when any problem is found.
import { auditPatterns, PATTERNS_DIR } from './lib/audit.js';

const { files, problems } = auditPatterns();

for (const { file, message } of problems) console.error(`${file}: ${message}`);

if (problems.length) {
  console.error(
    `\naudit: ${problems.length} problem(s) in ${files} JSON files under ${PATTERNS_DIR}`,
  );
  process.exit(1);
}
console.log(`audit: ${files} JSON files OK`);
