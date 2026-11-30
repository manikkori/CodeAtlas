import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Show, UserButton } from '@clerk/react';
import gsap from 'gsap';
import { ArrowRight, Layers, Menu, Play, Terminal, X } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { scrollToTarget } from '../hooks/useSmoothScroll';

const HOME_NAV_ITEMS = [
  { id: 'hero', label: 'Overview', hash: '#top', href: '/' },
  { id: 'features', label: 'Capabilities', hash: '#features', href: '/#features' },
  { id: 'demo-flow', label: 'Live Trace', hash: '#demo-flow', href: '/#demo-flow' },
  { id: 'demo', label: 'Live Demo', to: '/s/sample-mern-demo' },
];

/**
 * Minimal geometric CodeAtlas SVG emblem representing AST nodes & directional trace edges.
 */
function BrandMark() {
  return (
    <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition duration-300 group-hover:border-[#67E8F9]/60 group-hover:bg-[#67E8F9]/10">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="h-4.5 w-4.5"
        fill="none"
      >
        <path
          d="M6.5 16.5L12 6.5L17.5 16.5H6.5Z"
          stroke="rgba(255,255,255,0.75)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="6.5" r="2" fill="#67E8F9" />
        <circle cx="6.5" cy="16.5" r="1.7" fill="#FFFFFF" />
        <circle cx="17.5" cy="16.5" r="1.7" fill="#34D399" />
      </svg>
    </span>
  );
}

/**
 * Unified obsidian-glass architectural navigation bar with scroll-spy pill highlights,
 * integrated bottom scroll progress bar, and responsive mobile drawer.
 */
export default function Navbar() {
  const location = useLocation();
  const reducedMotion = useReducedMotion();

  const headerRef = useRef(null);
  const progressLineRef = useRef(null);
  const mobileDrawerRef = useRef(null);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('hero');

  const isHomeRoute = location.pathname === '/';
  const isAppRoute = location.pathname.startsWith('/app');
  const isProjectRoute = location.pathname.startsWith('/app/projects/');
  const isShareRoute = location.pathname.startsWith('/s/');

  // Scroll depth detection, section scroll-spy, and integrated bottom progress hairline
  useEffect(() => {
    function syncScrollState() {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      setScrolled(y > 20);

      if (progressLineRef.current && isHomeRoute) {
        const doc = document.documentElement;
        const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
        const ratio = Math.min(1, Math.max(0, y / maxScroll));
        progressLineRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }

      if (isHomeRoute) {
        const traceEl = document.getElementById('demo-flow');
        const featuresEl = document.getElementById('features');
        const probeY = y + 180;

        if (traceEl && probeY >= traceEl.offsetTop) {
          setActiveSection('demo-flow');
        } else if (featuresEl && probeY >= featuresEl.offsetTop) {
          setActiveSection('features');
        } else {
          setActiveSection('hero');
        }
      }
    }

    syncScrollState();
    window.addEventListener('scroll', syncScrollState, { passive: true });
    window.addEventListener('resize', syncScrollState, { passive: true });
    return () => {
      window.removeEventListener('scroll', syncScrollState);
      window.removeEventListener('resize', syncScrollState);
    };
  }, [isHomeRoute]);

  // Subtle initial entrance on mount
  useLayoutEffect(() => {
    if (reducedMotion || !headerRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.from('.nav-entrance', {
        y: -8,
        opacity: 0,
        duration: 0.45,
        stagger: 0.05,
        ease: 'power3.out',
        clearProps: 'all',
      });
    }, headerRef);
    return () => ctx.revert();
  }, [reducedMotion]);

  // Snappy mobile drawer reveal
  useLayoutEffect(() => {
    if (!mobileOpen || reducedMotion || !mobileDrawerRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        mobileDrawerRef.current,
        { opacity: 0, y: -8 },
        { opacity: 1, y: 0, duration: 0.25, ease: 'power2.out', clearProps: 'transform' }
      );
    });
    return () => ctx.revert();
  }, [mobileOpen, reducedMotion]);

  function handleNavClick(e, item) {
    setMobileOpen(false);
    if (isHomeRoute && item.hash) {
      e.preventDefault();
      if (item.hash === '#top') {
        scrollToTarget(0);
        setActiveSection('hero');
      } else {
        scrollToTarget(item.hash);
        setActiveSection(item.id);
      }
    }
  }

  function isNavItemActive(item) {
    if (item.id === 'demo' && isShareRoute) return true;
    if (isHomeRoute) return activeSection === item.id;
    return false;
  }

  const routeBadge = isShareRoute
    ? 'Live Demo'
    : isProjectRoute
      ? 'Project Explorer'
      : isAppRoute
        ? 'Workspace'
        : null;

  return (
    <header
      ref={headerRef}
      className={`sticky top-0 z-40 border-b text-zinc-100 transition-all duration-300 ${
        scrolled
          ? 'border-white/[0.13] bg-[#0B0D0F]/92 shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)] backdrop-blur-2xl'
          : 'border-white/[0.08] bg-[#0D1113]/85 backdrop-blur-xl'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left: Brand Emblem + Wordmark + Route Context */}
        <div className="nav-entrance flex min-w-0 items-center gap-3">
          <Link
            to="/"
            onClick={(e) => {
              setMobileOpen(false);
              if (isHomeRoute) {
                e.preventDefault();
                scrollToTarget(0);
              }
            }}
            className="group flex items-center gap-2.5"
          >
            <BrandMark />
            <div className="flex items-center gap-2.5">
              <span className="font-display text-base font-bold tracking-tight text-white uppercase sm:text-lg">
                CODEATLAS
              </span>
              <span className="hidden border-l border-white/15 pl-2.5 font-mono text-[10px] leading-tight tracking-wider text-zinc-400 uppercase lg:inline-block">
                AST Maps &amp;
                <br />
                Flow Traces
              </span>
            </div>
          </Link>

          {routeBadge && (
            <span className="hidden items-center gap-1.5 rounded-full border border-[#67E8F9]/30 bg-[#67E8F9]/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#67E8F9] sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[#67E8F9]" />
              {routeBadge}
            </span>
          )}
        </div>

        {/* Center: Floating Obsidian Architectural Pill Navigation */}
        <nav
          aria-label="Main navigation"
          className="nav-entrance hidden items-center gap-0.5 rounded-full border border-white/[0.1] bg-white/[0.03] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] md:flex"
        >
          {HOME_NAV_ITEMS.map((item) => {
            const active = isNavItemActive(item);
            const pillClass = `relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200 ${
              active
                ? 'bg-white/[0.11] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'
            }`;

            const inner = (
              <>
                {active && (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-[#67E8F9] shadow-[0_0_8px_#67E8F9]"
                  />
                )}
                <span>{item.label}</span>
              </>
            );

            return item.to ? (
              <Link key={item.id} to={item.to} className={pillClass}>
                {inner}
              </Link>
            ) : (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => handleNavClick(e, item)}
                className={pillClass}
              >
                {inner}
              </a>
            );
          })}
        </nav>

        {/* Right: Auth / Workspace Actions + Mobile Toggle */}
        <div className="nav-entrance flex shrink-0 items-center gap-2">
          <Show when="signed-out">
            <Link
              to="/sign-in"
              className="hidden rounded-lg border border-white/15 bg-white/[0.03] px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/35 hover:text-white sm:inline-flex"
            >
              Sign in
            </Link>
            <Link
              to="/sign-up"
              className="group inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-[#101213] shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-[#67E8F9] active:scale-95"
            >
              <span>Get Started</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
          </Show>

          <Show when="signed-in">
            {(!isAppRoute || isProjectRoute) && (
              <Link
                to="/app"
                className="group inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-[#101213] shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-[#67E8F9] active:scale-95"
              >
                <span>{isProjectRoute ? 'All Projects' : 'Workspace'}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            )}
            <div className="flex items-center rounded-full border border-white/15 bg-white/[0.04] p-0.5">
              <UserButton />
            </div>
          </Show>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-zinc-200 transition hover:border-[#67E8F9]/60 hover:text-white md:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Integrated 2px Scroll Progress Hairline on Landing Route */}
      {isHomeRoute && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] overflow-hidden bg-white/[0.04]"
        >
          <div
            ref={progressLineRef}
            style={{ transform: 'scaleX(0)' }}
            className="h-full w-full origin-left bg-gradient-to-r from-[#5DA7B6] via-[#67E8F9] to-emerald-400"
          />
        </div>
      )}

      {/* Responsive Obsidian Mobile Navigation Sheet */}
      {mobileOpen && (
        <nav
          ref={mobileDrawerRef}
          aria-label="Mobile navigation"
          className="border-t border-white/10 bg-[#0B0E10]/98 px-4 py-4 backdrop-blur-2xl md:hidden"
        >
          <div className="flex flex-col gap-1.5">
            {HOME_NAV_ITEMS.map((item) => {
              const active = isNavItemActive(item);
              const ItemIcon =
                item.id === 'features'
                  ? Layers
                  : item.id === 'demo-flow'
                    ? Terminal
                    : item.id === 'demo'
                      ? Play
                      : ArrowRight;

              const rowClass = `flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-medium transition ${
                active
                  ? 'border-[#67E8F9]/40 bg-[#67E8F9]/10 text-white'
                  : 'border-white/[0.07] bg-white/[0.02] text-zinc-300 hover:border-white/20 hover:text-white'
              }`;

              const rowContent = (
                <>
                  <span className="flex items-center gap-2.5">
                    <ItemIcon
                      className={`h-4 w-4 ${active ? 'text-[#67E8F9]' : 'text-zinc-400'}`}
                    />
                    <span>{item.label}</span>
                  </span>
                  {active && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#67E8F9]" />
                  )}
                </>
              );

              return item.to ? (
                <Link
                  key={item.id}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={rowClass}
                >
                  {rowContent}
                </Link>
              ) : (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={(e) => handleNavClick(e, item)}
                  className={rowClass}
                >
                  {rowContent}
                </a>
              );
            })}

            <Show when="signed-out">
              <div className="mt-2 grid grid-cols-2 gap-2 border-t border-white/10 pt-3">
                <Link
                  to="/sign-in"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-center rounded-xl border border-white/15 bg-white/[0.03] px-3 py-2.5 text-xs font-medium text-zinc-200"
                >
                  Sign in
                </Link>
                <Link
                  to="/sign-up"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2.5 text-xs font-semibold text-[#101213]"
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </Show>
          </div>
        </nav>
      )}
    </header>
  );
}
