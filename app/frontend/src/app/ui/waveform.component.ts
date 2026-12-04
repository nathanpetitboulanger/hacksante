import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Veille listening visual: a breathing ring with gently moving bars (4 s loop).
 * Purely decorative (no audio exists: the detector is a mock).
 *   <ui-waveform [active]="listening" tone="primary" />
 */
@Component({
  selector: 'ui-waveform',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex items-center justify-center', 'aria-hidden': 'true' },
  template: `
    <span class="ring relative flex items-center justify-center rounded-full" [class.is-active]="active()" [class]="toneClass()" [style.width.px]="size()" [style.height.px]="size()">
      <span class="halo absolute inset-0 rounded-full"></span>
      <span class="relative flex h-1/3 items-center gap-[3px]">
        @for (b of bars(); track $index) {
          <span class="bar w-[4px] rounded-full" [style.animation-delay.ms]="b.delay" [style.height.%]="b.h"></span>
        }
      </span>
    </span>
  `,
  styles: `
    .ring { background: var(--c-primary-50); }
    .ring.danger { background: var(--c-danger-soft); }
    .halo { border: 2px solid var(--c-primary-500); opacity: .35; }
    .danger .halo { border-color: var(--c-tension); }
    .bar { background: var(--c-primary-600); transform-origin: center; transform: scaleY(.35); }
    .danger .bar { background: var(--c-tension); }
    .is-active .halo { animation: breathe 4s var(--e-standard) infinite; }
    .is-active .bar { animation: wave 1.6s var(--e-standard) infinite alternate; }
    @keyframes breathe { 0%,100% { transform: scale(1); opacity: .55; } 50% { transform: scale(1.12); opacity: .15; } }
    @keyframes wave { from { transform: scaleY(.3); } to { transform: scaleY(1); } }
    :host-context([data-theme='calm-dark']) .ring { background: var(--c-surface-2); }
  `,
})
export class WaveformComponent {
  readonly active = input(true);
  readonly size = input(160);
  readonly tone = input<'primary' | 'danger'>('primary');
  readonly barCount = input(9);

  protected readonly toneClass = computed(() => (this.tone() === 'danger' ? 'danger' : 'primary'));
  protected readonly bars = computed(() =>
    Array.from({ length: this.barCount() }, (_, i) => {
      const mid = (this.barCount() - 1) / 2;
      return { h: 100 - (Math.abs(i - mid) / (mid || 1)) * 55, delay: (i * 137) % 900 };
    }),
  );
}
