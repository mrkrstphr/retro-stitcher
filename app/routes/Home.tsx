import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { BrowserTitle } from '~/components/BrowserTitle';
import CharacterCard from '~/components/CharacterCard';
import CollectionCard from '~/components/CollectionCard';
import Thumbnail from '~/components/Thumbnail';
import { characterEntries, countPatterns, featured, systemCharacters, systemUrl } from '~/catalog';
import type { CharacterEntry } from '~/catalog';
import { classNames } from '~/lib';
import { useCatalog } from '~/hooks/useRootData';

const STEPS = [
  {
    title: 'Pick a sprite',
    body: 'Browse by system, game, or element, or search for the one you grew up with.',
  },
  {
    title: 'Gather your floss',
    body: 'Every chart lists its DMC colors with a stitch count for each, ready to copy as a shopping list.',
  },
  {
    title: 'Print and stitch',
    body: 'Print the chart, or zoom in on screen and highlight one color at a time while you work.',
  },
];

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <dt className="text-sm text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="font-pixel text-3xl">{value}</dd>
    </div>
  );
}

/** The hero's embroidery hoop, crossfading through featured sprites one at a time. */
function Hoop({ sprites }: { sprites: CharacterEntry[] }) {
  const [index, setIndex] = useState(0);
  const count = sprites.length;

  useEffect(() => {
    if (count < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const id = setInterval(() => setIndex((i) => (i + 1) % count), 3000);
    return () => clearInterval(id);
  }, [count]);

  return (
    <div className="relative mx-auto w-full max-w-sm" aria-hidden>
      <div className="absolute -top-4 left-1/2 z-10 h-7 w-12 -translate-x-1/2 rounded-md border-2 border-amber-900/30 bg-amber-700" />
      <div className="aspect-square rounded-full border-[14px] border-amber-600 bg-white p-[17%] shadow-[inset_0_0_0_5px_rgb(120_53_15/0.25),8px_8px_0_0_rgb(31_29_26/0.1)] [background-image:radial-gradient(rgb(0_0_0/0.08)_1px,transparent_1.2px)] [background-size:8px_8px]">
        <div className="relative size-full">
          {sprites.map((entry, i) => (
            <Thumbnail
              key={entry.key}
              src={entry.preview}
              className={classNames(
                'absolute inset-0 size-full transition-opacity duration-500',
                i === index ? 'opacity-100' : 'opacity-0',
              )}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  const catalog = useCatalog();
  const characters = characterEntries(catalog);
  const highlights = featured(catalog, 8);
  const hoop = highlights.slice(0, 4);

  return (
    <>
      <BrowserTitle />

      <section className="grid items-center gap-10 pb-12 md:grid-cols-[1.2fr_1fr]">
        <div>
          <h1 className="font-pixel text-4xl leading-tight sm:text-5xl">
            Retro game sprites, <span className="text-orange-500">ready to stitch.</span>
          </h1>
          <p className="mt-4 max-w-xl text-lg text-slate-600 dark:text-slate-300">
            Free cross stitch patterns of classic video game sprites, each with a DMC floss list,
            stitch counts, and a printable chart.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/browse" className="btn-primary">
              Browse all patterns
            </Link>
            <Link to="/about" className="btn-secondary">
              About the project
            </Link>
          </div>
          <dl className="mt-10 grid max-w-md grid-cols-3 gap-4">
            <Stat value={countPatterns(characters)} label="Patterns" />
            <Stat value={characters.length} label="Elements" />
            <Stat
              value={catalog.systems.reduce((acc, s) => acc + s.games.length, 0)}
              label="Games"
            />
          </dl>
        </div>

        <Hoop sprites={hoop} />
      </section>

      <section aria-labelledby="systems-heading" className="py-8">
        <h2 id="systems-heading" className="mb-4 font-pixel text-2xl">
          Pick a system
        </h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {catalog.systems.map((system) => {
            const chars = systemCharacters(system);
            return (
              <CollectionCard
                key={system.id}
                to={systemUrl(system.id)}
                systemId={system.id}
                title={system.title}
                subtitle={`${system.games.length} ${system.games.length === 1 ? 'game' : 'games'} · ${chars.length} elements · ${countPatterns(chars)} patterns`}
                previews={featured({ systems: [system] }, 4).map((c) => c.preview)}
              />
            );
          })}
        </div>
      </section>

      <section aria-labelledby="featured-heading" className="py-8">
        <div className="mb-4 flex items-end justify-between gap-4">
          <h2 id="featured-heading" className="font-pixel text-2xl">
            Featured elements
          </h2>
          <Link to="/browse" className="link text-sm">
            See all {characters.length}
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {highlights.map((entry) => (
            <CharacterCard key={entry.key} entry={entry} showGame />
          ))}
        </div>
      </section>

      <section aria-labelledby="how-heading" className="py-8">
        <h2 id="how-heading" className="mb-4 font-pixel text-2xl">
          How it works
        </h2>
        <ol className="grid gap-5 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="card p-5">
              <span className="font-pixel text-3xl text-orange-500">{i + 1}</span>
              <h3 className="mt-2 font-semibold">{step.title}</h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
