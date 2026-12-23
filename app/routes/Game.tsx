import { data } from 'react-router';
import Breadcrumbs from '~/components/Breadcrumbs';
import { BrowserTitle } from '~/components/BrowserTitle';
import CharacterCard from '~/components/CharacterCard';
import SystemBadge from '~/components/SystemBadge';
import { countPatterns, findGame, gameEntriesFor, systemUrl } from '~/catalog';
import { getCatalog } from '~/data';
import type { Route } from './+types/Game';

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  const found = findGame(await getCatalog(), params.system, params.game);
  if (!found) throw data('Game not found', { status: 404 });
  return found;
}

export default function GamePage({ loaderData: { system, game } }: Route.ComponentProps) {
  const entries = gameEntriesFor(system, game);

  return (
    <>
      <BrowserTitle title={game.title} />
      <Breadcrumbs items={[{ label: system.title, to: systemUrl(system.id) }, { label: game.title }]} />

      <header className="mb-8">
        <SystemBadge systemId={system.id} link />
        <h1 className="mt-2 font-pixel text-3xl sm:text-4xl">{game.title}</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-400">
          {game.characters.length} characters · {countPatterns(game.characters)} patterns
        </p>
      </header>

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
        {entries.map((entry) => (
          <CharacterCard key={entry.key} entry={entry} />
        ))}
      </div>
    </>
  );
}
