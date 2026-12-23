import { Link } from 'react-router';
import { accentStyle, systemTheme, systemUrl } from '../catalog';
import { classNames } from '../lib';

export default function SystemBadge({
  systemId,
  link = false,
  className,
}: {
  systemId: string;
  link?: boolean;
  className?: string;
}) {
  const classes = classNames(
    'inline-block rounded-md bg-(--accent) px-2 py-0.5 font-pixel text-xs leading-5 text-white',
    link && 'hover:brightness-110',
    className,
  );
  const label = systemTheme(systemId).short;

  return link ? (
    <Link to={systemUrl(systemId)} className={classes} style={accentStyle(systemId)}>
      {label}
    </Link>
  ) : (
    <span className={classes} style={accentStyle(systemId)}>
      {label}
    </span>
  );
}
