import { Compass } from 'lucide-react';
import { Link } from 'react-router';

/**
 * Fallback 404 screen for unknown client paths.
 */
export default function NotFoundPage() {
  return (
    <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4">
      <div className="glass-panel w-full max-w-md rounded-2xl p-8 text-center">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#7C5CFF]/15 text-[#7C5CFF]">
          <Compass className="h-5 w-5" />
        </div>
        <h1 className="text-xl font-semibold text-white">Page not found</h1>
        <p className="mt-2 text-sm text-zinc-400">
          The route you requested does not exist in CodeAtlas.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center justify-center rounded-xl bg-[#7C5CFF] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#6D4AFF]"
        >
          Return home
        </Link>
      </div>
    </main>
  );
}
