import { animate, stagger } from 'motion';

/**
 * Imperative motion helpers (motion.dev vanilla). Angular animations handle enter/leave,
 * the router's View Transitions handle page changes; these cover count-ups, heart bursts,
 * staggers and springs (SPEC §7.5). Every helper honours reduced motion.
 */

/** True when the system or the in-app toggle asks for reduced motion. */
export function prefersReducedMotion(): boolean {
  if (typeof document === 'undefined') return true;
  if (document.documentElement.getAttribute('data-motion') === 'reduced') return true;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Reads a duration token (e.g. "d-base") in seconds. */
export function tokenSeconds(name: 'd-instant' | 'd-fast' | 'd-base' | 'd-slow' | 'd-hero'): number {
  const fallback = { 'd-instant': 0.08, 'd-fast': 0.14, 'd-base': 0.22, 'd-slow': 0.36, 'd-hero': 0.56 }[name];
  if (typeof document === 'undefined') return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
  const ms = parseFloat(raw);
  return Number.isFinite(ms) ? ms / 1000 : fallback;
}

/** Cubic-bezier of the tokens (motion wants arrays). */
export const EASE = {
  standard: [0.2, 0.8, 0.2, 1] as [number, number, number, number],
  exit: [0.4, 0, 1, 1] as [number, number, number, number],
  spring: [0.34, 1.56, 0.64, 1] as [number, number, number, number],
};

export interface Stoppable {
  stop(): void;
}
const NOOP: Stoppable = { stop: () => undefined };

/** Count-up of a number into an element's text (KPIs: 600 ms). */
export function countUp(
  el: Element,
  to: number,
  opts: { from?: number; duration?: number; format?: (v: number) => string } = {},
): Stoppable {
  const format = opts.format ?? ((v: number) => String(Math.round(v)));
  if (prefersReducedMotion()) {
    el.textContent = format(to);
    return NOOP;
  }
  const controls = animate(opts.from ?? 0, to, {
    duration: opts.duration ?? 0.6,
    ease: EASE.standard,
    onUpdate: (v: number) => (el.textContent = format(v)),
  });
  return { stop: () => controls.stop() };
}

/** Items arriving one after another (brief items: 60 ms apart; 8 px rise). */
export function staggerIn(elements: Element[] | NodeListOf<Element>, gap = 0.06, rise = 8): Stoppable {
  const list = Array.from(elements);
  if (!list.length) return NOOP;
  if (prefersReducedMotion()) {
    const c = animate(list, { opacity: [0, 1] }, { duration: tokenSeconds('d-fast') });
    return { stop: () => c.stop() };
  }
  const c = animate(
    list,
    { opacity: [0, 1], transform: [`translateY(${rise}px)`, 'translateY(0px)'] },
    { duration: tokenSeconds('d-base'), ease: EASE.standard, delay: stagger(gap) },
  );
  return { stop: () => c.stop() };
}

/** Spring scale pop (chips on select, gauge steps). */
export function pop(el: Element, scale = 1.08): Stoppable {
  if (prefersReducedMotion()) return NOOP;
  const c = animate(el, { transform: ['scale(1)', `scale(${scale})`, 'scale(1)'] }, { duration: tokenSeconds('d-slow'), ease: EASE.spring });
  return { stop: () => c.stop() };
}

/** Heart: 1 → 1.3 → 1 with six small particles (420 ms). */
export function heartBurst(el: HTMLElement, color = 'var(--c-tension)'): void {
  if (prefersReducedMotion()) return;
  animate(el, { transform: ['scale(1)', 'scale(1.3)', 'scale(1)'] }, { duration: 0.42, ease: EASE.spring });
  const host = el.parentElement ?? el;
  const rect = el.getBoundingClientRect();
  const hostRect = host.getBoundingClientRect();
  const cx = rect.left - hostRect.left + rect.width / 2;
  const cy = rect.top - hostRect.top + rect.height / 2;
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  for (let i = 0; i < 6; i++) {
    const p = document.createElement('span');
    p.setAttribute('aria-hidden', 'true');
    Object.assign(p.style, {
      position: 'absolute',
      left: `${cx - 3}px`,
      top: `${cy - 3}px`,
      width: '6px',
      height: '6px',
      borderRadius: '999px',
      background: color,
      pointerEvents: 'none',
    });
    host.appendChild(p);
    const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
    const d = 18;
    animate(
      p,
      { transform: ['translate(0,0) scale(1)', `translate(${Math.cos(angle) * d}px, ${Math.sin(angle) * d}px) scale(0.4)`], opacity: [1, 0] },
      { duration: 0.42, ease: EASE.standard },
    ).then(() => p.remove());
  }
}

/** Sheet / card springing up from below. */
export function springUp(el: Element, distance = 24): Stoppable {
  if (prefersReducedMotion()) {
    const c = animate(el, { opacity: [0, 1] }, { duration: tokenSeconds('d-fast') });
    return { stop: () => c.stop() };
  }
  const c = animate(
    el,
    { opacity: [0, 1], transform: [`translateY(${distance}px)`, 'translateY(0px)'] },
    { type: 'spring', stiffness: 380, damping: 32 },
  );
  return { stop: () => c.stop() };
}

/**
 * Circular reveal for the next page change (opening Ça monte from the centre button, SPEC §7.5).
 * Call it in the click handler, before navigating: the router's View Transition then grows the
 * new page (already in calm-dark) in a circle from `origin`. The CSS lives in base.css
 * (`html[data-reveal]`). No-op with reduced motion (the transition is skipped).
 */
export function prepareReveal(origin: Element | { x: number; y: number }): void {
  if (typeof document === 'undefined' || prefersReducedMotion()) return;
  if (!('startViewTransition' in document)) return;
  let x: number;
  let y: number;
  if (origin instanceof Element) {
    const r = origin.getBoundingClientRect();
    x = r.left + r.width / 2;
    y = r.top + r.height / 2;
  } else {
    ({ x, y } = origin);
  }
  const html = document.documentElement;
  html.style.setProperty('--reveal-x', `${Math.round(x)}px`);
  html.style.setProperty('--reveal-y', `${Math.round(y)}px`);
  html.setAttribute('data-reveal', 'true');
  clearTimeout(revealTimer);
  // Lazy routes can take a moment: keep the flag long enough, then clean up.
  revealTimer = setTimeout(() => html.removeAttribute('data-reveal'), tokenSeconds('d-hero') * 1000 + 1200);
}
let revealTimer: ReturnType<typeof setTimeout> | undefined;

/** Clears a pending reveal (e.g. the navigation was cancelled). */
export function clearReveal(): void {
  clearTimeout(revealTimer);
  if (typeof document !== 'undefined') document.documentElement.removeAttribute('data-reveal');
}

/** Short vibration when supported and motion is allowed (crisis detection). */
export function vibrate(pattern: number | number[] = 120): void {
  if (prefersReducedMotion()) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* not supported */
  }
}

export { animate, stagger };
