import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  model,
  output,
  untracked,
  viewChild,
  Injector,
} from '@angular/core';
import { IconButtonComponent } from './icon-button.component';

let nextId = 0;
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Bottom sheet with drag handle; centred dialog from 768 px. role="dialog", focus trap,
 * Esc / backdrop close, focus returns to the opener.
 *   <ui-sheet [(open)]="callOpen" title="Qui appeler ?">…</ui-sheet>
 */
@Component({
  selector: 'ui-sheet',
  standalone: true,
  imports: [IconButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="fixed inset-0 z-sheet flex items-end justify-center md:items-center md:p-6">
        <div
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
          class="sheet-panel relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-xl bg-surface text-ink shadow-3 md:max-w-[560px] md:rounded-xl"
          [class.sheet-danger]="tone() === 'danger'"
          (keydown)="onKeydown($event)"
        >
          <div class="flex justify-center pt-2 md:hidden" aria-hidden="true">
            <span class="h-1.5 w-10 rounded-full bg-border"></span>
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
          <div class="overflow-y-auto px-5 pb-6 md:px-6" style="padding-bottom: max(var(--sp-6), env(safe-area-inset-bottom))">
            <ng-content />
          </div>
        </div>
      </div>
    }
  `,
  styles: `
    .sheet-backdrop { background: color-mix(in srgb, var(--c-primary-900) 45%, transparent); animation: relais-fade-in var(--d-base) var(--e-standard) both; }
    .sheet-panel { animation: sheet-up var(--d-slow) var(--e-spring) both; }
    .sheet-danger { box-shadow: inset 0 4px 0 var(--c-danger), var(--sh-3); }
    @keyframes sheet-up { from { transform: translateY(24px); opacity: 0; } to { transform: none; opacity: 1; } }
    @media (min-width: 768px) {
      @keyframes sheet-up { from { transform: translateY(8px) scale(.98); opacity: 0; } to { transform: none; opacity: 1; } }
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
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly doc = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private opener: HTMLElement | null = null;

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
