import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ColorMap, Pattern } from '../types';
import { classNames } from '../lib';
import { flossList } from '../patternUtils';
import FlossList from './FlossList';
import PatternGrid, { type Cell, type DisplayMode } from './PatternGrid';
import SizeCalculator from './SizeCalculator';

const ZOOM_LEVELS = [4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 40];
const MODES: Array<{ id: DisplayMode; label: string }> = [
  { id: 'both', label: 'Color + symbols' },
  { id: 'color', label: 'Color' },
  { id: 'symbol', label: 'Symbols' },
];

function fitCell(available: number, cols: number) {
  // Leave room for the axis gutters on both sides of the grid.
  const ideal = (available - 72) / cols;
  const level = [...ZOOM_LEVELS].reverse().find((z) => z <= ideal) ?? ZOOM_LEVELS[0];
  return Math.min(24, Math.max(8, level));
}

export default function PatternWorkspace({
  pattern,
  colors,
}: {
  pattern: Pattern;
  colors: ColorMap;
}) {
  const rows = pattern.pattern.length;
  const cols = pattern.pattern[0].length;
  const [mode, setMode] = useState<DisplayMode>('both');
  const [cell, setCell] = useState(16);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [hover, setHover] = useState<Cell | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const viewerRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const floss = useMemo(() => flossList(pattern, colors), [pattern, colors]);
  const stitches = floss.reduce((acc, f) => acc + f.count, 0);

  const fit = useCallback(() => {
    if (scrollRef.current) setCell(fitCell(scrollRef.current.clientWidth, cols));
  }, [cols]);

  useLayoutEffect(fit, [fit]);

  useEffect(() => {
    setHighlight(null);
    setHover(null);
  }, [pattern]);

  useEffect(() => {
    function onChange() {
      setFullscreen(document.fullscreenElement === viewerRef.current);
    }
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    // Refit once the browser has resized the viewer for fullscreen.
    requestAnimationFrame(fit);
  }, [fullscreen, fit]);

  function zoom(direction: 1 | -1) {
    const index = ZOOM_LEVELS.findIndex((z) => z >= cell);
    const next = ZOOM_LEVELS[Math.min(ZOOM_LEVELS.length - 1, Math.max(0, index + direction))];
    setCell(next);
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else viewerRef.current?.requestFullscreen();
  }

  const hovered = hover ? pattern.pattern[hover.r][hover.c] : '';
  const hoveredFloss = floss.find((f) => f.symbol === hovered);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] print:block">
      <section
        ref={viewerRef}
        aria-label="Pattern chart"
        className="viewer card flex min-w-0 flex-col overflow-hidden print:border-0 print:shadow-none"
      >
        <div className="border-b-2 border-ink/5 px-4 pt-3 pb-2 dark:border-white/5">
          <h2 className="text-lg font-semibold">{pattern.title}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {cols} wide × {rows} tall · {stitches.toLocaleString()} stitches ·{' '}
            {floss.length} {floss.length === 1 ? 'color' : 'colors'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b-2 border-ink/5 px-3 py-2 dark:border-white/5 print:hidden">
          <div
            role="group"
            aria-label="Display"
            className="inline-flex rounded-lg border-2 border-ink/10 p-0.5 dark:border-white/10"
          >
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={mode === m.id}
                onClick={() => setMode(m.id)}
                className={classNames(
                  'rounded-md px-2.5 py-1 text-sm transition',
                  mode === m.id
                    ? 'bg-ink text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 hover:text-ink dark:text-slate-300 dark:hover:text-white',
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              className="btn w-9 px-0"
              onClick={() => zoom(-1)}
              disabled={cell <= ZOOM_LEVELS[0]}
              aria-label="Zoom out"
            >
              −
            </button>
            <span className="w-12 text-center text-sm tabular-nums" aria-live="polite">
              {Math.round((cell / 16) * 100)}%
            </span>
            <button
              type="button"
              className="btn w-9 px-0"
              onClick={() => zoom(1)}
              disabled={cell >= ZOOM_LEVELS[ZOOM_LEVELS.length - 1]}
              aria-label="Zoom in"
            >
              +
            </button>
            <button type="button" className="btn" onClick={fit}>
              Fit
            </button>
            <button type="button" className="btn" onClick={toggleFullscreen}>
              {fullscreen ? 'Exit full screen' : 'Full screen'}
            </button>
            <button type="button" className="btn" onClick={() => window.print()}>
              Print
            </button>
          </div>
        </div>

        <div
          ref={scrollRef}
          className="viewer-scroll max-h-[80vh] overflow-auto print:max-h-none print:overflow-visible"
        >
          <div className="flex w-max min-w-full justify-center p-4 print:w-full print:p-0">
            <PatternGrid
              pattern={pattern}
              colors={colors}
              cell={cell}
              mode={mode}
              highlight={highlight}
              hover={hover}
              onHover={setHover}
              onPick={(symbol) => setHighlight((h) => (h === symbol ? null : symbol))}
            />
          </div>
        </div>

        <div className="flex min-h-10 flex-wrap items-center gap-x-3 border-t-2 border-ink/5 px-4 py-2 text-sm text-slate-500 dark:border-white/5 dark:text-slate-400 print:hidden">
          {hover ? (
            <>
              <span className="tabular-nums">
                Row {hover.r + 1}, column {hover.c + 1}
              </span>
              {hoveredFloss && (
                <span className="flex items-center gap-1.5 text-ink dark:text-slate-100">
                  <span
                    className="inline-block size-3 rounded-sm border border-ink/20"
                    style={{ backgroundColor: hoveredFloss.hex }}
                  />
                  DMC {hoveredFloss.id} · {hoveredFloss.name}
                </span>
              )}
            </>
          ) : (
            <span>
              Hover over a stitch to see its color. Click a stitch to highlight every stitch of
              that color.
            </span>
          )}
        </div>
      </section>

      <aside className="flex flex-col gap-6 print:mt-6">
        <FlossList floss={floss} highlight={highlight} onHighlight={setHighlight} />
        <SizeCalculator width={cols} height={rows} />
      </aside>
    </div>
  );
}
