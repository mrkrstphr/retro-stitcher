import { useId, useState } from 'react';
import { data, Link, useSearchParams, type ShouldRevalidateFunctionArgs } from 'react-router';
import Breadcrumbs from '~/components/Breadcrumbs';
import { BrowserTitle } from '~/components/BrowserTitle';
import ColorDisclaimer from '~/components/ColorDisclaimer';
import PatternVariations from '~/components/PatternVariations';
import PatternWorkspace from '~/components/PatternWorkspace';
import SystemBadge from '~/components/SystemBadge';
import { findCharacter, gameUrl, systemUrl } from '~/catalog';
import { getCatalog, getPattern } from '~/data';
import { useColors } from '~/hooks/useRootData';
import { classNames } from '~/lib';
import type { Route } from './+types/Patterns';

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  const found = findCharacter(await getCatalog(), params.system, params.game, params.pattern);
  if (!found) throw data('Pattern not found', { status: 404 });
  const { system, game, character } = found;
  const patterns = await Promise.all(
    character.variants.map((v) => getPattern(system.id, game.id, character.id, v.file)),
  );
  return {
    system: { id: system.id, title: system.title },
    game: { id: game.id, title: game.title },
    character,
    patterns,
  };
}

// Switching variants only changes ?v=, and every variant is already loaded.
export function shouldRevalidate({ currentUrl, nextUrl }: ShouldRevalidateFunctionArgs) {
  return currentUrl.pathname !== nextUrl.pathname;
}

export default function PatternPage({ loaderData }: Route.ComponentProps) {
  const { system, game, character } = loaderData;
  return (
    <CharacterPatterns key={`${system.id}/${game.id}/${character.id}`} loaderData={loaderData} />
  );
}

function CharacterPatterns({ loaderData }: Pick<Route.ComponentProps, 'loaderData'>) {
  const { system, game, character, patterns } = loaderData;
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const listId = useId();
  const colors = useColors();
  const [params] = useSearchParams();
  const found = character.variants.findIndex((v) => v.slug === params.get('v'));
  const index = Math.max(0, found);
  const variant = character.variants[index];
  const prev = character.variants[index - 1];
  const next = character.variants[index + 1];

  return (
    <>
      <BrowserTitle title={`${variant.title} | ${game.title}`} />
      <Breadcrumbs
        items={[
          { label: system.title, to: systemUrl(system.id) },
          { label: game.title, to: gameUrl(system.id, game.id) },
          { label: character.title },
        ]}
      />

      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <SystemBadge systemId={system.id} link className="print:hidden" />
          <h1 className="mt-2 font-pixel text-3xl sm:text-4xl">{character.title}</h1>
          <p className="mt-1 text-slate-600 dark:text-slate-400">
            From{' '}
            <Link to={gameUrl(system.id, game.id)} className="link">
              {game.title}
            </Link>{' '}
            · {character.variants.length} {character.variants.length === 1 ? 'pattern' : 'patterns'}
          </p>
        </div>
        {character.variants.length > 1 && (
          <div className="flex items-center gap-2 print:hidden">
            <Link
              to={prev ? `?v=${prev.slug}` : '#'}
              replace
              preventScrollReset
              aria-disabled={!prev}
              className={classNames('btn', !prev && 'pointer-events-none opacity-40')}
            >
              ← Previous
            </Link>
            <span className="text-sm tabular-nums text-slate-500">
              {index + 1} / {character.variants.length}
            </span>
            <Link
              to={next ? `?v=${next.slug}` : '#'}
              replace
              preventScrollReset
              aria-disabled={!next}
              className={classNames('btn', !next && 'pointer-events-none opacity-40')}
            >
              Next →
            </Link>
            {(expanded || overflowing) && (
              <button
                type="button"
                className="btn px-2"
                aria-label={expanded ? 'Show list view' : 'Show grid view'}
                title={expanded ? 'Show list view' : 'Show grid view'}
                aria-expanded={expanded}
                aria-controls={listId}
                onClick={() => setExpanded(!expanded)}
              >
                <svg
                  aria-hidden
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className="size-5"
                >
                  {expanded ? (
                    <path d="M2 4h16M2 10h16M2 16h16" />
                  ) : (
                    <>
                      <rect x="2" y="2" width="6" height="6" rx="1" />
                      <rect x="12" y="2" width="6" height="6" rx="1" />
                      <rect x="2" y="12" width="6" height="6" rx="1" />
                      <rect x="12" y="12" width="6" height="6" rx="1" />
                    </>
                  )}
                </svg>
              </button>
            )}
          </div>
        )}
      </header>

      <PatternVariations
        variants={character.variants}
        patterns={patterns}
        colors={colors}
        index={index}
        expanded={expanded}
        onOverflowChange={setOverflowing}
        listId={listId}
      />

      <PatternWorkspace pattern={patterns[index]} colors={colors} />

      <ColorDisclaimer className="mt-8 text-sm text-slate-500 dark:text-slate-400" />
    </>
  );
}
