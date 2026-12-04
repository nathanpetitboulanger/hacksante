import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { DaySlotDto, Level } from '../core/api/models';
import { ClockService } from '../core/clock.service';
import { NNBSP } from '../core/fr';
import { VocabService } from '../core/vocab.service';
import { IconComponent } from './icon.component';

const HEIGHT: Record<Level, number> = { calm: 34, watch: 62, tension: 100 };
const FILL: Record<Level, string> = {
  calm: 'bg-calm-soft border-calm',
  watch: 'bg-watch-soft border-watch',
  tension: 'bg-tension-soft border-tension',
};
const DOT: Record<Level, string> = { calm: 'bg-calm', watch: 'bg-watch-ink', tension: 'bg-tension' };
const WHERE_ICON = { ditep: 'school', home: 'house', transport: 'bus' } as const;

/**
 * "Sa journée": the 9 Excel slots as a ribbon. Bar height + colour + word give the level,
 * dots are the day's episodes, a soft pulsing marker shows "now" (demo clock).
 *   <ui-day-ribbon [slots]="day.slots" [showNow]="isToday" (slotSelect)="openSlot($event)" />
 */
@Component({
  selector: 'ui-day-ribbon',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="relative">
      <ol class="grid gap-1" [style.grid-template-columns]="'repeat(' + slots().length + ', minmax(0, 1fr))'" role="list" [attr.aria-label]="label()">
        @for (s of slots(); track s.slot; let i = $index) {
          <li class="min-w-0">
            <button
              type="button"
              class="group press flex w-full flex-col items-center gap-1.5 rounded-md pt-1 focus-visible:outline-offset-0"
              [attr.aria-label]="describe(s)"
              [attr.aria-current]="nowIndex() === i ? 'time' : null"
              (click)="slotSelect.emit(s)"
            >
              <span class="relative flex h-24 w-full items-end justify-center">
                <span
                  class="bar relative flex w-full max-w-[44px] flex-col items-center justify-start gap-1 rounded-sm border-t-[3px] pt-1.5 transition-[height] duration-slow ease-standard group-hover:brightness-95"
                  [class]="fill(s.level)"
                  [style.height.%]="height(s.level)"
                  [style.animation-delay.ms]="i * 40"
                >
                  @for (e of s.episodes.slice(0, 3); track e.id) {
                    <span class="h-2 w-2 rounded-full ring-2 ring-surface" [class]="dot(s.level)"></span>
                  }
                </span>
              </span>
              <ui-icon [name]="slotIcon(s)" [size]="18" class="text-ink-2" />
              <span class="t-num text-caption font-semibold leading-none text-ink-2" aria-hidden="true">{{ hour(s.start) }}</span>
            </button>
          </li>
        }
      </ol>
      @if (nowPosition(); as pos) {
        <span class="now pointer-events-none absolute top-0 h-24 w-0.5 rounded-full bg-primary-700" [style.left]="pos" aria-hidden="true">
          <span class="now-dot absolute -left-[5px] -top-1 h-3 w-3 rounded-full bg-primary-700"></span>
        </span>
        <span class="sr-only">Maintenant : {{ nowLabel() }}</span>
      }
    </div>
    @if (legend()) {
      <p class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-2" aria-hidden="true">
        <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm border-t-2 border-calm bg-calm-soft"></span>Plutôt serein</span>
        <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm border-t-2 border-watch bg-watch-soft"></span>À surveiller</span>
        <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm border-t-2 border-tension bg-tension-soft"></span>Moment sensible</span>
      </p>
    }
  `,
  styles: `
    .bar { transform-origin: bottom; animation: grow var(--d-slow) var(--e-standard) both; }
    @keyframes grow { from { transform: scaleY(0); } to { transform: scaleY(1); } }
    .now-dot::after { content: ''; position: absolute; inset: 0; border-radius: 999px; background: inherit; animation: now-pulse 2.4s var(--e-standard) infinite; }
    @keyframes now-pulse { 0% { transform: scale(1); opacity: .55; } 70%, 100% { transform: scale(2.6); opacity: 0; } }
  `,
})
export class DayRibbonComponent {
  readonly slots = input.required<DaySlotDto[]>();
  /** Show the "now" marker (only for today). */
  readonly showNow = input(true);
  /** Override "now" (HH:mm); defaults to the demo clock. */
  readonly now = input<string | null>(null);
  readonly legend = input(true);
  readonly label = input('Sa journée, moment par moment');
  readonly slotSelect = output<DaySlotDto>();

  private readonly clock = inject(ClockService);
  private readonly vocab = inject(VocabService);

  protected readonly nowTime = computed(() => this.now() ?? this.clock.nowTime());
  protected readonly nowLabel = computed(() => this.clock.time(this.nowTime()));
  protected readonly nowIndex = computed(() => {
    const t = this.nowTime();
    let idx = -1;
    this.slots().forEach((s, i) => {
      if (s.start <= t) idx = i;
    });
    return idx;
  });
  /** Left offset of the marker: column of the current slot + fraction inside it. */
  protected readonly nowPosition = computed(() => {
    if (!this.showNow()) return null;
    const slots = this.slots();
    const i = this.nowIndex();
    if (i < 0 || !slots.length) return null;
    const s = slots[i];
    const span = minutes(s.end) - minutes(s.start);
    const frac = span > 0 ? Math.min(1, Math.max(0, (minutes(this.nowTime()) - minutes(s.start)) / span)) : 0.5;
    return `calc(${((i + frac) / slots.length) * 100}% - 1px)`;
  });

  protected height(level: Level): number {
    return HEIGHT[level];
  }
  protected fill(level: Level): string {
    return FILL[level];
  }
  protected dot(level: Level): string {
    return DOT[level];
  }
  protected slotIcon(s: DaySlotDto): string {
    return s.where && s.where !== 'ditep' ? WHERE_ICON[s.where] : this.vocab.slotIcon(s.slot);
  }
  /** "7 h" with a narrow no-break space: French typography, still fits nine columns at 390 px. */
  protected hour(hhmm: string): string {
    return `${Number(hhmm.slice(0, 2))}${NNBSP}h`;
  }
  protected describe(s: DaySlotDto): string {
    const n = s.episodes.length;
    const eps = n === 0 ? '' : n === 1 ? ', 1 épisode' : `, ${n} épisodes`;
    return `${this.vocab.slotLabel(s.slot) || s.label}, ${this.clock.time(s.start)} à ${this.clock.time(s.end)} : ${this.vocab.levelLabel(s.level)}${eps}`;
  }
}

function minutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
}
