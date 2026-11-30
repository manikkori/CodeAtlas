import { useEffect, useState } from 'react';
import { Show } from '@clerk/react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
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
    lineRange: 'L14-L18',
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
    lineRange: 'L6-L9',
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
    lineRange: 'L12-L17',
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
    lineRange: 'L4-L8',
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
    lineRange: 'L16-L19',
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
    to: '/s/sample-mern-demo?tab=architecture',
    featured: false,
  },
  {
    title: 'Animated Flow Player',
    description:
      'Trace deterministic request and response packets step by step with synchronized Monaco line highlights.',
    icon: GitMerge,
    to: '/s/sample-mern-demo?tab=flows',
    featured: false,
  },
  {
    title: 'AI Q&A & Guided Tour',
    description:
      'Ask how any feature works or play a 6-8 step project trailer backed by strict graph and line-number verification.',
    icon: Compass,
    to: '/s/sample-mern-demo?tour=1',
    featured: true,
  },
  {
    title: 'Blast Radius, ER, API & Health',
    description:
      'Inspect reverse-dependency impact, schema relations, unprotected mutation routes, circular imports, and complexity metrics.',
    icon: Radar,
    to: '/s/sample-mern-demo?tab=blast',
    featured: false,
  },
  {
    title: 'Interview Prep & 60s Pitch',
    description:
      'Practice 10 code-grounded technical questions with answer hints, difficulty filters, and a one-click jump to code.',
    icon: GraduationCap,
    to: '/s/sample-mern-demo?tab=overview',
    featured: false,
  },
  {
    title: 'Share, Embed & Export',
    description:
      'Toggle private/public share links with optional code hiding, embed iframes safely, or export PNG, SVG, and ARCHITECTURE.md.',
    icon: Share2,
    to: '/s/sample-mern-demo?tab=storyboards',
    featured: false,
  },
];

function PearlTorus({ className = '' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 120 120" className={className} fill="none">
      <defs>
        <radialGradient id="pearlTorusGrad" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#D7DFEB" />
          <stop offset="100%" stopColor="#7C889E" />
        </radialGradient>
      </defs>
      <path
        d="M60 18C34 18 14 35.5 14 58C14 80.5 34 98 60 98C86 98 106 80.5 106 58C106 35.5 86 18 60 18ZM60 40C72.5 40 82 47.5 82 58C82 68.5 72.5 76 60 76C47.5 76 38 68.5 38 58C38 47.5 47.5 40 60 40Z"
        fill="url(#pearlTorusGrad)"
      />
    </svg>
  );
}

function PearlDot({ className = '' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 40" className={className} fill="none">
      <defs>
        <radialGradient id="pearlDotGrad" cx="32%" cy="28%" r="70%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="60%" stopColor="#D5DEE9" />
          <stop offset="100%" stopColor="#7E8A9F" />
        </radialGradient>
      </defs>
      <circle cx="20" cy="20" r="16" fill="url(#pearlDotGrad)" />
    </svg>
  );
}

/**
 * Focused CodeAtlas Landing Page styled in the WaveNet ink-navy + ice-cyan editorial aesthetic.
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

  const handlePrevDemo = () => {
    setPlaying(false);
    setStepIdx((prev) => (prev === 0 ? DEMO_FLOW_STEPS.length - 1 : prev - 1));
  };

  const handleNextDemo = () => {
    setPlaying(false);
    setStepIdx((prev) => (prev + 1) % DEMO_FLOW_STEPS.length);
  };

  return (
    <main className="overflow-hidden bg-[#111322] text-zinc-100">
      {/* HERO SECTION (Topographic Contour Navy + Reference Display Typography) */}
      <section className="topo-contour-bg relative border-b border-white/8 px-4 pt-14 pb-16 sm:px-6 lg:pt-20 lg:pb-24">
        <PearlTorus className="pointer-events-none absolute top-8 left-4 hidden h-14 w-14 opacity-85 drop-shadow-xl sm:block lg:top-12 lg:left-14" />
        <PearlDot className="pointer-events-none absolute top-8 right-6 h-5 w-5 opacity-80 sm:right-16 sm:h-6 sm:w-6" />

        <div className="mx-auto max-w-5xl">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between"
          >
            <div>
              <h1 className="font-display text-4xl font-bold tracking-tight text-white uppercase sm:text-6xl lg:text-[4.25rem] lg:leading-[1.04]">
                YOUR{' '}
                <span
                  aria-label="O"
                  className="mx-0.5 inline-block h-[0.64em] w-[1.35em] -translate-y-[0.06em] rounded-full border-[3.5px] border-white align-middle sm:border-[5px]"
                />
                NE
                <span className="mt-1 block">
                  <span className="font-light italic text-zinc-200">CODE </span>
                  <span className="text-[#7EE6F8]">ATLAS</span>
                </span>
              </h1>

              <p className="mt-5 max-w-xl border-l-2 border-[#7EE6F8]/60 pl-4 text-sm leading-relaxed text-zinc-300 sm:text-base">
                Upload a folder, ZIP archive, or GitHub URL and trace every request and response across React pages, Express routes, controllers, and MongoDB schemas with synchronized code walkthroughs.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 lg:shrink-0 lg:pb-1">
              <Link
                to="/s/sample-mern-demo"
                className="inline-flex items-center gap-2 rounded-lg bg-[#7EE6F8] px-5 py-2.5 text-xs font-semibold tracking-wider text-[#111322] uppercase shadow-lg shadow-[#7EE6F8]/20 transition hover:bg-[#5FD9EE]"
              >
                <Play className="h-3.5 w-3.5" />
                Try live demo
              </Link>

              <Show when="signed-out">
                <Link
                  to="/sign-up"
                  className="wave-hairline-btn inline-flex items-center gap-3 rounded-lg px-5 py-2.5 text-xs font-medium tracking-wider text-white uppercase"
                >
                  <span>Get started</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#7EE6F8]" />
                </Link>
              </Show>

              <Show when="signed-in">
                <Link
                  to="/app"
                  className="wave-hairline-btn inline-flex items-center gap-3 rounded-lg px-5 py-2.5 text-xs font-medium tracking-wider text-white uppercase"
                >
                  <span>Open workspace</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#7EE6F8]" />
                </Link>
              </Show>
            </div>
          </motion.div>

          {/* HARDCODED ANIMATED LOGIN-FLOW DEMO */}
          <motion.section
            id="demo-flow"
            aria-label="Animated login flow preview"
            initial={reducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.08 }}
            className="glass-panel mt-12 rounded-2xl p-5 sm:p-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-xs font-semibold tracking-wider text-zinc-200 uppercase">
                  Live Trace: POST /api/auth/login
                </span>
                <span
                  className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                    isResponse
                      ? 'border-[#7EE6F8]/40 bg-[#7EE6F8]/14 text-[#7EE6F8]'
                      : 'border-[#7C5CFF]/45 bg-[#7C5CFF]/18 text-[#C4B5FD]'
                  }`}
                >
                  {activeStep.tone}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="hidden items-center gap-3 text-xs sm:flex">
                  <span className="inline-flex items-center gap-1.5 text-zinc-300">
                    <span className="h-2 w-2 rounded-full bg-[#7C5CFF]" />
                    Request
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-zinc-300">
                    <span className="h-2 w-2 rounded-full bg-[#7EE6F8]" />
                    Response
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handlePrevDemo}
                  aria-label="Previous step"
                  className="rounded-lg border border-white/12 bg-white/[0.04] p-1.5 text-zinc-200 transition hover:border-[#7EE6F8]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  aria-label={playing ? 'Pause flow demo' : 'Play flow demo'}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white transition hover:border-[#7EE6F8]"
                >
                  {playing ? (
                    <>
                      <Pause className="h-3.5 w-3.5 text-[#7EE6F8]" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 text-[#7EE6F8]" />
                      Play
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleNextDemo}
                  aria-label="Next step"
                  className="rounded-lg border border-white/12 bg-white/[0.04] p-1.5 text-zinc-200 transition hover:border-[#7EE6F8]"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* 6 interactive pipeline nodes */}
            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {DEMO_FLOW_STEPS.map((step, idx) => {
                const Icon = step.icon;
                const active = idx === stepIdx;
                const resp = step.tone === 'response';

                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setStepIdx(idx);
                    }}
                    aria-current={active ? 'step' : undefined}
                    className={`relative flex flex-col items-start rounded-xl border px-3 py-3 text-left transition ${
                      active
                        ? resp
                          ? 'border-[#7EE6F8] bg-[#7EE6F8]/14 shadow-lg shadow-[#7EE6F8]/15'
                          : 'border-[#7C5CFF] bg-[#7C5CFF]/18 shadow-lg shadow-[#7C5CFF]/20'
                        : 'border-white/10 bg-white/[0.025] hover:border-white/25'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <Icon
                        className={`h-4 w-4 ${
                          resp ? 'text-[#7EE6F8]' : 'text-[#A78BFA]'
                        }`}
                      />
                      <span className="font-mono text-[10px] text-zinc-400">
                        0{idx + 1}
                      </span>
                    </div>
                    <span className="mt-2 font-mono text-[10px] uppercase text-zinc-400">
                      {step.kind}
                    </span>
                    <span className="mt-0.5 w-full truncate text-xs font-semibold text-white">
                      {step.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Synchronized Narration + Code Preview */}
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0D0F1C]/90 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[#7EE6F8]">
                    Step {stepIdx + 1} / {DEMO_FLOW_STEPS.length}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-300">
                    <FileCode2 className="h-3.5 w-3.5 text-[#7EE6F8]" />
                    {activeStep.file}:{activeStep.lineRange}
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-zinc-200">
                  {activeStep.narration}
                </p>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0D0F1C] p-3.5 font-mono text-xs leading-relaxed">
                {activeStep.code.map((line, lineIdx) => (
                  <div
                    key={`${activeStep.id}-line-${lineIdx}`}
                    className={`rounded px-2 py-0.5 ${
                      lineIdx === 1 || lineIdx === 2
                        ? isResponse
                          ? 'border-l-2 border-[#7EE6F8] bg-[#7EE6F8]/12 text-white'
                          : 'border-l-2 border-[#7C5CFF] bg-[#7C5CFF]/14 text-white'
                        : 'text-zinc-400'
                    }`}
                  >
                    {line}
                  </div>
                ))}
              </div>
            </div>
          </motion.section>
        </div>
      </section>

      {/* FEATURES SECTION (WaveNet Bento Cards matching clean original 6 CodeAtlas features) */}
      <section
        id="features"
        aria-labelledby="features-heading"
        className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:py-20"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2
              id="features-heading"
              className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl"
            >
              Everything built for reading{' '}
              <span className="font-light italic text-[#7EE6F8]">real</span> codebases
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-zinc-300">
              Static AST parsing stays 100% deterministic and offline-safe; Groq AI layers on grounded walkthroughs, tours, and interview practice.
            </p>
          </div>

          <Link
            to="/s/sample-mern-demo"
            className="wave-hairline-btn inline-flex shrink-0 items-center gap-3 self-start rounded-md px-4 py-2 text-[11px] font-medium tracking-[0.12em] text-white uppercase sm:self-auto"
          >
            <span>Open Demo</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#7EE6F8]" />
          </Link>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feat, idx) => {
            const Icon = feat.icon;
            if (feat.featured) {
              return (
                <motion.div
                  key={feat.title}
                  initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.2, delay: Math.min(idx * 0.04, 0.2) }}
                >
                  <Link
                    to={feat.to}
                    className="cyan-glow-card group flex h-full flex-col justify-between rounded-xl p-6 text-[#111322] transition hover:-translate-y-0.5"
                  >
                    <div className="flex items-start justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#111322]/20 bg-[#111322]/10 text-[#111322]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/85 text-[#111322] shadow-sm transition-transform group-hover:translate-x-0.5">
                        <ArrowRight className="h-4 w-4" />
                      </span>
                    </div>
                    <div className="mt-6">
                      <h3 className="font-display text-base font-semibold text-[#111322]">
                        {feat.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed font-medium text-[#111322]/80">
                        {feat.description}
                      </p>
                    </div>
                  </Link>
                </motion.div>
              );
            }

            return (
              <motion.div
                key={feat.title}
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.2, delay: Math.min(idx * 0.04, 0.2) }}
              >
                <Link
                  to={feat.to}
                  className="glass-panel group flex h-full flex-col justify-between rounded-xl p-6 transition hover:border-[#7EE6F8]/50"
                >
                  <div className="flex items-start justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-zinc-200 transition group-hover:border-[#7EE6F8]/45 group-hover:text-[#7EE6F8]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <ArrowRight className="h-4 w-4 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#7EE6F8]" />
                  </div>
                  <div className="mt-6">
                    <h3 className="font-display text-base font-semibold text-white">
                      {feat.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                      {feat.description}
                    </p>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* CLEAN COMPACT ICE-SLATE FOOTER */}
      <footer className="bg-[#E4E9EF] px-4 py-8 text-[#111322] sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="font-display text-sm tracking-wider uppercase">
              <span className="font-light text-slate-600">CODE</span>
              <span className="font-bold text-[#111322]">ATLAS</span>
            </span>
            <span className="text-slate-600">
              Static Analysis + Interactive Architecture Explorer
            </span>
          </div>
          <div className="flex items-center gap-5 font-medium text-slate-700">
            <Link to="/s/sample-mern-demo" className="hover:text-[#111322]">
              Live Demo
            </Link>
            <Link to="/app" className="hover:text-[#111322]">
              Workspace
            </Link>
            <Link to="/sign-in" className="hover:text-[#111322]">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
