import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { reducedMotion } from '@/lib/motion';

/** Blocks that fade up as they enter the viewport (one reusable pattern for every page). */
const REVEAL = [
  '.card', '.mi', '.kpi', '.attn', '.samp', '.ctxbar', '.holdhero', '.reco', '.decide', '.focus',
  '.dsum', '.hero-m', '.linkcard', '.fsec', '.summ', '.al', '.empty', '.stepper', '.mindex', '.agrid > *',
].join(',');
/** Groups whose children enter one after another (metric rows, fact strips, choice tiles). */
const STAGGER = '.mindex,.samp,.tiles,.acre,.counts,.kpis,.chlist';

/**
 * Wraps the routed page: a short enter transition on navigation (keyed by path in the shell) and a
 * scroll reveal for content blocks. Purely presentational; with reduced motion nothing is hidden.
 */
export function RouteFrame({ children }: { children: ReactNode; scope?: RefObject<HTMLElement | null> }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root || reducedMotion() || typeof IntersectionObserver === 'undefined') return;
    const seen = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          (e.target as HTMLElement).dataset.rv = 'in';
          io.unobserve(e.target);
        }
      },
      { rootMargin: '0px 0px -4% 0px', threshold: 0.02 },
    );
    let frame = 0;
    const scan = () => {
      frame = 0;
      let i = 0;
      root.querySelectorAll<HTMLElement>(REVEAL).forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        // only the outermost block animates; nested blocks ride along
        if (el.parentElement?.closest('[data-rv]')) return;
        el.dataset.rv = '';
        el.style.setProperty('--rv-d', `${Math.min(i, 6) * 30}ms`);
        if (el.matches(STAGGER)) {
          el.dataset.stg = '';
          Array.from(el.children).forEach((c, ci) => (c as HTMLElement).style.setProperty('--c', String(Math.min(ci, 10))));
        }
        i += 1;
        io.observe(el);
      });
    };
    scan();
    const mo = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(scan);
    });
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      io.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={ref} className="route">
      {children}
    </div>
  );
}
