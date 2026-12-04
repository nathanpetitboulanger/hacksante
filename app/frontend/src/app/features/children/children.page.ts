import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { ChildrenApi } from '../../core/api/children.api';
import { ChildSummaryDto, Level } from '../../core/api/models';
import { withFixture } from '../../core/api/with-fixture';
import { ClockService } from '../../core/clock.service';
import { frPunct } from '../../core/fr';
import { SessionStore } from '../../core/session.store';
import { VocabService } from '../../core/vocab.service';
import { AvatarComponent } from '../../ui/avatar.component';
import { EmptyComponent } from '../../ui/empty.component';
import { IconComponent } from '../../ui/icon.component';
import { PillComponent } from '../../ui/pill.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { CHILDREN_COPY } from './children.copy';

const LEVEL_ORDER: Record<Level, number> = { tension: 0, watch: 1, calm: 2 };
const LEVELS: Level[] = ['tension', 'watch', 'calm'];

/**
 * /enfants: the persona's children (Karim's round of 4, Valérie's 7 referred children),
 * the ones needing attention first. Shows the session's list at once, then refreshes it
 * from GET /children. Tapping a child selects it and opens its day.
 */
@Component({
  selector: 'app-children-page',
  standalone: true,
  imports: [AvatarComponent, EmptyComponent, IconComponent, PillComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="content-wrap py-6 md:py-10">
      <header class="enter mb-5 md:mb-8">
        <p class="t-eyebrow mb-2">{{ copy.eyebrow[audience()] }}</p>
        <h1 class="t-display mb-2 text-wrap">{{ copy.title }}</h1>
        <p class="max-w-[40rem] text-body-lg text-ink-2">{{ copy.lead[audience()] }}</p>
      </header>

      @if (children().length > 1) {
        <div class="enter mb-5 flex flex-wrap items-center gap-2" style="animation-delay: 60ms">
          <span class="text-caption font-bold uppercase tracking-wide text-ink-2">{{ copy.summaryTitle }}</span>
          @for (s of summary(); track s.level) {
            <ui-pill [level]="s.level" size="sm" [label]="s.label" />
          }
        </div>
      }

      @if (loading() && !children().length) {
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4" role="status" [attr.aria-label]="copy.loading">
          @for (i of [1, 2, 3, 4]; track i) {
            <div class="flex items-center gap-4 rounded-lg border border-border bg-surface p-4">
              <ui-skeleton variant="circle" width="64px" />
              <ui-skeleton class="flex-1" [lines]="3" />
            </div>
          }
        </div>
      } @else {
        <ul class="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4" role="list">
          @for (c of children(); track c.id; let i = $index) {
            <li class="item" [style.animation-delay.ms]="100 + i * 50">
              <button
                type="button"
                class="card press relative flex h-full w-full items-start gap-4 rounded-lg border bg-surface p-4 text-left shadow-1"
                [class.is-selected]="c.id === selectedId()"
                [attr.aria-current]="c.id === selectedId() ? 'true' : null"
                [attr.aria-label]="copy.open(c.firstName)"
                (click)="choose(c.id)"
              >
                <span class="halo inline-flex shrink-0 rounded-full p-1" [attr.data-level]="c.todayLevel">
                  <ui-avatar [seed]="c.avatarSeed" [name]="c.firstName" [size]="64" [decorative]="true" />
                </span>
                <span class="min-w-0 flex-1">
                  <span class="flex items-center gap-2">
                    <span class="truncate text-h2 font-extrabold text-ink">{{ c.firstName }}</span>
                    @if (c.id === selectedId()) {
                      <span class="selected-chip"><ui-icon name="check" [size]="14" [stroke]="2.5" />{{ copy.selected }}</span>
                    }
                  </span>
                  <span class="block text-body text-ink-2">{{ copy.subtitle(c.age, c.unitName) }}</span>
                  <span class="mt-2 flex flex-wrap items-center gap-2">
                    <ui-pill [level]="c.todayLevel" size="sm" />
                  </span>
                  @if (c.todayReason) {
                    <span class="mt-2 block text-body text-ink">{{ c.todayReason }}</span>
                  }
                  <span class="mt-2 flex items-center gap-1.5 text-caption text-ink-2">
                    <ui-icon name="history" [size]="16" />
                    <span>{{ lastLine(c) }}</span>
                  </span>
                  <span class="mt-0.5 flex items-center gap-1.5 text-caption text-ink-2">
                    <ui-icon name="calendar-days" [size]="16" />
                    <span>{{ countLine(c) }}</span>
                  </span>
                </span>
                <ui-icon name="chevron-right" class="mt-5 text-ink-3" />
              </button>
            </li>
          } @empty {
            <li class="md:col-span-2">
              <div class="rounded-lg border border-border bg-surface p-4 shadow-1">
                <ui-empty icon="users-round" [title]="copy.empty" [text]="copy.emptyText" [actionLabel]="copy.emptyAction" actionIcon="arrow-right-left" (action)="changeProfile()" />
              </div>
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    .enter, .item { animation: relais-rise-in var(--d-slow) var(--e-standard) both; }
    .card {
      border-color: var(--c-border);
      transition:
        box-shadow var(--d-base) var(--e-standard),
        border-color var(--d-base) var(--e-standard),
        transform var(--d-base) var(--e-standard);
    }
    .card:hover { transform: translateY(-2px); border-color: var(--c-primary-300); box-shadow: var(--sh-2); }
    .card.is-selected { border-color: var(--c-primary-600); box-shadow: 0 0 0 1px var(--c-primary-600), var(--sh-1); }
    .halo { background: var(--c-calm-soft); }
    .halo[data-level='watch'] { background: var(--c-watch-soft); }
    .halo[data-level='tension'] { background: var(--c-tension-soft); }
    .selected-chip {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      flex-shrink: 0;
      padding: 0 var(--sp-2);
      border-radius: var(--r-full);
      background: var(--c-primary-50);
      color: var(--c-primary-700);
      font-size: var(--fs-caption);
      line-height: 1.5rem;
      font-weight: 700;
    }
  `,
})
export class ChildrenPage {
  private readonly session = inject(SessionStore);
  private readonly api = inject(ChildrenApi);
  private readonly router = inject(Router);
  private readonly clock = inject(ClockService);
  private readonly vocab = inject(VocabService);

  protected readonly copy = CHILDREN_COPY;
  protected readonly audience = computed(() => this.session.audience() ?? 'parent');
  protected readonly selectedId = computed(() => this.session.selectedChild()?.id ?? null);
  protected readonly loading = signal(true);

  /** Attention first (moment sensible → à surveiller → serein), then the busiest month. */
  protected readonly children = computed(() =>
    this.session
      .children()
      .map((c, i) => ({ c, i }))
      .sort(
        (a, b) =>
          LEVEL_ORDER[a.c.todayLevel] - LEVEL_ORDER[b.c.todayLevel] ||
          b.c.episodes30d - a.c.episodes30d ||
          a.i - b.i,
      )
      .map(({ c }) => c),
  );

  protected readonly summary = computed(() =>
    LEVELS.map((level) => ({ level, n: this.children().filter((c) => c.todayLevel === level).length }))
      .filter((s) => s.n > 0)
      .map((s) => ({ level: s.level, label: this.copy.summary[s.level](s.n) })),
  );

  constructor() {
    // Loads now, and again (list kept on screen) once a vocabulary change is saved: the
    // "today" reasons are worded by the server.
    toObservable(this.session.settingsVersion)
      .pipe(
        switchMap(() => withFixture(this.api.list(), () => this.session.children()).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(),
      )
      .subscribe((list) => {
        if (list?.length) this.session.setChildren(list);
        this.loading.set(false);
      });
  }

  protected lastLine(c: ChildSummaryDto): string {
    if (!c.lastEpisodeOn) return this.copy.noEpisode;
    const label = this.vocab.isExpert() ? this.copy.lastExpert : this.copy.last;
    return frPunct(`${label} : ${this.clock.relativeDay(c.lastEpisodeOn)}`);
  }

  protected countLine(c: ChildSummaryDto): string {
    return this.copy.episodes30d(c.episodes30d, this.vocab.term('episode'), this.vocab.term('episodes'));
  }

  protected choose(id: string): void {
    this.session.selectChild(id);
    void this.router.navigateByUrl('/aujourdhui');
  }

  protected changeProfile(): void {
    this.session.clear();
    void this.router.navigateByUrl('/bienvenue');
  }
}
