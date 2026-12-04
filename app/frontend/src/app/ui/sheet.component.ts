import { animate, group, query, style, transition, trigger } from '@angular/animations';
import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { prefersReducedMotion, tokenSeconds } from '../core/motion';
import { IconButtonComponent } from './icon-button.component';

let nextId = 0;
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Drag distance (px) or flick speed (px/ms) that closes the sheet. */
const CLOSE_DISTANCE = 110;
const CLOSE_VELOCITY = 0.55;

/**
 * Bottom sheet; centred dialog from 768 px. role="dialog", focus trap, Esc / backdrop close,
 * focus returns to the opener. Springs up on open; on phones it can be dragged down by its
 * handle (or header) to close, and springs back if the drag is short.
 *   <ui-sheet [(open)]="callOpen" title="Qui appeler ?">…</ui-sheet>
 */
@Component({
  selector: 'ui-sheet',
  standalone: true,
  imports: [IconButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  animations: [
    trigger('sheet', [
      transition(
        ':leave',
        [
          group([
            query('.sheet-backdrop', [animate('{{ ms }}ms cubic-bezier(.4,0,1,1)', style({ opacity: 0 }))]),
            query('.sheet-panel', [
              animate('{{ ms }}ms cubic-bezier(.4,0,1,1)', style({ transform: '{{ to }}', opacity: '{{ opacity }}' })),
            ]),
          ]),
        ],
        { params: { ms: 220, to: 'translateY(100%)', opacity: 1 } },
      ),
    ]),
  ],
  template: `
    @if (open()) {
      <div class="fixed inset-0 z-sheet flex items-end justify-center md:items-center md:p-6" [@sheet]="{ value: 'open', params: exit() }">
        <div
          #backdrop
          class="sheet-backdrop absolute inset-0 backdrop-blur-[2px]"
          aria-hidden="true"
          (click)="dismissible() && close()"
        ></div>
        <div
          #panel
          role="dialog"
          aria-modal="true"
          [attr.aria-labelledby]="title() ? titleId : null"
          [attr.aria-label]="title() ? null : ariaLabel()"
          tabindex="-1"
          class="sheet-panel relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-xl border-t border-border bg-surface text-ink shadow-3 md:max-w-[560px] md:rounded-xl md:border"
          [class.sheet-danger]="tone() === 'danger'"
          [class.is-dragging]="dragging()"
          (keydown)="onKeydown($event)"
        >
          <div
            class="grab flex flex-col"
            (pointerdown)="onDragStart($event)"
            (pointermove)="onDragMove($event)"
            (pointerup)="onDragEnd($event)"
            (pointercancel)="onDragEnd($event)"
          >
            <div class="flex justify-center pt-2.5 md:hidden" aria-hidden="true">
              <span class="handle h-1.5 w-11 rounded-full bg-border"></span>
            </div>
            <header class="flex items-start gap-3 px-5 pb-2 pt-3 md:px-6 md:pt-5">
              @if (title()) {
                <h2 [id]="titleId" class="flex-1 pt-2">{{ title() }}</h2>
              } @else {
                <span class="flex-1"></span>
              }
              @if (dismissible()) {
                <ui-icon-button icon="x" label="Fermer" (click)="close()" />
              }
            </header>
          </div>
          <div class="overflow-y-auto overscroll-contain px-5 pb-6 md:px-6" style="padding-bottom: max(var(--sp-6), env(safe-area-inset-bottom))">
            <ng-content />
          </div>
        </div>
      </div>
    }
  `,
  styles: `
    .sheet-backdrop { background: color-mix(in srgb, var(--c-primary-900) 45%, transparent); animation: relais-fade-in var(--d-base) var(--e-standard) both; }
    :host-context([data-theme='calm-dark']) .sheet-backdrop { background: color-mix(in srgb, var(--c-bg) 72%, transparent); }
    .sheet-panel { animation: sheet-up var(--d-slow) var(--e-spring) backwards; transition: transform var(--d-slow) var(--e-spring); }
    .sheet-panel.is-dragging { transition: none; }
    /* Surface continues below the panel so the spring's overshoot never shows a gap. */
    .sheet-panel { box-shadow: var(--sh-3), 0 64px 0 0 var(--c-surface); }
    .sheet-danger { box-shadow: inset 0 4px 0 var(--c-danger), var(--sh-3), 0 64px 0 0 var(--c-surface); }
    @media (min-width: 768px) { .sheet-panel { box-shadow: var(--sh-3); } .sheet-danger { box-shadow: inset 0 4px 0 var(--c-danger), var(--sh-3); } }
    .grab { touch-action: none; cursor: grab; }
    .is-dragging .grab { cursor: grabbing; }
    .is-dragging .handle { background: var(--c-ink-3); }
    @keyframes sheet-up { from { transform: translateY(100%); } to { transform: none; } }
    @media (min-width: 768px) {
      .grab { cursor: auto; touch-action: auto; }
      .sheet-panel { animation-name: dialog-in; animation-duration: var(--d-base); }
      @keyframes dialog-in { from { transform: translateY(12px) scale(.97); opacity: 0; } to { transform: none; opacity: 1; } }
    }
  `,
})
export class SheetComponent {
  readonly open = model(false);
  readonly title = input<string | null>(null);
  /** Accessible name when there is no visible title. */
  readonly ariaLabel = input<string | null>(null);
  readonly dismissible = input(true);
  readonly tone = input<'neutral' | 'danger'>('neutral');
  readonly closed = output<void>();

  protected readonly titleId = `ui-sheet-title-${++nextId}`;
  protected readonly dragging = signal(false);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly backdrop = viewChild<ElementRef<HTMLElement>>('backdrop');
  private readonly doc = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private opener: HTMLElement | null = null;
  private drag: { id: number; y0: number; dy: number; lastY: number; lastT: number; v: number } | null = null;

  constructor() {
    effect(() => {
      const isOpen = this.open();
      untracked(() => (isOpen ? this.onOpen() : this.onClose()));
    });
  }

  close(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.closed.emit();
  }

  /** Exit: slides down on phones, fades and settles as a dialog, fades only when reduced. */
  protected exit(): { ms: number; to: string; opacity: number } {
    const fast = Math.round(tokenSeconds('d-fast') * 1000);
    if (prefersReducedMotion()) return { ms: fast, to: 'none', opacity: 0 };
    if (this.isDialog()) return { ms: fast, to: 'translateY(8px) scale(.98)', opacity: 0 };
    return { ms: Math.round(tokenSeconds('d-base') * 1000), to: 'translateY(100%)', opacity: 1 };
  }

  private isDialog(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(min-width: 768px)').matches;
  }

  // ---------------------------------------------------------------- drag to close (phones)

  protected onDragStart(event: PointerEvent): void {
    if (!this.dismissible() || this.isDialog() || event.button !== 0) return;
    if ((event.target as Element).closest('button, a, input, textarea, select')) return;
    const now = performance.now();
    this.drag = { id: event.pointerId, y0: event.clientY, dy: 0, lastY: event.clientY, lastT: now, v: 0 };
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    this.dragging.set(true);
  }

  protected onDragMove(event: PointerEvent): void {
    const d = this.drag;
    if (!d || event.pointerId !== d.id) return;
    const raw = event.clientY - d.y0;
    // Down follows the finger; up resists (a little give, then stops).
    d.dy = raw >= 0 ? raw : -Math.min(16, Math.sqrt(-raw) * 2);
    const now = performance.now();
    if (now > d.lastT) d.v = (event.clientY - d.lastY) / (now - d.lastT);
    d.lastY = event.clientY;
    d.lastT = now;
    const panel = this.panel()?.nativeElement;
    if (!panel) return;
    panel.style.transform = `translateY(${d.dy}px)`;
    const backdrop = this.backdrop()?.nativeElement;
    if (backdrop) backdrop.style.opacity = String(Math.max(0.2, 1 - Math.max(0, d.dy) / panel.offsetHeight));
  }

  protected onDragEnd(event: PointerEvent): void {
    const d = this.drag;
    if (!d || event.pointerId !== d.id) return;
    this.drag = null;
    this.dragging.set(false);
    if (d.dy > CLOSE_DISTANCE || (d.dy > 24 && d.v > CLOSE_VELOCITY)) {
      this.close();
      return;
    }
    // Spring back (the panel's transform transition uses --e-spring).
    const panel = this.panel()?.nativeElement;
    const backdrop = this.backdrop()?.nativeElement;
    if (panel) panel.style.transform = '';
    if (backdrop) backdrop.style.opacity = '';
  }

  // ---------------------------------------------------------------- focus

  private onOpen(): void {
    this.opener = this.doc.activeElement as HTMLElement | null;
    this.doc.body.style.overflow = 'hidden';
    afterNextRender(
      () => {
        const panel = this.panel()?.nativeElement;
        if (!panel) return;
        const first = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).find(
          (el) => !el.closest('header') || !this.dismissible(),
        );
        (first ?? panel).focus();
      },
      { injector: this.injector },
    );
  }

  private onClose(): void {
    this.drag = null;
    this.dragging.set(false);
    this.doc.body.style.overflow = '';
    const opener = this.opener;
    this.opener = null;
    if (opener && typeof opener.focus === 'function') setTimeout(() => opener.focus(), 0);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.dismissible()) {
      event.stopPropagation();
      this.close();
      return;
    }
    if (event.key !== 'Tab') return;
    const panel = this.panel()?.nativeElement;
    if (!panel) return;
    const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && (this.doc.activeElement === first || this.doc.activeElement === panel)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && this.doc.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
}
