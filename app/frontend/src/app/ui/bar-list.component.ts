import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Tone } from '../core/api/models';
import { IconComponent } from './icon.component';
import { PillComponent } from './pill.component';

export interface BarItem {
  id?: string;
  label: string;
  value: number;
  /** Denominator for "x sur y" (e.g. tried). */
  of?: number;
  /** Overrides the value text ("3 fois sur 3", "7 épisodes"). */
  valueLabel?: string;
  icon?: string;
  tone?: Tone;
  /** Small tag after the label ("Nouveau", "Dans son dossier"). */
  tag?: string;
  tagTone?: Tone;
}

const FILL: Record<Tone, string> = {
  neutral: 'bg-primary-500',
  calm: 'bg-calm',
  watch: 'bg-watch',
  tension: 'bg-tension',
  danger: 'bg-danger',
  accent: 'bg-accent',
};

/**
 * Ranked horizontal bars (the colleague's ranked-bars idea): label, "x sur y", optional tag.
 * With `of`, the bar shows value/of (a rate); otherwise value relative to the largest value.
 *   <ui-bar-list [items]="[{ label: 'Lui montrer la suite', value: 3, of: 3, tone: 'calm' }]" />
 */
@Component({
  selector: 'ui-bar-list',
  standalone: true,
  imports: [IconComponent, PillComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ul class="flex flex-col gap-4" role="list">
      @for (item of rows(); track item.key) {
        <li>
          <div class="mb-1.5 flex items-start gap-2">
            @if (item.icon) {
              <ui-icon [name]="item.icon" [size]="20" class="mt-0.5 text-ink-2" />
            }
            <p class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-body font-semibold text-ink">
              <span>{{ item.label }}</span>
              @if (item.tag) {
                <ui-pill [tone]="item.tagTone ?? 'accent'" size="sm" [label]="item.tag" />
              }
            </p>
            <p class="t-num shrink-0 text-body font-bold text-ink-2">{{ item.text }}</p>
          </div>
          <div class="h-2.5 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
            <div class="bar h-full rounded-full" [class]="fill(item.tone)" [style.width.%]="item.pct"></div>
          </div>
        </li>
      }
    </ul>
  `,
  styles: `
    .bar { transform-origin: left; animation: bar-grow var(--d-slow) var(--e-standard) both; }
    @keyframes bar-grow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
  `,
})
export class BarListComponent {
  readonly items = input.required<BarItem[]>();
  /** Template for "x sur y" when `of` is set. */
  readonly ofWord = input('sur');
  readonly select = output<BarItem>();

  protected readonly rows = computed(() => {
    const items = this.items();
    const max = Math.max(1, ...items.map((i) => i.value));
    return items.map((i) => ({
      ...i,
      key: i.id ?? i.label,
      pct: Math.max(2, Math.min(100, i.of ? (i.value / Math.max(1, i.of)) * 100 : (i.value / max) * 100)),
      text: i.valueLabel ?? (i.of !== undefined ? `${i.value} ${this.ofWord()} ${i.of}` : String(i.value)),
    }));
  });

  protected fill(tone: Tone | undefined): string {
    return FILL[tone ?? 'neutral'];
  }
}
