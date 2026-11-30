import { useEffect, useRef } from 'react';
import { useReducedMotion } from '../hooks/useReducedMotion';

/**
 * Animated shimmering dot-matrix wave ribbon canvas inspired by the QDT hero backdrop.
 * Honors prefers-reduced-motion cleanly by rendering a single crisp sculpted frame.
 */
export default function DotWaveCanvas({ className = '' }) {
  const canvasRef = useRef(null);
  const pointerRef = useRef({ x: -9999, y: -9999, active: false });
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

      // Subtle atmospheric teal-slate gradient under the dots
      const bgGrad = ctx.createRadialGradient(
        width * 0.65,
        height * 0.35,
        20,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.85
      );
      bgGrad.addColorStop(0, '#182A30');
      bgGrad.addColorStop(0.55, '#101619');
      bgGrad.addColorStop(1, '#0C0F11');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      const spacing = width < 640 ? 15 : 13;
      const cols = Math.ceil(width / spacing) + 2;
      const rows = Math.ceil(height / spacing) + 2;
      const ptr = pointerRef.current;

      for (let r = 0; r < rows; r += 1) {
        const y = r * spacing;
        const ny = y / height;

        for (let c = 0; c < cols; c += 1) {
          const x = c * spacing;
          const nx = x / width;

          // Intersecting diagonal wave ridges replicating the silk-dot ribbon feel
          const ridgeA =
            Math.sin(nx * 5.2 - ny * 3.4 + timeSec * 0.55) * 0.5 + 0.5;
          const ridgeB =
            Math.cos(nx * 3.1 + ny * 4.8 - timeSec * 0.4) * 0.5 + 0.5;
          const sweepMask = Math.exp(-Math.pow((ny - (0.58 - nx * 0.32 + Math.sin(nx * 3.5 + timeSec * 0.3) * 0.14)) * 2.7, 2));

          let energy = Math.pow(ridgeA * 0.58 + ridgeB * 0.42, 2.2) * (0.28 + 0.95 * sweepMask);

          if (ptr.active) {
            const dx = x - ptr.x;
            const dy = y - ptr.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 140) {
              energy += (1 - dist / 140) * 0.38;
            }
          }

          energy = Math.max(0.05, Math.min(1, energy));

          const radius = 0.75 + energy * 1.95;
          const alpha = 0.08 + energy * 0.78;

          // Interpolate between slate charcoal and luminous glacier silver-teal
          const red = Math.round(58 + energy * 165);
          const green = Math.round(92 + energy * 150);
          const blue = Math.round(104 + energy * 145);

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
        pointerRef.current = {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          active: true,
        };
      }}
      onPointerLeave={() => {
        pointerRef.current.active = false;
      }}
      className={`h-full w-full ${className}`}
    />
  );
}
