import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { SessionStore } from '../../core/session.store';
import { ButtonComponent } from '../../ui/button.component';
import { EmptyComponent } from '../../ui/empty.component';
import { SegmentedComponent } from '../../ui/segmented.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { FOLLOW_COPY, FollowTab } from './follow.copy';
import { FollowStore } from './follow.store';
import { FileTabComponent } from './tabs/file-tab.component';
import { HistoryTabComponent } from './tabs/history-tab.component';
import { MemoryTabComponent } from './tabs/memory-tab.component';
import { RhythmTabComponent } from './tabs/rhythm-tab.component';
import { SummaryTabComponent } from './tabs/summary-tab.component';

/**
 * Suivi (SPEC §4.7): /suivi?onglet=resume|histoire|rythme|memoire|dossier.
 * `onglet` arrives through withComponentInputBinding(). The Dossier tab is never offered to
 * the transport audience (data minimisation, §3.3); the backend never sends its fields either.
 */
@Component({
  selector: 'app-follow-page',
  standalone: true,
  imports: [
    ButtonComponent,
    EmptyComponent,
    SegmentedComponent,
    SkeletonComponent,
    SummaryTabComponent,
    HistoryTabComponent,
    RhythmTabComponent,
    MemoryTabComponent,
    FileTabComponent,
  ],
  providers: [FollowStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="content-wrap animate-rise-in pb-10 pt-6 md:pb-16 md:pt-10">
      <p class="t-eyebrow mb-2">{{ copy.eyebrow }}</p>
      <h1 class="t-display mb-2">{{ title() }}</h1>
      <p class="mb-6 max-w-[56ch] text-body-lg text-ink-2">{{ lead() }}</p>

      @if (!store.childId()) {
        <div class="rounded-lg border border-border bg-surface shadow-1">
          <ui-empty icon="users-round" [title]="copy.noChild" />
          <div class="flex justify-center pb-8">
            <ui-button variant="secondary" icon="users-round" link="/enfants">{{ copy.noChildAction }}</ui-button>
          </div>
        </div>
      } @else {
        <div class="follow-tabs mb-6 md:max-w-[640px]">
          <ui-segmented [label]="copy.tabsLabel" [options]="tabs()" [value]="tab()" (valueChange)="go($event)" />
        </div>

        @switch (store.state()) {
          @case ('loading') {
            <div class="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]" aria-busy="true">
              <span class="sr-only" role="status">{{ copy.loading }}</span>
              <div class="flex flex-col gap-5">
                <ui-skeleton variant="block" height="196px" />
                <ui-skeleton variant="block" height="168px" />
                <ui-skeleton variant="block" height="320px" />
              </div>
              <div class="hidden flex-col gap-5 lg:flex">
                <ui-skeleton variant="block" height="180px" />
                <ui-skeleton variant="block" height="260px" />
              </div>
            </div>
          }
          @case ('error') {
            <div class="rounded-lg border border-border bg-surface shadow-1">
              <ui-empty icon="wifi-off" [title]="copy.loadError" [actionLabel]="copy.retry" actionIcon="refresh-cw" (action)="store.reload()" />
            </div>
          }
          @default {
            <div role="tabpanel" [attr.aria-label]="tabLabel()">
              @switch (tab()) {
                @case ('histoire') {
                  <app-follow-history-tab />
                }
                @case ('rythme') {
                  <app-follow-rhythm-tab />
                }
                @case ('memoire') {
                  <app-follow-memory-tab />
                }
                @case ('dossier') {
                  <app-follow-file-tab />
                }
                @default {
                  <app-follow-summary-tab />
                }
              }
            </div>
          }
        }
      }
    </div>
  `,
  styles: `
    @media (max-width: 479px) {
      :host ::ng-deep .follow-tabs [role='radio'] {
        padding-inline: 4px;
        font-size: 0.90625rem;
      }
    }
  `,
})
export class FollowPage {
  /** Query param ?onglet= */
  readonly onglet = input<string | undefined>();

  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);
  protected readonly store = inject(FollowStore);
  protected readonly copy = FOLLOW_COPY;

  /** Dossier: parent and referent only, never transport (SPEC §4.7, §4.9). */
  protected readonly tabs = computed(() =>
    FOLLOW_COPY.tabs.filter((t) => t.value !== 'dossier' || this.store.audience() !== 'transport').map(({ value, label }) => ({ value, label })),
  );

  protected readonly tab = computed<FollowTab>(() => {
    const t = this.onglet();
    return this.tabs().some((x) => x.value === t) ? (t as FollowTab) : 'resume';
  });
  protected readonly tabLabel = computed(() => this.tabs().find((t) => t.value === this.tab())?.label ?? '');

  protected readonly title = computed(() => {
    const name = this.store.firstName();
    return name ? FOLLOW_COPY.title(name) : FOLLOW_COPY.titleFallback;
  });
  protected readonly lead = computed(() => FOLLOW_COPY.lead(this.store.firstName() || 'l’enfant'));

  constructor() {
    // A transport persona landing on ?onglet=dossier is sent back to the summary.
    effect(() => {
      const t = this.onglet();
      if (t === 'dossier' && this.session.audience() === 'transport') this.go('resume');
    });
  }

  protected go(tab: string): void {
    void this.router.navigate([], { queryParams: { onglet: tab }, replaceUrl: true });
  }
}
