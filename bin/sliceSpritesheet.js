import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawnSync } from 'node:child_process';
import { Jimp } from 'jimp';
import { hideBin } from 'yargs/helpers';
import yargs from 'yargs/yargs';
import { cropSprite, findSprites, mergeSprites, spriteGap } from './lib/findSprites.js';
import { fitScale, renderSprite } from './lib/terminalPreview.js';

const argv = yargs(hideBin(process.argv))
  .scriptName('sliceSpritesheet')
  .usage('$0 <sheet> --system <slug> --game <slug>\n\nFinds each sprite on a sheet, asks what to call it, then imports every character.')
  .option('system', { type: 'string', demandOption: true })
  .option('game', { type: 'string', demandOption: true })
  .option('system-title', { type: 'string', describe: 'Display title for a new system' })
  .option('game-title', { type: 'string', describe: 'Display title for a new game' })
  .option('background', {
    type: 'string', default: 'auto',
    describe: 'Colors to treat as empty space: auto (top-left pixel), transparent, or comma-separated hex colors like "#0060b8,#5fcde4"',
  })
  .option('gap', {
    type: 'number', default: -1,
    describe: 'Join pieces whose boxes are within this many empty pixels (-1 joins only overlapping pieces)',
  })
  .option('scale', { type: 'number', describe: 'Preview scale (defaults to fit the terminal)' })
  .option('dry-run', { type: 'boolean', default: false, describe: 'Validate and list changes without writing' })
  .demandCommand(1, 1)
  .strict()
  .help()
  .parseSync();

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const titleCase = (slug) => slug.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const bold = (text) => `\x1b[1m${text}\x1b[0m`;
const dim = (text) => `\x1b[2m${text}\x1b[0m`;
const readJson = (file, fallback) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback);
const NUMBERED = /^(.*?)(\d+)$/;
const withoutPrefix = (name, slug) => (name.startsWith(`${slug}-`) ? name.slice(slug.length + 1) : name);

// Continues a numbered name (castle-2 -> castle-3, run-09 -> run-10), skipping taken names.
function nextInSeries(name, used, start) {
  const match = NUMBERED.exec(name);
  if (!match) return used.has(name) ? undefined : name;
  let number = start ?? Number(match[2]) + 1;
  const next = () => `${match[1]}${String(number).padStart(match[2].length, '0')}`;
  while (used.has(next())) number++;
  return next();
}

// Suggests a frame name from the last one used for this character, or failing that from the
// previous frame with its character prefix swapped (blooper-castle-2 -> bullet-bill-castle-1).
function suggestName(slug, last, previous, used) {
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
function suggestTitle(slug, name, previous) {
  const current = NUMBERED.exec(withoutPrefix(name, slug));
  const before = previous && NUMBERED.exec(withoutPrefix(previous.name, previous.slug));
  const title = previous?.title && NUMBERED.exec(previous.title);
  if (current && before && title && current[1] === before[1]) return `${title[1]}${Number(current[2])}`;
  const rest = withoutPrefix(name, slug);
  return titleCase(/[a-z]/.test(rest) ? rest : name);
}

class InputEnded extends Error {}

// Reads answers as lines so piped input works the same as typing.
function createPrompter() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  rl.on('SIGINT', () => {
    process.stdout.write('\nCancelled. Nothing was written.\n');
    process.exit(130);
  });
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (question, fallback = '') => {
    process.stdout.write(fallback ? `${question} ${dim(`[${fallback}]`)}: ` : `${question}: `);
    const { value, done } = await lines.next();
    if (done) throw new InputEnded('Input ended before every frame was answered. Nothing was written.');
    if (!process.stdin.isTTY) process.stdout.write(`${value}\n`);
    return value.trim() || fallback;
  };
  return { ask, close: () => rl.close() };
}

async function main() {
  const root = process.cwd();
  const { system, game } = argv;
  for (const [key, value] of [['system', system], ['game', game]]) {
    if (!SLUG.test(value)) throw new Error(`--${key} must be a lowercase, hyphen-separated slug`);
  }
  const sheetFile = path.resolve(String(argv._[0]));
  const sheet = await Jimp.read(sheetFile);
  const sprites = findSprites(sheet, { gap: argv.gap, background: argv.background });
  if (!sprites.length) throw new Error('No sprites found on the sheet');

  const gameDir = path.join(root, 'public', 'patterns', system, game);
  const gameIndex = readJson(path.join(gameDir, 'index.json'), { items: [] });
  const known = new Map();
  for (const item of gameIndex.items ?? []) {
    const slug = path.dirname(item.file);
    const patterns = readJson(path.join(gameDir, item.file), { patterns: [] }).patterns ?? [];
    const lastFile = patterns.at(-1);
    known.set(slug, {
      title: item.title, category: item.category,
      existing: new Set(patterns.map((file) => path.basename(file, '.json'))),
      last: lastFile && {
        slug, name: path.basename(lastFile, '.json'),
        title: readJson(path.join(gameDir, slug, lastFile), {}).title,
      },
    });
  }
  const findCharacter = (answer) => {
    const slug = slugify(answer);
    if (known.has(slug)) return slug;
    const lower = answer.toLowerCase();
    return [...known].find(([, info]) => info.title?.toLowerCase() === lower)?.[0] ?? slug;
  };

  console.log(`Found ${bold(sprites.length)} sprites in ${path.basename(sheetFile)}.`);
  console.log(dim('Press Enter to accept the [default]. At the character prompt, type - to skip a frame or + to join it'));
  console.log(dim('with the nearest unanswered piece. Ctrl+C cancels without writing.'));

  const { ask, close } = createPrompter();
  const characters = new Map();
  let lastCharacter = '';
  let lastCategory = '';
  let previousFrame;
  const queue = [...sprites];
  const skipped = [];
  let shown = 0;
  try {
    while (queue.length) {
      let sprite = queue.shift();
      shown++;
      let slug;
      let typed;
      for (let showPreview = true; showPreview;) {
        showPreview = false;
        const scale = argv.scale ?? fitScale(sprite.width, sprite.height,
          (process.stdout.columns || 80) - 2, Math.max(8, (process.stdout.rows || 40) - 8));
        console.log(`\n${bold(`Frame ${shown} of ${shown + queue.length}`)} ${dim(`(x ${sprite.x}, y ${sprite.y}, ${sprite.width}×${sprite.height} px)`)}`);
        console.log(renderSprite(cropSprite(sheet, sprite), { scale }));
        for (;;) {
          slug = undefined;
          typed = await ask('Character', lastCharacter && characters.get(lastCharacter)?.title);
          if (typed === '-') break;
          if (typed === '+') {
            const pool = [...queue, ...skipped];
            if (!pool.length) {
              console.log('There are no other pieces left to join.');
              continue;
            }
            const nearest = pool.reduce((best, s) => (spriteGap(sprite, s) < spriteGap(sprite, best) ? s : best));
            const from = queue.includes(nearest) ? queue : skipped;
            from.splice(from.indexOf(nearest), 1);
            sprite = mergeSprites(sprite, nearest);
            console.log(dim(`Joined the piece at x ${nearest.x}, y ${nearest.y}.`));
            showPreview = true;
            break;
          }
          slug = findCharacter(typed);
          if (SLUG.test(slug) && slug !== 'index') break;
          console.log('Enter a character name with at least one letter or number.');
        }
      }
      if (!slug) {
        skipped.push(sprite);
        console.log(dim('Skipped.'));
        continue;
      }
      const image = cropSprite(sheet, sprite);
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
      const used = new Set([...(info?.existing ?? []), ...character.frames.map((frame) => frame.name)]);
      let name;
      for (;;) {
        name = slugify(await ask('Frame name', suggestName(slug, character.last, previousFrame, used)));
        if (!name || name === 'index') {
          console.log('Enter a frame name with at least one letter or number.');
        } else if (character.frames.some((frame) => frame.name === name)) {
          console.log(`${name} is already used for another frame of ${character.title}.`);
        } else if (info?.existing.has(name)
          && !/^y(es)?$/i.test(await ask(`${character.title} already has ${name}. Replace it? (y/N)`, 'n'))) {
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
      character.frames.push({ name, title, image });
      character.last = { slug, name, title };
      previousFrame = character.last;
      lastCharacter = slug;
    }

    const frames = [...characters.values()].reduce((sum, c) => sum + c.frames.length, 0);
    if (!frames) {
      console.log('\nEvery frame was skipped. Nothing to import.');
      return;
    }
    console.log(`\n${bold('Summary')}`);
    for (const [slug, character] of characters) {
      const label = `${character.title}${character.isNew ? ' (new)' : ''}`;
      console.log(`  ${label} — ${character.category || 'no category'}: ${character.frames.map((f) => `${f.name} (${f.title})`).join(', ')}`);
      if (!SLUG.test(slug)) throw new Error(`Invalid character slug: ${slug}`);
    }
    const verb = argv.dryRun ? 'Dry-run' : 'Import';
    const confirm = await ask(`${verb} ${frames} frame(s) into ${characters.size} character(s)? (Y/n)`, 'y');
    if (!/^y(es)?$/i.test(confirm)) {
      console.log('Cancelled. Nothing was written.');
      return;
    }
  } finally {
    close();
  }

  const done = [];
  for (const [slug, character] of characters) {
    if (!character.frames.length) continue;
    console.log(`\n${bold(`Importing ${character.title}`)}`);
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'retro-stitcher-slice-'));
    try {
      const files = [];
      for (const frame of character.frames) {
        const file = path.join(staging, `${frame.name}.png`);
        await frame.image.write(file);
        files.push(file);
      }
      const args = [
        path.join(import.meta.dirname, 'importSprites.js'), ...files,
        '--system', system, '--game', game, '--character', slug,
        '--character-title', character.title,
      ];
      for (const frame of character.frames) args.push('--title', frame.title);
      if (character.category) args.push('--category', character.category);
      if (argv.systemTitle) args.push('--system-title', argv.systemTitle);
      if (argv.gameTitle) args.push('--game-title', argv.gameTitle);
      if (argv.dryRun) args.push('--dry-run');
      const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
      if (result.status !== 0) {
        const finished = done.length ? ` Already imported: ${done.join(', ')}.` : '';
        throw new Error(`Importing ${character.title} failed.${finished}`);
      }
      if (!argv.dryRun) {
        const rawDir = path.join(root, 'raw', system, game, slug);
        fs.mkdirSync(rawDir, { recursive: true });
        for (const file of files) fs.copyFileSync(file, path.join(rawDir, path.basename(file)));
        console.log(`Saved source PNGs to ${path.relative(root, rawDir)}/`);
      }
      done.push(character.title);
    } finally {
      fs.rmSync(staging, { recursive: true, force: true });
    }
  }
  console.log(`\n${argv.dryRun ? 'Dry run finished' : 'Imported'}: ${done.join(', ')}.`);
}

main().catch((error) => {
  console.error(error instanceof InputEnded ? `\n${error.message}` : `Slice failed: ${error.message}`);
  process.exitCode = 1;
});
