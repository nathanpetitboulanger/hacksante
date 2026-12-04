import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { CalendarDayDto, EpisodeDto, Mood } from '../../core/api/models';
import { ClockService } from '../../core/clock.service';
import { capitalize } from '../../core/fr';
import { VocabService } from '../../core/vocab.service';
import { IconComponent } from '../../ui/icon.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { FOLLOW_COPY } from './follow.copy';
import { FollowStore } from './follow.store';
import { addMonths } from './follow.util';

const DOT: Record<string, string> = {
  calm: 'bg-calm',
  watch: 'bg-watch',
  tension: 'bg-tension',
  danger: 'bg-danger',
  neutral: 'bg-ink-3',
};

interface Cell {
  date: string;
  day: number;
  inMonth: boolean;
  data?: CalendarDayDto;
  isToday: boolean;
  label: string;
}

/**
 * Calendar month (SPEC §4.7, P1-2): episode dots by worst tone, closed days from `calendrier`,
 * life events from `evenements`. Tapping a day shows its detail below (text, aria-live).
 */
@Component({
  selector: 'app-follow-month-calendar',
  standalone: true,
  imports: [IconComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="mb-3 flex items-center justify-between gap-2">
      <button
        type="button"
        class="press inline-flex h-touch w-touch items-center justify-center rounded-full text-ink-2 hover:bg-surface-2 disabled:opacity-40"
        [attr.aria-label]="copy.prevMonth"
        [disabled]="month() <= minMonth()"
        (click)="go(-1)"
      >
        <ui-icon name="chevron-left" [size]="22" />
      </button>
      <p class="text-body-lg font-bold text-ink" aria-live="polite">{{ monthLabel() }}</p>
      <button
        type="button"
        class="press inline-flex h-touch w-touch items-center justify-center rounded-full text-ink-2 hover:bg-surface-2 disabled:opacity-40"
        [attr.aria-label]="copy.nextMonth"
        [disabled]="month() >= maxMonth()"
        (click)="go(1)"
      >
        <ui-icon name="chevron-right" [size]="22" />
      </button>
    </div>

    @if (calendar(); as cal) {
      <p class="mb-3 text-body text-ink-2">{{ summary() }}</p>
      <div role="grid" [attr.aria-label]="monthLabel()" class="cal">
        <div role="row" class="grid grid-cols-7 gap-1">
          @for (w of copy.weekdays; track w) {
            <span role="columnheader" class="pb-1 text-center text-caption font-semibold text-ink-3">{{ w }}</span>
          }
        </div>
        @for (week of weeks(); track $index) {
          <div role="row" class="mt-1 grid grid-cols-7 gap-1">
            @for (c of week; track c.date) {
              @if (c.inMonth) {
                <button
                  type="button"
                  role="gridcell"
                  class="day press relative flex aspect-square min-h-[44px] flex-col items-center justify-start rounded-md pt-1.5 text-caption font-semibold transition-colors duration-fast"
                  [class]="dayClass(c)"
                  [attr.aria-selected]="selected() === c.date"
                  [attr.aria-label]="c.label"
                  (click)="selected.set(selected() === c.date ? null : c.date)"
                >
                  <span class="t-num">{{ c.day }}</span>
                  <span class="mt-auto mb-1.5 flex items-center gap-0.5" aria-hidden="true">
                    @if (c.data?.episodes) {
                      @for (i of dots(c.data!.episodes); track i) {
                        <span class="h-1.5 w-1.5 rounded-full" [class]="dot(c.data!.worstTone)"></span>
                      }
                    }
                    @if (c.data?.events?.length) {
                      <span class="h-1.5 w-1.5 rotate-45 rounded-[1px] bg-accent"></span>
                    }
                  </span>
                </button>
              } @else {
                <span role="gridcell" aria-hidden="true"></span>
              }
            }
          </div>
        }
      </div>

      <ul class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-2" aria-hidden="true">
        <li class="inline-flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-calm"></span>{{ copy.legendEpisode }}</li>
        <li class="inline-flex items-center gap-1.5"><span class="h-2 w-2 rotate-45 rounded-[1px] bg-accent"></span>{{ copy.legendEvent }}</li>
        <li class="inline-flex items-center gap-1.5"><span class="closed h-3 w-3 rounded-sm"></span>{{ copy.legendClosed }}</li>
        <li class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm ring-2 ring-primary-700"></span>{{ copy.legendToday }}</li>
      </ul>

      <div aria-live="polite">
        @if (detail(); as d) {
          <div class="detail mt-4 rounded-md border border-border bg-surface-2 px-4 py-3">
            <p class="font-bold text-ink">{{ d.title }}</p>
            <ul class="mt-1.5 flex flex-col gap-1.5" role="list">
              @for (line of d.lines; track $index) {
                <li class="flex items-start gap-2 text-body text-ink">
                  <ui-icon [name]="line.icon" [size]="18" class="mt-0.5 text-ink-2" />
                  <span>{{ line.text }}</span>
                </li>
              }
            </ul>
          </div>
        }
      </div>
    } @else {
      <ui-skeleton variant="block" height="280px" />
    }
  `,
  styles: `
    .closed {
      background-image: repeating-linear-gradient(135deg, var(--c-surface-2) 0 4px, var(--c-border) 4px 6px);
    }
    .detail { animation: relais-rise-in var(--d-base) var(--e-standard) both; }
  `,
})
export class MonthCalendarComponent {
  /** Episodes of the child (for the day detail). */
  readonly episodes = input.required<EpisodeDto[]>();

  private readonly store = inject(FollowStore);
  private readonly clock = inject(ClockService);
  private readonly vocab = inject(VocabService);
  protected readonly copy = FOLLOW_COPY.rhythm;

  protected readonly maxMonth = computed(() => this.clock.today().slice(0, 7));
  /** The Excel school year starts in September 2025; never before the oldest episode. */
  protected readonly minMonth = computed(() => {
    const oldest = this.episodes().reduce((min, e) => (e.date < min ? e.date : min), this.clock.today());
    const first = '2025-09';
    return oldest.slice(0, 7) < first ? oldest.slice(0, 7) : first;
  });
  protected readonly month = signal<string>('');
  protected readonly selected = signal<string | null>(null);

  constructor() {
    effect(
      () => {
        const max = this.maxMonth();
        if (!untracked(this.month)) this.month.set(max);
      },
      { allowSignalWrites: true },
    );
    effect(() => {
      const m = this.month();
      if (m) untracked(() => this.store.loadCalendar(m));
    });
    // Preselect today's date (demo day) so the detail shows the 12:13 episode.
    effect(
      () => {
        if (this.month() === this.maxMonth() && untracked(this.selected) === null) this.selected.set(this.clock.today());
      },
      { allowSignalWrites: true },
    );
  }

  protected readonly calendar = computed(() => this.store.calendars()[this.month()] ?? null);
  protected readonly monthLabel = computed(() => (this.month() ? this.clock.monthLabel(this.month()) : ''));

  protected readonly summary = computed(() => {
    const days = this.calendar()?.days ?? [];
    const episodes = days.reduce((s, d) => s + d.episodes, 0);
    const closed = days.filter((d) => d.status === 'FERME').length;
    const events = days.reduce((s, d) => s + d.events.length, 0);
    return this.copy.calendarSummary(this.monthLabel(), episodes, closed, events);
  });

  protected readonly weeks = computed<Cell[][]>(() => {
    const cal = this.calendar();
    if (!cal) return [];
    const byDate = new Map(cal.days.map((d) => [d.date, d]));
    const [y, m] = this.month().split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const lead = (first.getDay() + 6) % 7; // Monday first
    const daysIn = new Date(y, m, 0).getDate();
    const cells: Cell[] = [];
    for (let i = 0; i < lead; i++) cells.push({ date: `pad-${i}`, day: 0, inMonth: false, isToday: false, label: '' });
    for (let d = 1; d <= daysIn; d++) {
      const date = `${this.month()}-${String(d).padStart(2, '0')}`;
      const data = byDate.get(date);
      cells.push({ date, day: d, inMonth: true, data, isToday: date === this.clock.today(), label: this.cellLabel(date, data) });
    }
    while (cells.length % 7) cells.push({ date: `tail-${cells.length}`, day: 0, inMonth: false, isToday: false, label: '' });
    const weeks: Cell[][] = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
  });

  protected readonly detail = computed(() => {
    const date = this.selected();
    if (!date || date.slice(0, 7) !== this.month()) return null;
    const data = this.calendar()?.days.find((d) => d.date === date);
    const lines: { icon: string; text: string }[] = [];
    if (data?.status === 'FERME') lines.push({ icon: 'calendar-x', text: data.reason ? `${this.copy.dayClosed} · ${data.reason}` : this.copy.dayClosed });
    if (data?.postHoliday) lines.push({ icon: 'backpack', text: this.copy.postHoliday });
    for (const ev of data?.events ?? []) lines.push({ icon: this.vocab.icon(ev.type), text: capitalize(this.vocab.label(ev.type)) });
    for (const e of this.episodes().filter((x) => x.date === date).sort((a, b) => a.time.localeCompare(b.time))) {
      lines.push({ icon: e.outcome.tone === 'calm' ? 'check-circle-2' : 'triangle-alert', text: e.summary });
    }
    if (data?.feedbackMood) {
      lines.push({ icon: FOLLOW_COPY.moods[data.feedbackMood as Mood].icon, text: this.copy.dayFeedback(FOLLOW_COPY.moods[data.feedbackMood as Mood].label) });
    }
    if (!lines.length) lines.push({ icon: 'leaf', text: data?.status === 'WEEKEND' ? `${this.copy.dayWeekend}. ${this.copy.dayNothing}` : this.copy.dayNothing });
    return { title: capitalize(this.clock.dayLabel(date)), lines };
  });

  protected go(delta: number): void {
    const next = addMonths(this.month(), delta);
    if (next < this.minMonth() || next > this.maxMonth()) return;
    this.month.set(next);
    this.selected.set(null);
  }

  protected dots(count: number): number[] {
    return Array.from({ length: Math.min(count, 3) }, (_, i) => i);
  }

  protected dot(tone: string | undefined): string {
    return DOT[tone ?? 'neutral'] ?? DOT['neutral'];
  }

  protected dayClass(c: Cell): string {
    const d = c.data;
    const parts: string[] = [];
    if (d?.status === 'FERME') parts.push('closed text-ink-2');
    else if (d?.status === 'WEEKEND') parts.push('bg-bg text-ink-3 hover:bg-surface-2');
    else parts.push('bg-surface-2 text-ink hover:bg-primary-50');
    if (c.isToday) parts.push('ring-2 ring-primary-700');
    if (this.selected() === c.date) parts.push('outline outline-2 outline-offset-1 outline-primary-500');
    return parts.join(' ');
  }

  private cellLabel(date: string, d: CalendarDayDto | undefined): string {
    const parts = [this.clock.dayLabel(date)];
    if (d?.status === 'FERME') parts.push(d.reason ? `${this.copy.dayClosed}, ${d.reason}` : this.copy.dayClosed);
    if (d?.episodes) parts.push(this.copy.dayEpisodes(d.episodes));
    if (d?.events.length) parts.push(d.events.map((e) => this.vocab.label(e.type)).join(', '));
    return parts.join(' · ');
  }
}

