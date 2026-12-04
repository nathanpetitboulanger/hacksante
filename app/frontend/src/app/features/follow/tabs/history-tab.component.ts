import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { EpisodeDto } from '../../../core/api/models';
import { ClockService } from '../../../core/clock.service';
import { MetaStore } from '../../../core/meta.store';
import { VocabService } from '../../../core/vocab.service';
import { EmptyComponent } from '../../../ui/empty.component';
import { IconComponent } from '../../../ui/icon.component';
import { EpisodeCardComponent } from '../episode-card.component';
import { FOLLOW_COPY } from '../follow.copy';
import { FollowStore } from '../follow.store';

interface Option {
  value: string;
  label: string;
}

const TONE_DOT: Record<string, string> = {
  calm: 'bg-calm',
  watch: 'bg-watch',
  tension: 'bg-tension',
  danger: 'bg-danger',
  neutral: 'bg-ink-3',
  accent: 'bg-accent',
};

/** Suivi → Histoire: every episode, newest first, grouped by month, filterable by place / moment / outcome. */
@Component({
  selector: 'app-follow-history-tab',
  standalone: true,
  imports: [EmptyComponent, IconComponent, EpisodeCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (store.episodes().length === 0) {
      <div class="rounded-lg border border-border bg-surface shadow-1">
        <ui-empty icon="sprout" [title]="copy.emptyTitle" [actionLabel]="copy.emptyAction" actionIcon="notebook-pen" (action)="note()" />
      </div>
    } @else {
      <div class="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start lg:gap-8">
        <!-- filters -->
        <section class="lg:sticky lg:top-[calc(var(--header-h)+48px)]" [attr.aria-label]="copy.filtersLabel">
          <p class="mb-3 text-body text-ink-2" aria-live="polite">
            {{ filtered().length === total() ? copy.lead(total()) : copy.leadFiltered(filtered().length, total()) }}
          </p>
          <div class="grid grid-cols-3 items-end gap-2 lg:grid-cols-1 lg:gap-3">
            @for (f of filters(); track f.key) {
              <label class="flex min-w-0 flex-col gap-1">
                <span class="text-caption font-bold text-ink-2">{{ f.label }}</span>
                <span class="relative">
                  <select
                    class="min-h-touch w-full appearance-none truncate rounded-full border bg-surface py-2 pl-3 pr-8 text-caption font-semibold text-ink shadow-1 transition-colors duration-fast hover:border-primary-300 sm:pl-4 sm:pr-10 sm:text-body"
                    [class.border-primary-700]="f.value !== ''"
                    [class.border-border]="f.value === ''"
                    [value]="f.value"
                    (change)="set(f.key, $any($event.target).value)"
                  >
                    <option value="">{{ copy.all }}</option>
                    @for (o of f.options; track o.value) {
                      <option [value]="o.value" [selected]="o.value === f.value">{{ o.label }}</option>
                    }
                  </select>
                  <ui-icon name="chevron-down" [size]="18" class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-2 sm:right-4" />
                </span>
              </label>
            }
          </div>
          @if (hasFilter()) {
            <button
              type="button"
              class="press mt-3 inline-flex min-h-touch items-center gap-1.5 rounded-full px-3 text-body font-bold text-primary-700 hover:bg-surface-2"
              (click)="clear()"
            >
              <ui-icon name="x" [size]="18" />{{ copy.clear }}
            </button>
          }
        </section>

        <!-- timeline -->
        <div class="min-w-0">
          @if (groups().length === 0) {
            <div class="rounded-lg border border-border bg-surface shadow-1">
              <ui-empty icon="search" [title]="copy.emptyFilteredTitle" [text]="copy.emptyFilteredText" [actionLabel]="copy.clear" actionIcon="x" (action)="clear()" />
            </div>
          }
          @for (g of groups(); track g.month) {
            <section class="mb-6" [attr.aria-labelledby]="'m-' + g.month">
              <h2 [id]="'m-' + g.month" class="sticky-month mb-3 flex items-baseline gap-2 text-h2">
                {{ g.label }}
                <span class="text-body font-semibold text-ink-3">{{ copy.monthCount(g.items.length) }}</span>
              </h2>
              <ol class="timeline relative flex flex-col gap-3 pl-6" role="list">
                @for (e of g.items; track e.id) {
                  <li class="ep relative" [style.animation-delay.ms]="e.delay">
                    <span class="dot absolute -left-6 top-6 h-3 w-3 rounded-full ring-4 ring-bg" [class]="dot(e.ep.outcome.tone)" aria-hidden="true"></span>
                    <app-follow-episode-card [episode]="e.ep" [transport]="store.isTransport()" [sex]="store.profile()?.sex" />
                  </li>
                }
              </ol>
            </section>
          }
        </div>
      </div>
    }
  `,
  styles: `
    .timeline::before {
      content: '';
      position: absolute;
      left: 5px;
      top: 12px;
      bottom: 12px;
      width: 2px;
      border-radius: 2px;
      background: var(--c-border);
    }
    .ep { animation: relais-rise-in var(--d-base) var(--e-standard) both; }
  `,
})
export class HistoryTabComponent {
  protected readonly store = inject(FollowStore);
  private readonly vocab = inject(VocabService);
  private readonly meta = inject(MetaStore);
  private readonly clock = inject(ClockService);
  private readonly router = inject(Router);
  protected readonly copy = FOLLOW_COPY.history;

  private readonly place = signal('');
  private readonly slot = signal('');
  private readonly outcome = signal('');

  protected readonly total = computed(() => this.store.episodes().length);
  protected readonly hasFilter = computed(() => !!(this.place() || this.slot() || this.outcome()));

  /** Newest first (the API already sorts; kept explicit for records created during the demo). */
  private readonly sorted = computed(() =>
    [...this.store.episodes()].sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time) || b.id - a.id),
  );

  protected readonly filters = computed(() => {
    const eps = this.sorted();
    const places = new Map<string, string>();
    const slots = new Set<string>();
    const outcomes = new Map<string, string>();
    for (const e of eps) {
      if (e.place) places.set(e.place.code, this.placeOptionLabel(e));
      if (e.slot) slots.add(e.slot);
      outcomes.set(e.outcome.code, this.vocab.label(e.outcome));
    }
    const slotOrder = this.meta.slots().map((s) => s.id as string);
    return [
      {
        key: 'place' as const,
        label: this.copy.filterPlace,
        value: this.place(),
        options: [...places].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'fr')),
      },
      {
        key: 'slot' as const,
        label: this.copy.filterSlot,
        value: this.slot(),
        options: [...slots]
          .sort((a, b) => slotOrder.indexOf(a) - slotOrder.indexOf(b))
          .map((value) => ({ value, label: this.vocab.slotLabel(value) })),
      },
      {
        key: 'outcome' as const,
        label: this.copy.filterOutcome,
        value: this.outcome(),
        options: [...outcomes].map(([value, label]) => ({ value, label })) as Option[],
      },
    ];
  });

  protected readonly filtered = computed(() =>
    this.sorted().filter(
      (e) =>
        (!this.place() || e.place?.code === this.place()) &&
        (!this.slot() || e.slot === this.slot()) &&
        (!this.outcome() || e.outcome.code === this.outcome()),
    ),
  );

  protected readonly groups = computed(() => {
    const groups: { month: string; label: string; items: { id: number; ep: EpisodeDto; delay: number }[] }[] = [];
    let index = 0;
    for (const e of this.filtered()) {
      const month = e.date.slice(0, 7);
      let g = groups[groups.length - 1];
      if (!g || g.month !== month) {
        g = { month, label: this.clock.monthLabel(month), items: [] };
        groups.push(g);
      }
      g.items.push({ id: e.id, ep: e, delay: Math.min(index++, 8) * 40 });
    }
    return groups;
  });

  protected set(key: 'place' | 'slot' | 'outcome', value: string): void {
    ({ place: this.place, slot: this.slot, outcome: this.outcome })[key].set(value);
  }

  protected clear(): void {
    this.place.set('');
    this.slot.set('');
    this.outcome.set('');
  }

  protected dot(tone: string | undefined): string {
    return TONE_DOT[tone ?? 'neutral'] ?? TONE_DOT['neutral'];
  }

  protected note(): void {
    void this.router.navigateByUrl('/ca-monte/apres');
  }

  /** Excel places use the vocabulary; outside the DITEP all spots share one filter entry. */
  private placeOptionLabel(e: EpisodeDto): string {
    const p = e.place!;
    if (p.code === 'HORS_DITEP') return this.copy.outsidePlace;
    const label = this.vocab.placeLabel(p.code);
    return label && label !== p.code ? label : p.label;
  }
}
