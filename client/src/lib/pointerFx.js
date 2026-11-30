/**
 * Updates CSS custom properties (--spotlight-x / --spotlight-y) on cards
 * for subtle ambient cyan surface reflections on hover.
 */
export function updateCardSpotlight(event) {
  const el = event.currentTarget;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  el.style.setProperty('--spotlight-x', `${x.toFixed(1)}px`);
  el.style.setProperty('--spotlight-y', `${y.toFixed(1)}px`);
}
