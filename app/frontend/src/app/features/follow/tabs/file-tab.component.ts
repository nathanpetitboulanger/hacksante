import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ClockService } from '../../../core/clock.service';
import { VocabService } from '../../../core/vocab.service';
import { CardComponent } from '../../../ui/card.component';
import { IconComponent } from '../../../ui/icon.component';
import { FOLLOW_COPY } from '../follow.copy';
import { FollowStore } from '../follow.store';
import { InstructionsEditorComponent } from '../instructions-editor.component';
import { longDate, monthsBetween } from '../follow.util';

interface Section {
  key: string;
  icon: string;
  title: string;
  rows: { label?: string; value: string }[];
  list?: string[];
  empty?: string;
}

/**
 * Suivi → Dossier (P1-2; parent and referent only, never transport): diagnostics, hypotheses,
 * family context, schooling, care, contrat de séjour, droit à l'image, plan de crise freshness,
 * professional secrecy notice (SPEC §4.7, §4.11). Contracts and image rights are mocked.
 */
@Component({
  selector: 'app-follow-file-tab',
  standalone: true,
  imports: [CardComponent, IconComponent, InstructionsEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (store.profile(); as p) {
      <div class="flex flex-col gap-5">
        <div class="flex items-start gap-3 rounded-lg border border-primary-100 bg-primary-50 px-4 py-3.5 md:px-5" role="note">
          <ui-icon name="lock" [size]="22" class="mt-0.5 text-primary-700" />
          <div>
            <p class="font-bold text-primary-900">{{ copy.secretTitle }}</p>
            <p class="text-body text-primary-900">{{ copy.secretText }}</p>
          </div>
        </div>

        <!-- crisis plan freshness: the one thing to check first -->
        <ui-card padding="lg" [tone]="plan().stale ? 'watch' : 'neutral'" class="anim">
          <div class="flex items-start gap-4">
            <span class="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface text-primary-700 shadow-1">
              <ui-icon name="shield-check" [size]="24" />
            </span>
            <div class="min-w-0 flex-1">
              <h2 class="text-h2">{{ copy.crisisPlan }}</h2>
              <p class="text-body-lg font-semibold">{{ plan().text }}</p>
              @if (plan().age) {
                <p class="mt-2 inline-flex items-start gap-1.5 rounded-md bg-surface px-3 py-1 text-caption font-bold" [class]="plan().stale ? 'text-watch-ink' : 'text-calm-ink'">
                  <ui-icon [name]="plan().stale ? 'history' : 'check-circle-2'" [size]="16" class="mt-0.5" /><span>{{ plan().age }}</span>
                </p>
              }
            </div>
          </div>
          @if (p.fileFreshness.fileUpdatedOn) {
            <p class="mt-3 flex items-center gap-1.5 text-caption text-ink-2">
              <ui-icon name="file-text" [size]="16" />{{ copy.fileUpdated(longDate(p.fileFreshness.fileUpdatedOn)) }}
            </p>
          }
        </ui-card>

        <!-- referent: the DO / DON'T instructions of the crisis plan, editable (P1-4) -->
        @if (store.isReferent()) {
          <app-follow-instructions-editor [childId]="p.id" [childName]="p.firstName" />
        }

        <div class="grid gap-5 md:grid-cols-2 lg:gap-6">
          @for (s of sections(); track s.key) {
            <ui-card padding="lg" class="anim">
              <div class="mb-3 flex items-center gap-2.5">
                <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-primary-700">
                  <ui-icon [name]="s.icon" [size]="20" />
                </span>
                <h2 class="text-h2">{{ s.title }}</h2>
              </div>
              @if (s.list?.length) {
                <ul class="mb-2 flex flex-col gap-2" role="list">
                  @for (item of s.list; track item) {
                    <li class="flex items-start gap-2.5 text-body text-ink">
                      <span class="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary-500" aria-hidden="true"></span>
                      <span>{{ item }}</span>
                    </li>
                  }
                </ul>
              }
              @if (s.rows.length) {
                <dl class="flex flex-col gap-2.5">
                  @for (r of s.rows; track $index) {
                    <div>
                      @if (r.label) {
                        <dt class="text-caption font-bold text-ink-2">{{ r.label }}</dt>
                      }
                      <dd class="text-body text-ink">{{ r.value }}</dd>
                    </div>
                  }
                </dl>
              }
              @if (!s.list?.length && !s.rows.length) {
                <p class="text-body text-ink-3">{{ s.empty || copy.none }}</p>
              }
            </ui-card>
          }
        </div>
      </div>
    }
  `,
  styles: `.anim { animation: relais-rise-in var(--d-base) var(--e-standard) both; }`,
})
export class FileTabComponent {
  protected readonly store = inject(FollowStore);
  private readonly clock = inject(ClockService);
  private readonly vocab = inject(VocabService);
  protected readonly copy = FOLLOW_COPY.file;
  protected readonly longDate = longDate;

  protected readonly plan = computed(() => {
    const p = this.store.profile();
    const date = p?.documents?.crisisPlanUpdatedOn ?? p?.fileFreshness.crisisPlanUpdatedOn;
    if (!date) return { text: this.copy.crisisPlanUnknown, age: '', stale: true };
    const months = monthsBetween(date, this.clock.today());
    return { text: this.copy.crisisPlanUpdated(longDate(date)), age: this.copy.crisisPlanAge(months), stale: months >= 12 };
  });

  protected readonly sections = computed<Section[]>(() => {
    const p = this.store.profile();
    if (!p) return [];
    const yesNo = (v: boolean | undefined) => (v === undefined ? undefined : v ? this.copy.yes : this.copy.no);
    const presence = p.presenceDays.map((d) => FOLLOW_COPY.presenceDays[d] ?? d.toLowerCase()).join(', ');
    const docs = p.documents;
    const sections: Section[] = [
      { key: 'diag', icon: 'stethoscope', title: this.copy.diagnoses, rows: [], list: p.diagnoses ?? [] },
      { key: 'hyp', icon: 'lightbulb', title: this.copy.hypotheses, rows: [], list: p.diagnosticHypotheses ?? [], empty: this.copy.noHypotheses },
      {
        key: 'family',
        icon: 'house-heart',
        title: this.copy.family,
        rows: compact([
          p.familyContext ? { value: p.familyContext } : null,
          p.siblings ? { label: this.copy.siblings, value: p.siblings } : null,
          p.aseStatus ? { label: this.copy.ase, value: p.aseStatus } : null,
        ]),
      },
      { key: 'history', icon: 'scroll-text', title: this.copy.history, rows: [], list: p.documentedHistory ?? [] },
      {
        key: 'school',
        icon: 'school',
        title: this.copy.schooling,
        rows: compact([
          p.schooling ? { value: this.vocab.label(p.schooling) } : null,
          p.schoolLevel ? { label: this.copy.schoolLevel, value: p.schoolLevel } : null,
          p.careMode ? { label: this.copy.careMode, value: this.vocab.label(p.careMode) } : null,
          presence ? { label: this.copy.presence, value: presence } : null,
        ]),
      },
      {
        key: 'care',
        icon: 'heart-pulse',
        title: this.copy.care,
        rows: compact([
          yesNo(p.medication) ? { label: this.copy.medication, value: yesNo(p.medication)! } : null,
          p.externalCare ? { label: this.copy.externalCare, value: p.externalCare } : null,
          p.functionalNotes ? { label: p.sex === 'F' ? this.copy.functionalF : this.copy.functional, value: p.functionalNotes } : null,
        ]),
      },
      {
        key: 'contract',
        icon: 'file-text',
        title: this.copy.contract,
        rows: compact([
          docs?.stayContractStart || p.admissionDate
            ? {
                value: this.copy.contractFrom(
                  longDate((docs?.stayContractStart ?? p.admissionDate)!),
                  docs?.stayContractEnd ? longDate(docs.stayContractEnd) : undefined,
                ),
              }
            : null,
          // Contract objectives = Excel `besoins` (SPEC §4.11).
          p.needs.length ? { label: this.copy.contractGoals, value: p.needs.join(' · ') } : null,
        ]),
      },
      {
        key: 'image',
        icon: 'badge-check',
        title: this.copy.imageRights,
        rows: compact([docs?.imageRights ? { value: docs.imageRights } : null, docs?.imageRights ? { value: this.copy.imageRightsNote } : null]),
      },
    ];
    return sections;
  });
}

function compact<T>(items: (T | null | undefined)[]): T[] {
  return items.filter((x): x is T => x !== null && x !== undefined);
}
