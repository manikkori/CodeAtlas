import { useState } from 'react';
import { Show, UserButton } from '@clerk/react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { Link, useLocation } from 'react-router';

const NAV_LINKS = [
  { label: 'Services', href: '/#capabilities' },
  { label: 'Workflow', href: '/#demo-flow' },
  { label: 'Insights', href: '/#insights' },
  { label: 'Live Demo', to: '/s/sample-mern-demo' },
  { label: 'FAQ', href: '/#faq' },
];

/**
 * Clean editorial navigation bar matching the dark ink-navy WaveNet header rhythm.
 */
export default function Navbar() {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isAppRoute = location.pathname.startsWith('/app');

  return (
    <header className="sticky top-0 z-40 border-b border-white/8 bg-[#111322]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="font-display flex items-center gap-2 text-lg tracking-wider text-white uppercase transition-opacity hover:opacity-90"
        >
          <span className="inline-block h-2 w-2 rounded-full bg-[#7EE6F8]" />
          <span>
            <span className="font-light text-zinc-300">CODE</span>
            <span className="font-bold text-white">ATLAS</span>
          </span>
        </Link>

        {/* Centered clean micro-uppercase navigation links */}
        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-6 md:flex"
        >
          {NAV_LINKS.map((item) =>
            item.to ? (
              <Link
                key={item.label}
                to={item.to}
                className="text-[11px] font-medium tracking-[0.14em] text-zinc-300 uppercase transition-colors hover:text-[#7EE6F8]"
              >
                {item.label}
              </Link>
            ) : (
              <a
                key={item.label}
                href={item.href}
                className="text-[11px] font-medium tracking-[0.14em] text-zinc-300 uppercase transition-colors hover:text-[#7EE6F8]"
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
              className="wave-hairline-btn inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-[11px] font-medium tracking-[0.12em] text-white uppercase"
            >
              Sign in
            </Link>
          </Show>

          <Show when="signed-in">
            {!isAppRoute && (
              <Link
                to="/app"
                className="wave-hairline-btn inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-[11px] font-medium tracking-[0.12em] text-white uppercase"
              >
                Workspace
                <ArrowRight className="h-3.5 w-3.5 text-[#7EE6F8]" />
              </Link>
            )}
            <UserButton />
          </Show>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="inline-flex items-center justify-center rounded-md border border-white/15 bg-white/4 p-2 text-zinc-200 transition hover:border-[#7EE6F8]/60 md:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Responsive mobile nav drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-white/10 bg-[#111322]/98 px-4 py-4 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((item) =>
              item.to ? (
                <Link
                  key={item.label}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-xs font-medium tracking-[0.12em] text-zinc-200 uppercase transition hover:bg-white/6 hover:text-[#7EE6F8]"
                >
                  {item.label}
                </Link>
              ) : (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-xs font-medium tracking-[0.12em] text-zinc-200 uppercase transition hover:bg-white/6 hover:text-[#7EE6F8]"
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
