// Builds public/catalog.json from public/patterns. Vite runs this automatically on dev and
// build (see vite.config.js); run it by hand to check for broken pattern references.
import { CATALOG_FILE, writeCatalog } from './lib/catalog.js';

const catalog = writeCatalog();
const characters = catalog.systems.flatMap((s) => s.games.flatMap((g) => g.characters));
const variants = characters.reduce((acc, c) => acc + c.variants.length, 0);
console.log(`Wrote ${CATALOG_FILE}: ${characters.length} characters, ${variants} patterns`);
