import { useState } from 'react';
import { Show, UserButton } from '@clerk/react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { scrollToTarget } from '../hooks/useSmoothScroll';

const NAV_LINKS = [
  { label: 'Capabilities', hash: '#features', href: '/#features' },
  { label: 'Live Trace', hash: '#demo-flow', href: '/#demo-flow' },
  { label: 'Live Demo', to: '/s/sample-mern-demo' },
];

/**
 * Architectural header matching the crisp white QDT top bar on marketing routes
 * and matte obsidian on dark IDE/graph workspace routes.
 */
export default function Navbar() {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isHomeRoute = location.pathname === '/';
  const isAppRoute = location.pathname.startsWith('/app');
  const isDarkWorkspace = !isHomeRoute;

  const headerTone = isDarkWorkspace
    ? 'border-white/8 bg-[#101213]/90 text-zinc-100'
    : 'border-zinc-200/90 bg-white/95 text-[#111315]';

  const linkTone = isDarkWorkspace
    ? 'text-zinc-300 hover:text-[#67E8F9]'
    : 'text-zinc-600 hover:text-[#111315]';

  const ctaTone = isDarkWorkspace
    ? 'border border-white/20 bg-white/[0.04] text-white hover:border-[#67E8F9]/60'
    : 'border border-zinc-300 bg-white text-[#111315] hover:border-[#111315]';

  function handleSectionNav(e, item) {
    setMobileOpen(false);
    if (isHomeRoute && item.hash) {
      e.preventDefault();
      scrollToTarget(item.hash);
    }
  }

  return (
    <header className={`sticky top-0 z-40 border-b backdrop-blur-xl transition-colors ${headerTone}`}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          to="/"
          onClick={(e) => {
            setMobileOpen(false);
            if (isHomeRoute) {
              e.preventDefault();
              scrollToTarget(0);
            }
          }}
          className="flex items-center gap-3 transition-opacity hover:opacity-85"
        >
          <span className="font-display text-lg font-bold tracking-tight uppercase sm:text-xl">
            CODEATLAS
          </span>
          <span
            className={`hidden border-l pl-3 text-[11px] leading-tight sm:inline-block ${
              isDarkWorkspace
                ? 'border-white/15 text-zinc-400'
                : 'border-zinc-300 text-zinc-500'
            }`}
          >
            Codebase Maps
            <br />
            &amp; Flow Traces
          </span>
        </Link>

        {/* Clean concise nav items */}
        <nav aria-label="Main navigation" className="hidden items-center gap-7 md:flex">
          {NAV_LINKS.map((item) =>
            item.to ? (
              <Link
                key={item.label}
                to={item.to}
                className={`text-xs font-medium transition-colors ${linkTone}`}
              >
                {item.label}
              </Link>
            ) : (
              <a
                key={item.label}
                href={item.href}
                onClick={(e) => handleSectionNav(e, item)}
                className={`text-xs font-medium transition-colors ${linkTone}`}
              >
                {item.label}
              </a>
            )
          )}
        </nav>

        <div className="flex items-center gap-2.5">
          <Show when="signed-out">
            <Link
              to="/sign-in"
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition ${ctaTone}`}
            >
              <span>Sign in</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Show>

          <Show when="signed-in">
            {!isAppRoute && (
              <Link
                to="/app"
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition ${ctaTone}`}
              >
                <span>Workspace</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
            <UserButton />
          </Show>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className={`inline-flex items-center justify-center rounded-lg border p-2 transition md:hidden ${
              isDarkWorkspace
                ? 'border-white/15 bg-white/5 text-zinc-200'
                : 'border-zinc-300 bg-zinc-50 text-zinc-800'
            }`}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className={`border-t px-4 py-4 md:hidden ${
            isDarkWorkspace
              ? 'border-white/10 bg-[#101213] text-zinc-200'
              : 'border-zinc-200 bg-white text-[#111315]'
          }`}
        >
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((item) =>
              item.to ? (
                <Link
                  key={item.label}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium transition hover:bg-black/5 dark:hover:bg-white/5"
                >
                  {item.label}
                </Link>
              ) : (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={(e) => handleSectionNav(e, item)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium transition hover:bg-black/5 dark:hover:bg-white/5"
                >
                  {item.label}
                </a>
              )
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
