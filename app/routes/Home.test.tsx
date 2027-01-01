import { render, screen } from '@testing-library/react';
import { createRoutesStub } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { asset } from '~/data';
import type { CatalogSystem } from '~/types';
import HomePage from './Home';

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test.each([
  {
    name: 'prefers four different games even when the first has four sprites',
    counts: [4, 2, 1, 1, 1],
    expected: ['0/0', '1/0', '2/0', '3/0'],
  },
  {
    name: 'backfills from three games',
    counts: [4, 1, 1],
    expected: ['0/0', '1/0', '2/0', '0/1'],
  },
  {
    name: 'backfills round-robin from two games',
    counts: [4, 2],
    expected: ['0/0', '1/0', '0/1', '1/1'],
  },
  {
    name: 'continues backfilling when a game runs out',
    counts: [1, 4],
    expected: ['0/0', '1/0', '1/1', '1/2'],
  },
  {
    name: 'backfills from a single game',
    counts: [5],
    expected: ['0/0', '0/1', '0/2', '0/3'],
  },
  {
    name: 'skips empty games',
    counts: [0, 4, 0, 1, 1, 1],
    expected: ['1/0', '3/0', '4/0', '5/0'],
  },
  {
    name: 'shows each sprite only once when fewer than four exist',
    counts: [1, 2],
    expected: ['0/0', '1/0', '1/1'],
  },
  { name: 'handles an empty system', counts: [], expected: [] },
])('$name', async ({ counts, expected }) => {
  const system: CatalogSystem = {
    id: 'nes',
    title: 'Nintendo Entertainment System',
    games: counts.map((count, game) => ({
      id: `game-${game}`,
      title: `Game ${game}`,
      characters: Array.from({ length: count }, (_, character) => ({
        id: `character-${character}`,
        title: `Character ${character}`,
        preview: `previews/nes/${game}/${character}.png`,
        width: 16,
        height: 16,
        colors: 1,
        dmc: ['310'],
        variants: [],
      })),
    })),
  };
  const Stub = createRoutesStub([
    {
      id: 'root',
      path: '/',
      Component: HomePage,
      loader: () => ({ catalog: { systems: [system] }, colors: {} }),
    },
  ]);

  render(<Stub />);

  const card = await screen.findByRole('link', { name: /Nintendo Entertainment System/ });
  const previews = Array.from(card.querySelectorAll('img'), (img) => img.getAttribute('src'));
  expect(previews).toEqual(expected.map((path) => asset(`previews/nes/${path}.png`)));
  expect(card).toHaveTextContent(`${counts.reduce((sum, count) => sum + count, 0)} elements`);
});
