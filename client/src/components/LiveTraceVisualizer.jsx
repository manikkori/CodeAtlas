import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  ArrowLeft,
  ArrowRight,
  FileCode2,
  Pause,
  Play,
} from 'lucide-react';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { updateCardSpotlight } from '../lib/pointerFx';
import DotPatternArt from './DotPatternArt';

// Node anchor coordinates inside the 640x190 schematic SVG
const NODE_SLOTS = [
  { x: 100, y: 48 },  // 01 Page (top-left)
  { x: 320, y: 48 },  // 02 API Call (top-mid)
  { x: 540, y: 48 },  // 03 Route (top-right)
  { x: 540, y: 142 }, // 04 Controller (bottom-right)
  { x: 320, y: 142 }, // 05 Model (bottom-mid)
  { x: 100, y: 142 }, // 06 Response -> UI (bottom-left)
];

// Directed edges matching step transitions (edge[i] feeds step i -> step i+1, plus wrap return 5 -> 0)
const CIRCUIT_PATHS = [
  'M 100 48 L 320 48',   // 0 -> 1 (Request)
  'M 320 48 L 540 48',   // 1 -> 2 (Request)
  'M 540 48 L 540 142',  // 2 -> 3 (Request)
  'M 540 142 L 320 142', // 3 -> 4 (Response query)
  'M 320 142 L 100 142', // 4 -> 5 (Response back)
  'M 100 142 L 100 48',  // 5 -> 0 (UI hydration return)
];

/**
 * Interactive GSAP-powered SVG request/response packet comet tracer + synchronized code snippet panel.
 */
export default function LiveTraceVisualizer({
  flowId = 'auth',
  routeLabel = 'POST /api/auth/login',
  steps = [],
  activeIdx = 0,
  isPlaying = true,
  onSelectStep,
  onTogglePlay,
  onPrev,
  onNext,
}) {
  const reducedMotion = useReducedMotion();
  const pathRefs = useRef([]);
  const nodeRefs = useRef([]);
  const detailRef = useRef(null);
  const pulseRingRef = useRef(null);

  const [trail, setTrail] = useState([
    NODE_SLOTS[0],
    NODE_SLOTS[0],
    NODE_SLOTS[0],
  ]);

  const activeStep = steps[activeIdx] || steps[0];
  const isResponse = activeStep?.tone === 'response';
  const activeColor = isResponse ? '#34D399' : '#67E8F9';

  // Edge leading INTO activeIdx
  const incomingEdgeIdx = useMemo(() => {
    if (activeIdx === 0) return 5;
    return activeIdx - 1;
  }, [activeIdx]);

  // GSAP-powered energy comet + destination node impact pulse
  useEffect(() => {
    const targetPos = NODE_SLOTS[activeIdx] || NODE_SLOTS[0];
    const pathEl = pathRefs.current[incomingEdgeIdx];
    const destNode = nodeRefs.current[activeIdx];
    const ringEl = pulseRingRef.current;

    if (reducedMotion || !pathEl || typeof pathEl.getTotalLength !== 'function') {
      setTrail([targetPos, targetPos, targetPos]);
      return undefined;
    }

    const totalLen = pathEl.getTotalLength();
    if (!totalLen) {
      setTrail([targetPos, targetPos, targetPos]);
      return undefined;
    }

    const proxy = { t: 0 };
    const ctx = gsap.context(() => {
      gsap.to(proxy, {
        t: 1,
        duration: 0.62,
        ease: 'power3.out',
        onUpdate: () => {
          const headD = proxy.t * totalLen;
          const tail1D = Math.max(0, headD - Math.min(24, totalLen * 0.14));
          const tail2D = Math.max(0, headD - Math.min(46, totalLen * 0.26));
          const p0 = pathEl.getPointAtLength(headD);
          const p1 = pathEl.getPointAtLength(tail1D);
          const p2 = pathEl.getPointAtLength(tail2D);
          setTrail([
            { x: p0.x, y: p0.y },
            { x: p1.x, y: p1.y },
            { x: p2.x, y: p2.y },
          ]);
        },
        onComplete: () => {
          if (destNode) {
            gsap.fromTo(
              destNode,
              { scale: 1 },
              {
                scale: 1.04,
                transformOrigin: '0px 0px',
                duration: 0.2,
                yoyo: true,
                repeat: 1,
                ease: 'power2.out',
              }
            );
          }
          if (ringEl) {
            gsap.fromTo(
              ringEl,
              { attr: { r: 6 }, opacity: 0.7 },
              { attr: { r: 28 }, opacity: 0, duration: 0.55, ease: 'power2.out' }
            );
          }
        },
      });
    });

    return () => ctx.revert();
  }, [activeIdx, flowId, incomingEdgeIdx, reducedMotion]);

  // Smooth GSAP step detail transition whenever hop or flow changes
  useEffect(() => {
    const el = detailRef.current;
    if (!el || reducedMotion) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { opacity: 0.35, y: 10 },
        { opacity: 1, y: 0, duration: 0.32, ease: 'power2.out', clearProps: 'transform' }
      );
    });
    return () => ctx.revert();
  }, [activeIdx, flowId, reducedMotion]);

  if (!activeStep) return null;

  const head = trail[0] || NODE_SLOTS[0];
  const wake1 = trail[1] || head;
  const wake2 = trail[2] || wake1;

  return (
    <div
      onPointerMove={updateCardSpotlight}
      className="qdt-dark-card relative flex flex-col justify-between overflow-hidden rounded-2xl p-5 text-white shadow-2xl sm:p-7"
    >
      {/* Subtle Dot-Matrix Orbital Accent matching QDT right technology panel */}
      <DotPatternArt
        variant="spiral"
        className="pointer-events-none absolute -top-6 -right-4 h-52 w-52 opacity-45"
      />

      {/* Top Status & Playback Row */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-xs text-zinc-400">
            / 00{activeIdx + 1}
          </span>
          <span className="font-mono text-xs font-medium tracking-wider text-zinc-200 uppercase">
            {routeLabel}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase transition-colors duration-300 ${
              isResponse
                ? 'border-emerald-400/40 bg-emerald-400/12 text-emerald-300'
                : 'border-cyan-300/40 bg-cyan-300/12 text-[#67E8F9]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isResponse ? 'bg-emerald-400' : 'bg-[#67E8F9]'
              }`}
            />
            {isResponse ? 'Response flow' : 'Request flow'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous trace step"
            className="rounded-full border border-white/15 bg-white/[0.04] p-1.5 text-zinc-200 transition hover:scale-105 hover:border-[#67E8F9] hover:text-white active:scale-95"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause live trace' : 'Play live trace'}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white transition hover:border-[#67E8F9] active:scale-95"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3 w-3 text-[#67E8F9]" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3 w-3 text-[#67E8F9]" />
                Play
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            aria-label="Next trace step"
            className="rounded-full border border-white/15 bg-white/[0.04] p-1.5 text-zinc-200 transition hover:scale-105 hover:border-[#67E8F9] hover:text-white active:scale-95"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Animated SVG Loop Diagram */}
      <div className="relative z-10 mt-5 overflow-x-auto rounded-xl border border-white/10 bg-[#0B0D0E]/90 p-3 sm:p-4">
        <svg
          viewBox="0 0 640 190"
          role="img"
          aria-label="Request and response pipeline diagram"
          className="h-auto min-w-[440px] w-full select-none"
        >
          <defs>
            <filter id="packetGlow" x="-70%" y="-70%" width="240%" height="240%">
              <feGaussianBlur stdDeviation="4.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Circuit Edges */}
          {CIRCUIT_PATHS.map((d, edgeIdx) => {
            const isActiveEdge = edgeIdx === incomingEdgeIdx;
            const isRespEdge = edgeIdx >= 3;
            const edgeStroke = isRespEdge ? '#34D399' : '#67E8F9';
            return (
              <g key={`circuit-${edgeIdx}`}>
                <path
                  ref={(el) => {
                    pathRefs.current[edgeIdx] = el;
                  }}
                  d={d}
                  fill="none"
                  stroke={isActiveEdge ? edgeStroke : 'rgba(255,255,255,0.14)'}
                  strokeWidth={isActiveEdge ? 2.5 : 1.3}
                  strokeDasharray={edgeIdx === 5 ? '5 4' : undefined}
                  strokeOpacity={isActiveEdge ? 0.95 : 1}
                />
              </g>
            );
          })}

          {/* Expanding Impact Ripple on Active Target Slot */}
          <circle
            ref={pulseRingRef}
            cx={NODE_SLOTS[activeIdx]?.x || 100}
            cy={NODE_SLOTS[activeIdx]?.y || 48}
            r="6"
            fill="none"
            stroke={activeColor}
            strokeWidth="1.5"
            opacity="0"
          />

          {/* Trailing Energy Comet Wake */}
          <circle cx={wake2.x} cy={wake2.y} r="2.8" fill={activeColor} fillOpacity="0.24" />
          <circle cx={wake1.x} cy={wake1.y} r="3.8" fill={activeColor} fillOpacity="0.48" />

          {/* Leading Luminous Packet Head */}
          <g transform={`translate(${head.x}, ${head.y})`}>
            <circle
              r="12"
              fill={activeColor}
              fillOpacity="0.25"
              filter="url(#packetGlow)"
            />
            <circle r="5.2" fill={activeColor} />
            <circle r="2.2" fill="#FFFFFF" />
          </g>

          {/* Interactive Circuit Nodes */}
          {steps.map((step, idx) => {
            const pos = NODE_SLOTS[idx];
            if (!pos) return null;
            const isActive = idx === activeIdx;
            const respNode = step.tone === 'response';
            const nodeAccent = respNode ? '#34D399' : '#67E8F9';

            return (
              <g
                key={`${flowId}-${step.id}`}
                transform={`translate(${pos.x}, ${pos.y})`}
                onClick={() => onSelectStep?.(idx)}
                className="cursor-pointer"
              >
                <g
                  ref={(el) => {
                    nodeRefs.current[idx] = el;
                  }}
                >
                  <rect
                    x="-74"
                    y="-24"
                    width="148"
                    height="48"
                    rx="10"
                    fill={isActive ? '#172227' : '#121517'}
                    stroke={isActive ? nodeAccent : 'rgba(255,255,255,0.16)'}
                    strokeWidth={isActive ? 1.9 : 1}
                  />
                  <text
                    x="-62"
                    y="-5"
                    fill={isActive ? nodeAccent : '#8E959E'}
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    0{idx + 1} · {step.kind.toUpperCase()}
                  </text>
                  <text
                    x="-62"
                    y="13"
                    fill="#FFFFFF"
                    fontSize="11.5"
                    fontWeight="600"
                    fontFamily="DM Sans, sans-serif"
                  >
                    {step.label.length > 18 ? `${step.label.slice(0, 17)}…` : step.label}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Synchronized Step Explanation & Highlighted Code */}
      <div
        ref={detailRef}
        className="relative z-10 mt-4 grid gap-3 lg:grid-cols-12"
      >
        <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0B0D0E]/90 p-3.5 lg:col-span-5">
          <p className="text-xs leading-relaxed text-zinc-200 sm:text-sm">
            {activeStep.narration}
          </p>
          <p className="mt-3 flex items-center gap-1.5 font-mono text-[11px] text-[#67E8F9]">
            <FileCode2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {activeStep.file}:{activeStep.lineRange}
            </span>
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0B0D0E] p-3.5 font-mono text-xs leading-relaxed lg:col-span-7">
          {activeStep.code.map((line, lIdx) => {
            const highlight = lIdx === 1 || lIdx === 2;
            return (
              <div
                key={`${flowId}-${activeStep.id}-code-${lIdx}`}
                className={`rounded px-2 py-0.5 transition-colors duration-200 ${
                  highlight
                    ? isResponse
                      ? 'border-l-2 border-emerald-400 bg-emerald-400/12 text-white'
                      : 'border-l-2 border-[#67E8F9] bg-[#67E8F9]/12 text-white'
                    : 'text-zinc-400'
                }`}
              >
                {line}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
