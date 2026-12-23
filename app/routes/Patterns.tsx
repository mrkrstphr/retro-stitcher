import { useEffect, useRef } from 'react';
import { data, Link, useSearchParams, type ShouldRevalidateFunctionArgs } from 'react-router';
import Breadcrumbs from '~/components/Breadcrumbs';
import { BrowserTitle } from '~/components/BrowserTitle';
import ColorDisclaimer from '~/components/ColorDisclaimer';
import PatternThumb from '~/components/PatternThumb';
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
  const { system, game, character, patterns } = loaderData;
  const colors = useColors();
  const [params] = useSearchParams();
  const found = character.variants.findIndex((v) => v.slug === params.get('v'));
  const index = Math.max(0, found);
  const variant = character.variants[index];
  const prev = character.variants[index - 1];
  const next = character.variants[index + 1];
  const activeRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [index]);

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
            · {character.variants.length}{' '}
            {character.variants.length === 1 ? 'pattern' : 'patterns'}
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
          </div>
        )}
      </header>

      {character.variants.length > 1 && (
        <nav aria-label="Pattern variations" className="mb-6 print:hidden">
          <ul className="-mx-1 flex gap-3 overflow-x-auto px-1 pt-1 pb-3">
            {character.variants.map((v, i) => (
              <li key={v.slug} className="shrink-0">
                <Link
                  ref={i === index ? activeRef : undefined}
                  to={`?v=${v.slug}`}
                  replace
                  preventScrollReset
                  aria-current={i === index ? 'page' : undefined}
                  className={classNames(
                    'flex w-24 flex-col items-center gap-1.5 rounded-xl border-2 p-2 text-center transition',
                    i === index
                      ? 'border-orange-500'
                      : 'border-transparent hover:border-ink/15 dark:hover:border-white/15',
                  )}
                >
                  <PatternThumb
                    pattern={patterns[i]}
                    colors={colors}
                    className="size-16"
                  />
                  <span className="line-clamp-2 text-xs leading-tight">{v.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <PatternWorkspace pattern={patterns[index]} colors={colors} />

      <ColorDisclaimer className="mt-8 text-sm text-slate-500 dark:text-slate-400" />
    </>
  );
}
