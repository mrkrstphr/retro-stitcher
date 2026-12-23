import { asset } from '../data';
import { classNames } from '../lib';

/** A character render, or a stand-in when the character has no render yet. */
export default function Thumbnail({
  src,
  alt = '',
  className,
}: {
  src: string | null;
  alt?: string;
  className?: string;
}) {
  if (!src) {
    return (
      <div
        className={classNames(
          'grid place-items-center font-pixel text-3xl text-slate-300 dark:text-slate-600',
          className,
        )}
        aria-hidden
      >
        ?
      </div>
    );
  }
  return (
    <img
      src={asset(src)}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={classNames('object-contain pixelated', className)}
    />
  );
}
