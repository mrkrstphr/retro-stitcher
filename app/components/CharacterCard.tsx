import { Link } from 'react-router';
import type { CharacterEntry } from '../catalog';
import { accentStyle, cleanImage } from '../catalog';
import SystemBadge from './SystemBadge';
import Thumbnail from './Thumbnail';

export default function CharacterCard({
  entry,
  showGame = false,
}: {
  entry: CharacterEntry;
  showGame?: boolean;
}) {
  const count = entry.variants.length;

  return (
    <Link
      to={entry.url}
      style={accentStyle(entry.system.id)}
      className="card flex flex-col overflow-hidden transition-colors hover:border-(--accent)"
    >
      <div className="relative aspect-square border-b-2 border-ink/5 p-5 dark:border-white/5">
        <Thumbnail src={cleanImage(entry)} className="size-full" />
        {showGame && <SystemBadge systemId={entry.system.id} className="absolute left-2 top-2" />}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <h3 className="font-semibold leading-snug">{entry.title}</h3>
        {showGame && (
          <p className="line-clamp-1 text-sm text-slate-500 dark:text-slate-400">
            {entry.game.title}
          </p>
        )}
        <p className="mt-auto pt-2 text-xs text-slate-500 dark:text-slate-400">
          {count} {count === 1 ? 'pattern' : 'patterns'} · {entry.colors}{' '}
          {entry.colors === 1 ? 'color' : 'colors'} · up to {entry.width}×{entry.height}
        </p>
      </div>
    </Link>
  );
}
