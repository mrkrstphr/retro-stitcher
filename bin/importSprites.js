import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Jimp } from 'jimp';
import { hideBin } from 'yargs/helpers';
import yargs from 'yargs/yargs';
import { trimSprite } from './lib/findSprites.js';
import { importCharacter } from './lib/importCharacter.js';
import {
  InputEnded,
  SLUG,
  bold,
  createFrameNamer,
  createPrompter,
  dim,
  slugify,
} from './lib/framePrompts.js';
import { fitScale, renderSprite } from './lib/terminalPreview.js';

const argv = yargs(hideBin(process.argv))
  .scriptName('importSprites')
  .usage(
    '$0 <images..> --system <slug> --game <slug>\n\nShows each image, asks what to call it, then imports every character.',
  )
  .option('system', { type: 'string', demandOption: true })
  .option('game', { type: 'string', demandOption: true })
  .option('system-title', { type: 'string', describe: 'Display title for a new system' })
  .option('game-title', { type: 'string', describe: 'Display title for a new game' })
  .option('background', {
    type: 'string',
    default: 'transparent',
    describe:
      'Colors to trim: transparent, auto (top-left pixel), or comma-separated hex colors like "#0060b8,#5fcde4"',
  })
  .option('colorMap', { type: 'string', describe: 'Shared palette to load and extend' })
  .option('overrides', {
    type: 'string',
    requiresArg: true,
    describe: 'Game-wide DMC overrides (default raw/<system>/<game>/dmc-overrides.json)',
  })
  .option('scale', { type: 'number', describe: 'Preview scale (defaults to fit the terminal)' })
  .option('dry-run', {
    type: 'boolean',
    default: false,
    describe: 'Validate and list changes without writing',
  })
  .demandCommand(1)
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
  const files = argv._.map((input) => {
    const file = path.resolve(String(input));
    if (!['.png', '.gif'].includes(path.extname(file).toLowerCase()))
      throw new Error(`Expected a PNG or GIF: ${input}`);
    if (!fs.existsSync(file)) throw new Error(`Image not found: ${input}`);
    return file;
  });
  const images = [];
  for (const file of files) {
    const image = trimSprite(await Jimp.read(file), { background: argv.background });
    if (!image) throw new Error(`Sprite contains no visible pixels: ${file}`);
    images.push(image);
  }

  console.log(
    dim('Press Enter to accept the [default]. At the character prompt, type - to skip an image.'),
  );
  console.log(dim('Ctrl+C cancels without writing.'));

  const { ask, close } = createPrompter();
  const namer = createFrameNamer({
    gameDir: path.join(root, 'public', 'patterns', system, game),
    ask,
  });
  try {
    for (const [i, file] of files.entries()) {
      const image = images[i];
      const { width, height } = image.bitmap;
      const scale =
        argv.scale ??
        fitScale(
          width,
          height,
          (process.stdout.columns || 80) - 2,
          Math.max(8, (process.stdout.rows || 40) - 8),
        );
      console.log(
        `\n${bold(`Image ${i + 1} of ${files.length}`)} ${dim(`(${path.basename(file)}, ${width}×${height} px)`)}`,
      );
      console.log(renderSprite(image, { scale }));
      let slug;
      let typed;
      for (;;) {
        typed = await ask('Character', namer.defaultCharacter());
        if (typed === '-') break;
        slug = namer.resolveCharacter(typed);
        if (slug) break;
      }
      if (!slug) {
        console.log(dim('Skipped.'));
        continue;
      }
      await namer.nameFrame(slug, typed, image, slugify(path.basename(file, path.extname(file))));
    }
    if (!(await namer.confirm({ dryRun: argv.dryRun }))) return;
  } finally {
    close();
  }

  const done = [];
  for (const [slug, character] of namer.characters) {
    if (!character.frames.length) continue;
    console.log(`\n${bold(`Importing ${character.title}`)}`);
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'retro-stitcher-import-'));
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
          colorMap: argv.colorMap,
          overrides: argv.overrides,
          dryRun: argv.dryRun,
        });
      } catch (error) {
        const finished = done.length ? ` Already imported: ${done.join(', ')}.` : '';
        throw new Error(`${character.title}: ${error.message}${finished}`);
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
    error instanceof InputEnded ? `\n${error.message}` : `Import failed: ${error.message}`,
  );
  process.exitCode = 1;
});
