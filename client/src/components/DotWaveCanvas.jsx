import { useEffect, useRef } from 'react';
import { useReducedMotion } from '../hooks/useReducedMotion';

/**
 * Animated shimmering dot-matrix wave ribbon canvas with damped pointer ripples
 * and dual-harmonic silk crests inspired by the QDT hero backdrop.
 * Honors prefers-reduced-motion cleanly by rendering a single crisp sculpted frame.
 */
export default function DotWaveCanvas({ className = '' }) {
  const canvasRef = useRef(null);
  const pointerTargetRef = useRef({ x: -9999, y: -9999, active: false });
  const pointerCurrentRef = useRef({ x: -9999, y: -9999, strength: 0 });
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();

    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    function drawFrame(timeSec) {
      ctx.clearRect(0, 0, width, height);

      // Subtle breathing radial teal-obsidian glow underneath the particle field
      const driftX = 0.62 + Math.sin(timeSec * 0.25) * 0.08;
      const driftY = 0.36 + Math.cos(timeSec * 0.22) * 0.06;
      const bgGrad = ctx.createRadialGradient(
        width * driftX,
        height * driftY,
        24,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.9
      );
      bgGrad.addColorStop(0, '#1B3139');
      bgGrad.addColorStop(0.5, '#10171B');
      bgGrad.addColorStop(1, '#0B0E10');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Elastic damping for pointer glow + ripple wave
      const target = pointerTargetRef.current;
      const cur = pointerCurrentRef.current;
      if (target.active) {
        if (cur.strength < 0.02) {
          cur.x = target.x;
          cur.y = target.y;
        } else {
          cur.x += (target.x - cur.x) * 0.14;
          cur.y += (target.y - cur.y) * 0.14;
        }
        cur.strength += (1 - cur.strength) * 0.12;
      } else {
        cur.strength *= 0.92;
      }

      const spacing = width < 640 ? 15 : 13;
      const cols = Math.ceil(width / spacing) + 2;
      const rows = Math.ceil(height / spacing) + 2;

      for (let r = 0; r < rows; r += 1) {
        const y = r * spacing;
        const ny = y / height;

        for (let c = 0; c < cols; c += 1) {
          const x = c * spacing;
          const nx = x / width;

          // Intersecting diagonal wave ridges creating silk-like undulating crests
          const ridgeA =
            Math.sin(nx * 5.4 - ny * 3.5 + timeSec * 0.65) * 0.5 + 0.5;
          const ridgeB =
            Math.cos(nx * 3.2 + ny * 4.9 - timeSec * 0.45) * 0.5 + 0.5;

          const primaryRibbonY =
            0.58 - nx * 0.3 + Math.sin(nx * 3.7 + timeSec * 0.35) * 0.14;
          const counterRibbonY =
            0.34 + nx * 0.22 + Math.cos(nx * 4.1 - timeSec * 0.28) * 0.1;

          const sweepA = Math.exp(-Math.pow((ny - primaryRibbonY) * 2.6, 2));
          const sweepB =
            Math.exp(-Math.pow((ny - counterRibbonY) * 3.4, 2)) * 0.45;
          const sweepMask = Math.min(1.15, sweepA + sweepB);

          let energy =
            Math.pow(ridgeA * 0.58 + ridgeB * 0.42, 2.05) *
            (0.24 + 0.96 * sweepMask);

          if (cur.strength > 0.02) {
            const dx = x - cur.x;
            const dy = y - cur.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 170) {
              const falloff = 1 - dist / 170;
              const ringPulse =
                Math.sin(dist * 0.09 - timeSec * 4.2) * 0.12 + 0.36;
              energy += falloff * ringPulse * cur.strength;
            }
          }

          energy = Math.max(0.05, Math.min(1, energy));

          const radius = 0.72 + energy * 2.05;
          const alpha = 0.08 + energy * 0.82;

          // Interpolate between deep matte slate and luminous glacier cyan-silver
          const red = Math.round(52 + energy * 172);
          const green = Math.round(92 + energy * 155);
          const blue = Math.round(108 + energy * 145);

          ctx.fillStyle = `rgba(${red}, ${green}, ${blue}, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (reducedMotion) {
      drawFrame(1.4);
      return () => ro?.disconnect();
    }

    const start = performance.now();
    function tick(now) {
      const elapsed = (now - start) * 0.001;
      drawFrame(elapsed);
      rafId = requestAnimationFrame(tick);
    }
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerTargetRef.current = {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          active: true,
        };
      }}
      onPointerLeave={() => {
        pointerTargetRef.current.active = false;
      }}
      className={`h-full w-full ${className}`}
    />
  );
}
