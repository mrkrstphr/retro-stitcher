import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, type ShouldRevalidateFunctionArgs } from 'react-router';
import Breadcrumbs from '~/components/Breadcrumbs';
import { BrowserTitle } from '~/components/BrowserTitle';
import CharacterCard from '~/components/CharacterCard';
import {
  accentStyle,
  characterEntries,
  matchesQuery,
  SIZE_BUCKETS,
  sizeBucket,
  systemTheme,
} from '~/catalog';
import { getCatalog } from '~/data';
import type { Route } from './+types/Browse';

const SORTS = [
  { id: '', label: 'By game' },
  { id: 'name', label: 'Name (A–Z)' },
  { id: 'size', label: 'Smallest first' },
  { id: 'colors', label: 'Fewest colors' },
  { id: 'patterns', label: 'Most patterns' },
];

export async function clientLoader() {
  const catalog = await getCatalog();
  return { catalog, entries: characterEntries(catalog) };
}

// Filters live in the query string; changing them shouldn't reload the catalog.
export function shouldRevalidate({ currentUrl, nextUrl }: ShouldRevalidateFunctionArgs) {
  return currentUrl.pathname !== nextUrl.pathname;
}

export default function BrowsePage({ loaderData: { catalog, entries } }: Route.ComponentProps) {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const system = params.get('system') ?? '';
  const game = params.get('game') ?? '';
  const size = params.get('size') ?? '';
  const sort = params.get('sort') ?? '';
  const [query, setQuery] = useState(q);
  const [prevQ, setPrevQ] = useState(q);

  if (q !== prevQ) {
    setPrevQ(q);
    setQuery(q);
  }

  function update(changes: Record<string, string>) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  }

  useEffect(() => {
    if (query === q) return;
    const id = setTimeout(() => update({ q: query }), 150);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const games = useMemo(
    () => catalog.systems.filter((s) => !system || s.id === system).flatMap((s) => s.games),
    [catalog, system],
  );

  const results = useMemo(() => {
    const filtered = entries.filter(
      (e) =>
        (!system || e.system.id === system) &&
        (!game || e.game.id === game) &&
        (!size || sizeBucket(e) === size) &&
        matchesQuery(e, q),
    );
    const sorted = [...filtered];
    if (sort === 'name') sorted.sort((a, b) => a.title.localeCompare(b.title));
    if (sort === 'size')
      sorted.sort((a, b) => Math.max(a.width, a.height) - Math.max(b.width, b.height));
    if (sort === 'colors') sorted.sort((a, b) => a.colors - b.colors);
    if (sort === 'patterns') sorted.sort((a, b) => b.variants.length - a.variants.length);
    return sorted;
  }, [entries, system, game, size, q, sort]);

  const filtering = Boolean(q || system || game || size);

  return (
    <>
      <BrowserTitle title="Browse patterns" />
      <Breadcrumbs items={[{ label: 'Browse' }]} />

      <h1 className="font-pixel text-3xl sm:text-4xl">Browse patterns</h1>

      <div className="card mt-6 flex flex-col gap-4 p-4">
        <label className="block">
          <span className="sr-only">Search</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by element, game, pose, or DMC number…"
            className="w-full rounded-lg border-2 border-ink/10 bg-paper px-3 py-2 outline-none focus:border-orange-500 dark:border-white/10 dark:bg-slate-950"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="System">
          <span className="w-16 text-sm text-slate-500 dark:text-slate-400">System</span>
          <button
            type="button"
            className="chip"
            aria-pressed={!system}
            onClick={() => update({ system: '', game: '' })}
          >
            All
          </button>
          {catalog.systems.map((s) => (
            <button
              key={s.id}
              type="button"
              className="chip"
              style={accentStyle(s.id)}
              aria-pressed={system === s.id}
              onClick={() => update({ system: system === s.id ? '' : s.id, game: '' })}
            >
              {systemTheme(s.id).short}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Size">
          <span className="w-16 text-sm text-slate-500 dark:text-slate-400">Size</span>
          <button
            type="button"
            className="chip"
            aria-pressed={!size}
            onClick={() => update({ size: '' })}
          >
            Any
          </button>
          {SIZE_BUCKETS.map((b) => (
            <button
              key={b.id}
              type="button"
              className="chip"
              aria-pressed={size === b.id}
              onClick={() => update({ size: size === b.id ? '' : b.id })}
            >
              {b.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2">
            <span className="w-16 text-slate-500 dark:text-slate-400">Game</span>
            <select
              value={game}
              onChange={(e) => update({ game: e.target.value })}
              className="max-w-64 rounded-lg border-2 border-ink/10 bg-white px-2 py-1 dark:border-white/10 dark:bg-slate-800"
            >
              <option value="">All games</option>
              {games.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-slate-500 dark:text-slate-400">Sort</span>
            <select
              value={sort}
              onChange={(e) => update({ sort: e.target.value })}
              className="rounded-lg border-2 border-ink/10 bg-white px-2 py-1 dark:border-white/10 dark:bg-slate-800"
            >
              {SORTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="mt-6 mb-4 flex items-center justify-between gap-4">
        <p className="text-sm text-slate-500 dark:text-slate-400" aria-live="polite">
          {results.length} {results.length === 1 ? 'element' : 'elements'}
          {filtering && ` of ${entries.length}`}
        </p>
        {filtering && (
          <button
            type="button"
            className="link text-sm"
            onClick={() => setParams(sort ? { sort } : {}, { replace: true })}
          >
            Clear filters
          </button>
        )}
      </div>

      {results.length > 0 ? (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {results.map((entry) => (
            <CharacterCard key={entry.key} entry={entry} showGame />
          ))}
        </div>
      ) : (
        <div className="card py-16 text-center">
          <p className="font-pixel text-2xl">No matches</p>
          <p className="mt-2 text-slate-500 dark:text-slate-400">
            Try a different search or clear the filters.
          </p>
        </div>
      )}
    </>
  );
}
