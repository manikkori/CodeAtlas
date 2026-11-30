import { useEffect, useState } from 'react';
import { Show } from '@clerk/react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Compass,
  Database,
  FileArchive,
  Folder,
  GitBranch,
  GitMerge,
  GraduationCap,
  Layers,
  Network,
  Radar,
  Route,
  Server,
  Terminal,
} from 'lucide-react';
import { Link } from 'react-router';
import DotPatternArt from '../components/DotPatternArt';
import DotWaveCanvas from '../components/DotWaveCanvas';
import LiveTraceVisualizer from '../components/LiveTraceVisualizer';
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
    kind: 'Route',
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
    kind: 'Response',
    tone: 'response',
    icon: Database,
    file: 'server/src/controllers/authController.js',
    lineRange: 'L16-L19',
    narration: 'Response flows back through Express to LoginPage with the authenticated session payload.',
    code: [
      '16  return res.json({',
      '17    token: signToken(user._id),',
      '18    user: { id: user._id, email: user.email, name: user.name },',
      '19  });',
    ],
  },
];

const FEATURE_CARDS = [
  {
    num: '001',
    title: 'Architecture Lane Map',
    description:
      'Auto-arranged React Flow lanes from UI pages and API calls down to Express routes, controllers, and Mongoose collections.',
    art: 'orbital',
    to: '/s/sample-mern-demo?tab=architecture',
    icon: Network,
  },
  {
    num: '002',
    title: 'Animated Flow Player',
    description:
      'Watch request and response packets travel node-to-node while Monaco highlights the exact active source lines.',
    art: 'grid',
    to: '/s/sample-mern-demo?tab=flows',
    icon: GitMerge,
  },
  {
    num: '003',
    title: 'AI Q&A & Guided Tour',
    description:
      'Ask how features work or play a grounded 6-8 step project trailer backed by strict graph and line verification.',
    art: 'spiral',
    to: '/s/sample-mern-demo?tour=1',
    icon: Compass,
  },
  {
    num: '004',
    title: 'Blast Radius & Health',
    description:
      'Trace upstream impact when modifying a model or file, spot circular imports, unused files, and complexity hotspots.',
    art: 'layers',
    to: '/s/sample-mern-demo?tab=blast',
    icon: Radar,
  },
  {
    num: '005',
    title: 'Data Model & API Map',
    description:
      'Inspect Mongoose schema relations as interactive ER tables alongside endpoint middleware security audits.',
    art: 'orbital',
    to: '/s/sample-mern-demo?tab=data-model',
    icon: Database,
  },
  {
    num: '006',
    title: 'Interview Prep & Export',
    description:
      'Generate 10 code-grounded questions + a 60s pitch, share read-only links or embeds, and export PNG/SVG or ARCHITECTURE.md.',
    art: 'grid',
    to: '/s/sample-mern-demo?tab=storyboards',
    icon: GraduationCap,
  },
];

function SilkWaveArtwork() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 560 320"
      className="h-full w-full object-cover opacity-90"
      fill="none"
    >
      <defs>
        <linearGradient id="silkBeamA" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#13171A" stopOpacity="0" />
          <stop offset="50%" stopColor="#8CC7D4" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#E6F4F7" stopOpacity="0.8" />
        </linearGradient>
        <linearGradient id="silkBeamB" x1="20%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#5DA7B6" stopOpacity="0.1" />
          <stop offset="55%" stopColor="#94A3B8" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#101213" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M-30 280C120 190 210 60 380 40C480 28 540 80 590 20"
        stroke="url(#silkBeamA)"
        strokeWidth="44"
        strokeLinecap="round"
      />
      <path
        d="M20 330C170 210 250 130 430 100C520 85 570 120 600 95"
        stroke="url(#silkBeamB)"
        strokeWidth="28"
        strokeLinecap="round"
      />
      <path
        d="M-10 210C140 160 270 190 420 95C500 45 550 55 585 35"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.5"
      />
    </svg>
  );
}

/**
 * Landing page modeled after the crisp QDT split hero, dark dot-matrix showcase carousel,
 * interactive live request/response trace section, and minimalist dark footer.
 */
export default function LandingPage() {
  const reducedMotion = useReducedMotion();
  const [featurePage, setFeaturePage] = useState(0); // 0 -> 001..003, 1 -> 004..006
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing || reducedMotion) return undefined;
    const timer = setInterval(() => {
      setStepIdx((prev) => (prev + 1) % DEMO_FLOW_STEPS.length);
    }, 1750);
    return () => clearInterval(timer);
  }, [playing, reducedMotion]);

  const visibleFeatures =
    featurePage === 0 ? FEATURE_CARDS.slice(0, 3) : FEATURE_CARDS.slice(3, 6);

  const handlePrevDemo = () => {
    setPlaying(false);
    setStepIdx((prev) => (prev === 0 ? DEMO_FLOW_STEPS.length - 1 : prev - 1));
  };

  const handleNextDemo = () => {
    setPlaying(false);
    setStepIdx((prev) => (prev + 1) % DEMO_FLOW_STEPS.length);
  };

  function scrollToTop() {
    window.scrollTo({
      top: 0,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }

  return (
    <main className="bg-white text-[#111315]">
      {/* =====================================================================
          SECTION 1: SPLIT QDT HERO (Animated Dot-Wave Dark Top + Clean White Bottom)
          ===================================================================== */}
      <section aria-label="Introduction">
        {/* Top Animated Dot-Wave Canvas */}
        <div className="relative h-[260px] w-full overflow-hidden bg-[#0D1113] sm:h-[330px] lg:h-[370px]">
          <DotWaveCanvas className="absolute inset-0" />

          <div className="pointer-events-none relative z-10 mx-auto flex h-full max-w-6xl flex-col justify-between px-4 py-6 sm:px-6 sm:py-8">
            {/* Subtle top breadcrumb line matching QDT top left */}
            <div className="flex items-center justify-between text-[11px] font-medium text-zinc-300/90">
              <span className="font-mono tracking-wide">/ Static Analysis Engine</span>
              <span className="hidden font-mono text-zinc-300/80 sm:inline">
                AST · Express · React · Mongoose
              </span>
            </div>

            {/* Bottom overlay caption + white icon chips */}
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
              <p className="max-w-sm text-xl leading-snug font-normal tracking-tight text-white sm:text-3xl">
                Interactive clarity for dynamic codebases.
              </p>

              <div className="pointer-events-auto flex flex-col items-start gap-2 sm:items-end">
                <span className="text-[11px] font-medium text-zinc-300">
                  Import Any Source
                </span>
                <div className="flex items-center gap-2">
                  {[
                    { icon: Folder, label: 'Folder' },
                    { icon: FileArchive, label: 'ZIP' },
                    { icon: GitBranch, label: 'GitHub' },
                  ].map((src) => {
                    const SrcIcon = src.icon;
                    return (
                      <Link
                        key={src.label}
                        to="/app"
                        title={`Import via ${src.label}`}
                        aria-label={`Import via ${src.label}`}
                        className="flex h-8 w-8 items-center justify-center rounded-md bg-white text-[#111315] shadow-sm transition hover:bg-[#67E8F9]"
                      >
                        <SrcIcon className="h-4 w-4" />
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Clean White Architectural Split Headline Strip */}
        <div className="border-b border-zinc-200 bg-white px-4 py-10 sm:px-6 sm:py-14">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="max-w-3xl"
            >
              <p className="text-xs font-medium text-zinc-500">
                Inspect · Trace · Understand
              </p>
              <h1 className="font-display mt-2 text-3xl font-normal tracking-tight text-[#111315] sm:text-5xl lg:leading-[1.1]">
                CodeAtlas: Interactive Architecture Maps &amp; Flow Walkthroughs.
              </h1>
              <p className="mt-4 text-sm text-zinc-600 sm:text-base">
                Static AST analysis built for developers who want to understand real full-stack repositories in minutes.
              </p>
            </motion.div>

            <div className="flex flex-wrap items-center gap-3 lg:shrink-0">
              <Link
                to="/s/sample-mern-demo"
                className="inline-flex items-center gap-2.5 rounded-lg bg-[#111315] px-5 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#23272B]"
              >
                <span>Try Live Demo</span>
                <ArrowRight className="h-4 w-4 text-[#67E8F9]" />
              </Link>

              <Show when="signed-out">
                <Link
                  to="/sign-up"
                  className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-5 py-3 text-sm font-medium text-[#111315] transition hover:border-[#111315]"
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Show>

              <Show when="signed-in">
                <Link
                  to="/app"
                  className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-5 py-3 text-sm font-medium text-[#111315] transition hover:border-[#111315]"
                >
                  <span>Open Workspace</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Show>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: ESSENTIAL CODEATLAS CAPABILITIES (Dark Matte Carousel 001–006)
          ===================================================================== */}
      <section
        id="features"
        aria-labelledby="features-heading"
        className="bg-[#101213] px-4 py-16 text-white sm:px-6 lg:py-24"
      >
        <div className="mx-auto max-w-6xl">
          <div className="text-center">
            <span className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.03] px-3.5 py-1 text-xs font-medium text-zinc-300">
              Core Capabilities
            </span>
            <h2
              id="features-heading"
              className="font-display mx-auto mt-4 max-w-2xl text-3xl font-normal tracking-tight text-white sm:text-5xl"
            >
              Explore Our Static Analysis &amp; Architecture Views
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
            {visibleFeatures.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <motion.article
                  key={feat.num}
                  initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: idx * 0.05 }}
                  className="qdt-dark-card group flex flex-col justify-between overflow-hidden rounded-xl p-6 transition hover:border-white/25"
                >
                  {/* Visual dot-matrix motif header matching QDT cards */}
                  <div className="relative h-40 overflow-hidden rounded-lg border border-white/[0.06] bg-[#101315]">
                    <span className="absolute top-3 left-3 font-mono text-[11px] text-zinc-400">
                      / {feat.num}
                    </span>
                    <span className="absolute top-3 right-3 flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-white/[0.03] text-[#67E8F9]">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <DotPatternArt
                      variant={feat.art}
                      className="h-full w-full opacity-90 transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>

                  <div className="mt-6">
                    <Link
                      to={feat.to}
                      className="inline-flex items-center gap-2 text-lg font-medium text-white transition group-hover:text-[#67E8F9]"
                    >
                      <span>{feat.title}</span>
                      <ArrowUpRight className="h-4 w-4 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#67E8F9]" />
                    </Link>

                    <p className="mt-2.5 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                      {feat.description}
                    </p>
                  </div>

                  <div className="mt-6 border-t border-white/8 pt-4">
                    <Link
                      to={feat.to}
                      className="inline-flex items-center gap-2 text-xs font-medium text-zinc-200 transition hover:text-[#67E8F9]"
                    >
                      <span>Explore view</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </motion.article>
              );
            })}
          </div>

          {/* Clean Carousel Stepper matching 00:10 */}
          <div className="mt-8 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => setFeaturePage((p) => (p === 0 ? 1 : 0))}
              aria-label="Previous capabilities"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.03] text-zinc-300 transition hover:border-[#67E8F9] hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2">
              {[0, 1].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setFeaturePage(p)}
                  aria-label={`Capabilities page ${p + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    featurePage === p ? 'w-7 bg-[#67E8F9]' : 'w-2 bg-white/25 hover:bg-white/45'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => setFeaturePage((p) => (p === 1 ? 0 : 1))}
              aria-label="Next capabilities"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.03] text-zinc-300 transition hover:border-[#67E8F9] hover:text-white"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: LIVE REQUEST/RESPONSE TRACE DEMO (Split Selector + Animated SVG Loop)
          ===================================================================== */}
      <section
        id="demo-flow"
        aria-labelledby="trace-heading"
        className="bg-[#F7F8FA] px-4 py-16 text-[#111315] sm:px-6 lg:py-24"
      >
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Left Selector Column matching QDT Technology Step Selector */}
          <div className="lg:col-span-5">
            <span className="inline-flex items-center rounded-full border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-700">
              Live Request &amp; Response Trace
            </span>

            <h2
              id="trace-heading"
              className="font-display mt-4 text-3xl font-normal tracking-tight text-[#111315] sm:text-4xl"
            >
              Watch Requests &amp; Responses Travel End-to-End
            </h2>

            <p className="mt-3 text-sm leading-relaxed text-zinc-600">
              Click any step or let the trace auto-play. Request packets travel UI to controller in cyan; database responses return in emerald synced to real source lines.
            </p>

            <div className="mt-5">
              <Link
                to="/s/sample-mern-demo?tab=flows"
                className="inline-flex items-center gap-2 rounded-lg bg-[#111315] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#23272B]"
              >
                <span>Open Full Flow Player</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#67E8F9]" />
              </Link>
            </div>

            <div className="mt-8">
              <div className="mb-2.5 flex items-center justify-between text-xs text-zinc-500">
                <span>Select a trace hop</span>
                <span className="font-mono">
                  {stepIdx + 1} / {DEMO_FLOW_STEPS.length}
                </span>
              </div>

              <div className="space-y-2">
                {DEMO_FLOW_STEPS.map((step, idx) => {
                  const Icon = step.icon;
                  const active = idx === stepIdx;
                  const isResp = step.tone === 'response';

                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => {
                        setPlaying(false);
                        setStepIdx(idx);
                      }}
                      aria-current={active ? 'step' : undefined}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition ${
                        active
                          ? 'border-[#101213] bg-[#101213] text-white shadow-sm'
                          : 'border-zinc-200 bg-white text-[#111315] hover:border-zinc-400'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active
                              ? isResp
                                ? 'text-emerald-400'
                                : 'text-[#67E8F9]'
                              : 'text-zinc-500'
                          }`}
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-medium sm:text-sm">
                            {step.label}
                          </span>
                          <span
                            className={`block font-mono text-[10px] uppercase ${
                              active ? 'text-zinc-400' : 'text-zinc-500'
                            }`}
                          >
                            {step.kind} · {step.tone}
                          </span>
                        </span>
                      </span>

                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          active
                            ? isResp
                              ? 'bg-emerald-400'
                              : 'bg-[#67E8F9]'
                            : 'bg-zinc-300'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Animated SVG Packet Circuit & Code Showcase */}
          <div className="lg:col-span-7">
            <LiveTraceVisualizer
              steps={DEMO_FLOW_STEPS}
              activeIdx={stepIdx}
              isPlaying={playing}
              onSelectStep={(idx) => {
                setPlaying(false);
                setStepIdx(idx);
              }}
              onTogglePlay={() => setPlaying((p) => !p)}
              onPrev={handlePrevDemo}
              onNext={handleNextDemo}
            />
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: QDT-STYLE DARK FOOTER WITH SILKY WAVE CTA & CLEAN LINKS
          ===================================================================== */}
      <footer className="bg-[#101213] px-4 pt-16 pb-10 text-white sm:px-6 lg:pt-20">
        <div className="mx-auto max-w-6xl">
          {/* Upper Split CTA + Fluid Wave Graphic Card matching 00:36–00:40 */}
          <div className="grid grid-cols-1 gap-8 border-b border-white/10 pb-14 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-6">
              <div>
                <h2 className="font-display text-3xl font-normal tracking-tight text-white sm:text-4xl">
                  Ready to Map Your Codebase?
                </h2>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-zinc-400">
                  Launch the live MERN demo without signing up, or create a workspace to analyze your own folder, ZIP, or GitHub repository.
                </p>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  to="/s/sample-mern-demo"
                  className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-xs font-semibold text-[#111315] transition hover:bg-[#67E8F9]"
                >
                  <span>Try Live Demo</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>

                <Show when="signed-out">
                  <Link
                    to="/sign-up"
                    className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-5 py-2.5 text-xs font-medium text-white transition hover:border-[#67E8F9]"
                  >
                    <span>Create Account</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Show>

                <Show when="signed-in">
                  <Link
                    to="/app"
                    className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-5 py-2.5 text-xs font-medium text-white transition hover:border-[#67E8F9]"
                  >
                    <span>Open Workspace</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Show>
              </div>
            </div>

            <div className="relative flex min-h-[210px] flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#0C0F11] p-6 lg:col-span-6">
              <div className="pointer-events-none absolute inset-0">
                <SilkWaveArtwork />
              </div>

              <p className="relative z-10 max-w-xs text-xs leading-relaxed text-zinc-300">
                Explore real React pages, Express endpoints, MongoDB schemas, Guided Tours, and ARCHITECTURE.md exports in seconds.
              </p>

              <div className="relative z-10 flex items-center justify-between gap-3">
                <span className="font-mono text-[11px] text-[#67E8F9]">
                  /s/sample-mern-demo
                </span>
                <Link
                  to="/s/sample-mern-demo?tour=1"
                  className="inline-flex items-center gap-1.5 rounded-md bg-white px-3.5 py-2 text-xs font-semibold text-[#111315] shadow-sm transition hover:bg-[#67E8F9]"
                >
                  <span>Launch Tour</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>

          {/* Lower Clean Multi-Column Links matching 00:40–00:41 */}
          <div className="grid grid-cols-1 gap-8 pt-10 md:grid-cols-12">
            <div className="md:col-span-5">
              <div className="flex items-center gap-3">
                <span className="font-display text-lg font-bold tracking-tight text-white uppercase">
                  CODEATLAS
                </span>
                <span className="border-l border-white/15 pl-3 text-[11px] leading-tight text-zinc-400">
                  Interactive Maps
                  <br />
                  &amp; Flow Traces
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
              <div>
                <h3 className="font-mono text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">
                  Quick Links
                </h3>
                <ul className="mt-3 space-y-2 text-xs text-zinc-300">
                  <li>
                    <Link to="/s/sample-mern-demo" className="hover:text-[#67E8F9]">
                      Live Demo
                    </Link>
                  </li>
                  <li>
                    <Link to="/s/sample-mern-demo?tab=architecture" className="hover:text-[#67E8F9]">
                      Architecture Map
                    </Link>
                  </li>
                  <li>
                    <Link to="/s/sample-mern-demo?tab=flows" className="hover:text-[#67E8F9]">
                      Flow Player
                    </Link>
                  </li>
                  <li>
                    <Link to="/s/sample-mern-demo?tour=1" className="hover:text-[#67E8F9]">
                      Guided Tour
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="font-mono text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">
                  Insights
                </h3>
                <ul className="mt-3 space-y-2 text-xs text-zinc-300">
                  <li>
                    <Link to="/s/sample-mern-demo?tab=blast" className="hover:text-[#67E8F9]">
                      Blast Radius
                    </Link>
                  </li>
                  <li>
                    <Link to="/s/sample-mern-demo?tab=data-model" className="hover:text-[#67E8F9]">
                      Data Model ER
                    </Link>
                  </li>
                  <li>
                    <Link to="/s/sample-mern-demo?tab=api-map" className="hover:text-[#67E8F9]">
                      API Map
                    </Link>
                  </li>
                  <li>
                    <Link to="/s/sample-mern-demo?tab=health" className="hover:text-[#67E8F9]">
                      Code Health
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="font-mono text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">
                  Workspace
                </h3>
                <ul className="mt-3 space-y-2 text-xs text-zinc-300">
                  <li>
                    <Link to="/app" className="hover:text-[#67E8F9]">
                      Projects
                    </Link>
                  </li>
                  <li>
                    <Link to="/sign-in" className="hover:text-[#67E8F9]">
                      Sign in
                    </Link>
                  </li>
                  <li>
                    <Link to="/sign-up" className="hover:text-[#67E8F9]">
                      Create account
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-[11px] text-zinc-400">
            <span>© {new Date().getFullYear()} CODEATLAS. Static AST Codebase Intelligence.</span>
            <button
              type="button"
              onClick={scrollToTop}
              className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium tracking-wider text-zinc-300 uppercase transition hover:text-[#67E8F9]"
            >
              <span>Back to the top</span>
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </footer>
    </main>
  );
}
