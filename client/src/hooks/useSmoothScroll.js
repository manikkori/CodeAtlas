import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

let activeLenis = null;

/**
 * Smoothly scrolls to a numeric Y offset, selector, or DOM element using Lenis when active,
 * falling back cleanly to native window scrolling when Lenis is unmounted or reduced-motion is set.
 */
export function scrollToTarget(target, { offset = -64, duration = 1.15 } = {}) {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  if (activeLenis && !prefersReduced) {
    activeLenis.scrollTo(target, {
      offset: target === 0 ? 0 : offset,
      duration,
      easing: (t) => 1 - Math.pow(1 - t, 4),
    });
    return;
  }

  if (typeof window === 'undefined') return;

  if (typeof target === 'number') {
    window.scrollTo({ top: target, behavior: prefersReduced ? 'auto' : 'smooth' });
    return;
  }

  const el =
    typeof target === 'string' ? document.querySelector(target) : target;
  if (el) {
    const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY + offset);
    window.scrollTo({ top, behavior: prefersReduced ? 'auto' : 'smooth' });
  }
}

/**
 * Mounts inertia smooth scrolling via Lenis synced frame-for-frame with GSAP ScrollTrigger.
 */
export function useSmoothScroll(enabled = true) {
  useEffect(() => {
    if (!enabled) {
      ScrollTrigger.refresh();
      return undefined;
    }

    const lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.4,
      autoRaf: false,
    });

    activeLenis = lenis;
    lenis.on('scroll', ScrollTrigger.update);

    const onTick = (time) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);

    // Handle initial hash navigation cleanly on landing load
    if (window.location.hash) {
      const targetEl = document.querySelector(window.location.hash);
      if (targetEl) {
        requestAnimationFrame(() => {
          lenis.scrollTo(targetEl, { offset: -64, duration: 1.0 });
        });
      }
    }

    ScrollTrigger.refresh();

    return () => {
      gsap.ticker.remove(onTick);
      if (activeLenis === lenis) {
        activeLenis = null;
      }
      lenis.destroy();
    };
  }, [enabled]);
}
