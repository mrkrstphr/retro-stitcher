import { useEffect, useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router';
import { classNames } from '~/lib';
import type { CatalogVariant, ColorMap, Pattern } from '~/types';
import PatternThumb from './PatternThumb';

export default function PatternVariations({
  variants,
  patterns,
  colors,
  index,
  expanded,
  onOverflowChange,
  listId,
}: {
  variants: CatalogVariant[];
  patterns: Pattern[];
  colors: ColorMap;
  index: number;
  expanded: boolean;
  onOverflowChange: (overflowing: boolean) => void;
  listId: string;
}) {
  const activeRef = useRef<HTMLAnchorElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    if (expanded) return;
    const list = listRef.current;
    if (!list) {
      onOverflowChange(false);
      return;
    }

    const measure = () => onOverflowChange(list.scrollWidth > list.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [expanded, variants.length, onOverflowChange]);

  useEffect(() => {
    if (expanded) return;
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [index, expanded]);

  if (variants.length < 2) return null;

  return (
    <nav aria-label="Pattern variations" className="mb-6 print:hidden">
      <ul
        ref={listRef}
        id={listId}
        className={classNames(
          '-mx-1 gap-3 px-1 pt-1 pb-3',
          expanded
            ? 'grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8'
            : 'flex overflow-x-auto',
        )}
      >
        {variants.map((variant, i) => (
          <li key={variant.slug} className={expanded ? 'min-w-0' : 'shrink-0'}>
            <Link
              ref={i === index ? activeRef : undefined}
              to={`?v=${variant.slug}`}
              replace
              preventScrollReset
              aria-current={i === index ? 'page' : undefined}
              className={classNames(
                'flex flex-col items-center gap-1.5 rounded-xl border-2 p-2 text-center transition',
                expanded ? 'h-full w-full' : 'w-24',
                i === index
                  ? 'border-orange-500'
                  : 'border-transparent hover:border-ink/15 dark:hover:border-white/15',
              )}
            >
              <PatternThumb pattern={patterns[i]} colors={colors} className="size-16 max-w-full" />
              <span className={classNames('text-xs leading-tight', !expanded && 'line-clamp-2')}>
                {variant.title}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
