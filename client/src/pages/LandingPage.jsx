import { useEffect, useState } from 'react';
import { Show } from '@clerk/react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Database,
  FileCode2,
  GitBranch,
  GitMerge,
  Layers,
  Network,
  Pause,
  Play,
  Radar,
  Route,
  Server,
  Sparkles,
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
    narration: 'React page LoginPage captures credentials and invokes loginUser from the form submit handler.',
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
    narration: 'Axios sends POST /api/auth/login to the Express backend with JSON payload.',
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
    narration: 'Express router mounts /api/auth and routes POST /login directly to authController.login.',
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
    narration: 'Controller verifies user record and issues a signed token response.',
    code: [
      '12  export async function login(req, res) {',
      '13    const { email } = req.body;',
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
    narration: 'Mongoose User schema defines email, passwordHash, and name fields backed by users collection.',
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
    narration: 'Verified session payload streams back to the client UI in the response flow.',
    code: [
      '16  return res.json({',
      '17    token: signToken(user._id),',
      '18    user: { id: user._id, email: user.email, name: user.name },',
      '19  });',
    ],
  },
];

const WHY_PILLARS = [
  {
    title: 'Static & Safe',
    body: 'Uploaded folders, ZIPs, and GitHub repositories are parsed purely via Babel AST. CodeAtlas never executes or imports user code.',
  },
  {
    title: 'Zero Hallucination',
    body: 'Every AI storyboard, guided tour, and interview citation is verified against real graph node IDs and exact 1-based file line bounds.',
  },
  {
    title: 'Works Offline-First',
    body: 'Architecture maps, animated flows, Blast radius, ER diagrams, API security audits, and Health graphs run deterministically without an API key.',
  },
  {
    title: 'Instant Demo & Share',
    body: 'Try the pre-seeded TaskFlow MERN codebase in one click or share read-only interactive links with optional source-code hiding.',
  },
];

const FAQS = [
  {
    num: '01',
    q: 'Does CodeAtlas execute my uploaded project code?',
    a: 'No. Repositories are parsed statically in memory using @babel/parser and @babel/traverse. Zip archives are filtered client-side and server-side to strip lockfiles, binaries, node_modules, and .env secrets.',
  },
  {
    num: '02',
    q: 'What happens if GROQ_API_KEY is not configured?',
    a: 'All static views, deterministic flow animations, Blast radius, Data model ER, API security audit, Health metrics, and deterministic Storyboard/Tour/Interview fallbacks continue to work cleanly.',
  },
  {
    num: '03',
    q: 'Can I share maps publicly without exposing private source files?',
    a: 'Yes. Projects are private by default. When you enable sharing (/s/:shareId), code viewing stays disabled unless you explicitly turn on "Show source code in shared view". Turning sharing off immediately returns 404.',
  },
  {
    num: '04',
    q: 'Which languages and project sources are supported?',
    a: 'CodeAtlas imports local folders, ZIP archives (up to 30 MB / 3,000 filtered files), or public GitHub URLs covering JavaScript, JSX, TypeScript, TSX, React, React Router, Express, and Mongoose.',
  },
];

const STACK_BADGES = ['React', 'Express', 'MongoDB', 'TypeScript', 'Babel AST', 'Groq'];

function PearlTorus({ className = '' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 120"
      className={className}
      fill="none"
    >
      <defs>
        <radialGradient id="pearlSphere" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#D7DFEB" />
          <stop offset="100%" stopColor="#7C889E" />
        </radialGradient>
      </defs>
      <path
        d="M60 18C34 18 14 35.5 14 58C14 80.5 34 98 60 98C86 98 106 80.5 106 58C106 35.5 86 18 60 18ZM60 40C72.5 40 82 47.5 82 58C82 68.5 72.5 76 60 76C47.5 76 38 68.5 38 58C38 47.5 47.5 40 60 40Z"
        fill="url(#pearlSphere)"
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
 * Editorial dark ink-navy + ice-slate Landing Page modeled on WaveNet reference.
 */
export default function LandingPage() {
  const reducedMotion = useReducedMotion();
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [openFaq, setOpenFaq] = useState(2); // "03" open by default like reference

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
      {/* BAND 1: TOPOGRAPHIC HERO */}
      <section className="topo-contour-bg relative border-b border-white/8 px-4 pt-16 pb-20 sm:px-6 lg:pt-24 lg:pb-28">
        <PearlTorus className="pointer-events-none absolute top-10 left-4 h-12 w-12 opacity-85 drop-shadow-xl sm:top-16 sm:left-14 sm:h-16 sm:w-16" />
        <PearlDot className="pointer-events-none absolute top-8 right-6 h-5 w-5 opacity-80 sm:top-12 sm:right-20 sm:h-7 sm:w-7" />

        <div className="mx-auto max-w-5xl">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="space-y-4"
          >
            {/* Row 1 of monumental headline */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h1 className="font-display text-4xl font-bold tracking-tight text-white uppercase sm:text-6xl lg:text-[4.5rem] lg:leading-[1.03]">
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

              <div className="max-w-[230px] space-y-4 lg:pt-2">
                <p className="text-xs leading-relaxed text-zinc-300">
                  Turn JavaScript &amp; MERN repos into clear architecture maps and code-synced walkthroughs.
                </p>
                <Link
                  to="/s/sample-mern-demo"
                  className="wave-hairline-btn inline-flex items-center justify-between gap-5 rounded-md px-4 py-2.5 text-[11px] font-medium tracking-[0.14em] text-white uppercase"
                >
                  <span>Explore Demo</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#7EE6F8]" />
                </Link>
              </div>
            </div>
          </motion.div>

          {/* Statement Quote Sub-band */}
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08 }}
            className="mx-auto mt-20 max-w-3xl sm:mt-28"
          >
            <h2 className="font-display text-center text-2xl font-semibold tracking-tight text-white sm:text-4xl sm:leading-snug">
              We believe{' '}
              <span className="font-light italic text-zinc-200">architecture</span>{' '}
              clarity changes how you{' '}
              <span className="text-[#7EE6F8]">BUILD.</span>
            </h2>

            <div className="mt-10 flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
              <p className="max-w-md border-l-2 border-[#7EE6F8]/60 pl-4 text-xs leading-relaxed text-zinc-300 sm:text-sm">
                Upload a folder, drop a ZIP archive, or paste any public GitHub URL. CodeAtlas builds lane diagrams, animated request traces, schema ER maps, and interview scripts statically.
              </p>

              <Show when="signed-out">
                <Link
                  to="/sign-up"
                  className="wave-hairline-btn inline-flex shrink-0 items-center gap-4 rounded-md px-5 py-2.5 text-[11px] font-medium tracking-[0.14em] text-white uppercase"
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#7EE6F8]" />
                </Link>
              </Show>
              <Show when="signed-in">
                <Link
                  to="/app"
                  className="wave-hairline-btn inline-flex shrink-0 items-center gap-4 rounded-md px-5 py-2.5 text-[11px] font-medium tracking-[0.14em] text-white uppercase"
                >
                  <span>Open Workspace</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#7EE6F8]" />
                </Link>
              </Show>
            </div>
          </motion.div>
        </div>
      </section>

      {/* BAND 2: CAPABILITIES BENTO GRID (2 + 3 ASYMMETRIC) */}
      <section
        id="capabilities"
        aria-labelledby="capabilities-heading"
        className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:py-24"
      >
        <h2
          id="capabilities-heading"
          className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl"
        >
          Core Views
        </h2>

        {/* Top 2 wide cards */}
        <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-2">
          <Link
            to="/s/sample-mern-demo?tab=architecture"
            className="glass-panel group flex min-h-[168px] flex-col justify-between rounded-xl p-6 transition hover:border-[#7EE6F8]/50"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-zinc-200 transition group-hover:border-[#7EE6F8]/45 group-hover:text-[#7EE6F8]">
              <Network className="h-5 w-5" />
            </div>
            <div className="mt-8 flex items-end justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-medium text-white">
                  Architecture Lane Map
                </h3>
                <p className="mt-1 text-xs text-zinc-300">
                  Pages to API calls, Express routes, controllers, and MongoDB collections.
                </p>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-zinc-300 transition-transform group-hover:translate-x-1 group-hover:text-[#7EE6F8]" />
            </div>
          </Link>

          <Link
            to="/s/sample-mern-demo?tab=flows"
            className="glass-panel group flex min-h-[168px] flex-col justify-between rounded-xl p-6 transition hover:border-[#7EE6F8]/50"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-zinc-200 transition group-hover:border-[#7EE6F8]/45 group-hover:text-[#7EE6F8]">
              <GitMerge className="h-5 w-5" />
            </div>
            <div className="mt-8 flex items-end justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-medium text-white">
                  Animated Flow Player
                </h3>
                <p className="mt-1 text-xs text-zinc-300">
                  Step-by-step request &amp; response packets synced to Monaco code lines.
                </p>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-zinc-300 transition-transform group-hover:translate-x-1 group-hover:text-[#7EE6F8]" />
            </div>
          </Link>
        </div>

        {/* Bottom 3 asymmetric cards with center Glowing Ice-Cyan highlight */}
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <Link
            to="/s/sample-mern-demo?tab=blast"
            className="glass-panel group flex min-h-[168px] flex-col justify-between rounded-xl p-6 transition hover:border-[#7EE6F8]/50"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-zinc-200 transition group-hover:text-[#7EE6F8]">
                <Radar className="h-5 w-5" />
              </div>
              <ArrowRight className="h-5 w-5 text-zinc-300 transition-transform group-hover:translate-x-1 group-hover:text-[#7EE6F8]" />
            </div>
            <div className="mt-6">
              <h3 className="font-display text-base font-medium text-white">
                Blast Radius &amp; Health
              </h3>
              <p className="mt-1 text-xs text-zinc-300">
                Reverse-dependency impact ripples, complexity scores &amp; circular imports.
              </p>
            </div>
          </Link>

          {/* Featured Glowing Cyan Card matching "Cloud Computing" */}
          <Link
            to="/s/sample-mern-demo?tour=1"
            className="cyan-glow-card group flex min-h-[168px] flex-col justify-between rounded-xl p-6 transition hover:-translate-y-0.5"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#111322]/20 bg-[#111322]/10 text-[#111322]">
                <Sparkles className="h-5 w-5" />
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/85 text-[#111322] shadow-sm transition-transform group-hover:translate-x-0.5">
                <ArrowRight className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-6 text-[#111322]">
              <h3 className="font-display text-lg font-semibold">
                AI Q&amp;A &amp; Guided Tour
              </h3>
              <p className="mt-1 text-xs font-medium text-[#111322]/80">
                Play the fullscreen 6-step project trailer or ask how any endpoint works.
              </p>
            </div>
          </Link>

          <Link
            to="/s/sample-mern-demo?tab=data-model"
            className="glass-panel group flex min-h-[168px] flex-col justify-between rounded-xl p-6 transition hover:border-[#7EE6F8]/50"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-zinc-200 transition group-hover:text-[#7EE6F8]">
                <Database className="h-5 w-5" />
              </div>
              <ArrowRight className="h-5 w-5 text-zinc-300 transition-transform group-hover:translate-x-1 group-hover:text-[#7EE6F8]" />
            </div>
            <div className="mt-6">
              <h3 className="font-display text-base font-medium text-white">
                Data Model &amp; API Audit
              </h3>
              <p className="mt-1 text-xs text-zinc-300">
                Mongoose ER relations and route middleware security badges.
              </p>
            </div>
          </Link>
        </div>
      </section>

      {/* BAND 3: WHY CODEATLAS (1/3 + 2x2) */}
      <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:py-20">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-4">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Why CodeAtlas?
            </h2>
            <div className="relative mt-8 hidden h-28 w-28 lg:block">
              <PearlDot className="absolute top-0 left-9 h-4 w-4" />
              <PearlTorus className="absolute top-6 left-0 h-20 w-20" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:col-span-8">
            {WHY_PILLARS.map((item) => (
              <div key={item.title}>
                <h3 className="font-display text-lg font-medium text-[#7EE6F8]">
                  {item.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-zinc-300 sm:text-sm">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* BAND 4: ICE-SLATE LIGHT SHOWCASE SECTION (matching "Case Studies" contrast band) */}
      <section className="bg-[#E4E9EF] px-4 py-16 text-[#111322] sm:px-6 lg:py-24">
        <div className="mx-auto max-w-5xl">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-[#111322] sm:text-3xl">
            Live Showcase
          </h2>

          <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-12">
            {/* Left tall card */}
            <Link
              to="/s/sample-mern-demo"
              className="group flex flex-col justify-between rounded-2xl border border-white/80 bg-[#EFF3F7] p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md md:col-span-6"
            >
              {/* Crisp minimal schematic wireframe */}
              <div className="rounded-xl border border-[#111322]/10 bg-white/80 p-5">
                <div className="flex items-center justify-between font-mono text-[10px] text-slate-500">
                  <span>FLOW TRACE</span>
                  <span className="rounded bg-[#111322] px-2 py-0.5 text-[#7EE6F8]">READY</span>
                </div>
                <div className="mt-5 grid grid-cols-3 gap-2 text-center font-mono text-[11px]">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-3 text-slate-800">
                    LoginPage
                  </div>
                  <div className="rounded-lg border border-[#7EE6F8] bg-[#7EE6F8]/20 px-2 py-3 font-semibold text-[#111322]">
                    /api/auth
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-3 text-slate-800">
                    User Schema
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between font-mono text-[10px] text-slate-500">
                  <span>14 files parsed</span>
                  <span>241 LOC · 0 warnings</span>
                </div>
              </div>

              <div className="mt-6 flex items-end justify-between gap-3">
                <div>
                  <span className="font-mono text-[11px] font-medium text-slate-500 uppercase">
                    SAMPLE-MERN FIXTURE
                  </span>
                  <h3 className="font-display mt-1 text-xl font-semibold text-[#111322]">
                    TaskFlow MERN Demo
                  </h3>
                </div>
                <ArrowUpRight className="h-5 w-5 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
            </Link>

            {/* Right stacked 2 cards */}
            <div className="flex flex-col gap-5 md:col-span-6">
              <div className="flex flex-1 flex-col justify-between rounded-2xl border border-slate-300/60 bg-gradient-to-br from-[#CBD3DF] to-[#DCE2EA] p-6 text-center shadow-sm">
                <div>
                  <span className="font-mono text-[10px] font-semibold tracking-widest text-slate-600 uppercase">
                    AUTO-PLAY TRAILER
                  </span>
                  <h3 className="font-display mt-2 text-2xl font-bold text-white drop-shadow-sm sm:text-3xl">
                    Guided Tour
                  </h3>
                  <p className="mx-auto mt-2 max-w-xs text-xs leading-relaxed text-slate-700">
                    Play a narrated walkthrough covering entry points, auth routes, task workflows, and Mongoose models.
                  </p>
                </div>
                <div className="mt-5">
                  <Link
                    to="/s/sample-mern-demo?tour=1"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#7EE6F8] px-4 py-2 text-xs font-semibold text-[#111322] shadow-sm transition hover:bg-[#5FD9EE]"
                  >
                    Launch Tour
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              <Link
                to="/s/sample-mern-demo?tab=api-map"
                className="group flex items-end justify-between gap-4 rounded-2xl border border-white/80 bg-[#EFF3F7] p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <span className="font-mono text-[11px] font-medium text-slate-500 uppercase">
                    EXPORT &amp; SECURITY AUDIT
                  </span>
                  <h3 className="font-display mt-1 text-lg font-semibold text-[#111322]">
                    API Map &amp; ARCHITECTURE.md
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    Spot unprotected mutation routes or export PNG, SVG &amp; Mermaid ER docs.
                  </p>
                </div>
                <ArrowUpRight className="h-5 w-5 shrink-0 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 5: INTERACTIVE HARDCODED LOGIN FLOW DEMO + STACK STRIP (deep #111322) */}
      <section id="demo-flow" className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="relative flex items-center gap-3 sm:gap-6">
          <button
            type="button"
            onClick={handlePrevDemo}
            aria-label="Previous demo trace step"
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.03] text-zinc-200 transition hover:border-[#7EE6F8] hover:text-[#7EE6F8] md:inline-flex"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="glass-panel w-full rounded-2xl p-5 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <span className="font-mono text-[11px] tracking-wider text-[#7EE6F8] uppercase">
                  Interactive Flow Demo · POST /api/auth/login
                </span>
                <p className="mt-1 text-xs text-zinc-300">
                  Step {stepIdx + 1} of {DEMO_FLOW_STEPS.length} — Click any node or scrub to inspect synchronized code.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrevDemo}
                  aria-label="Previous step"
                  className="inline-flex rounded-lg border border-white/12 bg-white/5 p-2 text-zinc-200 hover:border-[#7EE6F8]/60 md:hidden"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  aria-label={playing ? 'Pause trace demo' : 'Play trace demo'}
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
                  className="inline-flex rounded-lg border border-white/12 bg-white/5 p-2 text-zinc-200 hover:border-[#7EE6F8]/60 md:hidden"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* 6 interactive pipeline nodes */}
            <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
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
                    className={`relative rounded-xl border px-3 py-3 text-left transition ${
                      active
                        ? resp
                          ? 'border-[#7EE6F8] bg-[#7EE6F8]/14 shadow-lg shadow-[#7EE6F8]/15'
                          : 'border-[#7C5CFF] bg-[#7C5CFF]/18 shadow-lg shadow-[#7C5CFF]/20'
                        : 'border-white/10 bg-white/[0.025] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Icon
                        className={`h-4 w-4 ${
                          resp ? 'text-[#7EE6F8]' : 'text-[#A78BFA]'
                        }`}
                      />
                      <span className="font-mono text-[10px] text-zinc-400">
                        0{idx + 1}
                      </span>
                    </div>
                    <p className="mt-2 truncate font-mono text-[10px] uppercase text-zinc-400">
                      {step.kind}
                    </p>
                    <p className="mt-0.5 truncate text-xs font-semibold text-white">
                      {step.label}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Live Narration + Code Snippet */}
            <div className="mt-5 grid gap-4 lg:grid-cols-12">
              <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0E101D] p-4 lg:col-span-5">
                <div>
                  <span
                    className={`inline-block rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                      isResponse
                        ? 'bg-[#7EE6F8]/15 text-[#7EE6F8]'
                        : 'bg-[#7C5CFF]/20 text-[#C4B5FD]'
                    }`}
                  >
                    {activeStep.tone} flow
                  </span>
                  <p className="mt-3 text-sm leading-relaxed text-zinc-200">
                    {activeStep.narration}
                  </p>
                </div>
                <p className="mt-4 flex items-center gap-1.5 font-mono text-[11px] text-[#7EE6F8]">
                  <FileCode2 className="h-3.5 w-3.5" />
                  {activeStep.file}:{activeStep.lineRange}
                </p>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0D0F1B] p-4 font-mono text-xs leading-relaxed lg:col-span-7">
                {activeStep.code.map((line, lIdx) => (
                  <div
                    key={`${activeStep.id}-${lIdx}`}
                    className={`rounded px-2 py-0.5 ${
                      lIdx === 1 || lIdx === 2
                        ? isResponse
                          ? 'border-l-2 border-[#7EE6F8] bg-[#7EE6F8]/12 text-white'
                          : 'border-l-2 border-[#7C5CFF] bg-[#7C5CFF]/15 text-white'
                        : 'text-zinc-400'
                    }`}
                  >
                    {line}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleNextDemo}
            aria-label="Next demo trace step"
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.03] text-zinc-200 transition hover:border-[#7EE6F8] hover:text-[#7EE6F8] md:inline-flex"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* Clean Monochrome Stack Strip */}
        <div className="mt-12 flex flex-wrap items-center justify-center gap-x-10 gap-y-4 text-center opacity-70 sm:justify-between">
          {STACK_BADGES.map((name) => (
            <span
              key={name}
              className="font-display text-sm font-semibold tracking-wider text-zinc-400 uppercase sm:text-base"
            >
              {name}
            </span>
          ))}
        </div>
      </section>

      {/* BAND 6: 3-COLUMN WORKFLOW MODES (matching Pricing card structure) */}
      <section id="modes" className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:py-20">
        <div className="text-center">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Start Exploring
          </h2>
          <p className="mt-2 text-xs text-zinc-300 sm:text-sm">
            Try the public fixture instantaneously or upload your own MERN repository.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 items-stretch gap-5 lg:grid-cols-3">
          {/* Card 1 */}
          <div className="glass-panel flex flex-col justify-between rounded-2xl p-6 text-center">
            <div>
              <span className="font-mono text-[11px] font-medium tracking-widest text-zinc-300 uppercase">
                GUEST DEMO
              </span>
              <p className="font-display mt-3 text-3xl font-bold text-white">
                Instant
              </p>
              <ul className="mt-6 space-y-3 border-t border-white/10 pt-5 text-xs text-zinc-300">
                <li className="flex items-center justify-center gap-2">
                  <Check className="h-3.5 w-3.5 text-[#7EE6F8]" />
                  Pre-seeded TaskFlow MERN repo
                </li>
                <li className="flex items-center justify-center gap-2">
                  <Check className="h-3.5 w-3.5 text-[#7EE6F8]" />
                  Interactive maps, flows &amp; ER diagram
                </li>
                <li className="flex items-center justify-center gap-2">
                  <Check className="h-3.5 w-3.5 text-[#7EE6F8]" />
                  Play Guided Tour in under 30s
                </li>
              </ul>
            </div>
            <Link
              to="/s/sample-mern-demo"
              className="mt-7 inline-flex w-full items-center justify-center rounded-lg border border-white/20 bg-[#111322] px-4 py-2.5 text-xs font-medium text-white transition hover:border-[#7EE6F8]"
            >
              Open Live Demo
            </Link>
          </div>

          {/* Center Featured Glowing Ice-Cyan Card */}
          <div className="cyan-glow-card flex flex-col justify-between rounded-2xl p-7 text-center text-[#111322] lg:-my-3">
            <div>
              <span className="font-mono text-[11px] font-semibold tracking-widest text-[#111322]/75 uppercase">
                WORKSPACE
              </span>
              <p className="font-display mt-3 text-3xl font-bold text-[#111322]">
                Your Codebase
              </p>
              <ul className="mt-6 space-y-3 border-t border-[#111322]/15 pt-5 text-xs font-medium text-[#111322]/85">
                <li className="flex items-center justify-center gap-2">
                  <Check className="h-3.5 w-3.5" />
                  Folder, ZIP &amp; GitHub URL ingestion
                </li>
                <li className="flex items-center justify-center gap-2">
                  <Check className="h-3.5 w-3.5" />
                  Ask AI storyboards &amp; Interview prep
                </li>
                <li className="flex items-center justify-center gap-2">
                  <Check className="h-3.5 w-3.5" />
                  Blast radius, Health &amp; Export
                </li>
              </ul>
            </div>
            <Show when="signed-out">
              <Link
                to="/sign-up"
                className="mt-8 inline-flex w-full items-center justify-center rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-[#111322] shadow-sm transition hover:bg-zinc-100"
              >
                Create Free Account
              </Link>
            </Show>
            <Show when="signed-in">
              <Link
                to="/app"
                className="mt-8 inline-flex w-full items-center justify-center rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-[#111322] shadow-sm transition hover:bg-zinc-100"
              >
                Open Workspace
              </Link>
            </Show>
          </div>

          {/* Card 3 */}
          <div className="glass-panel flex flex-col justify-between rounded-2xl p-6 text-center">
            <div>
              <span className="font-mono text-[11px] font-medium tracking-widest text-zinc-300 uppercase">
                SHARE &amp; EMBED
              </span>
              <p className="font-display mt-3 text-3xl font-bold text-white">
                Read-Only
              </p>
              <ul className="mt-6 space-y-3 border-t border-white/10 pt-5 text-xs text-zinc-300">
                <li className="flex items-center justify-center gap-2">
                  <Check className="h-3.5 w-3.5 text-[#7EE6F8]" />
                  Unguessable nanoid share links
                </li>
                <li className="flex items-center justify-center gap-2">
                  <Check className="h-3.5 w-3.5 text-[#7EE6F8]" />
                  Hide/show code toggle per project
                </li>
                <li className="flex items-center justify-center gap-2">
                  <Check className="h-3.5 w-3.5 text-[#7EE6F8]" />
                  Iframe embed &amp; ARCHITECTURE.md
                </li>
              </ul>
            </div>
            <Link
              to="/s/sample-mern-demo?tab=storyboards"
              className="mt-7 inline-flex w-full items-center justify-center rounded-lg border border-white/20 bg-[#111322] px-4 py-2.5 text-xs font-medium text-white transition hover:border-[#7EE6F8]"
            >
              Browse Shared View
            </Link>
          </div>
        </div>
      </section>

      {/* BAND 7: NUMBERED 01-04 INSIGHTS LIGHT BAND (matching "Blog" section) */}
      <section id="insights" className="bg-[#E4E9EF] px-4 py-16 text-[#111322] sm:px-6 lg:py-24">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#111322] sm:text-3xl">
              Built-in Diagnostics
            </h2>
            <Link
              to="/s/sample-mern-demo?tab=health"
              className="inline-flex items-center gap-4 rounded-md border border-[#111322]/25 px-4 py-2 text-[11px] font-semibold tracking-[0.12em] text-[#111322] uppercase transition hover:border-[#111322]"
            >
              <span>Inspect Health</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-12">
            {/* 01 Tall left */}
            <Link
              to="/s/sample-mern-demo?tab=flows"
              className="flex flex-col justify-between rounded-xl border border-white/80 bg-[#EFF3F7] p-6 transition hover:-translate-y-0.5 hover:shadow-md md:col-span-4"
            >
              <span className="font-mono text-xl font-bold text-[#111322]/80">01</span>
              <div className="mt-12">
                <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                  TRACE
                </span>
                <h3 className="font-display mt-1 text-base font-semibold text-[#111322]">
                  Param-aware frontend to Express route matching
                </h3>
              </div>
            </Link>

            {/* Right 2-row subgrid (02 wide, 03 dark contrast + 04 light) */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:col-span-8">
              <Link
                to="/s/sample-mern-demo?tab=api-map"
                className="flex flex-col justify-between rounded-xl border border-white/80 bg-[#EFF3F7] p-6 transition hover:-translate-y-0.5 hover:shadow-md sm:col-span-2"
              >
                <div className="flex justify-end">
                  <span className="font-mono text-xl font-bold text-[#111322]/80">02</span>
                </div>
                <div className="mt-4">
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                    SECURITY AUDIT
                  </span>
                  <h3 className="font-display mt-1 text-base font-semibold text-[#111322]">
                    Highlight unprotected POST, PUT, PATCH &amp; DELETE routes automatically
                  </h3>
                </div>
              </Link>

              {/* Dark contrast highlight card 03 */}
              <Link
                to="/s/sample-mern-demo?tab=blast"
                className="group flex flex-col justify-between rounded-xl bg-[#111322] p-6 text-white shadow-md transition hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-[#7EE6F8] uppercase">
                    BLAST RADIUS
                  </span>
                  <ArrowRight className="h-5 w-5 text-white transition-transform group-hover:translate-x-1 group-hover:text-[#7EE6F8]" />
                </div>
                <h3 className="font-display mt-8 text-base font-semibold text-white">
                  Trace what controllers, routes &amp; UI views break when a schema changes
                </h3>
              </Link>

              {/* Card 04 */}
              <Link
                to="/s/sample-mern-demo?tab=health"
                className="flex flex-col justify-between rounded-xl border border-white/80 bg-[#EFF3F7] p-6 transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="flex justify-end">
                  <span className="font-mono text-xl font-bold text-[#111322]/80">04</span>
                </div>
                <div className="mt-4">
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                    CODE HEALTH
                  </span>
                  <h3 className="font-display mt-1 text-base font-semibold text-[#111322]">
                    Detect circular imports, unused files &amp; complexity hotspots
                  </h3>
                </div>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 8: FAQ ACCORDION + QUICK LAUNCH CARD */}
      <section id="faq" className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Frequently Asked
              <br />
              Questions
            </h2>

            <div className="mt-8 divide-y divide-white/10 border-t border-b border-white/10">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.num} className="py-4">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      className="flex w-full items-center justify-between gap-4 text-left"
                    >
                      <span
                        className={`text-sm font-medium transition ${
                          isOpen ? 'text-[#7EE6F8]' : 'text-zinc-200 hover:text-white'
                        }`}
                      >
                        {item.q}
                      </span>
                      <span className="font-mono text-xs text-zinc-400">
                        {item.num}
                      </span>
                    </button>
                    {isOpen && (
                      <p className="mt-2.5 pr-8 text-xs leading-relaxed text-zinc-300">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="glass-panel rounded-2xl p-6">
              <h3 className="font-display text-lg font-semibold text-white">
                Try Without Signing In
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                Open the pre-analyzed TaskFlow MERN project right now or jump straight into your workspace.
              </p>

              <div className="mt-5 space-y-3">
                <div className="rounded-xl border border-white/10 bg-[#0E101D] p-3.5">
                  <p className="font-mono text-[10px] tracking-wider text-zinc-400 uppercase">
                    Public Demo Share Path
                  </p>
                  <p className="mt-1 font-mono text-xs text-[#7EE6F8]">
                    /s/sample-mern-demo
                  </p>
                </div>

                <Link
                  to="/s/sample-mern-demo"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#7EE6F8] px-4 py-2.5 text-xs font-semibold text-[#111322] transition hover:bg-[#62D9EE]"
                >
                  Open Interactive Demo
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>

                <Show when="signed-out">
                  <Link
                    to="/sign-up"
                    className="inline-flex w-full items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-zinc-100 transition hover:border-[#7EE6F8]/60"
                  >
                    Upload Your Own Repo
                  </Link>
                </Show>
                <Show when="signed-in">
                  <Link
                    to="/app"
                    className="inline-flex w-full items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-zinc-100 transition hover:border-[#7EE6F8]/60"
                  >
                    Go to Workspace
                  </Link>
                </Show>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 9: BOTTOM HEROIC CTA */}
      <section className="topo-contour-bg relative border-t border-white/8 px-4 py-20 sm:px-6 lg:py-28">
        <PearlDot className="pointer-events-none absolute top-12 right-12 hidden h-6 w-6 opacity-80 sm:block" />
        <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
          <h2 className="font-display text-3xl font-bold tracking-tight text-white uppercase sm:text-5xl">
            READY F
            <span
              aria-hidden="true"
              className="mx-0.5 inline-block h-[0.64em] w-[1.3em] -translate-y-[0.06em] rounded-full border-[3.5px] border-white align-middle sm:border-[4px]"
            />
            R YOUR
            <span className="mt-1 block">
              <span className="font-light italic text-[#7EE6F8]">NEXT </span>
              <span className="text-[#7EE6F8]">CODEBASE?</span>
            </span>
          </h2>

          <Link
            to="/s/sample-mern-demo"
            className="wave-hairline-btn inline-flex items-center gap-5 rounded-md px-5 py-3 text-[11px] font-medium tracking-[0.14em] text-white uppercase"
          >
            <span>Open Live Demo</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#7EE6F8]" />
          </Link>
        </div>
      </section>

      {/* BAND 10: CLEAN ICE-SLATE FOOTER */}
      <footer className="bg-[#E4E9EF] px-4 py-14 text-[#111322] sm:px-6">
        <div className="mx-auto grid max-w-5xl grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <div className="font-display text-xl tracking-wider uppercase">
              <span className="font-light text-slate-600">CODE</span>
              <span className="font-bold text-[#111322]">ATLAS</span>
            </div>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-slate-600">
              Interactive architecture maps, animated request/response flows, and code-grounded interview prep for JavaScript &amp; MERN projects.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            <div>
              <h3 className="text-xs font-semibold text-[#111322]">Explore</h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                <li>
                  <Link to="/s/sample-mern-demo?tab=overview" className="hover:text-[#111322]">
                    Overview
                  </Link>
                </li>
                <li>
                  <Link to="/s/sample-mern-demo?tab=architecture" className="hover:text-[#111322]">
                    Architecture Map
                  </Link>
                </li>
                <li>
                  <Link to="/s/sample-mern-demo?tab=flows" className="hover:text-[#111322]">
                    Flow Player
                  </Link>
                </li>
                <li>
                  <Link to="/s/sample-mern-demo?tour=1" className="hover:text-[#111322]">
                    Guided Tour
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[#111322]">Diagnostics</h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                <li>
                  <Link to="/s/sample-mern-demo?tab=blast" className="hover:text-[#111322]">
                    Blast Radius
                  </Link>
                </li>
                <li>
                  <Link to="/s/sample-mern-demo?tab=data-model" className="hover:text-[#111322]">
                    Data Model ER
                  </Link>
                </li>
                <li>
                  <Link to="/s/sample-mern-demo?tab=api-map" className="hover:text-[#111322]">
                    API Map
                  </Link>
                </li>
                <li>
                  <Link to="/s/sample-mern-demo?tab=health" className="hover:text-[#111322]">
                    Codebase Health
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[#111322]">Workspace</h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                <li>
                  <Link to="/app" className="hover:text-[#111322]">
                    Projects Dashboard
                  </Link>
                </li>
                <li>
                  <Link to="/sign-in" className="hover:text-[#111322]">
                    Sign in
                  </Link>
                </li>
                <li>
                  <Link to="/sign-up" className="hover:text-[#111322]">
                    Create account
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}
