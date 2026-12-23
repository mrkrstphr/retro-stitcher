import { data, Link } from 'react-router';
import Breadcrumbs from '~/components/Breadcrumbs';
import { BrowserTitle } from '~/components/BrowserTitle';
import CollectionCard from '~/components/CollectionCard';
import {
  accentStyle,
  cleanImage,
  countPatterns,
  findSystem,
  gameUrl,
  systemCharacters,
} from '~/catalog';
import { getCatalog } from '~/data';
import type { Route } from './+types/System';

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  const system = findSystem(await getCatalog(), params.system);
  if (!system) throw data('System not found', { status: 404 });
  return { system };
}

export default function SystemPage({ loaderData: { system } }: Route.ComponentProps) {
  const characters = systemCharacters(system);

  return (
    <>
      <BrowserTitle title={system.title} />
      <Breadcrumbs items={[{ label: system.title }]} />

      <header className="mb-8 border-l-8 border-(--accent) pl-4" style={accentStyle(system.id)}>
        <h1 className="font-pixel text-3xl sm:text-4xl">{system.title}</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-400">
          {system.games.length} {system.games.length === 1 ? 'game' : 'games'} ·{' '}
          {characters.length} characters · {countPatterns(characters)} patterns ·{' '}
          <Link to={`/browse?system=${system.id}`} className="link">
            Browse all
          </Link>
        </p>
      </header>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {system.games.map((game) => (
          <CollectionCard
            key={game.id}
            to={gameUrl(system.id, game.id)}
            systemId={system.id}
            title={game.title}
            subtitle={`${game.characters.length} characters · ${countPatterns(game.characters)} patterns`}
            previews={game.characters.map(cleanImage)}
          />
        ))}
      </div>
    </>
  );
}
