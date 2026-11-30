import { Compass } from 'lucide-react';
import { Link } from 'react-router';

/**
 * Fallback 404 screen for unknown client paths.
 */
export default function NotFoundPage() {
  return (
    <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4">
      <div className="qdt-dark-card w-full max-w-md rounded-2xl p-8 text-center">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-[#67E8F9]/30 bg-[#67E8F9]/12 text-[#67E8F9]">
          <Compass className="h-5 w-5" />
        </div>
        <h1 className="text-xl font-semibold text-white">404 — Page not found</h1>
        <p className="mt-2 text-sm text-zinc-300">
          The route you requested does not exist in CodeAtlas.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#101213] transition hover:bg-[#67E8F9]"
          >
            Return home
          </Link>
          <Link
            to="/s/sample-mern-demo"
            className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-5 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-[#67E8F9]/50 hover:text-white"
          >
            Try live demo
          </Link>
        </div>
      </div>
    </main>
  );
}
