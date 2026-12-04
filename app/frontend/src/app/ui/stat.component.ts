import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { Tone } from '../core/api/models';
import { Stoppable, countUp } from '../core/motion';
import { TONE_TEXT } from './tone';

/**
 * Big number with count-up (600 ms) and the sentence that says what to conclude.
 *   <ui-stat [value]="12" suffix=" sur 22" label="fois, ça s’est apaisé avant la crise." />
 */
@Component({
  selector: 'ui-stat',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-1' },
  template: `
    <p class="t-num flex items-baseline gap-1" [class]="toneClass()">
      @if (prefix()) {
        <span class="text-h2 font-bold">{{ prefix() }}</span>
      }
      <span #num class="text-display font-extrabold" aria-hidden="true"></span>
      <span class="sr-only">{{ prefix() }}{{ format(value()) }}{{ suffix() }}</span>
      @if (suffix()) {
        <span class="text-h2 font-bold" aria-hidden="true">{{ suffix() }}</span>
      }
    </p>
    @if (label()) {
      <p class="text-body text-ink-2">{{ label() }}</p>
    }
    <ng-content />
  `,
})
export class StatComponent {
  readonly value = input.required<number>();
  readonly label = input<string | null>(null);
  readonly prefix = input<string>('');
  readonly suffix = input<string>('');
  readonly decimals = input(0);
  readonly tone = input<Tone>('neutral');
  readonly animate = input(true);

  private readonly num = viewChild.required<ElementRef<HTMLElement>>('num');
  private readonly destroyRef = inject(DestroyRef);

  /** The first count-up waits until the number scrolls into view (once). */
  private readonly seen = signal(false);

  constructor() {
    let from = 0;
    let running: Stoppable | null = null;
    effect(() => {
      const to = this.value();
      const seen = this.seen();
      const el = this.num().nativeElement;
      untracked(() => {
        running?.stop();
        if (!this.animate()) {
          el.textContent = this.format(to);
          return;
        }
        if (!seen) {
          el.textContent = this.format(from);
          return;
        }
        running = countUp(el, to, { from, format: (v) => this.format(v) });
        from = to;
      });
    });
    afterNextRender(() => {
      const el = this.num().nativeElement;
      if (typeof IntersectionObserver === 'undefined') return this.seen.set(true);
      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            this.seen.set(true);
            io.disconnect();
          }
        },
        { threshold: 0.4 },
      );
      io.observe(el);
      this.destroyRef.onDestroy(() => io.disconnect());
    });
  }

  protected toneClass(): string {
    return this.tone() === 'neutral' ? 'text-primary-700' : TONE_TEXT[this.tone()];
  }

  protected format(v: number): string {
    return v.toLocaleString('fr-FR', { maximumFractionDigits: this.decimals(), minimumFractionDigits: this.decimals() });
  }
}
