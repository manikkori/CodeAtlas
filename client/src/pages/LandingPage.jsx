import { Show } from '@clerk/react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Database,
  GitBranch,
  Layers,
  Route,
  Server,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { Link } from 'react-router';

const PIPELINE_STEPS = [
  { label: 'Page', icon: Layers, tone: 'request' },
  { label: 'API Call', icon: Terminal, tone: 'request' },
  { label: 'Route', icon: Route, tone: 'request' },
  { label: 'Controller', icon: Server, tone: 'request' },
  { label: 'Model', icon: GitBranch, tone: 'response' },
  { label: 'Collection', icon: Database, tone: 'response' },
];

/**
 * Phase 0 landing page placeholder introducing CodeAtlas.
 */
export default function LandingPage() {
  return (
    <main className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 flex justify-center blur-3xl"
      >
        <div className="h-80 w-[44rem] rounded-full bg-gradient-to-tr from-[#7C5CFF]/25 via-[#7C5CFF]/10 to-[#22D3EE]/20" />
      </div>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="mx-auto max-w-3xl text-center"
        >
          <div className="glass-panel-subtle mb-6 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-zinc-300">
            <ShieldCheck className="h-3.5 w-3.5 text-[#7C5CFF]" />
            <span>Phase 0 Foundation Ready</span>
          </div>

          <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-6xl">
            Turn any MERN codebase into a{' '}
            <span className="bg-gradient-to-r from-[#7C5CFF] to-[#22D3EE] bg-clip-text text-transparent">
              living architecture map
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
            Upload a JavaScript or MERN project and trace every request and
            response across React pages, API calls, Express routes, controllers,
            and MongoDB collections with synchronized code walkthroughs.
          </p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <Show when="signed-out">
              <Link
                to="/sign-up"
                className="inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-6 py-3 text-sm font-medium text-white shadow-lg shadow-[#7C5CFF]/25 transition hover:bg-[#6D4AFF]"
              >
                Create account
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/sign-in"
                className="glass-panel inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-medium text-zinc-200 transition hover:border-white/20 hover:text-white"
              >
                Sign in
              </Link>
            </Show>

            <Show when="signed-in">
              <Link
                to="/app"
                className="inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-6 py-3 text-sm font-medium text-white shadow-lg shadow-[#7C5CFF]/25 transition hover:bg-[#6D4AFF]"
              >
                Open workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Show>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1 }}
          className="glass-panel mx-auto mt-16 max-w-4xl rounded-2xl p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-4">
            <span className="font-mono text-xs text-zinc-400">
              ARCHITECTURE TRACE PREVIEW
            </span>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 text-zinc-300">
                <span className="h-2 w-2 rounded-full bg-[#7C5CFF]" />
                Request path
              </span>
              <span className="inline-flex items-center gap-1.5 text-zinc-300">
                <span className="h-2 w-2 rounded-full bg-[#22D3EE]" />
                Response path
              </span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
            {PIPELINE_STEPS.map((step) => {
              const Icon = step.icon;
              const isResponse = step.tone === 'response';
              return (
                <div
                  key={step.label}
                  className="glass-panel-subtle flex flex-col items-center justify-center gap-2 rounded-xl px-3 py-4 text-center"
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                      isResponse
                        ? 'border-[#22D3EE]/35 bg-[#22D3EE]/12 text-[#22D3EE]'
                        : 'border-[#7C5CFF]/35 bg-[#7C5CFF]/15 text-[#7C5CFF]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="font-mono text-xs font-medium text-zinc-200">
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </motion.div>
      </section>
    </main>
  );
}
