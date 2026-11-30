import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Show } from '@clerk/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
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
import { scrollToTarget, useSmoothScroll } from '../hooks/useSmoothScroll';
import { updateCardSpotlight } from '../lib/pointerFx';

gsap.registerPlugin(ScrollTrigger);

const TRACE_SCENARIOS = [
  {
    id: 'auth',
    tabLabel: 'Auth Login',
    routeLabel: 'POST /api/auth/login',
    steps: [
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
    ],
  },
  {
    id: 'task',
    tabLabel: 'Task Create',
    routeLabel: 'POST /api/tasks',
    steps: [
      {
        id: 'page',
        label: 'BoardPage',
        kind: 'Page',
        tone: 'request',
        icon: Layers,
        file: 'client/src/pages/BoardPage.jsx',
        lineRange: 'L22-L26',
        narration: 'BoardPage captures a new sprint item and dispatches createTask with optimistic UI.',
        code: [
          '22  async function onCreateTask(formValues) {',
          '23    const created = await createTask(formValues);',
          '24    setTasks((prev) => [created, ...prev]);',
          '25  }',
        ],
      },
      {
        id: 'api',
        label: 'POST /api/tasks',
        kind: 'API Call',
        tone: 'request',
        icon: Terminal,
        file: 'client/src/api/taskApi.js',
        lineRange: 'L10-L13',
        narration: 'Typed API helper attaches the Bearer JWT and posts the validated task body.',
        code: [
          '10  export async function createTask(payload) {',
          '11    const res = await api.post("/api/tasks", payload);',
          '12    return res.data.task;',
          '13  }',
        ],
      },
      {
        id: 'route',
        label: '/api/tasks',
        kind: 'Route',
        tone: 'request',
        icon: Route,
        file: 'server/src/routes/taskRoutes.js',
        lineRange: 'L5-L7',
        narration: 'Express passes POST /api/tasks through requireAuth middleware before createTask.',
        code: [
          '5   router.use(requireAuth);',
          '6   router.get("/", listTasks);',
          '7   router.post("/", createTask);',
        ],
      },
      {
        id: 'controller',
        label: 'taskController.create',
        kind: 'Controller',
        tone: 'request',
        icon: Server,
        file: 'server/src/controllers/taskController.js',
        lineRange: 'L18-L23',
        narration: 'Controller binds req.user.id as task owner and writes the validated record.',
        code: [
          '18  export async function createTask(req, res) {',
          '19    const task = await Task.create({ ...req.body, owner: req.user.id });',
          '20    return res.status(201).json({ task });',
          '21  }',
        ],
      },
      {
        id: 'model',
        label: 'Task Schema',
        kind: 'Model',
        tone: 'response',
        icon: GitBranch,
        file: 'server/src/models/Task.js',
        lineRange: 'L4-L9',
        narration: 'Mongoose Task schema enforces status enum and persists the document into tasks.',
        code: [
          '4   const taskSchema = new mongoose.Schema({',
          '5     title: { type: String, required: true, trim: true },',
          '6     status: { type: String, enum: ["todo", "doing", "done"] },',
          '7     owner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },',
          '8   });',
        ],
      },
      {
        id: 'collection',
        label: 'tasks (201 Created)',
        kind: 'Response',
        tone: 'response',
        icon: Database,
        file: 'server/src/controllers/taskController.js',
        lineRange: 'L20-L22',
        narration: 'Saved Task document returns as HTTP 201 JSON to update the Kanban board state.',
        code: [
          '19  const task = await Task.create({ ...req.body, owner: req.user.id });',
          '20  return res.status(201).json({ task });',
          '21  }',
        ],
      },
    ],
  },
  {
    id: 'project',
    tabLabel: 'Graph Load',
    routeLabel: 'GET /api/projects/:id',
    steps: [
      {
        id: 'page',
        label: 'ProjectPage',
        kind: 'Page',
        tone: 'request',
        icon: Layers,
        file: 'client/src/pages/ProjectPage.jsx',
        lineRange: 'L31-L35',
        narration: 'Workspace mounts React Flow lanes and requests the analyzed repository graph.',
        code: [
          '31  useEffect(() => {',
          '32    fetchProjectGraph(projectId).then(setProjectData);',
          '33  }, [projectId]);',
        ],
      },
      {
        id: 'api',
        label: 'GET /api/projects/:id',
        kind: 'API Call',
        tone: 'request',
        icon: Terminal,
        file: 'client/src/api/projectApi.js',
        lineRange: 'L14-L17',
        narration: 'Client sends GET /api/projects/:id requesting architecture nodes, edges, and metrics.',
        code: [
          '14  export async function fetchProjectGraph(id) {',
          '15    const { data } = await api.get(`/api/projects/${id}`);',
          '16    return data;',
          '17  }',
        ],
      },
      {
        id: 'route',
        label: '/api/projects/:id',
        kind: 'Route',
        tone: 'request',
        icon: Route,
        file: 'server/src/routes/projectRoutes.js',
        lineRange: 'L9-L11',
        narration: 'Router verifies Clerk session identity and dispatches project lookup.',
        code: [
          '9   router.get("/:id", requireAuth, getProject);',
          '10  router.post("/:id/ask", requireAuth, askProject);',
        ],
      },
      {
        id: 'controller',
        label: 'projectController.get',
        kind: 'Controller',
        tone: 'request',
        icon: Server,
        file: 'server/src/controllers/projectController.js',
        lineRange: 'L24-L28',
        narration: 'Controller checks ownerId authorization and selects serialized graph nodes and edges.',
        code: [
          '24  const project = await Project.findOne({ _id: req.params.id, ownerId });',
          '25  if (!project) return res.status(404).json({ error: "Not found" });',
          '26  return res.json({ project });',
        ],
      },
      {
        id: 'model',
        label: 'Project Schema',
        kind: 'Model',
        tone: 'response',
        icon: GitBranch,
        file: 'server/src/models/Project.js',
        lineRange: 'L11-L15',
        narration: 'MongoDB returns indexed architecture graph, ER entities, API endpoints, and health stats.',
        code: [
          '11  graph: { nodes: Array, edges: Array },',
          '12  erEntities: [mongoose.Schema.Types.Mixed],',
          '13  apiMap: [mongoose.Schema.Types.Mixed],',
          '14  metrics: { filesScanned: Number, cycles: Number },',
        ],
      },
      {
        id: 'collection',
        label: 'projects (200 OK)',
        kind: 'Response',
        tone: 'response',
        icon: Database,
        file: 'server/src/controllers/projectController.js',
        lineRange: 'L26-L27',
        narration: 'Hydrated AST graph streams back into React Flow lanes and Monaco code panels.',
        code: [
          '25  if (!project) return res.status(404).json({ error: "Not found" });',
          '26  return res.json({ project });',
        ],
      },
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

function SilkWaveArtwork({ reducedMotion }) {
  const svgRef = useRef(null);

  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg || reducedMotion) return undefined;

    const ctx = gsap.context(() => {
      gsap.to('.silk-wave-a', {
        y: -7,
        duration: 4.2,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('.silk-wave-b', {
        y: 8,
        x: -10,
        duration: 5.1,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, svgRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      viewBox="0 0 560 320"
      className="h-full w-full object-cover opacity-90"
      fill="none"
    >
      <defs>
        <linearGradient id="silkBeamA" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#13171A" stopOpacity="0" />
          <stop offset="50%" stopColor="#8CC7D4" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#E6F4F7" stopOpacity="0.85" />
        </linearGradient>
        <linearGradient id="silkBeamB" x1="20%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#5DA7B6" stopOpacity="0.1" />
          <stop offset="55%" stopColor="#94A3B8" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#101213" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        className="silk-wave-a"
        d="M-30 280C120 190 210 60 380 40C480 28 540 80 590 20"
        stroke="url(#silkBeamA)"
        strokeWidth="44"
        strokeLinecap="round"
      />
      <path
        className="silk-wave-b"
        d="M20 330C170 210 250 130 430 100C520 85 570 120 600 95"
        stroke="url(#silkBeamB)"
        strokeWidth="28"
        strokeLinecap="round"
      />
      <path
        className="silk-wave-a"
        d="M-10 210C140 160 270 190 420 95C500 45 550 55 585 35"
        stroke="rgba(255,255,255,0.25)"
        strokeWidth="1.5"
      />
    </svg>
  );
}

/**
 * Landing page modeled after the QDT split hero, dark dot-matrix showcase carousel,
 * interactive live request/response trace section, and minimalist dark footer,
 * energized with GSAP ScrollTrigger choreography and Lenis smooth scrolling.
 */
export default function LandingPage() {
  const reducedMotion = useReducedMotion();
  useSmoothScroll(!reducedMotion);

  const rootRef = useRef(null);
  const progressRef = useRef(null);
  const heroBannerRef = useRef(null);
  const heroWaveParallaxRef = useRef(null);
  const featuresSectionRef = useRef(null);
  const featuresGridRef = useRef(null);
  const traceSectionRef = useRef(null);
  const footerRef = useRef(null);
  const touchStartXRef = useRef(null);

  const [featurePage, setFeaturePage] = useState(0); // 0 -> 001..003, 1 -> 004..006
  const [showAllFeatures, setShowAllFeatures] = useState(false);
  const [slideDir, setSlideDir] = useState(1);

  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(true);

  const activeScenario = TRACE_SCENARIOS[scenarioIdx] || TRACE_SCENARIOS[0];
  const traceSteps = activeScenario.steps;

  // Auto-advance the active live trace flow
  useEffect(() => {
    if (!playing || reducedMotion) return undefined;
    const timer = setInterval(() => {
      setStepIdx((prev) => (prev + 1) % traceSteps.length);
    }, 1750);
    return () => clearInterval(timer);
  }, [playing, reducedMotion, traceSteps.length]);

  // Master GSAP + ScrollTrigger entrance & scrub choreography
  useLayoutEffect(() => {
    if (reducedMotion) return undefined;

    const ctx = gsap.context(() => {
      // 1. Hairline top scroll progress bar
      if (progressRef.current) {
        gsap.fromTo(
          progressRef.current,
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: rootRef.current,
              start: 'top top',
              end: 'bottom bottom',
              scrub: 0.2,
            },
          }
        );
      }

      // 2. Hero opening timeline (crisp staggered architectural entrance)
      const heroTl = gsap.timeline({
        defaults: { ease: 'power3.out', clearProps: 'all' },
      });
      heroTl
        .from('.hero-meta', { y: -10, opacity: 0, duration: 0.45 })
        .from('.hero-banner-item', { y: 20, opacity: 0, duration: 0.55, stagger: 0.08 }, '-=0.25')
        .from('.hero-split-item', { y: 24, opacity: 0, duration: 0.6, stagger: 0.07 }, '-=0.32');

      // 3. Hero DotWave subtle scroll parallax depth
      if (heroWaveParallaxRef.current && heroBannerRef.current) {
        gsap.to(heroWaveParallaxRef.current, {
          yPercent: 14,
          scale: 1.05,
          ease: 'none',
          scrollTrigger: {
            trigger: heroBannerRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.5,
          },
        });
      }

      // 4. Section 2: Core Capabilities header reveal on scroll
      gsap.from('.features-header-anim', {
        y: 28,
        opacity: 0,
        duration: 0.7,
        stagger: 0.09,
        ease: 'power3.out',
        clearProps: 'all',
        scrollTrigger: {
          trigger: featuresSectionRef.current,
          start: 'top 90%',
          once: true,
        },
      });

      // 5. Section 3: Live Trace split entrance
      gsap.from('.trace-left-anim', {
        y: 26,
        opacity: 0,
        duration: 0.65,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'all',
        scrollTrigger: {
          trigger: traceSectionRef.current,
          start: 'top 90%',
          once: true,
        },
      });

      gsap.from('.trace-right-anim', {
        y: 36,
        scale: 0.985,
        opacity: 0,
        duration: 0.75,
        ease: 'power3.out',
        clearProps: 'all',
        scrollTrigger: {
          trigger: traceSectionRef.current,
          start: 'top 88%',
          once: true,
        },
      });

      // 6. Section 4: Dark QDT Footer reveal
      gsap.from('.footer-reveal', {
        y: 24,
        opacity: 0,
        duration: 0.65,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'all',
        scrollTrigger: {
          trigger: footerRef.current,
          start: 'top bottom-=30',
          once: true,
        },
      });
    }, rootRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  // Directional GSAP card stagger whenever carousel page or view-all toggles
  useLayoutEffect(() => {
    const grid = featuresGridRef.current;
    if (!grid || reducedMotion) return undefined;

    const ctx = gsap.context(() => {
      const cards = grid.querySelectorAll('.feature-card-item');
      if (!cards.length) return;
      gsap.fromTo(
        cards,
        { opacity: 0, y: 20, x: slideDir * 22, scale: 0.975 },
        {
          opacity: 1,
          y: 0,
          x: 0,
          scale: 1,
          duration: 0.45,
          stagger: 0.06,
          ease: 'power3.out',
          clearProps: 'transform',
        }
      );
    }, featuresGridRef);

    ScrollTrigger.refresh();
    return () => ctx.revert();
  }, [featurePage, showAllFeatures, slideDir, reducedMotion]);

  const visibleFeatures = showAllFeatures
    ? FEATURE_CARDS
    : featurePage === 0
      ? FEATURE_CARDS.slice(0, 3)
      : FEATURE_CARDS.slice(3, 6);

  function goToFeaturePage(nextPage, dir) {
    setSlideDir(dir);
    setShowAllFeatures(false);
    setFeaturePage(nextPage);
  }

  function handlePrevFeature() {
    goToFeaturePage(featurePage === 0 ? 1 : 0, -1);
  }

  function handleNextFeature() {
    goToFeaturePage(featurePage === 1 ? 0 : 1, 1);
  }

  const handlePrevDemo = () => {
    setPlaying(false);
    setStepIdx((prev) => (prev === 0 ? traceSteps.length - 1 : prev - 1));
  };

  const handleNextDemo = () => {
    setPlaying(false);
    setStepIdx((prev) => (prev + 1) % traceSteps.length);
  };

  function selectScenario(idx) {
    setScenarioIdx(idx);
    setStepIdx(0);
    setPlaying(true);
  }

  function handleCardTouchStart(e) {
    touchStartXRef.current = e.touches?.[0]?.clientX ?? null;
  }

  function handleCardTouchEnd(e) {
    if (touchStartXRef.current == null || showAllFeatures) return;
    const endX = e.changedTouches?.[0]?.clientX;
    if (typeof endX !== 'number') return;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) > 45) {
      if (delta < 0) handleNextFeature();
      else handlePrevFeature();
    }
  }

  return (
    <main ref={rootRef} className="relative bg-white text-[#111315]">
      {/* Fixed 2px Glacier-Cyan Scroll Progress Hairline under sticky Navbar */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-16 right-0 left-0 z-30 h-[2px] bg-transparent"
      >
        <div
          ref={progressRef}
          className="h-full w-full origin-left scale-x-0 bg-gradient-to-r from-[#5DA7B6] via-[#67E8F9] to-emerald-400"
        />
      </div>

      {/* =====================================================================
          SECTION 1: SPLIT QDT HERO (Animated Dot-Wave Dark Top + Clean White Bottom)
          ===================================================================== */}
      <section aria-label="Introduction">
        {/* Top Animated Dot-Wave Canvas with Scroll Parallax */}
        <div
          ref={heroBannerRef}
          className="relative h-[265px] w-full overflow-hidden bg-[#0D1113] sm:h-[340px] lg:h-[385px]"
        >
          <div ref={heroWaveParallaxRef} className="absolute inset-0 will-change-transform">
            <DotWaveCanvas />
          </div>

          <div className="pointer-events-none relative z-10 mx-auto flex h-full max-w-6xl flex-col justify-between px-4 py-6 sm:px-6 sm:py-8">
            <div className="hero-meta flex items-center justify-between text-[11px] font-medium text-zinc-300/90">
              <span className="font-mono tracking-wide">/ Static Analysis Engine</span>
              <span className="hidden font-mono text-zinc-300/80 sm:inline">
                AST · Express · React · Mongoose
              </span>
            </div>

            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
              <p className="hero-banner-item max-w-md text-[clamp(1.35rem,3vw,2.15rem)] leading-tight font-normal tracking-tight text-white">
                Interactive clarity for dynamic codebases.
              </p>

              <div className="hero-banner-item pointer-events-auto flex flex-col items-start gap-2 sm:items-end">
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
                        className="flex h-8 w-8 items-center justify-center rounded-md bg-white text-[#111315] shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-[#67E8F9] active:scale-95 sm:h-9 sm:w-9"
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
            <div className="max-w-3xl">
              <p className="hero-split-item text-xs font-medium tracking-wide text-zinc-500 uppercase">
                Inspect · Trace · Understand
              </p>
              <h1 className="hero-split-item font-display mt-2 text-[clamp(1.9rem,4vw,3.15rem)] leading-[1.08] font-normal tracking-tight text-[#111315]">
                CodeAtlas: Interactive Architecture Maps &amp; Flow Walkthroughs.
              </h1>
              <p className="hero-split-item mt-4 max-w-2xl text-sm leading-relaxed text-zinc-600 sm:text-base">
                Static AST analysis built for developers who want to understand real full-stack repositories in minutes.
              </p>
            </div>

            <div className="hero-split-item flex flex-wrap items-center gap-3 lg:shrink-0">
              <Link
                to="/s/sample-mern-demo"
                className="group inline-flex items-center gap-2.5 rounded-lg bg-[#111315] px-5 py-3 text-sm font-medium text-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-[#1E2328] hover:shadow-md active:scale-95"
              >
                <span>Try Live Demo</span>
                <ArrowRight className="h-4 w-4 text-[#67E8F9] transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>

              <Show when="signed-out">
                <Link
                  to="/sign-up"
                  className="group inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-5 py-3 text-sm font-medium text-[#111315] transition duration-200 hover:-translate-y-0.5 hover:border-[#111315] active:scale-95"
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
              </Show>

              <Show when="signed-in">
                <Link
                  to="/app"
                  className="group inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-5 py-3 text-sm font-medium text-[#111315] transition duration-200 hover:-translate-y-0.5 hover:border-[#111315] active:scale-95"
                >
                  <span>Open Workspace</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
              </Show>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: ESSENTIAL CODEATLAS CAPABILITIES (Dark Matte Carousel + Flexible All-View)
          ===================================================================== */}
      <section
        id="features"
        ref={featuresSectionRef}
        aria-labelledby="features-heading"
        className="bg-[#101213] px-4 py-16 text-white sm:px-6 lg:py-24"
      >
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col items-center text-center">
            <span className="features-header-anim inline-flex items-center rounded-full border border-white/15 bg-white/[0.03] px-3.5 py-1 text-xs font-medium text-zinc-300">
              Core Capabilities
            </span>
            <h2
              id="features-heading"
              className="features-header-anim font-display mx-auto mt-4 max-w-2xl text-[clamp(1.75rem,3.6vw,3rem)] leading-tight font-normal tracking-tight text-white"
            >
              Explore Our Static Analysis &amp; Architecture Views
            </h2>
          </div>

          <div
            ref={featuresGridRef}
            onTouchStart={handleCardTouchStart}
            onTouchEnd={handleCardTouchEnd}
            className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
          >
            {visibleFeatures.map((feat) => {
              const Icon = feat.icon;
              return (
                <article
                  key={feat.num}
                  onPointerMove={updateCardSpotlight}
                  className="feature-card-item qdt-dark-card group flex flex-col justify-between overflow-hidden rounded-xl p-6"
                >
                  {/* Visual dot-matrix motif header matching QDT cards */}
                  <div className="relative h-40 overflow-hidden rounded-lg border border-white/[0.06] bg-[#101315]">
                    <span className="absolute top-3 left-3 z-10 font-mono text-[11px] text-zinc-400">
                      / {feat.num}
                    </span>
                    <span className="absolute top-3 right-3 z-10 flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-white/[0.04] text-[#67E8F9] transition-colors duration-300 group-hover:border-[#67E8F9]/40 group-hover:bg-[#67E8F9]/10">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <DotPatternArt
                      variant={feat.art}
                      className="h-full w-full opacity-90 transition-transform duration-500 ease-out group-hover:scale-105"
                    />
                  </div>

                  <div className="mt-6">
                    <Link
                      to={feat.to}
                      className="inline-flex items-center gap-2 text-lg font-medium text-white transition group-hover:text-[#67E8F9]"
                    >
                      <span>{feat.title}</span>
                      <ArrowUpRight className="h-4 w-4 text-zinc-400 transition duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#67E8F9]" />
                    </Link>

                    <p className="mt-2.5 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                      {feat.description}
                    </p>
                  </div>

                  <div className="mt-6 border-t border-white/8 pt-4">
                    <Link
                      to={feat.to}
                      className="inline-flex items-center gap-2 text-xs font-medium text-zinc-200 transition group-hover:text-[#67E8F9]"
                    >
                      <span>Explore view</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Flexible Carousel Stepper + Expand All Toggle */}
          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            {!showAllFeatures && (
              <>
                <button
                  type="button"
                  onClick={handlePrevFeature}
                  aria-label="Previous capabilities"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.03] text-zinc-300 transition hover:scale-105 hover:border-[#67E8F9] hover:text-white active:scale-95"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-2">
                  {[0, 1].map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => goToFeaturePage(p, p > featurePage ? 1 : -1)}
                      aria-label={`Capabilities page ${p + 1}`}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        featurePage === p
                          ? 'w-8 bg-[#67E8F9]'
                          : 'w-2 bg-white/25 hover:bg-white/45'
                      }`}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleNextFeature}
                  aria-label="Next capabilities"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.03] text-zinc-300 transition hover:scale-105 hover:border-[#67E8F9] hover:text-white active:scale-95"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setSlideDir(showAllFeatures ? -1 : 1);
                setShowAllFeatures((v) => !v);
              }}
              className="rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 font-mono text-[11px] text-zinc-300 transition hover:border-[#67E8F9] hover:text-[#67E8F9]"
            >
              {showAllFeatures ? 'Carousel View (3)' : 'View All (6)'}
            </button>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: LIVE REQUEST/RESPONSE TRACE DEMO (Multi-Flow Selector + Comet SVG)
          ===================================================================== */}
      <section
        id="demo-flow"
        ref={traceSectionRef}
        aria-labelledby="trace-heading"
        className="bg-[#F7F8FA] px-4 py-16 text-[#111315] sm:px-6 lg:py-24"
      >
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Left Selector Column matching QDT Technology Step Selector */}
          <div className="lg:col-span-5">
            <span className="trace-left-anim inline-flex items-center rounded-full border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-700">
              Live Request &amp; Response Trace
            </span>

            <h2
              id="trace-heading"
              className="trace-left-anim font-display mt-4 text-[clamp(1.75rem,3vw,2.45rem)] leading-tight font-normal tracking-tight text-[#111315]"
            >
              Watch Requests &amp; Responses Travel End-to-End
            </h2>

            <p className="trace-left-anim mt-3 text-sm leading-relaxed text-zinc-600">
              Switch between real full-stack endpoints or click any hop. Request packets travel UI to controller in cyan; database responses return in emerald synced to real source lines.
            </p>

            {/* Flexible Flow Switcher Tabs */}
            <div className="trace-left-anim mt-5 flex flex-wrap items-center gap-2">
              {TRACE_SCENARIOS.map((sc, idx) => {
                const isSelected = idx === scenarioIdx;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => selectScenario(idx)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition duration-200 ${
                      isSelected
                        ? 'bg-[#101213] text-[#67E8F9] shadow-sm'
                        : 'border border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500 hover:text-[#111315]'
                    }`}
                  >
                    {sc.tabLabel}
                  </button>
                );
              })}

              <Link
                to="/s/sample-mern-demo?tab=flows"
                className="group inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-[#111315] transition hover:border-[#111315]"
              >
                <span>Full Flow Player</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>

            <div className="trace-left-anim mt-7">
              <div className="mb-2.5 flex items-center justify-between text-xs text-zinc-500">
                <span>Select a trace hop</span>
                <span className="font-mono">
                  {stepIdx + 1} / {traceSteps.length}
                </span>
              </div>

              <div className="space-y-2">
                {traceSteps.map((step, idx) => {
                  const Icon = step.icon;
                  const active = idx === stepIdx;
                  const isResp = step.tone === 'response';

                  return (
                    <button
                      key={`${activeScenario.id}-${step.id}`}
                      type="button"
                      onClick={() => {
                        setPlaying(false);
                        setStepIdx(idx);
                      }}
                      aria-current={active ? 'step' : undefined}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition duration-200 ${
                        active
                          ? 'translate-x-1 border-[#101213] bg-[#101213] text-white shadow-sm'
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
                        className={`h-2 w-2 shrink-0 rounded-full transition-transform duration-300 ${
                          active
                            ? isResp
                              ? 'scale-125 bg-emerald-400 shadow-[0_0_8px_#34D399]'
                              : 'scale-125 bg-[#67E8F9] shadow-[0_0_8px_#67E8F9]'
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
          <div className="trace-right-anim lg:col-span-7 lg:sticky lg:top-24">
            <LiveTraceVisualizer
              flowId={activeScenario.id}
              routeLabel={activeScenario.routeLabel}
              steps={traceSteps}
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
      <footer
        ref={footerRef}
        className="bg-[#101213] px-4 pt-16 pb-10 text-white sm:px-6 lg:pt-20"
      >
        <div className="mx-auto max-w-6xl">
          {/* Upper Split CTA + Fluid Wave Graphic Card matching 00:36–00:40 */}
          <div className="footer-reveal grid grid-cols-1 gap-8 border-b border-white/10 pb-14 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-6">
              <div>
                <h2 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] leading-tight font-normal tracking-tight text-white">
                  Ready to Map Your Codebase?
                </h2>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-zinc-400">
                  Launch the live MERN demo without signing up, or create a workspace to analyze your own folder, ZIP, or GitHub repository.
                </p>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  to="/s/sample-mern-demo"
                  className="group inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-xs font-semibold text-[#111315] transition duration-200 hover:-translate-y-0.5 hover:bg-[#67E8F9] active:scale-95"
                >
                  <span>Try Live Demo</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>

                <Show when="signed-out">
                  <Link
                    to="/sign-up"
                    className="group inline-flex items-center gap-2 rounded-lg border border-white/20 px-5 py-2.5 text-xs font-medium text-white transition duration-200 hover:-translate-y-0.5 hover:border-[#67E8F9] active:scale-95"
                  >
                    <span>Create Account</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </Link>
                </Show>

                <Show when="signed-in">
                  <Link
                    to="/app"
                    className="group inline-flex items-center gap-2 rounded-lg border border-white/20 px-5 py-2.5 text-xs font-medium text-white transition duration-200 hover:-translate-y-0.5 hover:border-[#67E8F9] active:scale-95"
                  >
                    <span>Open Workspace</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </Link>
                </Show>
              </div>
            </div>

            <div
              onPointerMove={updateCardSpotlight}
              className="qdt-dark-card relative flex min-h-[210px] flex-col justify-between overflow-hidden rounded-2xl bg-[#0C0F11] p-6 lg:col-span-6"
            >
              <div className="pointer-events-none absolute inset-0">
                <SilkWaveArtwork reducedMotion={reducedMotion} />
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
                  className="group inline-flex items-center gap-1.5 rounded-md bg-white px-3.5 py-2 text-xs font-semibold text-[#111315] shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-[#67E8F9] active:scale-95"
                >
                  <span>Launch Tour</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
          </div>

          {/* Lower Clean Multi-Column Links matching 00:40–00:41 */}
          <div className="footer-reveal grid grid-cols-1 gap-8 pt-10 md:grid-cols-12">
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
                    <Link to="/s/sample-mern-demo" className="transition hover:text-[#67E8F9]">
                      Live Demo
                    </Link>
                  </li>
                  <li>
                    <Link to="/s/sample-mern-demo?tab=architecture" className="transition hover:text-[#67E8F9]">
                      Architecture Map
                    </Link>
                  </li>
                  <li>
                    <Link to="/s/sample-mern-demo?tab=flows" className="transition hover:text-[#67E8F9]">
                      Flow Player
                    </Link>
                  </li>
                  <li>
                    <Link to="/s/sample-mern-demo?tour=1" className="transition hover:text-[#67E8F9]">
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
                    <Link to="/s/sample-mern-demo?tab=blast" className="transition hover:text-[#67E8F9]">
                      Blast Radius
                    </Link>
                  </li>
                  <li>
                    <Link to="/s/sample-mern-demo?tab=data-model" className="transition hover:text-[#67E8F9]">
                      Data Model ER
                    </Link>
                  </li>
                  <li>
                    <Link to="/s/sample-mern-demo?tab=api-map" className="transition hover:text-[#67E8F9]">
                      API Map
                    </Link>
                  </li>
                  <li>
                    <Link to="/s/sample-mern-demo?tab=health" className="transition hover:text-[#67E8F9]">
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
                    <Link to="/app" className="transition hover:text-[#67E8F9]">
                      Projects
                    </Link>
                  </li>
                  <li>
                    <Link to="/sign-in" className="transition hover:text-[#67E8F9]">
                      Sign in
                    </Link>
                  </li>
                  <li>
                    <Link to="/sign-up" className="transition hover:text-[#67E8F9]">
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
              onClick={() => scrollToTarget(0)}
              className="group inline-flex items-center gap-1.5 font-mono text-[11px] font-medium tracking-wider text-zinc-300 uppercase transition hover:text-[#67E8F9]"
            >
              <span>Back to the top</span>
              <ArrowUp className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-y-0.5" />
            </button>
          </div>
        </div>
      </footer>
    </main>
  );
}
