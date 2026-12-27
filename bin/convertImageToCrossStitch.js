import { readFileSync } from 'fs';
import { basename } from 'path';
import { head, omit } from 'ramda';
import { hideBin } from 'yargs/helpers';
import yargs from 'yargs/yargs';
import { processImage } from './lib/processImage.js';
import { readOverrides } from './lib/colors.js';

const argv = yargs(hideBin(process.argv))
  .option('colorMap', { type: 'string', alias: 'symbolMap' })
  .option('overrides', { type: 'string' })
  .option('title', { type: 'string' }).argv;

const inputFile = head(argv._);

if (!inputFile) {
  console.log(`Usage: ${basename(process.argv[1])} image.png`);
  process.exit(1);
}

let colorMap = undefined;
if (argv.colorMap) {
  try {
    colorMap = JSON.parse(readFileSync(argv.colorMap, 'utf-8'));
  } catch (e) {
    console.error('Failed to parse color map JSON:', e);
    process.exit(-1);
  }
}

let overrides = {};
if (argv.overrides) {
  try {
    overrides = readOverrides(argv.overrides);
  } catch (e) {
    console.error('Failed to read overrides:', e.message);
    process.exit(-1);
  }
}

processImage(inputFile, colorMap, argv.title, { overrides })
  .then((pattern) => {
    pattern.warnings.forEach((warning) => console.warn(`Warning: ${warning}`));
    console.log(JSON.stringify(omit(['rawColors', 'warnings'], pattern)));
  })
  .catch((e) => {
    console.error('Error processing image:', e);
    process.exit(-1);
  });
