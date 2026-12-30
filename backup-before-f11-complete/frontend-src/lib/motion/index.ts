/** Motion helpers. Every animation in Crucible honours `prefers-reduced-motion`. */
export const reducedMotion = (): boolean =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Runs a DOM update inside a View Transition when the browser supports it (cross-fade), else directly. */
export function withViewTransition(update: () => void): void {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (!reducedMotion() && typeof doc.startViewTransition === 'function') doc.startViewTransition(update);
  else update();
}
