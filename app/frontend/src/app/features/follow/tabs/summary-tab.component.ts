import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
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
  imports: [RouterLink, AvatarComponent, CardComponent, IconComponent, PillComponent, StatComponent, BriefCardComponent, HomeFeedbackComponent, PendingReviewComponent],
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

          <!-- KPIs in plain words: the DITEP journal first, home and app as plain separate lines -->
          @if (kpis(); as k) {
            <ui-card padding="lg" class="anim">
              <h2 class="mb-3 text-h2">{{ copy.kpiTitle }}</h2>
              @if (k.ditep; as d) {
                <div class="mb-3"><ui-pill tone="neutral" icon="school" size="sm" [label]="copy.kpiDitep" /></div>
                <div class="grid gap-5 sm:grid-cols-2">
                  <ui-stat [value]="d.calmed" [suffix]="copy.kpiCalmedSuffix(d.total)" tone="calm" [label]="calmedLabel()" />
                  @if (d.calmedMin !== null) {
                    <ui-stat [value]="d.calmedMin" suffix=" min" tone="neutral" [label]="minutesLabel()" />
                  }
                </div>
                @if (d.calmedMin !== null && d.brokeMin !== null) {
                  <p class="mt-4 flex items-start gap-2 rounded-md bg-calm-soft px-4 py-3 text-body font-semibold text-calm-ink">
                    <ui-icon name="sprout" [size]="20" class="mt-0.5" />
                    <span>{{ copy.kpiMinutesSentence }}</span>
                  </p>
                }
                <p class="mt-3 text-caption text-ink-2">{{ copy.kpiSource(d.total) }}</p>
              } @else {
                <p class="text-body text-ink-2">{{ copy.kpiNoDitep }}</p>
              }

              @if (k.others.length) {
                <div class="mt-5 border-t border-border pt-4">
                  <h3 class="sr-only">{{ copy.kpiOthersLabel }}</h3>
                  <ul class="flex flex-col gap-2.5" role="list">
                    @for (o of k.others; track o.icon) {
                      <li class="flex items-center gap-3">
                        <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full" [class]="o.chip">
                          <ui-icon [name]="o.icon" [size]="18" />
                        </span>
                        <span class="min-w-0 text-body font-semibold text-ink">{{ o.text }}</span>
                      </li>
                    }
                  </ul>
                  <a
                    routerLink="/suivi"
                    [queryParams]="{ onglet: 'histoire' }"
                    class="press mt-3 inline-flex min-h-touch items-center gap-1.5 rounded-md text-body font-semibold text-primary-700 hover:text-primary-900"
                  >
                    {{ copy.kpiAll(k.all) }}
                    <ui-icon name="chevron-right" [size]="18" />
                  </a>
                </div>
              }
            </ui-card>
          }

          @if (store.brief(); as b) {
            <app-follow-brief-card class="anim" [brief]="b" [childName]="p.firstName" />
          }
        </div>

        <!-- side column -->
        <div class="flex min-w-0 flex-col gap-5">
          <!-- safety first in the side column (balances the two columns on desktop) -->
          @if (store.brief()?.vigilance; as v) {
            <ui-card tone="watch" padding="md" class="anim">
              <div class="flex items-start gap-3">
                <ui-icon name="heart-pulse" [size]="24" class="mt-0.5" />
                <div>
                  <p class="font-bold">{{ copy.vigilance }}</p>
                  <p class="text-body">{{ v }}</p>
                </div>
              </div>
            </ui-card>
          }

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

  /**
   * Headline = the DITEP journal (Excel) only, so the figures match the team's own journal
   * (12 fois sur 22 for Axel). Home and Relais episodes are counted apart, never mixed in.
   */
  protected readonly kpis = computed(() => {
    const { ditep, home, app } = this.store.scopes();
    const minutes = (m: number | undefined) => (m !== undefined ? Math.round(m) : null);
    const d =
      ditep && ditep.episodes > 0
        ? {
            calmed: ditep.calmedBefore,
            total: ditep.episodes,
            calmedMin: minutes(ditep.medianMinutesCalmed),
            brokeMin: minutes(ditep.medianMinutesBrokeOut),
          }
        : null;
    const others: { icon: string; chip: string; text: string }[] = [];
    if (home && home.episodes > 0)
      others.push({ icon: 'house-heart', chip: 'bg-calm-soft text-calm-ink', text: this.copy.kpiHome(home.episodes, home.calmedBefore) });
    if (app && app.episodes > 0)
      others.push({ icon: 'sparkles', chip: 'bg-accent-soft text-accent-ink', text: this.copy.kpiApp(app.episodes, app.calmedBefore) });
    const all = (ditep?.episodes ?? 0) + (home?.episodes ?? 0) + (app?.episodes ?? 0);
    if (!d && !others.length) return null;
    return { ditep: d, others, all };
  });

  protected readonly calmedLabel = computed(() => (this.vocab.isExpert() ? this.copy.kpiCalmedLabelExpert : this.copy.kpiCalmedLabel));

  protected readonly minutesLabel = computed(() => {
    const broke = this.kpis()?.ditep?.brokeMin ?? null;
    const expert = this.vocab.isExpert();
    const base = expert ? this.copy.kpiMinutesLabelExpert : this.copy.kpiMinutesLabel;
    if (broke === null) return base;
    return `${base} ${expert ? this.copy.kpiMinutesBrokeOutExpert(broke) : this.copy.kpiMinutesBrokeOut(broke)}`;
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
