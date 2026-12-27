# retro-stitcher

## Importing Sprites

Run commands from the repository root. Start with one native-resolution PNG per
pose or frame, with a transparent background. Each visible pixel becomes one
stitch; conversion adds a one-cell blank border.

Import one or more images:

```sh
npm run import:sprites -- \
    raw/nes/my-game/pixel-guy/run.png \
    raw/nes/my-game/pixel-guy/jump.png \
    --system nes \
    --game my-game \
    --game-title "My Game" \
    --dry-run
```

For each image it draws a preview in the terminal and asks the same questions
as [the slicer](#slicing-sprite-sheets): **Character** (type `-` to skip the
image), **Frame name**, **Title**, and **Category**. The frame name defaults to
the image's filename as a slug (`Run 01.png` suggests `run-01`), and the title
defaults to that name in title case without the character prefix. Images can
go to different characters in one run. After a summary and confirmation, it
imports each character. Nothing is written until you confirm, Ctrl+C cancels,
and answers can be piped in, one per line.

Remove `--dry-run` to write the import. For each character, the command:

- Converts each PNG to `public/patterns/<system>/<game>/<character>/<frame name>.json`.
- Loads and extends `raw/<system>/<game>/<character>/colormap.json`, creating it
  for a new character. New colors map to DMC threads as described in
  [Thread matching](#thread-matching); the saved palette keeps symbols and
  threads consistent across batches.
- Creates or extends the system, game, and character indexes, preserving existing
  entries and metadata.
- Generates a missing preview in `public/previews/` from the first input image.
  An existing preview is left alone.
- Rebuilds `public/catalog.json` and reports catalog warnings.

System and game IDs must be lowercase hyphen-separated slugs; character and
frame names you type are turned into slugs, and existing characters match by
slug or title. A new character's title is the name as you typed it.
`--system-title` and `--game-title` set titles for newly created indexes;
otherwise they are the title-cased slugs.
The category answer sets or updates the character's category in the game
index. Labels are specific to each game, may contain spaces, and are trimmed.
Leaving it blank keeps an existing category and leaves new characters
unassigned.
Source images stay at their original paths; the importer does not crop, resize,
split sprite sheets, remove backgrounds, or copy source files (see
[Slicing Sprite Sheets](#slicing-sprite-sheets) for that).

Use `--colorMap path/to/colors.json` to reuse an existing palette, including
manually chosen DMC colors. This file is extended with any new source colors.
When importing into an older character without a saved default palette, this
option must point to its original palette to preserve symbol assignments.
Keep the palette with the source images in version control.

### Thread matching

New source colors are matched to DMC threads by CIEDE2000, a perceptual color
difference, rather than raw RGB distance. A sprite's new colors are matched as
a group: two clearly different source colors never share a thread, including
threads already used in the saved palette. Near-identical colors (such as
`#000000` and `#000001`) may still share one. When a color's nearest thread is
taken, the color whose next-best option is worst keeps it, and the others get
their next-best thread.

The importer prints a warning (without failing) when a color's nearest thread
was taken by another color, or when the best match is weak (CIEDE2000 above 8).
Check those colors in the preview.

To pick a thread yourself for every character in a game, add
`raw/<system>/<game>/dmc-overrides.json`, which maps source colors to DMC IDs:

```json
{
  "00b800": "701",
  "00f800": "704"
}
```

Overrides apply when a color is first added to a character's palette, and the
importer loads the file automatically (`--overrides path/to/file.json` uses a
different one). Saved palettes are never changed. If a saved palette disagrees
with an override, the importer warns; edit that character's `colormap.json` to
switch threads. Also re-import or edit any existing patterns that use that symbol.
`convertImageToCrossStitch.js` and `generateColorMap.js` accept the same
`--overrides` option.

### Re-matching a game's colors

After changing the matching or a game's overrides, update existing characters
with:

```sh
npm run rematch:colors -- --system snes --game super-mario-world --dry-run
```

It re-matches every saved palette in the game, keeping symbols, and updates
pattern color maps, previews, and the catalog. Stitches and titles are not
changed. Remove `--dry-run` to write the changes, and add `--character <slug>`
to limit them. Each pattern needs its source PNG somewhere in
`raw/<system>/<game>/` (same filename): the image tells the script which source
color each symbol stands for, which also handles patterns imported with another
character's palette. Patterns without a matching PNG are skipped with a warning.
Manual thread edits in pattern files are replaced; put them in
`dmc-overrides.json` to keep them.

Re-importing a frame name asks first, then replaces that pattern without adding
a duplicate index entry. Different names create new variants; a name already
used in the same run is asked again. The importer validates each character's
image batch and generates
artwork before changing project files, and restores files if a later write or
catalog generation fails. Dry runs use temporary files only. Concurrent imports
into the same character are not supported.

The converter has 77 built-in symbols: the original 15 glyphs, followed by
uppercase letters, lowercase letters, and digits. Existing saved assignments
are preserved. Keep the combined source palette within that limit (fully
transparent pixels do not count). An empty image, malformed
palette, conflicting symbol assignments, or exhausted symbol pool fails the
import instead of producing an incomplete pattern.

After importing, inspect the preview and open the character in `npm run dev`
to check the stitches and DMC colors. To run the regression tests, including the importer tests:

```sh
npm test
```

## Slicing Sprite Sheets

To import a whole sheet, let the slicer find each sprite and ask you about it:

```sh
npm run slice:sprites -- ~/Downloads/enemies.png \
    --system gb \
    --game super-mario-land-2 \
    --dry-run
```

For each sprite, in reading order, it draws a preview in the terminal and asks:

- **Character**: a name such as `Battle Beetle`. Existing characters match by
  slug or title. Press Enter to reuse the previous frame's character. Type `-`
  to skip the frame, or `+` to join it with the nearest piece not yet named
  (repeat `+` to keep joining) and see the combined preview.
- **Frame name**: continues the last name used for that character, counting up
  its trailing number (`blooper-castle-2` suggests `blooper-castle-3`). The
  last name comes from this run, or from the character's last saved pattern. For
  a character with no numbered names yet, it reuses the previous frame's name
  with the character swapped in (`blooper-castle-2` suggests
  `bullet-bill-castle-1`), and otherwise falls back to `<character>-1`.
  Reusing an existing pattern name asks before replacing it.
- **Title**: the pattern's display title. When the frame name continues a
  series, it continues the last title too (`Castle 2` suggests `Castle 3`).
  Otherwise it is the frame name in title case, without the character prefix
  (`blooper-underground-1` suggests `Underground 1`).
- **Category**: defaults to the character's current category, then to the last
  one you entered.

After a summary and confirmation, it imports each character
(same outputs and palette handling as above) and saves the cropped PNGs to
`raw/<system>/<game>/<character>/<frame>.png`. Nothing is written until you
confirm, and Ctrl+C cancels. Answers can also be piped in, one per line.

Frames are offered in reading order: a sprite joins a row when at least half of
its height lines up with the row's top sprite, so lay sheets out with one
character per row to get each character's frames together.

Touching pixels form one piece; pieces whose bounding boxes overlap form one
sprite. When the slicer finds a wrong sprite:

- **Split into pieces** (detached wings, effects, a sword drawn as two tiles):
  type `+` at the prompt, or rerun with `--gap 2` to join pieces up to 2 empty
  pixels apart everywhere.
- **Includes a colored box or cell behind it**: list the box colors with
  `--background "#0060b8,#5fcde4"`. Transparent pixels are always empty, and the
  default `auto` treats an opaque top-left pixel as background.
- **Labels, text, or other junk**: type `-` to skip it.
- **Two sprites touching each other**: the slicer cannot split them. Skip the
  frame, crop it by hand, and import it with `npm run import:sprites`.

`--scale` sets the preview size. Its tests run as part of the full suite:

```sh
npm test
```

## Generating Pattern Files

The lower-level tools remain available for manual workflows. Generate from an image:

```
node bin/convertImageToCrossStitch.js raw/pixel-guy.png \
    > public/patterns/xyz/pixel-guy/pixel-guy-run-01.json
```

To generate a symbol map to keep symbols consistent across related sprite sheets, generate a color map:

```
node bin/generateColorMap.js raw/pixel-guy.png > pixel-guy-map.json
```

Then use it when converting images:

```
node bin/convertImageToCrossStitch.js \
    --colorMap pixel-guy-map.json \
    raw/pixel-guy.png \
    > public/patterns/xyz/pixel-guy/pixel-guy-run-01.json
```

Include a title:

```
node bin/convertImageToCrossStitch.js \
    --title "Pixel Guy, Run" \
    --colorMap pixel-guy-map.json \
    raw/pixel-guy.png \
    > public/patterns/xyz/pixel-guy/pixel-guy-run-01.json
```

## Testing

Run every test once with `npm test`, or keep Vitest watching for changes with
`npm run test:watch`. Tests live next to the code they cover:

- `bin/**/*.test.js` runs in Node and covers the scripts.
- `app/**/*.test.{ts,tsx}` runs in jsdom with
  [React Testing Library](https://testing-library.com/docs/react-testing-library/intro/)
  and the [jest-dom](https://github.com/testing-library/jest-dom) matchers, for
  components and app logic. See `app/components/SizeCalculator.test.tsx` for an
  example.

Vitest reads `vitest.config.ts`, not `vite.config.js`, so tests don't load the
React Router plugin or regenerate `public/catalog.json`.

## Scripts

### Organizing a game's sprites

Set an optional `category` on entries in
`public/patterns/<system>/<game>/index.json`:

```json
{
  "title": "Mario, Small",
  "category": "Hero",
  "file": "mario-small/index.json"
}
```

Category names are specific to each game, for example Hero, Enemies, Items,
or Land. The game page shows sections and jump links in first-appearance order,
keeping index order within each section. If any entries have categories,
unassigned entries appear under Misc. Games with no categories keep a single
grid. Set categories at the Category prompt during import or edit the index
manually. A blank answer preserves an existing category and leaves new entries
unassigned. The catalog regenerates automatically during development
and builds.

Category and catalog regression tests run as part of `npm test`.

#### `bin/generateCatalog.js`

Builds `public/catalog.json`, the index the site uses for browsing, search, and stats, by following the indexes under `public/patterns`. Unlisted pattern files are not included. Vite runs it automatically when the dev server starts, whenever a pattern file changes, and before each build. Run it by hand to see warnings about broken pattern references:

```
node bin/generateCatalog.js
```

#### `bin/generateColorMap.js`

Takes an image and generates a color map of all the colors and assigns symbols. This can then be passed to `bin/convertImageToCrossStitch.js` to keep similar sprites using the same colors and symbols per color.

```
node bin/generateColorMap.js raw/pixel-guy.png > colors.json
```

#### `bin/flip.js`

Flips a pattern horizontally, saves it in place:

```
node bin/flip.js pattern.json
```

### `bin/patternToPixels.js`

Generates an image of a pattern, pixel by pixel. This will be the translated DMC color (source color -> Closest DMC -> Hex Representation), not the actual pixel colors from the source image:

```
node bin/patternToPixels.js pattern.json --output image.png
```

#### `bin/patternToPreview.js`

Generates an svg of the sprite itself, with no grid lines, centered on a square canvas. The site uses these as character thumbnails. Save it to `public/previews/<system>/<game>/<character>.svg` and the site picks it up automatically, showing a placeholder when a character has none:

```
node bin/patternToPreview.js \
    public/patterns/nes/super-mario-bros/mario-small/mario.json \
    --output public/previews/nes/super-mario-bros/mario-small.svg
```

Add `--flip` to mirror the sprite, and `--scale 8` to change the svg's default pixel size (it scales cleanly either way). Each file notes which pattern it was generated from.

#### `bin/resymbol.js`

Takes the colorMap from one pattern and applies it to another with the same colors in an effort to use the same symbols in similar patterns.

Take the `colorMap` from one pattern, save it as a JSON file, and then:

```
bin/resymbol.js colors.json pattern.json
```

Will save it to the same pattern, otherwise specify `--output pattern2.json` to save elsewhere.
