import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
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

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <span className="group relative inline-flex">
      <button type="button" className="btn px-2" onClick={onClick}>
        {children}
        <span className="sr-only">{label}</span>
      </button>
      <span
        aria-hidden
        className="pointer-events-none absolute top-full right-0 z-10 mt-1.5 hidden whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 sm:block dark:bg-slate-700"
      >
        {label}
      </span>
    </span>
  );
}

function MaximizeIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5"
    >
      <path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3" />
    </svg>
  );
}

function MinimizeIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5"
    >
      <path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3" />
    </svg>
  );
}

function PrinterIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5"
    >
      <path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="7" rx="1" />
    </svg>
  );
}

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
  const [fitZoom, setFitZoom] = useState(true);
  const [tool, setTool] = useState<'move' | 'pick'>('move');
  const [dragging, setDragging] = useState(false);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [hover, setHover] = useState<Cell | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [prevPattern, setPrevPattern] = useState(pattern);
  const viewerRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);

  const floss = useMemo(() => flossList(pattern, colors), [pattern, colors]);
  const stitches = floss.reduce((acc, f) => acc + f.count, 0);

  const fit = useCallback(() => {
    if (scrollRef.current) setCell(fitCell(scrollRef.current.clientWidth, cols));
  }, [cols]);

  useLayoutEffect(() => {
    if (!fitZoom || !scrollRef.current) return;
    const observer = new ResizeObserver(fit);
    observer.observe(scrollRef.current);
    fit();
    return () => observer.disconnect();
  }, [fit, fitZoom]);

  if (pattern !== prevPattern) {
    setPrevPattern(pattern);
    setHighlight(null);
    setHover(null);
  }

  useEffect(() => {
    if (!dragging) return;
    // Tracked on the window rather than with pointer capture, which the browser
    // can release mid-drag, so panning survives the pointer leaving the viewer.
    function move(e: PointerEvent) {
      const drag = dragRef.current;
      const viewport = scrollRef.current;
      if (!drag || !viewport || drag.pointerId !== e.pointerId) return;
      viewport.scrollLeft = drag.left + drag.x - e.clientX;
      viewport.scrollTop = drag.top + drag.y - e.clientY;
    }
    function end(e: PointerEvent) {
      if (dragRef.current?.pointerId !== e.pointerId) return;
      dragRef.current = null;
      setDragging(false);
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [dragging]);

  useEffect(() => {
    function onChange() {
      setFullscreen(document.fullscreenElement === viewerRef.current);
    }
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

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
            {cols} wide × {rows} tall · {stitches.toLocaleString()} stitches · {floss.length}{' '}
            {floss.length === 1 ? 'color' : 'colors'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b-2 border-ink/5 px-3 py-2 dark:border-white/5 print:hidden">
          <select
            aria-label="Display"
            className="btn"
            value={mode}
            onChange={(e) => setMode(e.target.value as DisplayMode)}
          >
            {MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          <div
            role="group"
            aria-label="Pattern tool"
            className="inline-flex rounded-lg border-2 border-ink/10 p-0.5 dark:border-white/10"
          >
            {(['move', 'pick'] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={tool === id}
                onClick={() => setTool(id)}
                className={classNames(
                  'rounded-md px-2.5 py-1 text-sm transition',
                  tool === id
                    ? 'bg-ink text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 hover:text-ink dark:text-slate-300 dark:hover:text-white',
                )}
              >
                {id === 'move' ? 'Move' : 'Pick color'}
              </button>
            ))}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Zoom"
              className="btn tabular-nums"
              value={fitZoom ? 'fit' : cell}
              onChange={(e) => {
                const value = e.target.value;
                setFitZoom(value === 'fit');
                if (value === 'fit') fit();
                else setCell(Number(value));
              }}
            >
              <option value="fit">Fit</option>
              {ZOOM_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {Math.round((level / 16) * 100)}%
                </option>
              ))}
            </select>
            <IconButton
              label={fullscreen ? 'Exit full screen' : 'Full screen'}
              onClick={toggleFullscreen}
            >
              {fullscreen ? <MinimizeIcon /> : <MaximizeIcon />}
            </IconButton>
            <IconButton label="Print" onClick={() => window.print()}>
              <PrinterIcon />
            </IconButton>
          </div>
        </div>

        <div
          ref={scrollRef}
          className={classNames(
            'viewer-scroll max-h-[80vh] overflow-auto print:max-h-none print:overflow-visible',
            tool === 'move' && (dragging ? 'cursor-grabbing' : 'cursor-grab'),
          )}
          style={{ touchAction: tool === 'move' ? 'none' : 'auto' }}
          onPointerDown={(e) => {
            if (tool !== 'move' || !e.isPrimary || e.button !== 0) return;
            const viewport = e.currentTarget;
            dragRef.current = {
              pointerId: e.pointerId,
              x: e.clientX,
              y: e.clientY,
              left: viewport.scrollLeft,
              top: viewport.scrollTop,
            };
            setDragging(true);
            setHover(null);
            e.preventDefault();
          }}
        >
          <div className="flex w-max min-w-full justify-center p-4 print:w-full print:p-0">
            <PatternGrid
              pattern={pattern}
              colors={colors}
              cell={cell}
              mode={mode}
              highlight={highlight}
              hover={hover}
              onHover={(c) => {
                if (!dragRef.current) setHover(c);
              }}
              onPick={
                tool === 'pick'
                  ? (symbol) => setHighlight((h) => (h === symbol ? null : symbol))
                  : undefined
              }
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
              {tool === 'move'
                ? 'Drag to move around the pattern. Choose Pick color to highlight a stitch color.'
                : 'Click or tap a stitch to highlight every stitch of that color.'}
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
