import { Show, UserButton } from '@clerk/react';
import { Compass, ArrowRight } from 'lucide-react';
import { Link, useLocation } from 'react-router';

/**
 * Global dark glassmorphic navigation bar.
 */
export default function Navbar() {
  const location = useLocation();
  const isAppRoute = location.pathname.startsWith('/app');

  return (
    <header className="sticky top-0 z-40 border-b border-white/8 bg-[#090A0F]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-zinc-100 transition-opacity hover:opacity-90"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#7C5CFF]/40 bg-[#7C5CFF]/15 text-[#7C5CFF]">
            <Compass className="h-5 w-5" />
          </span>
          <span className="text-base font-semibold tracking-tight">CodeAtlas</span>
        </Link>

        <nav aria-label="Main navigation" className="flex items-center gap-3">
          <Link
            to="/s/sample-mern-demo"
            className="hidden rounded-lg px-3 py-2 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/5 hover:text-white sm:inline-flex"
          >
            Live demo
          </Link>

          <Show when="signed-out">
            <Link
              to="/sign-in"
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/5 hover:text-white"
            >
              Sign in
            </Link>
            <Link
              to="/sign-up"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C5CFF] px-4 py-2 text-sm font-medium text-white shadow-lg shadow-[#7C5CFF]/25 transition hover:bg-[#6D4AFF]"
            >
              Get started
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Show>

          <Show when="signed-in">
            {!isAppRoute && (
              <Link
                to="/app"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3.5 py-2 text-sm font-medium text-zinc-100 transition hover:border-[#7C5CFF]/50 hover:bg-[#7C5CFF]/15"
              >
                Open workspace
                <ArrowRight className="h-4 w-4 text-[#7C5CFF]" />
              </Link>
            )}
            <UserButton />
          </Show>
        </nav>
      </div>
    </header>
  );
}
