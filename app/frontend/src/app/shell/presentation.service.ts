import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

const STORAGE_KEY = 'relais.cadre';
const WIDE_QUERY = '(min-width: 1024px)';

/**
 * Presentation mode « cadre téléphone » (SPEC §8.2 P2-3), for the pitch on a laptop or a
 * projector: from 1024 px the app is shown inside a centred 390 × 844 phone, as an iframe of the
 * same origin, so the app inside really is 390 px wide (sheets, the fixed bottom bar and View
 * Transitions behave exactly as on a phone).
 *
 * On with `?cadre=telephone` (off with `?cadre=non`) or the switch in Réglages; remembered per
 * browser (localStorage). Never active below 1024 px nor inside the frame itself. The two
 * documents stay in sync through the `storage` event (the switch inside the frame turns the
 * frame off) and the inner app mirrors its URL onto the outer page, so a reload keeps the screen.
 */
@Injectable({ providedIn: 'root' })
export class PresentationService {
  private readonly doc = inject(DOCUMENT);
  private readonly win = this.doc.defaultView;
  private readonly router = inject(Router);

  /** True in the app running inside the phone frame. */
  readonly inFrame = isInFrame(this.win);
  private readonly enabledState = signal(readStored(this.win));
  private readonly wide = signal(this.win?.matchMedia?.(WIDE_QUERY).matches ?? false);

  /** The saved preference (shown by the Réglages switch, inside the frame too). */
  readonly enabled = this.enabledState.asReadonly();
  /** This page shows the phone frame instead of the app. */
  readonly framed = computed(() => this.enabledState() && this.wide() && !this.inFrame);
  /** Réglages offers the switch on wide screens and inside the frame (to leave it). */
  readonly available = computed(() => this.inFrame || this.wide());

  constructor() {
    const win = this.win;
    if (!win) return;
    this.readUrlParam(win);

    win.matchMedia?.(WIDE_QUERY).addEventListener?.('change', (e) => this.wide.set(e.matches));
    win.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY || e.key === null) this.enabledState.set(readStored(win));
    });

    if (this.inFrame) {
      // A phone has overlay scrollbars: a classic desktop scrollbar would eat 15 px of the 390.
      this.doc.documentElement.style.setProperty('scrollbar-width', 'none');
      // Mirror the inner URL on the outer page (same origin), so a reload or a copied link keeps the screen.
      this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)).subscribe((e) => {
        try {
          win.parent.history.replaceState(win.parent.history.state, '', e.urlAfterRedirects);
        } catch {
          /* cross-origin parent: nothing to sync */
        }
      });
    } else {
      // Leaving the frame: the outer router has not followed the inner navigation, catch up.
      let wasFramed = this.framed();
      effect(() => {
        const framed = this.framed();
        if (wasFramed && !framed) {
          const url = `${win.location.pathname}${win.location.search}${win.location.hash}`;
          untracked(() => void this.router.navigateByUrl(url, { replaceUrl: true }));
        }
        wasFramed = framed;
      });
    }
  }

  set(on: boolean): void {
    this.enabledState.set(on);
    try {
      if (on) this.win?.localStorage.setItem(STORAGE_KEY, '1');
      else this.win?.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* private mode: kept for this visit only */
    }
  }

  /** `?cadre=telephone` turns the frame on, `?cadre=non` off; the parameter is then removed. */
  private readUrlParam(win: Window): void {
    const url = new URL(win.location.href);
    const value = url.searchParams.get('cadre');
    if (value === null) return;
    const v = value.toLowerCase();
    if (['telephone', 'téléphone', 'oui', '1'].includes(v)) this.set(true);
    else if (['non', 'off', '0'].includes(v)) this.set(false);
    url.searchParams.delete('cadre');
    win.history.replaceState(win.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }
}

function isInFrame(win: Window | null): boolean {
  if (!win) return false;
  try {
    return win.self !== win.top;
  } catch {
    return true;
  }
}

function readStored(win: Window | null): boolean {
  try {
    return win?.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}
