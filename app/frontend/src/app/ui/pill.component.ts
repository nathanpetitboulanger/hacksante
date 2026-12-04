import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Level, Tone } from '../core/api/models';
import { IconComponent } from './icon.component';
import { TONE_ICON, TONE_SOFT, TONE_SOLID } from './tone';

const LEVEL_WORDS: Record<Level, string> = {
  calm: 'Plutôt serein',
  watch: 'À surveiller',
  tension: 'Moment sensible',
};

/**
 * Status pill: icon + word, never colour alone. Give a `tone` and a label (projected or
 * `label`), or just a `level` for the day-level wording ("Plutôt serein"…).
 *   <ui-pill tone="calm" icon="check-circle-2">Apaisé avant la crise</ui-pill>
 *   <ui-pill level="tension" />
 */
@Component({
  selector: 'ui-pill',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'classes()' },
  styles: `.pill-text { text-wrap: balance; } .pill-text::first-letter { text-transform: uppercase; }`,
  template: `
    <ui-icon class="shrink-0" [name]="resolvedIcon()" [size]="16" [stroke]="2" />
    <span class="pill-text min-w-0">{{ label() ?? levelWord() }}<ng-content /></span>
  `,
})
export class PillComponent {
  readonly tone = input<Tone | null>(null);
  readonly level = input<Level | null>(null);
  readonly icon = input<string | null>(null);
  readonly label = input<string | null>(null);
  readonly solid = input(false);
  readonly size = input<'sm' | 'md'>('md');

  protected readonly resolvedTone = computed<Tone>(() => this.tone() ?? this.level() ?? 'neutral');
  protected readonly resolvedIcon = computed(() => this.icon() ?? TONE_ICON[this.resolvedTone()]);
  protected readonly levelWord = computed(() => {
    const l = this.level();
    return l && !this.label() ? LEVEL_WORDS[l] : '';
  });
  protected readonly classes = computed(() =>
    [
      'inline-flex items-center gap-1.5 rounded-full font-semibold max-w-full',
      // Short status words stay on one line; long labels (expert wording, "… · 12 h 13")
      // may wrap inside the pill instead of overflowing a narrow card.
      (this.label()?.length ?? 0) > 24 ? 'whitespace-normal' : 'whitespace-nowrap',
      this.size() === 'sm' ? 'px-2.5 py-0.5 text-caption' : 'px-3 py-1 text-caption',
      this.solid() ? TONE_SOLID[this.resolvedTone()] : TONE_SOFT[this.resolvedTone()],
    ].join(' '),
  );
}
