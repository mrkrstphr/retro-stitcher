import path from 'node:path';

// JSON under this directory is committed minified; the pre-commit hook enforces it.
export const MINIFIED_DIR = 'public/patterns';

export const minifyJson = (text) => JSON.stringify(JSON.parse(text));

// `file` is relative to the repository root (as git reports it) or absolute with `root` given.
export function shouldMinify(file, root = '') {
  const relative = path.relative(root, path.resolve(root, file)).split(path.sep).join('/');
  return relative.startsWith(`${MINIFIED_DIR}/`) && relative.endsWith('.json');
}
