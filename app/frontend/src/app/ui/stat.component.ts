import { ChangeDetectionStrategy, Component, ElementRef, effect, input, untracked, viewChild } from '@angular/core';
import { Tone } from '../core/api/models';
import { countUp } from '../core/motion';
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
      <span #num class="text-display font-extrabold" aria-hidden="true">{{ format(value()) }}</span>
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

  constructor() {
    let from = 0;
    effect(() => {
      const to = this.value();
      const el = this.num().nativeElement;
      untracked(() => {
        if (this.animate()) countUp(el, to, { from, format: (v) => this.format(v) });
        from = to;
      });
    });
  }

  protected toneClass(): string {
    return this.tone() === 'neutral' ? 'text-primary-700' : TONE_TEXT[this.tone()];
  }

  protected format(v: number): string {
    return v.toLocaleString('fr-FR', { maximumFractionDigits: this.decimals(), minimumFractionDigits: this.decimals() });
  }
}
