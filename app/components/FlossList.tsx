import { useState } from 'react';
import { classNames } from '../lib';
import type { FlossEntry } from '../patternUtils';

export default function FlossList({
  floss,
  highlight,
  onHighlight,
}: {
  floss: FlossEntry[];
  highlight: string | null;
  onHighlight: (symbol: string | null) => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    const text = floss
      .map((f) => `DMC ${f.id} – ${f.name} (${f.count} stitches, symbol ${f.symbol})`)
      .join('\n');
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section aria-labelledby="floss-heading" className="card p-4 print:border-0 print:shadow-none">
      <div className="flex items-center justify-between gap-2">
        <h2 id="floss-heading" className="font-pixel text-lg">
          Floss
        </h2>
        <button type="button" className="btn print:hidden" onClick={copy}>
          {copied ? 'Copied!' : 'Copy list'}
        </button>
      </div>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 print:hidden">
        Click a color to highlight it on the chart.
      </p>

      <ul className="mt-3 divide-y divide-ink/5 dark:divide-white/5">
        {floss.map((f) => {
          const active = highlight === f.symbol;
          return (
            <li key={f.symbol}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onHighlight(active ? null : f.symbol)}
                className={classNames(
                  '-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2 text-left transition',
                  active
                    ? 'bg-orange-100 dark:bg-orange-500/20'
                    : 'hover:bg-ink/5 dark:hover:bg-white/5',
                  highlight && !active && 'opacity-50',
                )}
              >
                <span
                  className="grid size-8 shrink-0 place-items-center rounded-md border border-ink/15 text-sm"
                  style={{ backgroundColor: f.hex, color: f.text }}
                  aria-hidden
                >
                  {f.symbol}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">DMC {f.id}</span>
                  <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                    {f.name}*
                  </span>
                </span>
                <span className="text-sm tabular-nums text-slate-500 dark:text-slate-400">
                  {f.count.toLocaleString()}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {highlight && (
        <button
          type="button"
          className="btn mt-3 w-full print:hidden"
          onClick={() => onHighlight(null)}
        >
          Show all colors
        </button>
      )}
    </section>
  );
}
