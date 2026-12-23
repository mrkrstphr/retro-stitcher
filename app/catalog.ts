import type { CSSProperties } from 'react';
import type { Catalog, CatalogCharacter, CatalogGame, CatalogSystem } from './types';

export type CharacterEntry = CatalogCharacter & {
  key: string;
  url: string;
  system: { id: string; title: string };
  game: { id: string; title: string };
};

const SYSTEM_THEME: Record<string, { short: string; color: string }> = {
  gb: { short: 'Game Boy', color: '#4d7c0f' },
  nes: { short: 'NES', color: '#dc2626' },
  snes: { short: 'SNES', color: '#7c3aed' },
  sega: { short: 'Sega', color: '#2563eb' },
};

export function systemTheme(id: string) {
  return SYSTEM_THEME[id] ?? { short: id.toUpperCase(), color: '#64748b' };
}

/** The gridless preview when one exists, otherwise the gridded render. */
export function cleanImage(c: CatalogCharacter) {
  return c.preview ?? c.render;
}

export function accentStyle(systemId: string): CSSProperties {
  return { '--accent': systemTheme(systemId).color } as CSSProperties;
}

export const systemUrl = (system: string) => `/system/${system}`;
export const gameUrl = (system: string, game: string) => `/system/${system}/${game}`;
export const characterUrl = (system: string, game: string, character: string) =>
  `/system/${system}/${game}/${character}`;

export function characterEntries(catalog: Catalog): CharacterEntry[] {
  return catalog.systems.flatMap((system) => gameEntries(system).flat());
}

function gameEntries(system: CatalogSystem): CharacterEntry[][] {
  return system.games.map((game) => game.characters.map((c) => toEntry(system, game, c)));
}

function toEntry(system: CatalogSystem, game: CatalogGame, c: CatalogCharacter): CharacterEntry {
  return {
    ...c,
    key: `${system.id}/${game.id}/${c.id}`,
    url: characterUrl(system.id, game.id, c.id),
    system: { id: system.id, title: system.title },
    game: { id: game.id, title: game.title },
  };
}

export function findSystem(catalog: Catalog, systemId?: string) {
  return catalog.systems.find((s) => s.id === systemId);
}

export function findGame(catalog: Catalog, systemId?: string, gameId?: string) {
  const system = findSystem(catalog, systemId);
  const game = system?.games.find((g) => g.id === gameId);
  return system && game ? { system, game } : undefined;
}

export function findCharacter(
  catalog: Catalog,
  systemId?: string,
  gameId?: string,
  characterId?: string,
) {
  const found = findGame(catalog, systemId, gameId);
  const character = found?.game.characters.find((c) => c.id === characterId);
  return found && character ? { ...found, character } : undefined;
}

export function gameEntriesFor(system: CatalogSystem, game: CatalogGame) {
  return game.characters.map((c) => toEntry(system, game, c));
}

export function groupGameEntries(entries: CharacterEntry[]) {
  if (!entries.some((entry) => entry.category)) return [];

  const groups = new Map<string, CharacterEntry[]>();
  for (const entry of entries) {
    const title = entry.category ?? 'Misc';
    const group = groups.get(title);
    if (group) group.push(entry);
    else groups.set(title, [entry]);
  }
  return Array.from(groups, ([title, entries]) => ({ title, entries }));
}

export function countPatterns(characters: CatalogCharacter[]) {
  return characters.reduce((acc, c) => acc + c.variants.length, 0);
}

export function systemCharacters(system: CatalogSystem) {
  return system.games.flatMap((g) => g.characters);
}

/** Picks characters round-robin across games so one big game doesn't crowd out the rest. */
export function featured(catalog: Catalog, count: number): CharacterEntry[] {
  const perGame = catalog.systems.flatMap(gameEntries);
  const picks: CharacterEntry[] = [];
  for (let i = 0; picks.length < count && perGame.some((g) => i < g.length); i++) {
    for (const game of perGame) {
      if (game[i] && picks.length < count) picks.push(game[i]);
    }
  }
  return picks;
}

export type SizeBucket = 'small' | 'medium' | 'large';

export const SIZE_BUCKETS: Array<{ id: SizeBucket; label: string }> = [
  { id: 'small', label: 'Small (≤24)' },
  { id: 'medium', label: 'Medium (25–40)' },
  { id: 'large', label: 'Large (41+)' },
];

export function sizeBucket(c: { width: number; height: number }): SizeBucket {
  const max = Math.max(c.width, c.height);
  return max <= 24 ? 'small' : max <= 40 ? 'medium' : 'large';
}

export function normalize(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function matchesQuery(entry: CharacterEntry, query: string) {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = normalize(
    [
      entry.title,
      entry.game.title,
      entry.system.title,
      systemTheme(entry.system.id).short,
      ...entry.variants.map((v) => v.title),
      ...entry.dmc.map((id) => `dmc ${id} dmc-${id}`),
    ].join(' '),
  );
  return tokens.every((t) => haystack.includes(t));
}
