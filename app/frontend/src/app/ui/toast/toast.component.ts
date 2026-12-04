import { animate, style, transition, trigger } from '@angular/animations';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { prefersReducedMotion } from '../../core/motion';
import { IconComponent } from '../icon.component';
import { TONE_ICON } from '../tone';
import { Toast, ToastService } from './toast.service';

/**
 * Toast host (one per app, placed by the shell). Sits above the mobile tab bar
 * (`--toast-bottom`, set by the shell) and announces politely.
 */
@Component({
  selector: 'ui-toast',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  animations: [
    trigger('toast', [
      transition(':leave', [animate('{{ ms }}ms cubic-bezier(.4,0,1,1)', style({ opacity: 0, transform: '{{ to }}' }))], {
        params: { ms: 180, to: 'translateY(12px) scale(.98)' },
      }),
    ]),
  ],
  host: {
    class: 'pointer-events-none fixed inset-x-0 z-toast flex flex-col items-center gap-2 px-4',
    style: 'bottom: var(--toast-bottom, var(--sp-6))',
  },
  template: `
    <div aria-live="polite" aria-atomic="false" class="flex w-full flex-col items-center gap-2">
      @for (t of service.toasts(); track t.id) {
        <div
          class="toast pointer-events-auto flex w-full max-w-[480px] items-center gap-3 rounded-md bg-primary-900 px-4 py-3 text-on-primary shadow-3"
          role="status"
          [@toast]="{ value: t.id, params: exit() }"
        >
          <span class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full" [class]="iconClass(t)">
            <ui-icon [name]="t.icon ?? icon(t)" [size]="18" [stroke]="2" />
          </span>
          <p class="flex-1 text-body font-semibold">{{ t.text }}</p>
          @if (t.actionLabel && t.action) {
            <button type="button" class="toast-action press min-h-touch rounded-full px-3 font-bold underline-offset-4 hover:underline" (click)="run(t)">
              {{ t.actionLabel }}
            </button>
          }
          <button type="button" class="press inline-flex h-touch w-touch shrink-0 items-center justify-center rounded-full opacity-80 transition-opacity duration-fast hover:opacity-100" aria-label="Fermer" (click)="service.dismiss(t.id)">
            <ui-icon name="x" [size]="18" />
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .toast { --c-focus: var(--c-primary-300); animation: toast-in var(--d-slow) var(--e-spring) both; }
    .toast-action { color: var(--c-primary-300); }
    :host-context([data-theme='calm-dark']) .toast { --c-focus: var(--c-primary-700); background: var(--c-surface-2); color: var(--c-ink); border: 1px solid var(--c-border); }
    :host-context([data-theme='calm-dark']) .toast-action { color: var(--c-primary-700); }
    @keyframes toast-in { from { opacity: 0; transform: translateY(16px) scale(.96); } to { opacity: 1; transform: none; } }
  `,
})
export class ToastHostComponent {
  protected readonly service = inject(ToastService);

  protected exit(): { ms: number; to: string } {
    return prefersReducedMotion() ? { ms: 140, to: 'none' } : { ms: 180, to: 'translateY(12px) scale(.98)' };
  }

  protected icon(t: Toast): string {
    return TONE_ICON[t.tone];
  }

  protected iconClass(t: Toast): string {
    switch (t.tone) {
      case 'calm':
        return 'bg-calm text-on-solid';
      case 'watch':
        return 'bg-watch text-on-bright';
      case 'tension':
      case 'danger':
        return 'bg-tension text-on-solid';
      default:
        return 'bg-primary-700 text-on-primary';
    }
  }

  protected run(t: Toast): void {
    t.action?.();
    this.service.dismiss(t.id);
  }
}
