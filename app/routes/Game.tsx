import { data } from 'react-router';
import Breadcrumbs from '~/components/Breadcrumbs';
import { BrowserTitle } from '~/components/BrowserTitle';
import CharacterCard from '~/components/CharacterCard';
import SystemBadge from '~/components/SystemBadge';
import { countPatterns, findGame, gameEntriesFor, groupGameEntries, systemUrl } from '~/catalog';
import { getCatalog } from '~/data';
import type { Route } from './+types/Game';

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  const found = findGame(await getCatalog(), params.system, params.game);
  if (!found) throw data('Game not found', { status: 404 });
  return found;
}

export default function GamePage({ loaderData: { system, game } }: Route.ComponentProps) {
  const entries = gameEntriesFor(system, game);
  const categories = groupGameEntries(entries);

  return (
    <>
      <BrowserTitle title={game.title} />
      <Breadcrumbs
        items={[{ label: system.title, to: systemUrl(system.id) }, { label: game.title }]}
      />

      <header className="mb-8">
        <SystemBadge systemId={system.id} link />
        <h1 className="mt-2 font-pixel text-3xl sm:text-4xl">{game.title}</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-400">
          {game.characters.length} elements · {countPatterns(game.characters)} patterns
        </p>
      </header>

      {categories.length > 0 ? (
        <>
          <nav aria-label="Sprite categories" className="mb-8 flex flex-wrap gap-2">
            {categories.map((category, index) => (
              <a key={category.title} href={`#category-${index}`} className="chip">
                {category.title} ({category.entries.length})
              </a>
            ))}
          </nav>
          <div className="space-y-10">
            {categories.map((category, index) => (
              <section key={category.title} aria-labelledby={`category-${index}`}>
                <h2 id={`category-${index}`} className="mb-4 scroll-mt-24 font-pixel text-2xl">
                  {category.title}
                  <span className="ml-3 font-sans text-sm font-normal text-slate-500 dark:text-slate-400">
                    {' '}
                    {countPatterns(category.entries)}{' '}
                    {countPatterns(category.entries) === 1 ? 'pattern' : 'patterns'}
                  </span>
                </h2>
                <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
                  {category.entries.map((entry) => (
                    <CharacterCard key={entry.key} entry={entry} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {entries.map((entry) => (
            <CharacterCard key={entry.key} entry={entry} />
          ))}
        </div>
      )}
    </>
  );
}
