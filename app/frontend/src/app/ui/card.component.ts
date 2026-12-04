import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Tone } from '../core/api/models';
import { TONE_BORDER, TONE_SOFT } from './tone';

const PADDING = { none: '', sm: 'p-3', md: 'p-4 md:p-5', lg: 'p-5 md:p-6' } as const;

/**
 * Surface card. `tone` tints it (neutral = white surface), `interactive` adds hover lift
 * (wrap it in a link/button, or put the link inside), `hero` adds the one soft radial glow.
 *   <ui-card tone="calm" [interactive]="true">…</ui-card>
 */
@Component({
  selector: 'ui-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'classes()' },
  template: `<ng-content />`,
})
export class CardComponent {
  readonly tone = input<Tone>('neutral');
  readonly interactive = input(false);
  readonly hero = input(false);
  readonly padding = input<keyof typeof PADDING>('md');
  readonly elevated = input(true);

  protected readonly classes = computed(() => {
    const tone = this.tone();
    const surface = tone === 'neutral' ? (this.hero() ? 'hero-glow text-ink' : 'bg-surface text-ink') : TONE_SOFT[tone];
    return [
      'block rounded-lg border overflow-hidden',
      surface,
      TONE_BORDER[tone],
      PADDING[this.padding()],
      this.elevated() ? 'shadow-1' : '',
      this.interactive()
        ? 'cursor-pointer transition-[box-shadow,transform] duration-base ease-standard hover:shadow-2 hover:-translate-y-px active:translate-y-0 focus-within:shadow-2'
        : '',
    ].join(' ');
  });
}
