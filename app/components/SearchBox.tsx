import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { classNames } from '../lib';

export default function SearchBox({ className }: { className?: string }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const onBrowse = pathname === '/browse';
  const currentQuery = onBrowse ? (params.get('q') ?? '') : '';
  const [value, setValue] = useState(currentQuery);
  const [prevQuery, setPrevQuery] = useState(currentQuery);
  const inputRef = useRef<HTMLInputElement>(null);

  if (currentQuery !== prevQuery) {
    setPrevQuery(currentQuery);
    setValue(currentQuery);
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const typing = target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
      if (e.key === '/' && !typing) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next = new URLSearchParams(onBrowse ? params : undefined);
    if (value.trim()) next.set('q', value.trim());
    else next.delete('q');
    const search = next.toString();
    navigate(`/browse${search ? `?${search}` : ''}`);
    inputRef.current?.blur();
  }

  return (
    <form role="search" onSubmit={onSubmit} className={classNames('relative', className)}>
      <label htmlFor="site-search" className="sr-only">
        Search patterns
      </label>
      <svg
        aria-hidden
        viewBox="0 0 20 20"
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
      >
        <path
          fill="currentColor"
          d="M8.5 3a5.5 5.5 0 1 0 3.3 9.9l3.65 3.65a.75.75 0 1 0 1.06-1.06l-3.65-3.65A5.5 5.5 0 0 0 8.5 3Zm-4 5.5a4 4 0 1 1 8 0 4 4 0 0 1-8 0Z"
        />
      </svg>
      <input
        ref={inputRef}
        id="site-search"
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Search elements, games…"
        className="peer w-full rounded-full border-2 border-ink/10 bg-white py-1.5 pl-9 pr-9 text-sm outline-none placeholder:text-slate-400 focus:border-orange-500 dark:border-white/10 dark:bg-slate-900"
      />
      <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-ink/15 px-1.5 text-xs text-slate-400 peer-focus:hidden sm:block dark:border-white/15">
        /
      </kbd>
    </form>
  );
}
