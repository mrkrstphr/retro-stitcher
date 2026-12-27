import { useMemo } from 'react';
import type { ColorMap, Pattern } from '../types';
import { getTextColor } from '../lib';
import { hexFor, rowRuns } from '../patternUtils';

export type DisplayMode = 'both' | 'color' | 'symbol';
export type Cell = { r: number; c: number };

export type PatternGridProps = {
  pattern: Pattern;
  colors: ColorMap;
  cell: number;
  mode: DisplayMode;
  highlight: string | null;
  hover: Cell | null;
  onHover: (cell: Cell | null) => void;
  onPick?: (symbol: string | null) => void;
};

const DIM = 0.15;

export default function PatternGrid({
  pattern,
  colors,
  cell,
  mode,
  highlight,
  hover,
  onHover,
  onPick,
}: PatternGridProps) {
  const rows = pattern.pattern.length;
  const cols = pattern.pattern[0].length;
  const pad = Math.max(20, Math.round(cell * 1.75));
  const gridW = cols * cell;
  const gridH = rows * cell;
  const width = gridW + pad * 2;
  const height = gridH + pad * 2;
  const showSymbols = mode !== 'color' && cell >= 8;

  // Memoized so hover updates only redraw the outline, not thousands of cells.
  const body = useMemo(() => {
    const fills: React.ReactNode[] = [];
    const symbols: React.ReactNode[] = [];
    const textColors = new Map<string, string>();

    pattern.pattern.forEach((row, r) => {
      for (const run of rowRuns(row)) {
        const hex = hexFor(colors, pattern, run.symbol);
        if (!hex) continue;
        const dimmed = highlight !== null && run.symbol !== highlight;
        if (mode !== 'symbol') {
          fills.push(
            <rect
              key={`f${r}-${run.start}`}
              x={run.start * cell}
              y={r * cell}
              width={run.length * cell}
              height={cell}
              fill={hex}
              opacity={dimmed ? DIM : 1}
            />,
          );
        } else if (run.symbol === highlight) {
          fills.push(
            <rect
              key={`f${r}-${run.start}`}
              x={run.start * cell}
              y={r * cell}
              width={run.length * cell}
              height={cell}
              fill="#fde047"
            />,
          );
        }
      }

      if (!showSymbols) return;
      row.forEach((symbol, c) => {
        const hex = symbol ? hexFor(colors, pattern, symbol) : undefined;
        if (!hex) return;
        if (!textColors.has(hex)) textColors.set(hex, getTextColor(hex));
        const dimmed = highlight !== null && symbol !== highlight;
        symbols.push(
          <text
            key={`s${r}-${c}`}
            x={c * cell + cell / 2}
            y={r * cell + cell / 2}
            fill={
              mode !== 'symbol'
                ? textColors.get(hex)
                : symbol === highlight
                  ? '#1f1d1a' // dark text on the yellow highlight in either theme
                  : 'currentColor'
            }
            opacity={dimmed ? 0.25 : 1}
          >
            {symbol}
          </text>,
        );
      });
    });

    const thin: string[] = [];
    const thick: string[] = [];
    for (let c = 0; c <= cols; c++) {
      (c % 10 === 0 || c === cols ? thick : thin).push(`M${c * cell} 0V${gridH}`);
    }
    for (let r = 0; r <= rows; r++) {
      (r % 10 === 0 || r === rows ? thick : thin).push(`M0 ${r * cell}H${gridW}`);
    }

    const labelSize = Math.min(14, Math.max(9, cell * 0.6));
    const labels: React.ReactNode[] = [];
    for (let c = 10; c <= cols; c += 10) {
      labels.push(
        <text key={`lc${c}`} x={c * cell} y={-pad / 2}>
          {c}
        </text>,
      );
    }
    for (let r = 10; r <= rows; r += 10) {
      labels.push(
        <text key={`lr${r}`} x={-pad / 2} y={r * cell}>
          {r}
        </text>,
      );
    }

    // Center markers: cross stitchers usually start from the middle of the design.
    const m = Math.max(4, Math.min(8, cell * 0.45));
    const cx = gridW / 2;
    const cy = gridH / 2;
    const markers = [
      `${cx - m},${gridH + 3 + m * 1.6} ${cx + m},${gridH + 3 + m * 1.6} ${cx},${gridH + 3}`,
      `${gridW + 3 + m * 1.6},${cy - m} ${gridW + 3 + m * 1.6},${cy + m} ${gridW + 3},${cy}`,
    ];

    return (
      <>
        <g shapeRendering="crispEdges">{fills}</g>
        {symbols.length > 0 && (
          <g
            fontSize={cell * 0.68}
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
            className="text-ink dark:text-slate-100 print:text-black"
            style={{ pointerEvents: 'none' }}
          >
            {symbols}
          </g>
        )}
        <g
          className="text-ink dark:text-slate-300 print:text-black"
          fill="none"
          stroke="currentColor"
        >
          <path
            d={thin.join('')}
            strokeOpacity={cell < 8 ? 0.12 : 0.25}
            strokeWidth={1}
            shapeRendering="crispEdges"
          />
          <path d={thick.join('')} strokeOpacity={0.75} strokeWidth={2} />
        </g>
        <g
          fontSize={labelSize}
          textAnchor="middle"
          dominantBaseline="central"
          fill="currentColor"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          {labels}
        </g>
        <g fill="#f97316">
          {markers.map((points) => (
            <polygon key={points} points={points} />
          ))}
        </g>
      </>
    );
  }, [pattern, colors, cell, mode, highlight, showSymbols, rows, cols, gridW, gridH, pad]);

  function locate(e: React.PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const scale = box.width / width;
    const c = Math.floor(((e.clientX - box.left) / scale - pad) / cell);
    const r = Math.floor(((e.clientY - box.top) / scale - pad) / cell);
    return r >= 0 && c >= 0 && r < rows && c < cols ? { r, c } : null;
  }

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${pattern.title}: ${cols} by ${rows} stitch chart`}
      className="block max-w-none select-none text-slate-500 dark:text-slate-400 print:h-auto print:max-h-[85vh] print:w-full print:text-slate-700"
      style={{ cursor: onPick ? 'crosshair' : 'inherit' }}
      onPointerMove={(e) => onHover(locate(e))}
      onPointerLeave={() => onHover(null)}
      onClick={(e) => {
        if (!onPick) return;
        const at = locate(e);
        const symbol = at ? pattern.pattern[at.r][at.c] : '';
        onPick(symbol && symbol in pattern.colorMap ? symbol : null);
      }}
    >
      <g transform={`translate(${pad} ${pad})`}>
        {body}
        {hover && (
          <rect
            x={hover.c * cell}
            y={hover.r * cell}
            width={cell}
            height={cell}
            fill="none"
            stroke="#f97316"
            strokeWidth={2}
            pointerEvents="none"
          />
        )}
      </g>
    </svg>
  );
}
