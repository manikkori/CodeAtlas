import { useEffect, useState } from 'react';
import { Show } from '@clerk/react';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Compass,
  Database,
  FileCode2,
  GitBranch,
  GitMerge,
  GraduationCap,
  Layers,
  Network,
  Pause,
  Play,
  Radar,
  Route,
  Server,
  Share2,
  Terminal,
} from 'lucide-react';
import { Link } from 'react-router';
import { useReducedMotion } from '../hooks/useReducedMotion';

const DEMO_FLOW_STEPS = [
  {
    id: 'page',
    label: 'LoginPage',
    kind: 'Page',
    tone: 'request',
    icon: Layers,
    file: 'client/src/pages/LoginPage.jsx',
    lineRange: 'L14-L28',
    narration: 'React component LoginPage submits email and password from the login form.',
    code: [
      '14  async function handleSubmit(e) {',
      '15    e.preventDefault();',
      '16    const data = await loginUser({ email, password });',
      '17    setToken(data.token);',
      '18  }',
    ],
  },
  {
    id: 'api',
    label: 'POST /api/auth/login',
    kind: 'API Call',
    tone: 'request',
    icon: Terminal,
    file: 'client/src/api/authApi.js',
    lineRange: 'L6-L10',
    narration: 'Axios dispatches POST /api/auth/login with JSON credentials to the Express API.',
    code: [
      '6   export async function loginUser(payload) {',
      '7     const res = await api.post("/api/auth/login", payload);',
      '8     return res.data;',
      '9   }',
    ],
  },
  {
    id: 'route',
    label: '/api/auth/login',
    kind: 'Express Route',
    tone: 'request',
    icon: Route,
    file: 'server/src/routes/authRoutes.js',
    lineRange: 'L7-L8',
    narration: 'Express router matches POST /api/auth/login and invokes the login controller.',
    code: [
      '6   const router = express.Router();',
      '7   router.post("/login", login);',
      '8   router.post("/register", register);',
    ],
  },
  {
    id: 'controller',
    label: 'authController.login',
    kind: 'Controller',
    tone: 'request',
    icon: Server,
    file: 'server/src/controllers/authController.js',
    lineRange: 'L12-L21',
    narration: 'Controller verifies user credentials and prepares a signed JWT session token.',
    code: [
      '12  export async function login(req, res) {',
      '13    const { email, password } = req.body;',
      '14    const user = await User.findOne({ email });',
      '15    if (!user) return res.status(401).json({ error: "Invalid" });',
      '16    return res.json({ token: signToken(user._id), user });',
      '17  }',
    ],
  },
  {
    id: 'model',
    label: 'User Schema',
    kind: 'Model',
    tone: 'response',
    icon: GitBranch,
    file: 'server/src/models/User.js',
    lineRange: 'L4-L11',
    narration: 'Mongoose User model queries MongoDB users collection and returns the matched user.',
    code: [
      '4   const userSchema = new mongoose.Schema({',
      '5     email: { type: String, required: true, unique: true },',
      '6     passwordHash: { type: String, required: true },',
      '7     name: { type: String, required: true },',
      '8   });',
    ],
  },
  {
    id: 'collection',
    label: 'users (200 OK)',
    kind: 'Collection',
    tone: 'response',
    icon: Database,
    file: 'server/src/controllers/authController.js',
    lineRange: 'L16-L17',
    narration: 'Response flows back through Express to LoginForm with the authenticated user and token.',
    code: [
      '16  return res.json({',
      '17    token: signToken(user._id),',
      '18    user: { id: user._id, email: user.email, name: user.name },',
      '19  });',
    ],
  },
];

const FEATURES = [
  {
    title: 'Architecture Lanes',
    description:
      'Auto-organized React Flow lanes from UI pages and API calls down through Express routes, middleware, controllers, and Mongoose models.',
    icon: Network,
    accent: 'text-[#7C5CFF]',
  },
  {
    title: 'Animated Flow Player',
    description:
      'Trace deterministic request (violet) and response (cyan) packets step by step with synchronized Monaco line highlights.',
    icon: GitMerge,
    accent: 'text-[#22D3EE]',
  },
  {
    title: 'AI Q&A & Guided Tour',
    description:
      'Ask how any feature works or play a 6-8 step project trailer backed by strict graph & line-number verification.',
    icon: Compass,
    accent: 'text-[#7C5CFF]',
  },
  {
    title: 'Blast Radius, ER, API & Health',
    description:
      'Inspect reverse-dependency impact, schema relations, unprotected mutation routes, circular imports, and complexity metrics.',
    icon: Radar,
    accent: 'text-[#22D3EE]',
  },
  {
    title: 'Interview Prep & 60s Pitch',
    description:
      'Practice 10 code-grounded technical questions with answer hints, difficulty filters, and a one-click jump to code.',
    icon: GraduationCap,
    accent: 'text-[#7C5CFF]',
  },
  {
    title: 'Share, Embed & Export',
    description:
      'Toggle private/public share links with optional code hiding, embed iframes safely, or export PNG, SVG, and ARCHITECTURE.md.',
    icon: Share2,
    accent: 'text-[#22D3EE]',
  },
];

/**
 * Phase 8 Landing page with hardcoded animated login-flow demo and instant demo CTA.
 */
export default function LandingPage() {
  const reducedMotion = useReducedMotion();
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing || reducedMotion) return undefined;
    const timer = setInterval(() => {
      setStepIdx((prev) => (prev + 1) % DEMO_FLOW_STEPS.length);
    }, 1850);
    return () => clearInterval(timer);
  }, [playing, reducedMotion]);

  const activeStep = DEMO_FLOW_STEPS[stepIdx];
  const isResponse = activeStep.tone === 'response';

  return (
    <main className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 flex justify-center blur-3xl"
      >
        <div className="h-80 w-[44rem] rounded-full bg-gradient-to-tr from-[#7C5CFF]/25 via-[#7C5CFF]/10 to-[#22D3EE]/20" />
      </div>

      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-4 pt-16 pb-12 sm:px-6 lg:pt-24">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mx-auto max-w-3xl text-center"
        >
          <div className="glass-panel-subtle mb-6 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-zinc-200">
            <Activity className="h-3.5 w-3.5 text-[#22D3EE]" />
            <span>Interactive MERN Codebase Intelligence</span>
          </div>

          <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-6xl">
            Turn any MERN codebase into a{' '}
            <span className="bg-gradient-to-r from-[#7C5CFF] to-[#22D3EE] bg-clip-text text-transparent">
              living architecture map
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-zinc-300 sm:text-lg">
            Upload a folder, ZIP archive, or GitHub URL and trace every request and response across React pages, Express routes, controllers, and MongoDB schemas with synchronized code walkthroughs.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
            <Link
              to="/s/sample-mern-demo"
              className="inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-6 py-3 text-sm font-medium text-white shadow-lg shadow-[#7C5CFF]/30 transition hover:bg-[#6D4AFF]"
            >
              <Play className="h-4 w-4" />
              Try live demo
            </Link>

            <Show when="signed-out">
              <Link
                to="/sign-up"
                className="glass-panel inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-medium text-zinc-100 transition hover:border-white/25 hover:text-white"
              >
                Create free account
                <ArrowRight className="h-4 w-4 text-[#22D3EE]" />
              </Link>
              <Link
                to="/sign-in"
                className="rounded-xl px-4 py-3 text-sm font-medium text-zinc-300 transition hover:text-white"
              >
                Sign in
              </Link>
            </Show>

            <Show when="signed-in">
              <Link
                to="/app"
                className="glass-panel inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-medium text-zinc-100 transition hover:border-white/25 hover:text-white"
              >
                Open workspace
                <ArrowRight className="h-4 w-4 text-[#22D3EE]" />
              </Link>
            </Show>
          </div>
        </motion.div>

        {/* Hardcoded Animated Login Flow Demo */}
        <motion.section
          aria-label="Animated login flow preview"
          initial={reducedMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08 }}
          className="glass-panel mx-auto mt-14 max-w-5xl rounded-2xl p-5 sm:p-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-xs font-semibold tracking-wider text-zinc-200 uppercase">
                Live Trace Preview: POST /api/auth/login
              </span>
              <span
                className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                  isResponse
                    ? 'border-[#22D3EE]/40 bg-[#22D3EE]/12 text-[#22D3EE]'
                    : 'border-[#7C5CFF]/45 bg-[#7C5CFF]/15 text-[#C4B5FD]'
                }`}
              >
                {activeStep.tone}
              </span>
            </div>

            <div className="flex items-center gap-4">
              <div className="hidden items-center gap-3 text-xs sm:flex">
                <span className="inline-flex items-center gap-1.5 text-zinc-300">
                  <span className="h-2 w-2 rounded-full bg-[#7C5CFF]" />
                  Request
                </span>
                <span className="inline-flex items-center gap-1.5 text-zinc-300">
                  <span className="h-2 w-2 rounded-full bg-[#22D3EE]" />
                  Response
                </span>
              </div>

              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? 'Pause flow demo' : 'Play flow demo'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-100 transition hover:border-[#7C5CFF]/50"
              >
                {playing ? (
                  <>
                    <Pause className="h-3.5 w-3.5 text-[#22D3EE]" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 text-[#7C5CFF]" />
                    Play
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Interactive 6-node pipeline */}
          <div className="relative mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {DEMO_FLOW_STEPS.map((step, idx) => {
              const Icon = step.icon;
              const isCurrent = idx === stepIdx;
              const resp = step.tone === 'response';
              const accentRing = resp
                ? 'border-[#22D3EE] bg-[#22D3EE]/12 shadow-lg shadow-[#22D3EE]/20'
                : 'border-[#7C5CFF] bg-[#7C5CFF]/15 shadow-lg shadow-[#7C5CFF]/25';

              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setStepIdx(idx);
                  }}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`relative flex flex-col items-center justify-center gap-1.5 rounded-xl border px-3 py-3.5 text-center transition ${
                    isCurrent
                      ? accentRing
                      : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                  }`}
                >
                  {isCurrent && !reducedMotion && (
                    <motion.span
                      aria-hidden="true"
                      layoutId="hero-flow-pulse"
                      className={`pointer-events-none absolute -inset-1 rounded-xl border ${
                        resp ? 'border-[#22D3EE]/60' : 'border-[#7C5CFF]/60'
                      }`}
                      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    />
                  )}
                  <Icon
                    className={`h-4 w-4 ${
                      resp ? 'text-[#22D3EE]' : 'text-[#7C5CFF]'
                    }`}
                  />
                  <span className="font-mono text-[10px] uppercase text-zinc-400">
                    {step.kind}
                  </span>
                  <span className="w-full truncate text-xs font-medium text-white">
                    {step.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Synchronized Narration + Code Preview */}
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#090A0F]/90 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[#22D3EE]">
                  Step {stepIdx + 1} / {DEMO_FLOW_STEPS.length}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-300">
                  <FileCode2 className="h-3.5 w-3.5 text-[#7C5CFF]" />
                  {activeStep.file}:{activeStep.lineRange}
                </span>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-zinc-200">
                {activeStep.narration}
              </p>
            </div>

            <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#090A0F] p-3.5 font-mono text-xs leading-relaxed">
              {activeStep.code.map((line, lineIdx) => (
                <div
                  key={`${activeStep.id}-line-${lineIdx}`}
                  className={`rounded px-2 py-0.5 ${
                    lineIdx === 1 || lineIdx === 2
                      ? isResponse
                        ? 'border-l-2 border-[#22D3EE] bg-[#22D3EE]/10 text-zinc-100'
                        : 'border-l-2 border-[#7C5CFF] bg-[#7C5CFF]/12 text-zinc-100'
                      : 'text-zinc-400'
                  }`}
                >
                  {line}
                </div>
              ))}
            </div>
          </div>
        </motion.section>
      </section>

      {/* Features Section */}
      <section aria-labelledby="features-heading" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 id="features-heading" className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Everything built for reading real codebases fast
          </h2>
          <p className="mt-2.5 text-sm text-zinc-300 sm:text-base">
            Static AST parsing stays 100% deterministic and offline-safe; Groq AI layers on grounded walkthroughs, tours, and interview practice.
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <motion.article
                key={feat.title}
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.2, delay: Math.min(idx * 0.04, 0.2) }}
                className="glass-panel rounded-2xl p-5"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5">
                  <Icon className={`h-5 w-5 ${feat.accent}`} />
                </span>
                <h3 className="mt-4 text-base font-semibold text-white">
                  {feat.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                  {feat.description}
                </p>
              </motion.article>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/8 bg-[#0B0D14] px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 text-xs text-zinc-300">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-[#7C5CFF]" />
            <span className="font-medium text-white">CodeAtlas</span>
            <span className="text-zinc-400">Static Analysis + Interactive Architecture Explorer</span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/s/sample-mern-demo" className="hover:text-white">
              Live Demo
            </Link>
            <Link to="/app" className="hover:text-white">
              Workspace
            </Link>
            <Link to="/sign-in" className="hover:text-white">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
