import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap } from 'rxjs';
import { GuidanceApi } from '../../core/api/guidance.api';
import { AgeBand, GuidanceDto } from '../../core/api/models';
import { capitalize } from '../../core/fr';
import { SessionStore } from '../../core/session.store';
import { VocabService } from '../../core/vocab.service';
import { ButtonComponent } from '../../ui/button.component';
import { IconComponent } from '../../ui/icon.component';
import { ReadAloudComponent } from '../../ui/read-aloud.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { DEFAULT_EMERGENCY, EmergencyButtonsComponent } from './call-sheet.component';
import { RisingBarComponent } from './rising-bar.component';
import { RisingLogService } from './rising-log.service';
import { PLAN_B_COPY, RISING_COPY } from './rising.copy';

const AGE_BANDS: AgeBand[] = ['6-10', '11-14', '15-18'];

/**
 * Plan B, "Si ça éclate" (SPEC §4.6): safety first. Steps from the Excel CON_* codes flagged
 * planB (never a physical technique), the self-harm note when relevant, and 15 · 17 · 112 as
 * `tel:` links. Nothing is dialled by the app.
 */
@Component({
  selector: 'app-plan-b-page',
  standalone: true,
  imports: [ButtonComponent, IconComponent, ReadAloudComponent, SkeletonComponent, EmergencyButtonsComponent, RisingBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="content-wrap layout pt-4">
      <header class="area-head">
        <p class="eyebrow mb-1 inline-flex items-center gap-1.5 text-caption font-extrabold uppercase tracking-wide">
          <ui-icon name="shield-alert" [size]="18" />
          {{ copy.eyebrow }}
        </p>
        <h1 class="t-display text-ink">{{ copy.title }}</h1>
        <p class="mt-2 text-body-lg text-ink-2">{{ copy.lead }}</p>
        @if (spoken().length) {
          <ui-read-aloud class="mt-3" [text]="spoken()" [what]="copy.listenWhat" />
        }
      </header>

      <div class="col">
        @if (guidance()?.selfHarmNote; as note) {
          <aside class="vigilance flex items-start gap-3 rounded-md px-4 py-3" role="note">
            <ui-icon name="heart-pulse" [size]="24" class="mt-0.5 shrink-0" />
            <p class="text-body-lg text-ink"><strong>{{ copy.vigilance }}.</strong> {{ noteText(note) }}</p>
          </aside>
        }

        <section aria-labelledby="steps-title">
          <h2 id="steps-title" class="sr-only">{{ copy.stepsLabel }}</h2>
          @if (guidance(); as g) {
            <ol class="flex flex-col gap-3" role="list">
              @for (s of g.planB; track s.code; let i = $index) {
                <li class="step-in" [style.animation-delay.ms]="i * 60">
                  <button
                    type="button"
                    class="step press flex min-h-touch-lg w-full items-center gap-4 rounded-md border px-4 py-3 text-left"
                    [class.is-done]="done().has(s.code)"
                    [attr.aria-pressed]="done().has(s.code)"
                    (click)="toggle(s.code)"
                  >
                    <span class="num t-num inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-body-lg font-extrabold" aria-hidden="true">
                      @if (done().has(s.code)) {
                        <ui-icon name="check" [size]="22" [stroke]="2.5" />
                      } @else {
                        {{ i + 1 }}
                      }
                    </span>
                    <ui-icon [name]="s.icon" [size]="28" class="shrink-0 text-primary-600" />
                    <span class="min-w-0 flex-1">
                      <span class="action block text-body-lg font-bold leading-snug text-ink">{{ s.action }}</span>
                      @if (vocab.isExpert()) {
                        <span class="block text-caption text-ink-2">{{ s.label }} · {{ s.why }}</span>
                      }
                    </span>
                    <span class="sr-only">{{ done().has(s.code) ? copy.done : '' }}</span>
                  </button>
                </li>
              }
            </ol>
          } @else {
            <div class="flex flex-col gap-3" role="status" [attr.aria-label]="copy.loading">
              @for (i of [1, 2, 3, 4, 5]; track i) {
                <ui-skeleton variant="block" height="72px" />
              }
            </div>
          }
        </section>
      </div>

      <section class="col emergency-col" aria-labelledby="sos-title">
        <div class="sos rounded-lg border p-5">
          <h2 id="sos-title" class="flex items-center gap-2 text-h2 text-ink">
            <ui-icon name="siren" [size]="26" class="text-danger" />
            {{ copy.emergencyTitle }}
          </h2>
          <p class="mb-4 mt-1 text-body text-ink-2">{{ copy.emergencyLead }}</p>
          <app-emergency-buttons [numbers]="emergency()" />
          <p class="mt-3 flex items-center gap-2 text-caption text-ink-2">
            <ui-icon name="shield-check" [size]="18" />
            <span>{{ copy.never }}</span>
          </p>
        </div>
        <ui-button variant="ghost" icon="arrow-left" [block]="true" link="/ca-monte">{{ copy.backToPlanA }}</ui-button>
      </section>
    </div>

    <app-rising-bar
      [contacts]="guidance()?.whoToCall ?? []"
      [emergency]="emergency()"
      thirdLink="/ca-monte/apres"
      [thirdLabel]="rising.after"
      thirdIcon="notebook-pen"
      thirdTone="neutral"
      [queryParams]="{ age: age() ?? null }"
    />
  `,
  styles: `
    :host { --rising-bar-h: 84px; }
    .layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-5); max-width: 640px; padding-bottom: calc(var(--rising-bar-h) + var(--sp-8) + env(safe-area-inset-bottom)); }
    .col { display: flex; flex-direction: column; gap: var(--sp-4); }
    .eyebrow { color: var(--c-danger-ink); }
    :host-context([data-theme='calm-dark']) .eyebrow { color: color-mix(in srgb, var(--c-danger) 45%, var(--c-ink)); }
    .vigilance { background: color-mix(in srgb, var(--c-danger) 14%, var(--c-surface)); box-shadow: inset 4px 0 0 var(--c-danger); color: var(--c-ink); }
    .step { background: var(--c-surface); border-color: var(--c-border); transition: background-color var(--d-base) var(--e-standard), opacity var(--d-base) var(--e-standard); }
    .step:hover { background: var(--c-surface-2); }
    .num { background: var(--c-surface-2); color: var(--c-ink); }
    .step.is-done { background: var(--c-surface-2); }
    .step.is-done .num { background: var(--c-calm); color: var(--c-on-solid); }
    .step.is-done .action { color: var(--c-ink-2); }
    .step-in { animation: relais-rise-in var(--d-base) var(--e-standard) both; }
    .sos { background: var(--c-surface); border-color: color-mix(in srgb, var(--c-danger) 50%, var(--c-border)); }
    @media (min-width: 1024px) {
      .layout { max-width: 1120px; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); column-gap: var(--sp-8); align-items: start; padding-top: var(--sp-6); }
      .area-head { grid-column: 1 / -1; }
      .emergency-col { position: sticky; top: calc(var(--banner-h) + var(--header-h) + var(--sp-4)); }
    }
  `,
})
export class PlanBPage {
  readonly ageParam = input<string | undefined>(undefined, { alias: 'age' });

  private readonly session = inject(SessionStore);
  private readonly guidanceApi = inject(GuidanceApi);
  private readonly risingLog = inject(RisingLogService);
  protected readonly vocab = inject(VocabService);
  protected readonly copy = PLAN_B_COPY;
  protected readonly rising = RISING_COPY;

  protected readonly age = computed<AgeBand | null>(() => {
    const a = this.ageParam();
    return a && (AGE_BANDS as string[]).includes(a) ? (a as AgeBand) : null;
  });
  private readonly childId = computed(() => (this.age() ? null : (this.session.selectedChild()?.id ?? null)));
  protected readonly guidance = signal<GuidanceDto | null>(null);
  protected readonly done = signal<Set<string>>(new Set());
  protected readonly emergency = computed(() => this.guidance()?.emergency ?? DEFAULT_EMERGENCY);

  /** « Écouter »: the title, then each step in order (« Étape 1 : … »). Empty while loading. */
  protected readonly spoken = computed(() => {
    const steps = this.guidance()?.planB ?? [];
    if (!steps.length) return [];
    return [this.copy.title, ...steps.map((s, i) => `${this.copy.listenStep(i + 1)} : ${s.action}`)];
  });

  constructor() {
    // Refetch when the saved vocabulary changes too: the server words the steps for it.
    const key = computed(() => `${this.childId() ?? ''}|${this.age() ?? ''}|${this.session.settingsVersion()}`);
    toObservable(key)
      .pipe(
        switchMap(() => {
          const age = this.age();
          const childId = this.childId();
          const call = age ? this.guidanceApi.generic(age, 3) : childId ? this.guidanceApi.forChild(childId, { level: 3 }) : null;
          return call ? call.pipe(catchError(() => of(null))) : of(null);
        }),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((g) => g && this.guidance.set(g));
    if (this.childId()) this.risingLog.planB(this.childId());
  }

  /** "Vigilance : Axel s'est déjà…" → the sentence without its prefix (the label is bold). */
  protected noteText(note: string): string {
    return capitalize(note.replace(/^Vigilance\s*:\s*/i, ''));
  }

  protected toggle(code: string): void {
    this.done.update((s) => {
      const next = new Set(s);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }
}
