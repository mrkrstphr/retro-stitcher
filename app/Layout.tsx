import { isRouteErrorResponse, Link, NavLink, Outlet } from 'react-router';
import type { Route } from './+types/Layout';
import RespImage from './components/RespImage';
import SearchBox from './components/SearchBox';
import { BASE_PATH } from './config';
import { classNames } from './lib';

function navClass({ isActive }: { isActive: boolean }) {
  return classNames(
    'rounded-lg px-3 py-1.5 text-sm font-medium transition',
    isActive
      ? 'bg-ink text-white dark:bg-white dark:text-slate-900'
      : 'text-slate-600 hover:bg-ink/5 hover:text-ink dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white',
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 btn"
      >
        Skip to content
      </a>
      <header className="z-30 sm:sticky sm:top-0 border-b-2 border-ink/10 bg-paper/90 backdrop-blur dark:border-white/10 dark:bg-slate-950/85 print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-6">
          <Link to="/" className="shrink-0" aria-label="RetroStitcher home">
            <RespImage
              alt="RetroStitcher"
              src="/logo.svg"
              srcDark="/logo-dark.svg"
              className="h-9"
            />
          </Link>
          <nav aria-label="Main" className="flex items-center gap-1">
            <NavLink to="/browse" className={navClass}>
              Browse
            </NavLink>
            <NavLink to="/about" className={navClass}>
              About
            </NavLink>
          </nav>
          <SearchBox className="w-full sm:ml-auto sm:w-72" />
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 print:p-0">
        {children}
      </main>

      <footer className="border-t-2 border-ink/10 dark:border-white/10 print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-slate-500 sm:px-6 dark:text-slate-400">
          <p className="flex items-center gap-2">
            <img src={`${BASE_PATH}/favicon.svg`} alt="" className="size-6" />
            <span className="font-pixel text-base text-ink dark:text-slate-100">RetroStitcher</span>
          </p>
          <nav aria-label="Footer" className="flex gap-4">
            <Link to="/browse" className="hover:text-ink dark:hover:text-white">
              Browse patterns
            </Link>
            <Link to="/about" className="hover:text-ink dark:hover:text-white">
              About
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

export default function Layout() {
  return (
    <Shell>
      <Outlet />
    </Shell>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  if (!notFound) console.error(error);

  return (
    <Shell>
      <div className="mx-auto max-w-lg py-16 text-center">
        <p className="font-pixel text-6xl text-orange-500">{notFound ? '404' : 'Oops'}</p>
        <h1 className="mt-4 text-2xl font-semibold">
          {notFound ? 'That pattern wandered off.' : 'Something went wrong.'}
        </h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          {notFound
            ? "We couldn't find the page you were looking for."
            : 'Try reloading the page. If it keeps happening, the pattern data may be broken.'}
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/" className="btn">
            Go home
          </Link>
          <Link to="/browse" className="btn-primary">
            Browse patterns
          </Link>
        </div>
      </div>
    </Shell>
  );
}
