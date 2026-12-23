import { useState } from 'react';

const FABRICS = [
  { label: '11-count Aida', count: 11 },
  { label: '14-count Aida', count: 14 },
  { label: '16-count Aida', count: 16 },
  { label: '18-count Aida', count: 18 },
  { label: '28-count evenweave (over 2)', count: 14 },
  { label: '32-count linen (over 2)', count: 16 },
];
const MARGIN_IN = 3;

const inches = (n: number) => n.toFixed(1);
const cm = (n: number) => (n * 2.54).toFixed(1);

export default function SizeCalculator({ width, height }: { width: number; height: number }) {
  const [fabric, setFabric] = useState(FABRICS[1].label);
  const count = FABRICS.find((f) => f.label === fabric)?.count ?? 14;
  const w = width / count;
  const h = height / count;

  return (
    <section aria-labelledby="size-heading" className="card p-4 print:hidden">
      <h2 id="size-heading" className="font-pixel text-lg">
        Finished size
      </h2>
      <label className="mt-3 block text-sm">
        <span className="text-slate-500 dark:text-slate-400">Fabric</span>
        <select
          value={fabric}
          onChange={(e) => setFabric(e.target.value)}
          className="mt-1 block w-full rounded-lg border-2 border-ink/10 bg-white px-2 py-1.5 dark:border-white/10 dark:bg-slate-800"
        >
          {FABRICS.map((f) => (
            <option key={f.label}>{f.label}</option>
          ))}
        </select>
      </label>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-slate-500 dark:text-slate-400">Design</dt>
        <dd className="tabular-nums">
          {inches(w)} × {inches(h)} in{' '}
          <span className="text-slate-500 dark:text-slate-400">
            ({cm(w)} × {cm(h)} cm)
          </span>
        </dd>
        <dt className="text-slate-500 dark:text-slate-400">Cut fabric</dt>
        <dd className="tabular-nums">
          {inches(w + MARGIN_IN * 2)} × {inches(h + MARGIN_IN * 2)} in{' '}
          <span className="text-slate-500 dark:text-slate-400">
            ({cm(w + MARGIN_IN * 2)} × {cm(h + MARGIN_IN * 2)} cm)
          </span>
        </dd>
      </dl>
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
        Cut size includes {MARGIN_IN} in of spare fabric on every side for framing or a hoop.
      </p>
    </section>
  );
}
