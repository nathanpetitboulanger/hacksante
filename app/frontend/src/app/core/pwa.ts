import { Injectable, computed, isDevMode, signal } from '@angular/core';

/**
 * PWA plumbing (SPEC §8.2 P2-3): service worker registration and the « Installer
 * l'application » prompt.
 *
 * `beforeinstallprompt` can fire before Angular has created any service, so the listener is
 * attached when this module is first imported (main.ts imports it before bootstrapping) and
 * the event is kept in a module-level signal that PwaInstallService exposes.
 */

/** Chrome's install prompt event (not in lib.dom.d.ts). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const deferredPrompt = signal<BeforeInstallPromptEvent | null>(null);
const installed = signal(false);

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Keep the browser's mini-infobar quiet: Réglages offers the install instead.
    e.preventDefault();
    deferredPrompt.set(e as BeforeInstallPromptEvent);
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt.set(null);
    installed.set(true);
  });
}

/**
 * Registers /sw.js in production builds only (never with `ng serve`, so hot reload and the
 * dev proxy are untouched). Registered after the page has loaded, off the critical path.
 */
export function registerServiceWorker(): void {
  if (isDevMode() || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const register = () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

@Injectable({ providedIn: 'root' })
export class PwaInstallService {
  /** True when the browser offers installation (Chrome, Edge, Android) and it was not done yet. */
  readonly canInstall = computed(() => deferredPrompt() !== null);
  /** Set once the app was installed during this visit. */
  readonly installed = installed.asReadonly();

  constructor() {
    // The module-level listeners run outside Angular's zone: these empty in-zone listeners make
    // sure a prompt arriving while a page is open triggers change detection.
    const tick = () => undefined;
    window.addEventListener('beforeinstallprompt', tick);
    window.addEventListener('appinstalled', tick);
  }

  /** Shows the browser's install dialog. Resolves true when the user accepted. */
  async install(): Promise<boolean> {
    const event = deferredPrompt();
    if (!event) return false;
    deferredPrompt.set(null); // a prompt event can only be used once
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === 'accepted') installed.set(true);
      return choice.outcome === 'accepted';
    } catch {
      return false;
    }
  }
}
