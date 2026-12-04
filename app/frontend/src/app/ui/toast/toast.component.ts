import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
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
        >
          <span class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full" [class]="iconClass(t)">
            <ui-icon [name]="t.icon ?? icon(t)" [size]="18" [stroke]="2" />
          </span>
          <p class="flex-1 text-body font-semibold">{{ t.text }}</p>
          @if (t.actionLabel && t.action) {
            <button type="button" class="min-h-touch rounded-full px-3 font-bold text-primary-300 underline-offset-4 hover:underline" (click)="run(t)">
              {{ t.actionLabel }}
            </button>
          }
          <button type="button" class="inline-flex h-touch w-touch shrink-0 items-center justify-center rounded-full opacity-80 hover:opacity-100" aria-label="Fermer" (click)="service.dismiss(t.id)">
            <ui-icon name="x" [size]="18" />
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .toast { animation: relais-rise-in var(--d-base) var(--e-spring) both; }
    :host-context([data-theme='calm-dark']) .toast { background: var(--c-surface-2); color: var(--c-ink); }
  `,
})
export class ToastHostComponent {
  protected readonly service = inject(ToastService);

  protected icon(t: Toast): string {
    return TONE_ICON[t.tone];
  }

  protected iconClass(t: Toast): string {
    switch (t.tone) {
      case 'calm':
        return 'bg-calm text-on-solid';
      case 'watch':
        return 'bg-watch text-primary-900';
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
