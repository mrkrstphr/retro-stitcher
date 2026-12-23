import { Link } from 'react-router';
import { accentStyle } from '../catalog';
import Thumbnail from './Thumbnail';

/** Card for a system or game, previewed with a mosaic of its characters. */
export default function CollectionCard({
  to,
  title,
  subtitle,
  systemId,
  previews,
}: {
  to: string;
  title: string;
  subtitle: string;
  systemId: string;
  previews: Array<string | null>;
}) {
  const tiles = Array.from({ length: 4 }, (_, i) => previews[i]);

  return (
    <Link
      to={to}
      style={accentStyle(systemId)}
      className="card flex flex-col overflow-hidden transition-colors hover:border-(--accent)"
    >
      <div className="h-2 bg-(--accent)" />
      <div className="grid grid-cols-4 gap-1.5 border-b-2 border-ink/5 p-3 dark:border-white/5">
        {tiles.map((src, i) =>
          src !== undefined ? (
            <Thumbnail
              key={i}
              src={src}
              className="aspect-square w-full p-1"
            />
          ) : (
            <div key={i} className="aspect-square" />
          ),
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-pixel text-lg leading-tight">{title}</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
      </div>
    </Link>
  );
}
