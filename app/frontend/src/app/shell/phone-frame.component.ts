import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { ButtonComponent } from '../ui/button.component';
import { BrandMarkComponent } from './brand-mark.component';
import { PresentationService } from './presentation.service';

/** Device geometry (also written in the styles below): a 390 × 844 phone viewport. */
const SCREEN_W = 390;
const SCREEN_H = 844;
const BEZEL = 12;
const MARGIN = 24;

/**
 * Presentation mode: the app inside a centred 390 × 844 phone on a soft background
 * (PresentationService). The phone is an iframe of the same origin, scaled down when the
 * window is shorter than the device. The stage follows the theme of the screen inside
 * (calm-dark in Ça monte, Plan B, Veille), so the room dims with the phone.
 */
@Component({
  selector: 'app-phone-frame',
  standalone: true,
  imports: [BrandMarkComponent, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="stage">
      <div class="corner corner-left">
        <app-brand-mark [size]="40" />
      </div>
      <div class="corner corner-right">
        <ui-button variant="secondary" icon="x" (click)="leave()">Quitter le cadre</ui-button>
      </div>

      <div class="fit" [style.transform]="'scale(' + scale() + ')'">
        <div class="device">
          <div class="screen">
            <iframe #frame [src]="src" title="Relais, présenté dans un téléphone" (load)="onLoad()"></iframe>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: `
    :host { position: fixed; inset: 0; z-index: var(--z-toast); }
    .stage {
      position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; overflow: hidden;
      background:
        radial-gradient(60% 70% at 50% 45%, var(--c-primary-50) 0%, transparent 70%),
        var(--c-bg);
      transition: background-color var(--d-hero) var(--e-standard);
    }
    :host-context([data-theme='calm-dark']) .stage {
      background: radial-gradient(60% 70% at 50% 45%, var(--c-surface) 0%, transparent 70%), var(--c-bg);
    }
    .corner { position: absolute; top: var(--sp-6); display: flex; align-items: center; gap: var(--sp-3); }
    .corner-left { left: var(--sp-8); }
    .corner-right { right: var(--sp-8); }
    .device {
      flex-shrink: 0;
      width: 414px;
      height: 868px;
      padding: 12px;
      border-radius: 42px;
      background: var(--c-primary-900);
      box-shadow:
        0 0 0 1px color-mix(in srgb, var(--c-primary-900) 70%, var(--c-ink-3)),
        inset 0 0 0 2px color-mix(in srgb, var(--c-primary-900) 80%, var(--c-ink-3)),
        var(--sh-3),
        0 40px 80px color-mix(in srgb, var(--c-primary-900) 22%, transparent);
      animation: relais-rise-in var(--d-hero) var(--e-standard) both;
    }
    /* The scale lives on a wrapper: the device's entrance animation also sets transform. */
    .fit { flex-shrink: 0; transform-origin: center center; }
    /* Small radius: the app's bottom bar reaches the corners (a phone would add a safe area). */
    .screen { width: 390px; height: 844px; border-radius: 30px; overflow: hidden; background: var(--c-bg); isolation: isolate; }
    iframe { display: block; width: 390px; height: 844px; border: 0; background: var(--c-bg); }
  `,
})
export class PhoneFrameComponent {
  private readonly presentation = inject(PresentationService);
  private readonly doc = inject(DOCUMENT);
  private readonly frame = viewChild.required<ElementRef<HTMLIFrameElement>>('frame');

  /** Loaded once: the outer router is not followed afterwards (the inner app mirrors its URL here). */
  protected readonly src = inject(DomSanitizer).bypassSecurityTrustResourceUrl(innerUrl(this.doc));
  protected readonly scale = signal(1);
  private observer: MutationObserver | null = null;

  constructor() {
    const win = this.doc.defaultView;
    const fit = () => {
      if (!win) return;
      const h = (win.innerHeight - 2 * MARGIN) / (SCREEN_H + 2 * BEZEL);
      const w = (win.innerWidth - 2 * MARGIN) / (SCREEN_W + 2 * BEZEL);
      this.scale.set(Math.max(0.5, Math.min(1, h, w)));
    };
    fit();
    win?.addEventListener('resize', fit);
    inject(DestroyRef).onDestroy(() => {
      win?.removeEventListener('resize', fit);
      this.observer?.disconnect();
      this.doc.documentElement.removeAttribute('data-theme');
    });
    // The outer page shows no route: start from the light stage.
    this.doc.documentElement.removeAttribute('data-theme');
  }

  /** Mirror the inner theme (calm-dark) on the stage, so the room dims with the phone. */
  protected onLoad(): void {
    this.observer?.disconnect();
    let inner: HTMLElement | undefined;
    try {
      inner = this.frame().nativeElement.contentDocument?.documentElement;
    } catch {
      return;
    }
    if (!inner) return;
    const html = this.doc.documentElement;
    const sync = () => {
      const theme = inner!.getAttribute('data-theme');
      if (theme) html.setAttribute('data-theme', theme);
      else html.removeAttribute('data-theme');
    };
    sync();
    this.observer = new MutationObserver(sync);
    this.observer.observe(inner, { attributes: true, attributeFilter: ['data-theme'] });
  }

  protected leave(): void {
    this.presentation.set(false);
  }
}

/** The current URL without the `cadre` parameter. */
function innerUrl(doc: Document): string {
  const loc = doc.defaultView?.location;
  if (!loc) return '/';
  const url = new URL(loc.href);
  url.searchParams.delete('cadre');
  return `${url.pathname}${url.search}${url.hash}`;
}
