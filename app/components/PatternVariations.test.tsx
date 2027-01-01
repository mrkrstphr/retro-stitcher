import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useId, useState } from 'react';
import { createRoutesStub, useSearchParams } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { CatalogVariant, Pattern } from '~/types';
import PatternVariations from './PatternVariations';

const variants: CatalogVariant[] = Array.from({ length: 30 }, (_, i) => ({
  slug: `pose-${i + 1}`,
  title: `Pose ${i + 1}`,
  file: `${i + 1}.json`,
  width: 1,
  height: 1,
  stitches: 1,
  colors: 1,
}));
const patterns: Pattern[] = variants.map((variant) => ({
  title: variant.title,
  colorMap: { A: '310' },
  pattern: [['A']],
}));
const scrollIntoView = vi.fn<Element['scrollIntoView']>();
const originalScrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
let listWidth = 320;
let listScrollWidth = 3200;
const resizeCallbacks = new Set<() => void>();

beforeAll(() => {
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    value: scrollIntoView,
  });
});

beforeEach(() => {
  scrollIntoView.mockClear();
  listWidth = 320;
  listScrollWidth = 3200;
  resizeCallbacks.clear();
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => listWidth);
  vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(() => listScrollWidth);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private callback: ResizeObserverCallback) {}
      notify = () => this.callback([], this);
      observe() {
        resizeCallbacks.add(this.notify);
      }
      unobserve() {
        resizeCallbacks.delete(this.notify);
      }
      disconnect() {
        resizeCallbacks.delete(this.notify);
      }
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

afterAll(() => {
  if (originalScrollIntoView) {
    Object.defineProperty(Element.prototype, 'scrollIntoView', originalScrollIntoView);
  } else {
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  }
});

function setup({ count = 30, search = '' } = {}) {
  const Stub = createRoutesStub([
    {
      path: '/',
      Component: function Page() {
        const [expanded, setExpanded] = useState(false);
        const [overflowing, setOverflowing] = useState(false);
        const listId = useId();
        const [params] = useSearchParams();
        const index = Math.max(
          0,
          variants.findIndex((v) => v.slug === params.get('v')),
        );
        return (
          <>
            {count > 1 && (expanded || overflowing) && (
              <button
                type="button"
                aria-label={expanded ? 'Show list view' : 'Show grid view'}
                aria-expanded={expanded}
                aria-controls={listId}
                onClick={() => setExpanded(!expanded)}
              />
            )}
            <PatternVariations
              variants={variants.slice(0, count)}
              patterns={patterns.slice(0, count)}
              colors={{ '310': { id: '310', name: 'Black', hex: '#000000' } }}
              index={index}
              expanded={expanded}
              onOverflowChange={setOverflowing}
              listId={listId}
            />
            <h2>Selected: {patterns[index].title}</h2>
            <output aria-label="URL query">{params.toString()}</output>
          </>
        );
      },
    },
  ]);
  render(<Stub initialEntries={[`/${search}`]} />);
  return userEvent.setup();
}

test('expands every pattern into a grid and closes without changing the selection', async () => {
  const user = setup({ search: '?v=pose-12' });
  const toggle = screen.getByRole('button', { name: 'Show grid view' });
  const list = screen.getByRole('list');
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(toggle).toHaveAttribute('aria-controls', list.id);
  expect(list).toHaveClass('flex', 'overflow-x-auto');
  expect(screen.getAllByRole('link')).toHaveLength(30);
  expect(screen.getByRole('link', { name: 'Pose 12' })).toHaveAttribute('aria-current', 'page');

  await user.click(toggle);

  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(list).toHaveClass('grid');
  expect(list).not.toHaveClass('overflow-x-auto');
  expect(screen.getAllByRole('link')).toHaveLength(30);
  expect(screen.getByText('Pose 30')).not.toHaveClass('line-clamp-2');

  await user.click(screen.getByRole('button', { name: 'Show list view' }));

  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(toggle).toHaveFocus();
  expect(list).toHaveClass('flex', 'overflow-x-auto');
  expect(screen.getByRole('heading', { name: 'Selected: Pose 12' })).toBeInTheDocument();
  expect(screen.getByLabelText('URL query')).toHaveTextContent('v=pose-12');
});

test('grid selections preserve grid mode until the user switches back to the strip', async () => {
  const user = setup();
  await user.click(screen.getByRole('button', { name: 'Show grid view' }));
  scrollIntoView.mockClear();

  await user.click(screen.getByRole('link', { name: 'Pose 30' }));

  expect(screen.getByLabelText('URL query')).toHaveTextContent('v=pose-30');
  expect(screen.getByRole('heading', { name: 'Selected: Pose 30' })).toBeInTheDocument();
  expect(screen.getByRole('list')).toHaveClass('grid');
  expect(screen.getByRole('button', { name: 'Show list view' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  expect(screen.getByRole('link', { name: 'Pose 30' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: 'Pose 30' })).toHaveFocus();
  expect(scrollIntoView).not.toHaveBeenCalled();
  expect(screen.getByRole('link', { name: 'Pose 1' })).not.toHaveAttribute('aria-current');

  await user.click(screen.getByRole('link', { name: 'Pose 10' }));
  expect(screen.getByRole('heading', { name: 'Selected: Pose 10' })).toBeInTheDocument();
  expect(screen.getByRole('list')).toHaveClass('grid');
  expect(screen.getByRole('link', { name: 'Pose 10' })).toHaveFocus();
  expect(scrollIntoView).not.toHaveBeenCalled();

  await user.click(screen.getByRole('button', { name: 'Show list view' }));
  expect(screen.getByRole('list')).toHaveClass('flex', 'overflow-x-auto');
  expect(screen.getByRole('link', { name: 'Pose 10' })).toHaveAttribute('aria-current', 'page');
  expect(scrollIntoView).toHaveBeenLastCalledWith({ block: 'nearest', inline: 'nearest' });
  expect(scrollIntoView.mock.contexts.at(-1)).toBe(screen.getByRole('link', { name: 'Pose 10' }));
});

test.each([2, 30])('keyboard selection of pattern %i preserves grid mode', async (pose) => {
  const user = setup({ search: '?v=pose-2' });
  await user.click(screen.getByRole('button', { name: 'Show grid view' }));
  screen.getByRole('link', { name: `Pose ${pose}` }).focus();
  scrollIntoView.mockClear();

  await user.keyboard('{Enter}');

  expect(screen.getByRole('button', { name: 'Show list view' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  expect(screen.getByRole('list')).toHaveClass('grid');
  expect(screen.getByRole('link', { name: `Pose ${pose}` })).toHaveFocus();
  expect(screen.getByRole('link', { name: `Pose ${pose}` })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(screen.getByLabelText('URL query')).toHaveTextContent(`v=pose-${pose}`);
  expect(scrollIntoView).not.toHaveBeenCalled();
});

test('ordinary strip navigation stays in the strip', async () => {
  const user = setup();
  await user.click(screen.getByRole('link', { name: 'Pose 2' }));
  expect(screen.getByRole('button', { name: 'Show grid view' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  expect(screen.getByLabelText('URL query')).toHaveTextContent('v=pose-2');
});

test('modified link clicks leave the grid open', async () => {
  const user = setup();
  await user.click(screen.getByRole('button', { name: 'Show grid view' }));
  const link = screen.getByRole('link', { name: 'Pose 30' });
  const preventNavigation = (event: Event) => event.preventDefault();
  link.addEventListener('click', preventNavigation);
  fireEvent.click(link, { ctrlKey: true });
  link.removeEventListener('click', preventNavigation);
  expect(screen.getByRole('button', { name: 'Show list view' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  expect(screen.getByRole('heading', { name: 'Selected: Pose 1' })).toBeInTheDocument();
});

test('a single pattern has no variation picker', () => {
  setup({ count: 1 });
  expect(screen.queryByRole('navigation', { name: 'Pattern variations' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

test.each([
  { contentWidth: 319, visible: false },
  { contentWidth: 320, visible: false },
  { contentWidth: 321, visible: true },
])(
  'shows the toggle only when $contentWidth pixels overflow a 320 pixel strip',
  ({ contentWidth, visible }) => {
    listScrollWidth = contentWidth;
    setup({ count: 3 });
    expect(screen.queryAllByRole('button', { name: 'Show grid view' })).toHaveLength(
      Number(visible),
    );
    expect(screen.getAllByRole('link')).toHaveLength(3);
  },
);

test('updates toggle visibility when the strip resizes', () => {
  listWidth = 4000;
  setup();
  expect(screen.queryByRole('button', { name: 'Show grid view' })).not.toBeInTheDocument();

  act(() => {
    listWidth = 320;
    resizeCallbacks.forEach((notify) => notify());
  });
  expect(screen.getByRole('button', { name: 'Show grid view' })).toBeInTheDocument();

  act(() => {
    listWidth = 4000;
    resizeCallbacks.forEach((notify) => notify());
  });
  expect(screen.queryByRole('button', { name: 'Show grid view' })).not.toBeInTheDocument();
});

test('keeps the return toggle while the grid is open and rechecks overflow after closing', async () => {
  const user = setup();
  await user.click(screen.getByRole('button', { name: 'Show grid view' }));
  act(() => {
    listWidth = 4000;
    resizeCallbacks.forEach((notify) => notify());
  });
  expect(screen.getByRole('button', { name: 'Show list view' })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Show list view' }));

  expect(screen.getByRole('list')).toHaveClass('flex', 'overflow-x-auto');
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
