import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Loading placeholder with shimmer: `line` (text lines), `block` (card/image), `circle` (avatar).
 * Match the final layout; never a spinner on a blank page.
 *   <ui-skeleton variant="line" [lines]="3" />  <ui-skeleton variant="block" height="160px" />
 */
@Component({
  selector: 'ui-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', 'aria-hidden': 'true' },
  template: `
    @switch (variant()) {
      @case ('circle') {
        <span class="sk block rounded-full" [style.width]="width() ?? '48px'" [style.height]="width() ?? '48px'"></span>
      }
      @case ('block') {
        <span class="sk block rounded-lg" [style.width]="width() ?? '100%'" [style.height]="height() ?? '120px'"></span>
      }
      @default {
        <span class="flex flex-col gap-2" [style.width]="width() ?? '100%'">
          @for (w of lineWidths(); track $index) {
            <span class="sk block h-3.5 rounded-full" [style.width]="w"></span>
          }
        </span>
      }
    }
  `,
  styles: `
    .sk {
      background: linear-gradient(90deg, var(--c-surface-2) 0%, var(--c-surface-2) 35%, var(--c-surface) 50%, var(--c-surface-2) 65%, var(--c-surface-2) 100%);
      background-size: 200% 100%;
      animation: relais-shimmer 1.2s linear infinite;
    }
  `,
})
export class SkeletonComponent {
  readonly variant = input<'line' | 'block' | 'circle'>('line');
  readonly lines = input(1);
  readonly width = input<string | null>(null);
  readonly height = input<string | null>(null);

  protected readonly lineWidths = computed(() =>
    Array.from({ length: this.lines() }, (_, i) => (i === this.lines() - 1 && this.lines() > 1 ? '62%' : '100%')),
  );
}
