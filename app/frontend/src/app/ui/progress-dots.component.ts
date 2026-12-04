import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Step indicator for flows ("Étape 2 sur 4"), announced politely.
 *   <ui-progress-dots [total]="4" [current]="2" />
 */
@Component({
  selector: 'ui-progress-dots',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex items-center gap-2' },
  template: `
    @for (i of indexes(); track i) {
      <span
        class="h-2 rounded-full transition-[width,background-color] duration-base ease-standard"
        [class]="i === current() ? 'w-6 bg-primary-700' : i < current() ? 'w-2 bg-primary-300' : 'w-2 bg-border'"
        aria-hidden="true"
      ></span>
    }
    <span class="sr-only" aria-live="polite">Étape {{ current() }} sur {{ total() }}</span>
  `,
})
export class ProgressDotsComponent {
  readonly total = input.required<number>();
  /** 1-based. */
  readonly current = input.required<number>();
  protected readonly indexes = computed(() => Array.from({ length: this.total() }, (_, i) => i + 1));
}
