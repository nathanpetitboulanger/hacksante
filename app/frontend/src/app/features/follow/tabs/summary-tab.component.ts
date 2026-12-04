import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ContactDto } from '../../../core/api/models';
import { ClockService } from '../../../core/clock.service';
import { quote } from '../../../core/fr';
import { VocabService } from '../../../core/vocab.service';
import { SessionStore } from '../../../core/session.store';
import { AvatarComponent } from '../../../ui/avatar.component';
import { CardComponent } from '../../../ui/card.component';
import { IconComponent } from '../../../ui/icon.component';
import { PillComponent } from '../../../ui/pill.component';
import { StatComponent } from '../../../ui/stat.component';
import { BriefCardComponent } from '../brief-card.component';
import { FOLLOW_COPY } from '../follow.copy';
import { FollowStore } from '../follow.store';
import { longDate } from '../follow.util';
import { HomeFeedbackComponent } from '../home-feedback.component';
import { PendingReviewComponent } from '../pending-review.component';

/** Suivi → Résumé: identity, KPIs in plain words, the brief, « En ses mots », forces, besoins, who to call. */
@Component({
  selector: 'app-follow-summary-tab',
  standalone: true,
  imports: [AvatarComponent, CardComponent, IconComponent, PillComponent, StatComponent, BriefCardComponent, HomeFeedbackComponent, PendingReviewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (store.profile(); as p) {
      <div class="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-6">
        <!-- main column -->
        <div class="flex min-w-0 flex-col gap-5">
          <!-- referent: episodes noted with Relais, to read first (P1-4) -->
          @if (store.isReferent()) {
            <app-follow-pending-review class="anim" [items]="store.pending()" [childName]="p.firstName" [preferredTriggers]="knownTriggers()" />
          }

          <!-- identity -->
          <ui-card padding="lg" class="anim">
            <h2 class="sr-only">{{ copy.identityLabel }}</h2>
            <div class="flex items-center gap-4">
              <ui-avatar [seed]="p.avatarSeed" [name]="p.firstName" [size]="72" [decorative]="true" />
              <div class="min-w-0">
                <p class="t-display leading-none">{{ p.firstName }}</p>
                <p class="mt-1.5 text-body-lg text-ink-2">
                  @if (p.age) {
                    {{ copy.age(p.age) }}
                  }
                  @if (p.unitName) {
                    · {{ copy.unit(p.unitName) }}
                  }
                </p>
              </div>
            </div>
            <ul class="mt-5 grid gap-3 sm:grid-cols-2" role="list">
              @for (row of identityRows(); track row.icon + row.text) {
                <li class="flex items-start gap-3">
                  <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-primary-700">
                    <ui-icon [name]="row.icon" [size]="18" />
                  </span>
                  <span class="min-w-0 pt-1.5 text-body text-ink">{{ row.text }}</span>
                </li>
              }
            </ul>
            @if (vocab.isExpert() && p.fileFreshness.fileUpdatedOn) {
              <div class="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                <ui-pill tone="neutral" icon="file-text" size="sm" [label]="copy.fileUpdated(longDate(p.fileFreshness.fileUpdatedOn))" />
                @if (p.fileFreshness.stale) {
                  <ui-pill tone="watch" icon="history" size="sm" [label]="copy.fileStale" />
                }
              </div>
            }
          </ui-card>

          <!-- KPIs in plain words -->
          @if (kpis(); as k) {
            <ui-card padding="lg" class="anim">
              <h2 class="mb-4 text-h2">{{ copy.kpiTitle }}</h2>
              <div class="grid gap-5 sm:grid-cols-2">
                <ui-stat [value]="k.calmed" [suffix]="' fois sur ' + k.total" tone="calm" label="ça s’est apaisé avant la crise." />
                @if (k.calmedMin !== null) {
                  <ui-stat [value]="k.calmedMin" suffix=" min" prefix="" tone="neutral" [label]="minutesLabel()" />
                }
              </div>
              <p class="mt-4 flex items-start gap-2 rounded-md bg-calm-soft px-4 py-3 text-body font-semibold text-calm-ink">
                <ui-icon name="sprout" [size]="20" class="mt-0.5" />
                <span>{{ copy.kpiMinutesSentence }}</span>
              </p>
              <p class="mt-3 text-caption text-ink-2">{{ copy.kpiSource(k.total) }}</p>
            </ui-card>
          }

          @if (store.brief(); as b) {
            <app-follow-brief-card class="anim" [brief]="b" [childName]="p.firstName" />
          }

          @if (store.brief()?.vigilance; as v) {
            <ui-card tone="watch" padding="md" class="anim">
              <div class="flex gap-3">
                <ui-icon name="heart-pulse" [size]="24" class="mt-0.5" />
                <div>
                  <p class="font-bold">{{ copy.vigilance }}</p>
                  <p class="text-body">{{ v }}</p>
                </div>
              </div>
            </ui-card>
          }
        </div>

        <!-- side column -->
        <div class="flex min-w-0 flex-col gap-5">
          @if (store.isReferent()) {
            <app-follow-home-feedback class="anim" [feedbacks]="store.feedbacks()" />
          }

          @if (p.inTheirWords.length) {
            <ui-card padding="lg" class="anim words">
              <div class="flex items-center gap-2 text-accent-ink">
                <ui-icon name="quote" [size]="22" />
                <h2 class="text-h2 text-ink">{{ copy.inTheirWords }}</h2>
              </div>
              <p class="mt-1 text-body text-ink-2">{{ copy.inTheirWordsLead(p.firstName) }}</p>
              <ul class="mt-4 flex flex-col gap-3" role="list">
                @for (w of words(); track w) {
                  <li>
                    <blockquote class="rounded-md border-l-4 border-accent bg-accent-soft px-4 py-3 text-body-lg font-bold text-ink">{{ w }}</blockquote>
                  </li>
                }
              </ul>
            </ui-card>
          }

          <ui-card padding="lg" class="anim">
            <div class="flex items-center gap-2">
              <span class="inline-flex h-9 w-9 items-center justify-center rounded-full bg-calm-soft text-calm-ink"><ui-icon name="sprout" [size]="20" /></span>
              <h2 class="text-h2">{{ copy.forces }}</h2>
            </div>
            <p class="mt-1 text-body text-ink-2">{{ copy.forcesLead }}</p>
            @if (p.protectiveFactors.length) {
              <ul class="mt-3 flex flex-wrap gap-2" role="list">
                @for (f of p.protectiveFactors; track f) {
                  <li class="inline-flex items-center gap-2 rounded-full bg-calm-soft px-4 py-2 text-body font-semibold text-calm-ink">
                    <ui-icon name="star" [size]="16" />{{ f }}
                  </li>
                }
              </ul>
            } @else {
              <p class="mt-3 text-body text-ink-3">{{ copy.noForces }}</p>
            }

            <div class="mt-6 flex items-center gap-2">
              <span class="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary-50 text-primary-700"><ui-icon name="shield-check" [size]="20" /></span>
              <h2 class="text-h2">{{ copy.needs }}</h2>
            </div>
            <p class="mt-1 text-body text-ink-2">{{ copy.needsLead }}</p>
            @if (p.needs.length) {
              <ul class="mt-3 flex flex-col gap-2" role="list">
                @for (need of p.needs; track need) {
                  <li class="flex items-start gap-2.5 text-body text-ink">
                    <ui-icon name="check" [size]="18" [stroke]="2.25" class="mt-0.5 text-primary-600" />
                    <span>{{ need }}</span>
                  </li>
                }
              </ul>
            } @else {
              <p class="mt-3 text-body text-ink-3">{{ copy.noForces }}</p>
            }
            <p class="mt-4 flex items-center gap-1.5 text-caption text-ink-3">
              <ui-icon name="folder-heart" [size]="16" />{{ copy.fromFile }}
            </p>
          </ui-card>

          @if (contacts().length) {
            <ui-card padding="lg" class="anim">
              <h2 class="mb-3 text-h2">{{ copy.whoToCall }}</h2>
              <ul class="flex flex-col divide-y divide-border" role="list">
                @for (c of contacts(); track c.id) {
                  <li class="flex items-center gap-3 py-2.5">
                    <ui-avatar [seed]="c.name" [name]="c.name" [size]="48" [decorative]="true" />
                    <div class="min-w-0 flex-1">
                      <p class="truncate text-body font-bold text-ink">{{ c.name }}</p>
                      <p class="text-caption text-ink-2">{{ c.relation }}</p>
                    </div>
                    <a
                      [href]="'tel:' + tel(c)"
                      class="press inline-flex h-touch w-touch shrink-0 items-center justify-center rounded-full bg-primary-700 text-on-primary shadow-1 hover:bg-primary-900"
                      [attr.aria-label]="copy.call(c.name) + ', ' + c.phone"
                      [attr.title]="copy.call(c.name)"
                    >
                      <ui-icon name="phone" [size]="20" />
                    </a>
                  </li>
                }
              </ul>
            </ui-card>
          }
        </div>
      </div>
    }
  `,
  styles: `
    .anim { animation: relais-rise-in var(--d-base) var(--e-standard) both; }
    .anim:nth-child(2) { animation-delay: 60ms; }
    .anim:nth-child(3) { animation-delay: 120ms; }
    .anim:nth-child(4) { animation-delay: 180ms; }
  `,
})
export class SummaryTabComponent {
  protected readonly store = inject(FollowStore);
  protected readonly vocab = inject(VocabService);
  protected readonly clock = inject(ClockService);
  private readonly session = inject(SessionStore);
  protected readonly copy = FOLLOW_COPY.resume;

  protected readonly identityRows = computed(() => {
    const p = this.store.profile();
    if (!p) return [];
    const rows: { icon: string; text: string }[] = [];
    if (p.schooling) rows.push({ icon: 'school', text: [this.vocab.label(p.schooling), p.schoolLevel].filter(Boolean).join(' · ') });
    if (p.careMode) rows.push({ icon: 'house', text: this.vocab.label(p.careMode) });
    if (p.travelMinutes) rows.push({ icon: 'bus', text: this.copy.travel(p.travelMinutes) });
    rows.push({
      icon: 'user-round-check',
      text: p.referent ? this.copy.referent(p.referent.firstName, p.referent.roleLabel) : this.copy.noReferent,
    });
    return rows;
  });

  protected readonly kpis = computed(() => {
    const k = this.store.insights()?.kpis;
    if (!k || k.episodes === 0) return null;
    return {
      calmed: k.calmedBefore,
      total: k.episodes,
      calmedMin: k.medianMinutesCalmed !== undefined ? Math.round(k.medianMinutesCalmed) : null,
      brokeMin: k.medianMinutesBrokeOut !== undefined ? Math.round(k.medianMinutesBrokeOut) : null,
    };
  });

  protected readonly minutesLabel = computed(() => {
    const k = this.kpis();
    const base = 'pour s’apaiser, en général.';
    return k?.brokeMin != null ? `${base} ${this.copy.kpiMinutesBrokeOut(k.brokeMin)}` : base;
  });

  protected readonly words = computed(() =>
    (this.store.profile()?.inTheirWords ?? []).map((w) => quote(w.replace(/^«\s*|\s*»$/g, ''))),
  );

  /** Brief contacts first (the circle), else the referent only. Never the persona themself. */
  protected readonly contacts = computed(() => {
    const me = this.session.persona()?.firstName;
    return (this.store.brief()?.whoToCall ?? []).filter((c) => c.name !== me);
  });

  protected readonly longDate = (iso: string): string => longDate(iso);

  /** Triggers in the child's file, then the ones seen in episodes: offered first when correcting. */
  protected readonly knownTriggers = computed(() => [
    ...(this.store.profile()?.knownTriggers ?? []).map((c) => c.code),
    ...(this.store.insights()?.byTrigger ?? []).map((c) => c.code),
  ]);

  protected tel(c: ContactDto): string {
    return c.phone.replace(/\s+/g, '');
  }
}
