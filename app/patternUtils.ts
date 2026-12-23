import type { ColorMap, Pattern } from './types';
import { getTextColor } from './lib';

export type FlossEntry = {
  symbol: string;
  id: string;
  name: string;
  hex: string;
  text: string;
  count: number;
};

export function hexFor(colors: ColorMap, pattern: Pattern, symbol: string): string | undefined {
  const id = pattern.colorMap[symbol];
  return id ? colors[id]?.hex.trim() : undefined;
}

export function flossList(pattern: Pattern, colors: ColorMap): FlossEntry[] {
  const counts = new Map<string, number>();
  for (const row of pattern.pattern) {
    for (const symbol of row) {
      if (symbol) counts.set(symbol, (counts.get(symbol) ?? 0) + 1);
    }
  }
  return Object.entries(pattern.colorMap)
    .filter(([symbol]) => counts.has(symbol))
    .map(([symbol, id]) => {
      const hex = colors[id]?.hex.trim() ?? '#ff00ff';
      return {
        symbol,
        id,
        name: colors[id]?.name ?? 'Unknown color',
        hex,
        text: getTextColor(hex),
        count: counts.get(symbol) ?? 0,
      };
    });
}

/** Splits a row into runs of the same symbol so long stretches draw as one rectangle. */
export function rowRuns(row: string[]) {
  const runs: Array<{ symbol: string; start: number; length: number }> = [];
  let start = 0;
  for (let c = 1; c <= row.length; c++) {
    if (c === row.length || row[c] !== row[start]) {
      if (row[start]) runs.push({ symbol: row[start], start, length: c - start });
      start = c;
    }
  }
  return runs;
}
