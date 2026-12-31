import { render, screen } from '@testing-library/react';
import { createRoutesStub } from 'react-router';
import { expect, test } from 'vitest';
import type { CatalogSystem } from '~/types';
import SystemPage from './System';

test('renders games alphabetically by title', async () => {
  const system: CatalogSystem = {
    id: 'nes',
    title: 'Nintendo Entertainment System',
    games: [
      { id: 'zelda', title: 'The Legend of Zelda', characters: [] },
      { id: 'kirby', title: "Kirby's Adventure", characters: [] },
      { id: 'mario', title: 'Super Mario Bros. 3', characters: [] },
    ],
  };
  const Stub = createRoutesStub([
    {
      path: '/system/:system',
      Component: SystemPage,
      loader: () => ({ system }),
    },
  ]);

  render(<Stub initialEntries={['/system/nes']} />);

  const titles = await screen.findAllByRole('heading', { level: 3 });
  expect(titles.map((title) => title.textContent)).toEqual([
    "Kirby's Adventure",
    'Super Mario Bros. 3',
    'The Legend of Zelda',
  ]);
});
