import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { IsoDate, IsoDateTime, SlotDto } from './api/models';
import { MetaStore } from './meta.store';
import { capitalize, timeFr } from './fr';

/** Demo "now" until /meta answers (SPEC §0: mardi 30 juin 2026, 18:30). */
export const DEFAULT_DEMO_NOW: IsoDateTime = '2026-06-30T18:30:00';

const TICK_MS = 30_000;

const dayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const dayYearFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });
const monthFmt = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const weekdayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' });

/**
 * The app's clock. Business logic NEVER uses `new Date()`: "now" is the demo clock
 * (`/meta.demoNow`) plus the real time elapsed since it was received, exactly like the
 * backend's DemoClock. Also hosts the French date/time formatting helpers.
 */
@Injectable({ providedIn: 'root' })
export class ClockService {
  private readonly metaStore = inject(MetaStore);
  private base = parseLocal(DEFAULT_DEMO_NOW);
  private baseAt = performance.now();
  private readonly tick = signal(0);

  /** Current demo date-time, refreshed every 30 s (drives "now" markers). */
  readonly now = computed(() => {
    this.tick();
    return new Date(this.base.getTime() + (performance.now() - this.baseAt));
  });
  readonly today = computed<IsoDate>(() => toIsoDate(this.now()));
  readonly nowTime = computed(() => `${pad(this.now().getHours())}:${pad(this.now().getMinutes())}`);
  /** "Bonjour" before 18:00, "Bonsoir" after. */
  readonly greeting = computed(() => (this.now().getHours() >= 18 || this.now().getHours() < 5 ? 'Bonsoir' : 'Bonjour'));
  /** The slot that contains "now", or the last one that started. */
  readonly currentSlot = computed<SlotDto | undefined>(() => slotAt(this.metaStore.slots(), this.nowTime()));

  constructor() {
    effect(
      () => {
        const demoNow = this.metaStore.meta()?.demoNow;
        if (demoNow) this.setDemoNow(demoNow);
      },
      { allowSignalWrites: true },
    );
    const id = setInterval(() => this.tick.update((n) => n + 1), TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }

  setDemoNow(iso: IsoDateTime): void {
    this.base = parseLocal(iso);
    this.baseAt = performance.now();
    this.tick.update((n) => n + 1);
  }

  /** Timestamp for a record created now (sorts after seeded data). */
  nowIso(): IsoDateTime {
    const d = this.now();
    return `${toIsoDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  // ----------------------------------------------------------- formatting

  /** "2026-06-30" → "mardi 30 juin" */
  dayLabel(iso: IsoDate | IsoDateTime): string {
    return dayFmt.format(parseLocal(iso));
  }
  /** "2026-06-30" → "mardi 30 juin 2026" */
  dayLabelWithYear(iso: IsoDate | IsoDateTime): string {
    return dayYearFmt.format(parseLocal(iso));
  }
  /** "2026-06-30" → "30 juin" */
  shortDate(iso: IsoDate | IsoDateTime): string {
    return shortFmt.format(parseLocal(iso));
  }
  /** "2026-06" or a date → "Juin 2026" */
  monthLabel(isoMonthOrDate: string): string {
    const iso = isoMonthOrDate.length === 7 ? `${isoMonthOrDate}-01` : isoMonthOrDate;
    return capitalize(monthFmt.format(parseLocal(iso)));
  }
  /** "2026-06-30" → "mardi" */
  weekday(iso: IsoDate): string {
    return weekdayFmt.format(parseLocal(iso));
  }
  /** "12:13" → "12 h 13" */
  time(hhmm: string): string {
    return timeFr(hhmm.slice(0, 5));
  }
  /** Relative to the demo today: "aujourd’hui", "hier", "il y a 3 jours", else "mardi 30 juin". */
  relativeDay(iso: IsoDate | IsoDateTime): string {
    const days = Math.round((parseLocal(this.today()).getTime() - parseLocal(iso.slice(0, 10)).getTime()) / 86_400_000);
    if (days === 0) return 'aujourd’hui';
    if (days === 1) return 'hier';
    if (days > 1 && days < 7) return `il y a ${days} jours`;
    return this.dayLabel(iso);
  }
  /** Whole days between two ISO dates (b − a). */
  daysBetween(a: IsoDate, b: IsoDate): number {
    return Math.round((parseLocal(b).getTime() - parseLocal(a).getTime()) / 86_400_000);
  }
  /** ISO date shifted by n days. */
  addDays(iso: IsoDate, n: number): IsoDate {
    const d = parseLocal(iso);
    d.setDate(d.getDate() + n);
    return toIsoDate(d);
  }
}

// ------------------------------------------------------------------ helpers

const pad = (n: number): string => String(n).padStart(2, '0');

/** Parses "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm[:ss]" as a naive local date (no UTC shift). */
export function parseLocal(iso: string): Date {
  const [date, time = '00:00:00'] = iso.split('T');
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi, s] = time.split(':').map((x) => Number(x) || 0);
  return new Date(y, (mo || 1) - 1, d || 1, h, mi, s);
}

export function toIsoDate(d: Date): IsoDate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The slot containing hh:mm; between slots, the last one that started; before S1, the night slot. */
export function slotAt(slots: SlotDto[], hhmm: string): SlotDto | undefined {
  const sorted = [...slots].sort((a, b) => a.start.localeCompare(b.start));
  let found: SlotDto | undefined;
  for (const s of sorted) if (s.start <= hhmm) found = s;
  return found ?? sorted[sorted.length - 1];
}

