import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of, switchMap } from 'rxjs';
import { ChildrenApi } from '../../core/api/children.api';
import { CrisisApi } from '../../core/api/crisis.api';
import { ForumApi } from '../../core/api/forum.api';
import { ChildProfileDto, ContactDto, EpisodeDraftDto, InsightsDto, PostSummaryDto } from '../../core/api/models';
import { SessionStore } from '../../core/session.store';
import { ButtonComponent } from '../../ui/button.component';
import { IconComponent } from '../../ui/icon.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { ToastService } from '../../ui/toast/toast.service';
import { ContactRowComponent } from './call-sheet.component';
import { JournalEditorComponent } from './journal-editor/journal-editor.component';
import { RisingLogService } from './rising-log.service';
import { AFTER_COPY, JOURNAL_COPY } from './rising.copy';

type Step = 'journal' | 'care';
const SELF_CARE_TOPIC = 'prendre-soin-de-soi';

/**
 * Après (SPEC §4.6): the journal draft prefilled from the taps in Ça monte (signs chosen, actions
 * tried, what helped, elapsed time), the shared chips editor, then "Et vous, comment ça va ?".
 * A low answer offers to call the referent and a "Prendre soin de soi" thread.
 */
@Component({
  selector: 'app-after-page',
  standalone: true,
  imports: [RouterLink, ButtonComponent, IconComponent, SkeletonComponent, ContactRowComponent, JournalEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="content-wrap mx-auto max-w-[720px] pb-16 pt-4">
      @if (step() === 'journal') {
        <header class="mb-5">
          <p class="t-eyebrow mb-1">{{ copy.eyebrow }}</p>
          <h1 class="t-display text-ink">{{ copy.title }}</h1>
          <p class="mt-2 text-body-lg text-ink-2">{{ hasTaps() ? copy.lead : copy.noTaps }}</p>
        </header>

        @if (childId()) {
          <section class="rounded-lg border border-border bg-surface p-5 shadow-2" aria-label="Journal">
            @if (hasTaps()) {
              <p class="mb-4 inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1 text-caption font-bold text-ink-2">
                <ui-icon name="sparkles" [size]="16" class="text-primary-600" />
                {{ journal.prefilled }}
              </p>
            }
            @if (ready()) {
              <app-journal-editor
                [(draft)]="draft"
                [editing]="correcting()"
                [reveal]="hasTaps()"
                [preferredTriggers]="preferredTriggers()"
                [preferredSigns]="preferredSigns()"
                [preferredStrategies]="preferredStrategies()"
              />
            } @else {
              <div class="flex flex-col gap-5" role="status" aria-label="Chargement">
                @for (i of [1, 2, 3, 4]; track i) {
                  <div>
                    <ui-skeleton width="30%" />
                    <div class="mt-2 flex gap-2">
                      <ui-skeleton variant="block" width="160px" height="44px" />
                      <ui-skeleton variant="block" width="120px" height="44px" />
                    </div>
                  </div>
                }
              </div>
            }
          </section>

          <div class="mt-5 flex flex-col gap-3 sm:flex-row-reverse">
            <ui-button class="sm:flex-[3]" size="lg" icon="notebook-pen" [block]="true" [loading]="saving()" (click)="save()">{{ copy.save }}</ui-button>
            <ui-button class="sm:flex-[2]" size="lg" variant="secondary" [icon]="correcting() ? 'check' : 'square-pen'" [block]="true" (click)="correcting.set(!correcting())">
              {{ correcting() ? copy.doneCorrecting : copy.correct }}
            </ui-button>
          </div>
          <ui-button class="mt-2" variant="ghost" [block]="true" (click)="step.set('care')">{{ copy.skip }}</ui-button>
        } @else {
          <p class="rounded-md bg-surface-2 px-4 py-3 text-body-lg text-ink">{{ copy.noChild }}</p>
          <ui-button class="mt-4" size="lg" [block]="true" (click)="step.set('care')">{{ copy.howAreYou }}</ui-button>
        }
      } @else {
        <section class="care-in" aria-labelledby="care-title">
          <span class="mb-4 inline-flex h-16 w-16 items-center justify-center rounded-full bg-surface-2 text-primary-600" aria-hidden="true">
            <ui-icon name="heart-handshake" [size]="34" />
          </span>
          <h1 id="care-title" class="t-display text-ink">{{ copy.howAreYou }}</h1>
          <p class="mt-2 text-body-lg text-ink-2">{{ copy.howAreYouHint }}</p>

          <div class="mt-6 grid grid-cols-5 gap-2" role="radiogroup" [attr.aria-label]="copy.howAreYou">
            @for (m of copy.moods; track m.value) {
              <button
                type="button"
                role="radio"
                class="face press flex min-h-[96px] flex-col items-center justify-center gap-2 rounded-md border px-1 py-3 text-center"
                [class.is-on]="mood() === m.value"
                [attr.aria-checked]="mood() === m.value"
                (click)="mood.set(m.value)"
              >
                <ui-icon [name]="m.icon" [size]="34" />
                <span class="text-caption font-bold leading-tight">{{ m.label }}</span>
              </button>
            }
          </div>

          @if (mood(); as m) {
            <div class="reply mt-6 rounded-lg border border-border bg-surface p-5 shadow-2" aria-live="polite">
              @if (m >= 4) {
                <h2 class="text-h2 text-ink">{{ copy.lowTitle }}</h2>
                <p class="mt-1 text-body-lg text-ink-2">{{ copy.lowText }}</p>
                <div class="mt-4 flex flex-col gap-3">
                  @if (referent(); as r) {
                    <app-contact-row [contact]="r" />
                  }
                  @if (thread(); as t) {
                    <a [routerLink]="['/entraide', t.id]" class="press flex min-h-touch-lg items-center gap-3 rounded-md border border-border bg-surface px-4 py-3 hover:bg-surface-2">
                      <ui-icon name="users-round" [size]="24" class="shrink-0 text-primary-600" />
                      <span class="min-w-0 flex-1">
                        <span class="block text-body font-bold text-ink">{{ copy.forumThread }}</span>
                        <span class="block truncate text-caption text-ink-2">« {{ t.title }} » · {{ t.author.name }}</span>
                      </span>
                      <ui-icon name="chevron-right" [size]="22" class="text-ink-2" />
                    </a>
                  }
                </div>
              } @else {
                <h2 class="text-h2 text-ink">{{ copy.goodTitle }}</h2>
                <p class="mt-1 text-body-lg text-ink-2">{{ copy.goodText }}</p>
              }
            </div>
            <ui-button class="mt-5" size="lg" variant="secondary" icon="sun" [block]="true" link="/aujourdhui">{{ copy.backHome }}</ui-button>
          }
        </section>
      }
    </div>
  `,
  styles: `
    .face { background: var(--c-surface); border-color: var(--c-border); color: var(--c-ink-2); transition: background-color var(--d-fast) var(--e-standard), color var(--d-fast) var(--e-standard); }
    .face:hover { background: var(--c-surface-2); color: var(--c-ink); }
    .face.is-on { background: var(--c-primary-700); border-color: var(--c-primary-700); color: var(--c-on-primary); }
    .care-in, .reply { animation: relais-rise-in var(--d-slow) var(--e-standard) both; }
  `,
})
export class AfterPage {
  private readonly session = inject(SessionStore);
  private readonly childrenApi = inject(ChildrenApi);
  private readonly crisisApi = inject(CrisisApi);
  private readonly forumApi = inject(ForumApi);
  private readonly toast = inject(ToastService);
  private readonly risingLog = inject(RisingLogService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly copy = AFTER_COPY;
  protected readonly journal = JOURNAL_COPY;
  protected readonly step = signal<Step>('journal');
  protected readonly childId = computed(() => this.session.selectedChild()?.id ?? null);
  protected readonly hasTaps = computed(() => {
    const log = this.risingLog.log();
    return !!log && (log.signs.length > 0 || log.tried.length > 0);
  });

  protected readonly draft = signal<EpisodeDraftDto>(this.initialDraft());
  private readonly profile = signal<ChildProfileDto | null>(null);
  private readonly insights = signal<InsightsDto | null>(null);
  protected readonly ready = signal(false);
  protected readonly saving = signal(false);
  /** Without taps there is nothing to read back: open the choices directly. */
  protected readonly correcting = signal(!this.hasTaps());
  protected readonly mood = signal<number | null>(null);
  private readonly circle = signal<ContactDto[]>([]);
  protected readonly thread = signal<PostSummaryDto | null>(null);

  /** What was observed for this child first (episodes), then what the file says. */
  protected readonly preferredTriggers = computed(() => [
    ...(this.insights()?.byTrigger.map((c) => c.code) ?? []),
    ...(this.profile()?.knownTriggers.map((c) => c.code) ?? []),
  ]);
  protected readonly preferredSigns = computed(() => [
    ...(this.insights()?.bySign.map((c) => c.code) ?? []),
    ...(this.profile()?.knownSigns.map((c) => c.code) ?? []),
  ]);
  protected readonly preferredStrategies = computed(() => [
    ...(this.insights()?.strategies.filter((s) => s.helped > 0).map((s) => s.code) ?? []),
    ...(this.profile()?.knownHelps.map((c) => c.code) ?? []),
  ]);
  /** "Appeler Valérie": the referent of the circle (not me), else the first contact. */
  protected readonly referent = computed<ContactDto | null>(() => {
    const me = this.session.persona()?.firstName;
    const others = this.circle().filter((c) => c.name !== me);
    return others.find((c) => /référent/i.test(c.relation)) ?? others[0] ?? null;
  });

  constructor() {
    const id = this.childId();
    forkJoin({
      profile: id ? this.childrenApi.profile(id).pipe(catchError(() => of(null))) : of(null),
      insights: id ? this.childrenApi.insights(id).pipe(catchError(() => of(null))) : of(null),
      circle: id ? this.crisisApi.circle(id).pipe(catchError(() => of([] as ContactDto[]))) : of([] as ContactDto[]),
      posts: this.forumApi.posts({ topic: SELF_CARE_TOPIC, sort: 'top' }).pipe(catchError(() => of([] as PostSummaryDto[]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ profile, insights, circle, posts }) => {
        this.profile.set(profile);
        this.insights.set(insights);
        this.circle.set(circle);
        this.thread.set(posts[0] ?? null);
        this.ready.set(true);
      });
  }

  protected save(): void {
    const id = this.childId();
    if (!id || this.saving()) return;
    this.saving.set(true);
    // A manual session carries the journal (same endpoint as Veille): the episode is Source = APP.
    this.crisisApi
      .start(id, { source: 'manual', simulate: 'benign' })
      .pipe(
        switchMap((s) => this.crisisApi.saveJournal(s.id, this.draft())),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.risingLog.reset();
          this.toast.success(AFTER_COPY.saved);
          this.step.set('care');
        },
        error: () => {
          this.saving.set(false);
          this.toast.show(AFTER_COPY.saveError, { tone: 'watch', icon: 'wifi-off' });
        },
      });
  }

  private initialDraft(): EpisodeDraftDto {
    const log = this.risingLog.log();
    const audience = this.session.audience();
    return {
      signCodes: log?.signs ?? [],
      strategyCodes: log?.tried.map((t) => t.code) ?? [],
      helpedCodes: log?.tried.filter((t) => t.helped).map((t) => t.code) ?? [],
      outcome: log?.planB ? 'CRISE_SANS_ATTEINTE' : 'DESESCALADE_REUSSIE',
      typeCode: 'VIO_SYMBOLIQUE',
      minutes: this.risingLog.elapsedMinutes(),
      placeLabel: audience === 'parent' ? JOURNAL_COPY.places[0] : audience === 'transport' ? 'Dans le taxi ou le minibus' : '',
    };
  }
}
