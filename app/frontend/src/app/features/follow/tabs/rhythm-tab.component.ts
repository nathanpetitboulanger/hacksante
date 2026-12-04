import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HeatmapCellDto, Tone } from '../../../core/api/models';
import { ClockService, parseLocal } from '../../../core/clock.service';
import { percentFr } from '../../../core/fr';
import { MetaStore } from '../../../core/meta.store';
import { VocabService } from '../../../core/vocab.service';
import { BarItem, BarListComponent } from '../../../ui/bar-list.component';
import { CardComponent } from '../../../ui/card.component';
import { EmptyComponent } from '../../../ui/empty.component';
import { HeatmapComponent } from '../../../ui/heatmap.component';
import { IconComponent } from '../../../ui/icon.component';
import { FOLLOW_COPY } from '../follow.copy';
import { FollowStore } from '../follow.store';
import { lowerFirst } from '../follow.util';
import { MonthCalendarComponent } from '../month-calendar.component';

const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'];
const MONTH_SHORT = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
/** A trigger absent from the file is flagged "Nouveau" from this many episodes (a pattern, not a one-off). */
const NEW_TRIGGER_MIN = 3;

/**
 * Suivi → Rythme: week heatmap, "Où ?", "Qu'est-ce qui déclenche ?" (one "Nouveau" tag),
 * "Ce qui aide" (x sur y), month by month, calendar. Every chart opens with the sentence
 * that says what to conclude (SPEC §7.1 rule 2).
 */
@Component({
  selector: 'app-follow-rhythm-tab',
  standalone: true,
  imports: [NgTemplateOutlet, CardComponent, EmptyComponent, HeatmapComponent, BarListComponent, IconComponent, MonthCalendarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (!enough()) {
      <div class="rounded-lg border border-border bg-surface shadow-1">
        <ui-empty icon="chart-column" [title]="copy.emptyTitle" [text]="copy.emptyText" />
      </div>
    } @else {
      <div class="grid gap-5 lg:grid-cols-2 lg:gap-6">
        <!-- scope: every chart below counts all the moments (DITEP, home, Relais) -->
        @if (scopeLine(); as line) {
          <p class="anim flex items-start gap-2 text-body text-ink-2 lg:col-span-2">
            <ui-icon name="layers" [size]="20" class="mt-0.5 shrink-0 text-primary-700" />
            <span>{{ line }}</span>
          </p>
        }
        <!-- week heatmap -->
        <ui-card padding="lg" class="anim lg:col-span-2">
          <div class="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
            <div>
              <ng-container *ngTemplateOutlet="head; context: { icon: 'calendar-days', title: copy.weekTitle }" />
              <ul class="mt-3 flex flex-col gap-2" role="list">
                @for (s of weekSentences(); track s) {
                  <li class="flex items-start gap-2 text-body-lg font-semibold text-ink">
                    <ui-icon name="lightbulb" [size]="20" class="mt-1 text-accent-ink" /><span>{{ s }}</span>
                  </li>
                }
              </ul>
              <p class="mt-3 text-body text-ink-2">{{ copy.weekLead }}</p>
              @if (weekendCount()) {
                <p class="mt-2 text-caption text-ink-3">{{ copy.weekendNote(weekendCount()) }}</p>
              }
            </div>
            <div>
              <ui-heatmap class="-mx-3 sm:mx-0" [cells]="heatmap()" (cellSelect)="cell.set($event)" />
              <p class="mt-3 min-h-[3rem] rounded-md bg-surface-2 px-4 py-2.5 text-body text-ink" aria-live="polite">
                {{ cellText() }}
              </p>
            </div>
          </div>
        </ui-card>

        <!-- where -->
        <ui-card padding="lg" class="anim">
          <ng-container *ngTemplateOutlet="head; context: { icon: 'map-pin', title: copy.whereTitle }" />
          <ng-container *ngTemplateOutlet="conclusion; context: { text: whereSentence() }" />
          <ui-bar-list class="mt-4" [items]="places()" />
        </ui-card>

        <!-- triggers -->
        <ui-card padding="lg" class="anim">
          <ng-container *ngTemplateOutlet="head; context: { icon: 'zap', title: copy.triggersTitle }" />
          <ng-container *ngTemplateOutlet="conclusion; context: { text: triggerSentence() }" />
          <ui-bar-list class="mt-4" [items]="triggers()" />
          @if (otherNew()) {
            <p class="mt-4 text-body text-ink-2">{{ otherNew() }}</p>
          }
        </ui-card>

        <!-- what helps -->
        <ui-card padding="lg" class="anim">
          <ng-container *ngTemplateOutlet="head; context: { icon: 'sprout', title: copy.helpsTitle }" />
          <ng-container *ngTemplateOutlet="conclusion; context: { text: helpsSentence() }" />
          <ui-bar-list class="mt-4" [items]="helps()" />
          @if (avoidSentence()) {
            <p class="mt-4 flex items-start gap-2 rounded-md bg-tension-soft px-4 py-3 text-body font-semibold text-tension-ink">
              <ui-icon name="ban" [size]="20" class="mt-0.5" /><span>{{ avoidSentence() }}</span>
            </p>
          }
        </ui-card>

        <!-- month by month -->
        <ui-card padding="lg" class="anim">
          <ng-container *ngTemplateOutlet="head; context: { icon: 'chart-column', title: copy.monthlyTitle }" />
          <ng-container *ngTemplateOutlet="conclusion; context: { text: monthlySentence() }" />
          <div class="mt-5 flex h-44 items-end gap-1.5 sm:gap-2.5" aria-hidden="true">
            @for (m of monthly(); track m.month) {
              <div class="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                <span class="t-num text-caption font-bold" [class]="m.top ? 'text-ink' : 'text-ink-3'">{{ m.count || '' }}</span>
                <div class="col flex w-full max-w-[36px] flex-col-reverse overflow-hidden rounded-t-sm" [style.height.%]="m.pct">
                  <div class="w-full" [class]="m.top ? 'bg-primary-700' : 'bg-primary-300'" [style.flex-grow]="m.count - m.brokeOut"></div>
                  <div class="w-full bg-tension" [style.flex-grow]="m.brokeOut"></div>
                </div>
                <span class="text-caption text-ink-2">{{ m.short }}</span>
              </div>
            }
          </div>
          <table class="sr-only">
            <caption>{{ copy.monthlyTitle }}</caption>
            <tr><th scope="col">Mois</th><th scope="col">Moments</th><th scope="col">{{ brokeLegend() }}</th></tr>
            @for (m of monthly(); track m.month) {
              <tr><th scope="row">{{ m.label }}</th><td>{{ m.count }}</td><td>{{ m.brokeOut }}</td></tr>
            }
          </table>
          <p class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-2" aria-hidden="true">
            <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm bg-primary-300"></span>{{ copy.monthlyLegendCalm }}</span>
            <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm bg-tension"></span>{{ brokeLegend() }}</span>
          </p>
        </ui-card>

        <!-- calendar -->
        <ui-card padding="lg" class="anim">
          <ng-container *ngTemplateOutlet="head; context: { icon: 'calendar', title: copy.calendarTitle }" />
          <p class="mb-4 mt-1 text-body text-ink-2">{{ copy.calendarLead }}</p>
          <app-follow-month-calendar [episodes]="store.episodes()" />
        </ui-card>
      </div>
    }

    <ng-template #head let-icon="icon" let-title="title">
      <div class="flex items-center gap-2.5">
        <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700">
          <ui-icon [name]="icon" [size]="20" />
        </span>
        <h2 class="text-h2">{{ title }}</h2>
      </div>
    </ng-template>
    <ng-template #conclusion let-text="text">
      @if (text) {
        <p class="mt-3 flex items-start gap-2 text-body-lg font-semibold text-ink">
          <ui-icon name="lightbulb" [size]="20" class="mt-1 text-accent-ink" /><span>{{ text }}</span>
        </p>
      }
    </ng-template>
  `,
  styles: `
    .anim { animation: relais-rise-in var(--d-base) var(--e-standard) both; }
    .anim:nth-child(2) { animation-delay: 60ms; }
    .anim:nth-child(3) { animation-delay: 120ms; }
    .anim:nth-child(4) { animation-delay: 180ms; }
    .anim:nth-child(5) { animation-delay: 240ms; }
    .anim:nth-child(6) { animation-delay: 300ms; }
    .col { transform-origin: bottom; animation: col-grow var(--d-slow) var(--e-standard) both; }
    @keyframes col-grow { from { transform: scaleY(0); } to { transform: scaleY(1); } }
  `,
})
export class RhythmTabComponent {
  protected readonly store = inject(FollowStore);
  private readonly vocab = inject(VocabService);
  private readonly meta = inject(MetaStore);
  private readonly clock = inject(ClockService);
  protected readonly copy = FOLLOW_COPY.rhythm;

  protected readonly cell = signal<HeatmapCellDto | null>(null);
  private readonly insights = this.store.insights;

  protected readonly enough = computed(() => (this.insights()?.kpis.episodes ?? 0) >= 3);
  protected readonly heatmap = computed(() => this.insights()?.heatmap ?? []);
  protected readonly brokeLegend = computed(() => (this.vocab.isExpert() ? this.copy.monthlyLegendBrokeExpert : this.copy.monthlyLegendBroke));

  /** « D'après 27 moments en tout : 22 au DITEP, 5 à la maison. » Only when more than one place counts. */
  protected readonly scopeLine = computed(() => {
    const { ditep, home, app } = this.store.scopes();
    const parts = [ditep?.episodes ?? 0, home?.episodes ?? 0, app?.episodes ?? 0];
    if (parts.filter((n) => n > 0).length < 2) return '';
    return this.copy.scope(parts[0], parts[1], parts[2]);
  });

  // ------------------------------------------------------------ week

  protected readonly weekSentences = computed(() => {
    const cells = this.heatmap();
    if (!cells.length) return [];
    const bySlot = new Map<string, number>();
    const byDay = new Map<number, number>();
    for (const c of cells) {
      bySlot.set(c.slot, (bySlot.get(c.slot) ?? 0) + c.count);
      byDay.set(c.weekday, (byDay.get(c.weekday) ?? 0) + c.count);
    }
    const [slot, slotCount] = [...bySlot].sort((a, b) => b[1] - a[1])[0];
    const [day, dayCount] = [...byDay].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    return [this.copy.weekTopSlot(lowerFirst(this.vocab.slotLabel(slot)), slotCount), this.copy.weekTopDay(WEEKDAYS[day - 1], dayCount)];
  });

  protected readonly cellText = computed(() => {
    const c = this.cell();
    if (!c) return this.copy.cellHint;
    const day = WEEKDAYS[c.weekday - 1];
    return this.copy.cellDetail(day.charAt(0).toUpperCase() + day.slice(1), lowerFirst(this.vocab.slotLabel(c.slot)), c.count, c.brokeOut);
  });

  protected readonly weekendCount = computed(
    () =>
      this.store.episodes().filter((e) => {
        const d = parseLocal(e.date).getDay();
        return d === 0 || d === 6;
      }).length,
  );

  // ------------------------------------------------------------ where

  protected readonly places = computed<BarItem[]>(() =>
    (this.insights()?.byPlace ?? []).map((p) => ({
      id: p.code,
      label: this.placeLabel(p.code, p.label),
      value: p.count,
      valueLabel: `${p.count} fois`,
      icon: p.icon ?? this.vocab.placeIcon(p.code),
      tone: 'neutral' as Tone,
    })),
  );

  protected readonly whereSentence = computed(() => {
    const top = this.insights()?.byPlace ?? [];
    if (!top.length) return '';
    const a = lowerFirst(this.placeLabel(top[0].code, top[0].label));
    const b = top[1] && top[1].count >= top[0].count * 0.6 ? lowerFirst(this.placeLabel(top[1].code, top[1].label)) : undefined;
    return this.copy.whereTop(a, b);
  });

  // ------------------------------------------------------------ triggers

  private readonly triggerRows = computed(() =>
    (this.insights()?.byTrigger ?? []).filter((t) => t.code !== 'NON_IDENTIFIE' && t.count > 0),
  );

  /** The one discovery worth a "Nouveau" tag: the most frequent trigger absent from the file. */
  private readonly newTrigger = computed(() =>
    this.triggerRows().find((t) => t.inFile === false && t.count >= NEW_TRIGGER_MIN) ?? null,
  );

  protected readonly triggers = computed<BarItem[]>(() => {
    const fresh = this.newTrigger();
    return this.triggerRows().map((t) => ({
      id: t.code,
      label: this.vocab.label(t),
      value: t.count,
      valueLabel: `${t.count} fois`,
      icon: this.vocab.icon(t),
      tone: (t.code === fresh?.code ? 'accent' : 'neutral') as Tone,
      tag: t.code === fresh?.code ? this.copy.tagNew : t.inFile ? this.copy.tagInFile : undefined,
      tagTone: (t.code === fresh?.code ? 'accent' : 'neutral') as Tone,
    }));
  });

  protected readonly triggerSentence = computed(() => {
    const fresh = this.newTrigger();
    if (fresh) return this.copy.triggersNew(this.vocab.label(fresh), fresh.count);
    const top = this.triggerRows()[0];
    return top ? this.copy.triggersTop(this.vocab.label(top), top.count) : '';
  });

  protected readonly otherNew = computed(() => {
    const fresh = this.newTrigger();
    const others = this.triggerRows().filter((t) => t.inFile === false && t.code !== fresh?.code);
    if (!others.length || !fresh) return '';
    return this.copy.triggersOthers(others.slice(0, 3).map((t) => `${lowerFirst(this.vocab.label(t))} (${t.count})`).join(', '));
  });

  // ------------------------------------------------------------ what helps

  private readonly strategies = computed(() =>
    [...(this.insights()?.strategies ?? [])].sort((a, b) => b.rate - a.rate || b.helped - a.helped || b.tried - a.tried),
  );

  protected readonly helps = computed<BarItem[]>(() =>
    this.strategies().map((s) => {
      const tone: Tone = s.rate >= 0.66 ? 'calm' : s.rate >= 0.34 ? 'watch' : 'tension';
      const expert = this.vocab.isExpert();
      return {
        id: s.code,
        label: this.vocab.label({ code: s.code, label: s.label }),
        value: s.helped,
        of: s.tried,
        valueLabel: expert ? `${s.helped}/${s.tried} · ${percentFr(s.rate)}` : this.vocab.ofCount(s.helped, s.tried),
        icon: this.vocab.icon({ code: s.code, label: s.label, icon: s.icon }),
        tone,
        tag: s.inFile === 'avoid' ? this.copy.tagAvoid : s.inFile === 'helps' ? this.copy.tagHelps : undefined,
        tagTone: (s.inFile === 'avoid' ? 'tension' : 'neutral') as Tone,
      };
    }),
  );

  protected readonly helpsSentence = computed(() => {
    const top = this.strategies().find((s) => s.helped > 0);
    if (!top) return '';
    const label = this.vocab.label({ code: top.code, label: top.label });
    const base = this.copy.helpsTop(label, this.vocab.count(top.helped, top.tried));
    return this.vocab.isExpert() && top.globalRate !== undefined
      ? `${base} (${this.copy.global(percentFr(top.globalRate), top.globalTried)})`
      : base;
  });

  protected readonly avoidSentence = computed(() => {
    const avoid = this.strategies().filter((s) => s.tried > 0 && s.helped === 0);
    const worst = avoid.find((s) => s.inFile === 'avoid') ?? avoid[0];
    return worst ? this.copy.helpsAvoid(this.vocab.label({ code: worst.code, label: worst.label })) : '';
  });

  // ------------------------------------------------------------ month by month

  protected readonly monthly = computed(() => {
    const rows = this.insights()?.monthly ?? [];
    const max = Math.max(1, ...rows.map((r) => r.count));
    const topCount = Math.max(...rows.map((r) => r.count));
    return rows.map((r) => ({
      ...r,
      pct: r.count ? Math.max(6, (r.count / max) * 100) : 0,
      short: MONTH_SHORT.format(parseLocal(`${r.month}-01`)).replace('.', ''),
      label: this.clock.monthLabel(r.month),
      top: r.count === topCount && r.count > 0,
    }));
  });

  protected readonly monthlySentence = computed(() => {
    const rows = this.monthly();
    if (!rows.length) return '';
    const topIndex = rows.reduce((best, r, i) => (r.count > rows[best].count ? i : best), 0);
    const top = rows[topIndex];
    const prev = topIndex > 0 ? rows[topIndex - 1].count : undefined;
    return this.copy.monthlyTop(top.label.split(' ')[0], top.count, prev);
  });

  private placeLabel(code: string, fallback: string): string {
    if (!this.meta.place(code)) return fallback;
    return this.vocab.placeLabel(code);
  }
}
