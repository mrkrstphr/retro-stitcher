import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Jimp } from 'jimp';
import { hideBin } from 'yargs/helpers';
import yargs from 'yargs/yargs';
import { cropSprite, findSprites, mergeSprites, spriteGap } from './lib/findSprites.js';
import { importCharacter } from './lib/importCharacter.js';
import {
  InputEnded,
  SLUG,
  bold,
  createFrameNamer,
  createPrompter,
  dim,
} from './lib/framePrompts.js';
import { fitScale, renderSprite } from './lib/terminalPreview.js';

const argv = yargs(hideBin(process.argv))
  .scriptName('sliceSpritesheet')
  .usage(
    '$0 <sheet> --system <slug> --game <slug>\n\nFinds each sprite on a sheet, asks what to call it, then imports every character.',
  )
  .option('system', { type: 'string', demandOption: true })
  .option('game', { type: 'string', demandOption: true })
  .option('system-title', { type: 'string', describe: 'Display title for a new system' })
  .option('game-title', { type: 'string', describe: 'Display title for a new game' })
  .option('background', {
    type: 'string',
    default: 'auto',
    describe:
      'Colors to treat as empty space: auto (top-left pixel), transparent, or comma-separated hex colors like "#0060b8,#5fcde4"',
  })
  .option('gap', {
    type: 'number',
    default: -1,
    describe:
      'Join pieces whose boxes are within this many empty pixels (-1 joins only overlapping pieces)',
  })
  .option('scale', { type: 'number', describe: 'Preview scale (defaults to fit the terminal)' })
  .option('dry-run', {
    type: 'boolean',
    default: false,
    describe: 'Validate and list changes without writing',
  })
  .demandCommand(1, 1)
  .strict()
  .help()
  .parseSync();

async function main() {
  const root = process.cwd();
  const { system, game } = argv;
  for (const [key, value] of [
    ['system', system],
    ['game', game],
  ]) {
    if (!SLUG.test(value)) throw new Error(`--${key} must be a lowercase, hyphen-separated slug`);
  }
  const sheetFile = path.resolve(String(argv._[0]));
  const sheet = await Jimp.read(sheetFile);
  const sprites = findSprites(sheet, { gap: argv.gap, background: argv.background });
  if (!sprites.length) throw new Error('No sprites found on the sheet');

  console.log(`Found ${bold(sprites.length)} sprites in ${path.basename(sheetFile)}.`);
  console.log(
    dim(
      'Press Enter to accept the [default]. At the character prompt, type - to skip a frame or + to join it',
    ),
  );
  console.log(dim('with the nearest unanswered piece. Ctrl+C cancels without writing.'));

  const { ask, close } = createPrompter();
  const namer = createFrameNamer({
    gameDir: path.join(root, 'public', 'patterns', system, game),
    ask,
  });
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
        const scale =
          argv.scale ??
          fitScale(
            sprite.width,
            sprite.height,
            (process.stdout.columns || 80) - 2,
            Math.max(8, (process.stdout.rows || 40) - 8),
          );
        console.log(
          `\n${bold(`Frame ${shown} of ${shown + queue.length}`)} ${dim(`(x ${sprite.x}, y ${sprite.y}, ${sprite.width}×${sprite.height} px)`)}`,
        );
        console.log(renderSprite(cropSprite(sheet, sprite), { scale }));
        for (;;) {
          slug = undefined;
          typed = await ask('Character', namer.defaultCharacter());
          if (typed === '-') break;
          if (typed === '+') {
            const pool = [...queue, ...skipped];
            if (!pool.length) {
              console.log('There are no other pieces left to join.');
              continue;
            }
            const nearest = pool.reduce((best, s) =>
              spriteGap(sprite, s) < spriteGap(sprite, best) ? s : best,
            );
            const from = queue.includes(nearest) ? queue : skipped;
            from.splice(from.indexOf(nearest), 1);
            sprite = mergeSprites(sprite, nearest);
            console.log(dim(`Joined the piece at x ${nearest.x}, y ${nearest.y}.`));
            showPreview = true;
            break;
          }
          slug = namer.resolveCharacter(typed);
          if (slug) break;
        }
      }
      if (!slug) {
        skipped.push(sprite);
        console.log(dim('Skipped.'));
        continue;
      }
      await namer.nameFrame(slug, typed, cropSprite(sheet, sprite));
    }
    if (!(await namer.confirm({ dryRun: argv.dryRun }))) return;
  } finally {
    close();
  }

  const done = [];
  for (const [slug, character] of namer.characters) {
    if (!character.frames.length) continue;
    console.log(`\n${bold(`Importing ${character.title}`)}`);
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'retro-stitcher-slice-'));
    try {
      const frames = [];
      for (const frame of character.frames) {
        const file = path.join(staging, `${frame.name}.png`);
        await frame.source.write(file);
        frames.push({ file, name: frame.name, title: frame.title });
      }
      try {
        await importCharacter({
          root,
          system,
          game,
          character: slug,
          frames,
          systemTitle: argv.systemTitle,
          gameTitle: argv.gameTitle,
          characterTitle: character.title,
          category: character.category || undefined,
          dryRun: argv.dryRun,
        });
      } catch (error) {
        const finished = done.length ? ` Already imported: ${done.join(', ')}.` : '';
        throw new Error(`Importing ${character.title} failed: ${error.message}${finished}`);
      }
      if (!argv.dryRun) {
        const rawDir = path.join(root, 'raw', system, game, slug);
        fs.mkdirSync(rawDir, { recursive: true });
        for (const { file } of frames)
          fs.copyFileSync(file, path.join(rawDir, path.basename(file)));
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
  console.error(
    error instanceof InputEnded ? `\n${error.message}` : `Slice failed: ${error.message}`,
  );
  process.exitCode = 1;
});
