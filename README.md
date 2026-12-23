# retro-stitcher

## Generating Pattern Files

Generate from an image:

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
    --symbolMap pixel-guy-symbols.json \
    raw/pixel-guy.png \
    > public/patterns/xyz/pixel-guy/pixel-guy-run-01.json
```

Include a title:

```
node bin/convertImageToCrossStitch.js \
    --title "Pixel Guy, Run" \
    --symbolMap pixel-guy-symbols.json \
    raw/pixel-guy.png \
    > public/patterns/xyz/pixel-guy/pixel-guy-run-01.json
```

## Scripts

#### `bin/generateCatalog.js`

Builds `public/catalog.json`, the index the site uses for browsing, search, and stats, from everything under `public/patterns`. Vite runs it automatically when the dev server starts, whenever a pattern file changes, and before each build. Run it by hand to see warnings about broken pattern references:

```
node bin/generateCatalog.js
```

#### `bin/generateColorMap.js`

Takes an image and generates a color map of all the colors and assigns symbols. This can then be passed to `bin/convertImageToCrossStitch.js` to keep similar sprites using the same colors and symbols per color.

```
node bin/generateColorMap.js pattern.json > colors.json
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

#### `bin/patternToThumbnail.js`

Generates an svg of what the pattern might look like, with each stitch being 4x4 pixels and grid lines. This is used to generate thumbnails for spritesheets:

```
node bin/patternToThumbnail.js pattern.json --output image.svg
```

#### `bin/patternToPreview.js`

Generates an svg of the sprite itself, with no grid lines, centered on a square canvas. The home page and system pages use these in place of the gridded thumbnails. Save it to `public/previews/<system>/<game>/<character>.svg` and the site picks it up automatically, falling back to the gridded render when a character has none:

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
