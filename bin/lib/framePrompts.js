import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const slugify = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
export const titleCase = (slug) =>
  slug.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
export const bold = (text) => `\x1b[1m${text}\x1b[0m`;
export const dim = (text) => `\x1b[2m${text}\x1b[0m`;
const readJson = (file, fallback) =>
  fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
const NUMBERED = /^(.*?)(\d+)$/;
const withoutPrefix = (name, slug) =>
  name.startsWith(`${slug}-`) ? name.slice(slug.length + 1) : name;

// Continues a numbered name (castle-2 -> castle-3, run-09 -> run-10), skipping taken names.
function nextInSeries(name, used, start) {
  const match = NUMBERED.exec(name);
  if (!match) return used.has(name) ? undefined : name;
  let number = start ?? Number(match[2]) + 1;
  const next = () => `${match[1]}${String(number).padStart(match[2].length, '0')}`;
  while (used.has(next())) number++;
  return next();
}

function nextPreferredName(name, used) {
  if (!used.has(name)) return name;
  const numbered = nextInSeries(name, used);
  if (numbered) return numbered;
  let number = 2;
  while (used.has(`${name}-${number}`)) number++;
  return `${name}-${number}`;
}

// Suggests a frame name from the last one used for this character, or failing that from the
// previous frame with its character prefix swapped (blooper-castle-2 -> bullet-bill-castle-1).
export function suggestName(slug, last, previous, used) {
  if (last) {
    const next = nextInSeries(last.name, used);
    if (next) return next;
  }
  if (previous && previous.slug !== slug && previous.name.startsWith(`${previous.slug}-`)) {
    const next = nextInSeries(`${slug}-${withoutPrefix(previous.name, previous.slug)}`, used, 1);
    if (next) return next;
  }
  return nextInSeries(`${slug}-1`, used, 1);
}

// Carries a numbered title forward when the name continues the same series (Castle 2 -> Castle 3);
// otherwise titles the name without its character prefix (bullet-bill-castle-1 -> Castle 1).
export function suggestTitle(slug, name, previous) {
  const current = NUMBERED.exec(withoutPrefix(name, slug));
  const before = previous && NUMBERED.exec(withoutPrefix(previous.name, previous.slug));
  const title = previous?.title && NUMBERED.exec(previous.title);
  if (current && before && title && current[1] === before[1])
    return `${title[1]}${Number(current[2])}`;
  const rest = withoutPrefix(name, slug);
  return titleCase(/[a-z]/.test(rest) ? rest : name);
}

export class InputEnded extends Error {}

// Reads answers as lines so piped input works the same as typing.
export function createPrompter() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: process.stdin.isTTY,
  });
  rl.on('SIGINT', () => {
    process.stdout.write('\nCancelled. Nothing was written.\n');
    process.exit(130);
  });
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (question, fallback = '') => {
    process.stdout.write(fallback ? `${question} ${dim(`[${fallback}]`)}: ` : `${question}: `);
    const { value, done } = await lines.next();
    if (done)
      throw new InputEnded('Input ended before every frame was answered. Nothing was written.');
    if (!process.stdin.isTTY) process.stdout.write(`${value}\n`);
    return value.trim() || fallback;
  };
  return { ask, close: () => rl.close() };
}

/**
 * Asks for each frame's character, name, title, and category, remembering earlier answers
 * and the game's existing characters to suggest defaults. Answered frames collect in
 * `characters`, keyed by character slug.
 */
export function createFrameNamer({ gameDir, ask }) {
  const gameIndex = readJson(path.join(gameDir, 'index.json'), { items: [] });
  const known = new Map();
  for (const item of gameIndex.items ?? []) {
    const slug = path.dirname(item.file);
    const patterns = readJson(path.join(gameDir, item.file), { patterns: [] }).patterns ?? [];
    const lastFile = patterns.at(-1);
    known.set(slug, {
      title: item.title,
      category: item.category,
      existing: new Set(patterns.map((file) => path.basename(file, '.json'))),
      last: lastFile && {
        slug,
        name: path.basename(lastFile, '.json'),
        title: readJson(path.join(gameDir, slug, lastFile), {}).title,
      },
    });
  }
  const characters = new Map();
  let lastCharacter = '';
  let lastCategory = '';
  let previousFrame;

  const findCharacter = (answer) => {
    const slug = slugify(answer);
    if (known.has(slug)) return slug;
    const lower = answer.toLowerCase();
    return [...known].find(([, info]) => info.title?.toLowerCase() === lower)?.[0] ?? slug;
  };

  return {
    characters,

    defaultCharacter: () => (lastCharacter && characters.get(lastCharacter)?.title) || '',

    /** Returns the character slug for an answer, or undefined (after explaining) when it has none. */
    resolveCharacter(typed) {
      const slug = findCharacter(typed);
      if (SLUG.test(slug) && slug !== 'index') return slug;
      console.log('Enter a character name with at least one letter or number.');
      return undefined;
    },

    /** Asks for the frame name, title, and category, then records the frame. */
    async nameFrame(slug, typed, source, preferredName) {
      const info = known.get(slug);
      if (!characters.has(slug)) {
        characters.set(slug, {
          title: info?.title ?? (typed === slug ? titleCase(slug) : typed),
          category: info?.category ?? '',
          isNew: !info,
          last: info?.last,
          frames: [],
        });
      }
      const character = characters.get(slug);
      const taken = (name) => character.frames.some((frame) => frame.name === name);
      const used = new Set([
        ...(info?.existing ?? []),
        ...character.frames.map((frame) => frame.name),
      ]);
      const suggested =
        preferredName && SLUG.test(preferredName) && preferredName !== 'index'
          ? nextPreferredName(preferredName, used)
          : suggestName(slug, character.last, previousFrame, used);
      let name;
      for (;;) {
        name = slugify(await ask('Frame name', suggested));
        if (!name || name === 'index') {
          console.log('Enter a frame name with at least one letter or number.');
        } else if (taken(name)) {
          console.log(`${name} is already used for another frame of ${character.title}.`);
        } else if (
          info?.existing.has(name) &&
          !/^y(es)?$/i.test(
            await ask(`${character.title} already has ${name}. Replace it? (y/N)`, 'n'),
          )
        ) {
          continue;
        } else {
          break;
        }
      }

      const title = await ask('Title', suggestTitle(slug, name, character.last ?? previousFrame));

      const category = await ask('Category', character.category || lastCategory);
      if (category) {
        character.category = category;
        lastCategory = category;
      }
      character.frames.push({ name, title, source });
      character.last = { slug, name, title };
      previousFrame = character.last;
      lastCharacter = slug;
    },

    /** Prints a summary and asks to go ahead. Returns false when there is nothing to do or the user declines. */
    async confirm({ dryRun }) {
      const frames = [...characters.values()].reduce((sum, c) => sum + c.frames.length, 0);
      if (!frames) {
        console.log('\nEvery frame was skipped. Nothing to import.');
        return false;
      }
      console.log(`\n${bold('Summary')}`);
      for (const character of characters.values()) {
        const label = `${character.title}${character.isNew ? ' (new)' : ''}`;
        console.log(
          `  ${label} — ${character.category || 'no category'}: ${character.frames.map((f) => `${f.name} (${f.title})`).join(', ')}`,
        );
      }
      const verb = dryRun ? 'Dry-run' : 'Import';
      const answer = await ask(
        `${verb} ${frames} frame(s) into ${characters.size} character(s)? (Y/n)`,
        'y',
      );
      if (!/^y(es)?$/i.test(answer)) {
        console.log('Cancelled. Nothing was written.');
        return false;
      }
      return true;
    },
  };
}
