import { useMemo } from 'react';
import type { ColorMap, Pattern } from '../types';
import { hexFor, rowRuns } from '../patternUtils';

export default function PatternThumb({
  pattern,
  colors,
  className,
}: {
  pattern: Pattern;
  colors: ColorMap;
  className?: string;
}) {
  const rows = pattern.pattern.length;
  const cols = pattern.pattern[0].length;
  const size = Math.max(rows, cols);
  const ox = (size - cols) / 2;
  const oy = (size - rows) / 2;

  const rects = useMemo(
    () =>
      pattern.pattern.flatMap((row, r) =>
        rowRuns(row).map((run) => (
          <rect
            key={`${r}-${run.start}`}
            x={run.start + ox}
            y={r + oy}
            width={run.length}
            height={1}
            fill={hexFor(colors, pattern, run.symbol) ?? 'transparent'}
          />
        )),
      ),
    [pattern, colors, ox, oy],
  );

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={className}
      aria-hidden
    >
      {rects}
    </svg>
  );
}
