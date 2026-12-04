import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { skip } from 'rxjs';
import { HeatmapCellDto, StrategyStatDto, TeamChildDto, TeamInsightsDto } from '../../core/api/models';
import { TeamApi } from '../../core/api/team.api';
import { ClockService } from '../../core/clock.service';
import { capitalize, percentFr } from '../../core/fr';
import { SessionStore } from '../../core/session.store';
import { VocabService } from '../../core/vocab.service';
import { AvatarComponent } from '../../ui/avatar.component';
import { BarItem, BarListComponent } from '../../ui/bar-list.component';
import { CardComponent } from '../../ui/card.component';
import { EmptyComponent } from '../../ui/empty.component';
import { EvidenceComponent } from '../../ui/evidence.component';
import { HeatmapComponent } from '../../ui/heatmap.component';
import { IconComponent } from '../../ui/icon.component';
import { PillComponent } from '../../ui/pill.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { StatComponent } from '../../ui/stat.component';
import { TEAM_COPY } from './team.copy';

const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'];
/** Strategies are compared establishment-wide from this many tries (TeamService.MinTried). */
const MIN_TRIED = 10;
/** Minimum skeleton time, to avoid a flicker (SPEC §7.6). */
const MIN_SKELETON_MS = 300;

type State = 'loading' | 'ready' | 'error' | 'forbidden';

/**
 * "L'équipe" (/equipe, referent only, SPEC §8.2 P2-1): what the whole incident journal teaches,
 * computed live by GET /api/team/insights, then the referent's own children.
 * One idea per block, the sentence first, then the number.
 */
@Component({
  selector: 'app-team-page',
  standalone: true,
  imports: [
    AvatarComponent,
    BarListComponent,
    CardComponent,
    EmptyComponent,
    EvidenceComponent,
    HeatmapComponent,
    IconComponent,
    PillComponent,
    SkeletonComponent,
    StatComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './team.page.html',
  styleUrl: './team.page.css',
})
export class TeamPage {
  private readonly api = inject(TeamApi);
  private readonly clock = inject(ClockService);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  protected readonly vocab = inject(VocabService);

  protected readonly copy = TEAM_COPY;
  protected readonly state = signal<State>('loading');
  protected readonly data = signal<TeamInsightsDto | null>(null);
  protected readonly selectedCell = signal<HeatmapCellDto | null>(null);
  protected readonly pro = this.vocab.isExpert;
  protected readonly minTried = MIN_TRIED;

  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    this.load();
    // A saved vocabulary change: refetch the server-built wording, page kept on screen.
    toObservable(this.session.settingsVersion)
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => this.refresh());
  }

  private refresh(): void {
    if (this.state() !== 'ready') return this.load();
    this.api.insights().subscribe({ next: (d) => this.data.set(d), error: () => undefined });
  }

  protected load(): void {
    this.state.set('loading');
    const started = performance.now();
    const settle = (fn: () => void) => {
      clearTimeout(this.timer);
      this.timer = setTimeout(fn, Math.max(0, MIN_SKELETON_MS - (performance.now() - started)));
    };
    this.api.insights().subscribe({
      next: (d) =>
        settle(() => {
          this.data.set(d);
          this.state.set('ready');
        }),
      error: (e: unknown) =>
        settle(() => this.state.set(e instanceof HttpErrorResponse && e.status === 403 ? 'forbidden' : 'error')),
    });
  }

  // ------------------------------------------------------------------ header

  protected readonly lead = computed(() => {
    const d = this.data();
    if (!d) return '';
    const from = d.scope.from ? this.clock.monthLabel(d.scope.from).toLowerCase() : '';
    const to = d.scope.to ? this.clock.monthLabel(d.scope.to).toLowerCase() : '';
    return this.copy.lead(d.scope.episodes, d.scope.children, from, to, this.pro());
  });

  // ------------------------------------------------------------------ hero

  protected readonly hero = computed(() => {
    const d = this.data();
    if (!d) return null;
    const { risk, baseline } = d.knowsChild;
    const ratio = baseline.rate > 0 ? risk.rate / baseline.rate : 0;
    return {
      risk: { pct: pctInt(risk.rate), count: risk.count, of: risk.of, width: risk.rate * 100 },
      baseline: { pct: pctInt(baseline.rate), count: baseline.count, of: baseline.of, width: baseline.rate * 100 },
      takeaway: this.copy.heroTakeaway(timesWord(ratio, this.pro())),
    };
  });

  // ------------------------------------------------------------------ the file does not say everything

  protected readonly fileSplit = computed(() => {
    const d = this.data();
    if (!d || d.newTriggers.of === 0) return null;
    const n = d.newTriggers;
    return { newPct: n.rate * 100, knownPct: 100 - n.rate * 100, known: n.of - n.count, rateText: percentFr(n.rate) };
  });

  // ------------------------------------------------------------------ strategies

  protected readonly best = computed(() => this.bars(this.data()?.bestStrategies ?? [], 'calm'));
  protected readonly avoid = computed(() => this.bars(this.data()?.avoidStrategies ?? [], 'tension'));

  protected readonly bestSentence = computed(() => {
    const s = this.data()?.bestStrategies[0];
    return s ? this.copy.bestSentence(this.strategyLabel(s), s.helped, s.tried, this.pro()) : '';
  });
  protected readonly avoidSentence = computed(() => {
    const s = this.data()?.avoidStrategies[0];
    return s ? this.copy.avoidSentence(this.strategyLabel(s), s.helped, s.tried, this.pro()) : '';
  });

  private bars(list: StrategyStatDto[], tone: 'calm' | 'tension'): BarItem[] {
    return list.map((s) => ({
      id: s.code,
      label: this.strategyLabel(s),
      value: s.helped,
      of: s.tried,
      valueLabel: this.pro() ? `${s.helped}/${s.tried} · ${percentFr(s.rate)}` : `${s.helped} sur ${s.tried}`,
      icon: this.vocab.icon(s.code),
      tone,
    }));
  }

  private strategyLabel(s: StrategyStatDto): string {
    return capitalize(this.vocab.label(s) || s.label);
  }

  // ------------------------------------------------------------------ where and when

  protected readonly whenSentence = computed(() => {
    const cells = this.data()?.heatmap ?? [];
    if (!cells.length) return '';
    const bySlot = new Map<string, number>();
    const byDay = new Map<number, number>();
    for (const c of cells) {
      bySlot.set(c.slot, (bySlot.get(c.slot) ?? 0) + c.count);
      byDay.set(c.weekday, (byDay.get(c.weekday) ?? 0) + c.count);
    }
    const [slot, slotCount] = [...bySlot].sort((a, b) => b[1] - a[1])[0];
    const [day] = [...byDay].sort((a, b) => b[1] - a[1])[0];
    return this.copy.whenSentence(this.vocab.slotLabel(slot), slotCount, WEEKDAYS[day - 1] ?? '');
  });

  /** Tint thresholds that fit establishment counts (about a third of the busiest cell, then two thirds). */
  protected readonly heatSteps = computed<readonly [number, number]>(() => {
    const max = Math.max(4, ...(this.data()?.heatmap ?? []).map((c) => c.count));
    const watch = Math.max(2, Math.round(max / 3.5));
    return [watch, Math.max(watch + 1, Math.round(max / 1.9))];
  });

  protected readonly cellSentence = computed(() => {
    const c = this.selectedCell();
    if (!c) return '';
    return this.copy.cellSentence(capitalize(WEEKDAYS[c.weekday - 1] ?? ''), this.vocab.slotLabel(c.slot), c.count, c.brokeOut, this.pro());
  });

  protected readonly places = computed<BarItem[]>(() =>
    (this.data()?.byPlace ?? []).slice(0, 6).map((p) => ({
      id: p.code,
      label: capitalize(this.vocab.placeLabel(p.code) || p.label),
      value: p.count,
      valueLabel: this.copy.placeValue(p.count, this.pro()),
      icon: this.vocab.placeIcon(p.code),
      tone: 'neutral',
    })),
  );

  protected readonly placesSentence = computed(() => {
    const [a, b] = this.places();
    return a && b ? this.copy.placesSentence(a.label, a.value, b.label, b.value, this.pro()) : '';
  });

  protected readonly triggers = computed<BarItem[]>(() =>
    (this.data()?.topTriggers ?? []).map((t) => ({
      id: t.code,
      label: capitalize(this.vocab.label(t)),
      value: t.count,
      valueLabel: `${t.count} fois`,
      icon: this.vocab.icon(t),
      tone: t.code === 'DEC_CHANGEMENT_REFERENT' ? 'accent' : 'watch',
    })),
  );

  protected readonly triggersSentence = computed(() => {
    const list = this.triggers();
    if (!list.length) return '';
    const first = this.copy.triggersSentence(list[0].label, list[0].value);
    const adult = list.findIndex((t) => t.id === 'DEC_CHANGEMENT_REFERENT');
    return adult >= 0 ? `${first} ${this.copy.triggersAdultLink(adult + 1, list[adult].value)}` : first;
  });

  // ------------------------------------------------------------------ her children

  protected readonly children = computed(() => this.data()?.children ?? []);

  protected childLine(c: TeamChildDto): string {
    const age = c.age ? `${c.age} ans` : '';
    return [age, c.unitName].filter(Boolean).join(' · ');
  }

  protected openChild(c: TeamChildDto): void {
    this.session.selectChild(c.id);
    void this.router.navigateByUrl('/suivi');
  }

  protected goToday(): void {
    void this.router.navigateByUrl('/aujourdhui');
  }

  protected readonly capitalize = capitalize;
  protected readonly pct = pctInt;
}

const pctInt = (rate: number) => Math.round(rate * 100);

/** 1.71 → "presque deux fois" (Simple) / "1,7 fois" (Professionnel). */
function timesWord(ratio: number, pro: boolean): string {
  if (pro || ratio < 1.4) return `${ratio.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} fois`;
  if (ratio < 1.9) return 'presque deux fois';
  if (ratio < 2.4) return 'deux fois';
  if (ratio < 2.9) return 'presque trois fois';
  return `${Math.round(ratio)} fois`;
}
