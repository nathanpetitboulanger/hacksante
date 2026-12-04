import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Audience } from '../../core/api/models';
import { ClockService } from '../../core/clock.service';
import { SessionStore } from '../../core/session.store';
import { BrandMarkComponent } from '../../shell/brand-mark.component';
import { AvatarComponent } from '../../ui/avatar.component';
import { ButtonComponent } from '../../ui/button.component';
import { CardComponent } from '../../ui/card.component';
import { EmptyComponent } from '../../ui/empty.component';
import { IconComponent } from '../../ui/icon.component';
import { PillComponent } from '../../ui/pill.component';
import { SheetComponent } from '../../ui/sheet.component';
import { ToastService } from '../../ui/toast/toast.service';
import { CONSENT_ITEMS } from './consent.copy';
import { PRIVACY_COPY } from './privacy.copy';
import { ACCESS_JOURNAL, AccessLine } from './privacy.data';

interface JournalRow {
  id: string;
  avatarSeed: string | null;
  actor: string;
  text: string;
  when: string;
  you?: boolean;
}

/**
 * /reglages/confidentialite (SPEC §4.11, mocked and honest): who sees what (the three
 * audiences), access journal, what Relais never does, consents, mock download / delete.
 */
@Component({
  selector: 'app-privacy-page',
  standalone: true,
  imports: [
    AvatarComponent,
    BrandMarkComponent,
    ButtonComponent,
    CardComponent,
    EmptyComponent,
    IconComponent,
    PillComponent,
    RouterLink,
    SheetComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="content-wrap py-6 md:py-10">
      <a routerLink="/reglages" class="back press -ml-2 mb-3 inline-flex min-h-touch items-center gap-1 rounded-full px-2 text-body font-semibold text-primary-700 hover:bg-surface-2">
        <ui-icon name="chevron-left" [size]="20" />
        <span>{{ copy.back }}</span>
      </a>

      <header class="enter mb-6 md:mb-8">
        <p class="t-eyebrow mb-2">{{ copy.eyebrow }}</p>
        <h1 class="t-display mb-2">{{ copy.title }}</h1>
        <p class="mb-4 max-w-[42rem] text-body-lg text-ink-2">{{ copy.lead }}</p>
        <ul class="flex flex-wrap gap-2" role="list">
          @for (t of copy.trust; track t.label) {
            <li class="trust inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-primary-100 bg-primary-50 px-3 text-caption font-bold text-primary-700">
              <ui-icon [name]="t.icon" [size]="16" />
              {{ t.label }}
            </li>
          }
        </ul>
      </header>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-[1.15fr_1fr] lg:items-start lg:gap-6">
        <div class="flex flex-col gap-4 lg:gap-6">
          <!-- Who sees what -->
          <ui-card class="enter" padding="lg" style="animation-delay: 60ms">
            <section aria-labelledby="who-title">
              <div class="mb-1 flex items-center gap-2">
                <ui-icon name="eye" [size]="22" class="text-primary-700" />
                <h2 id="who-title">{{ copy.table.title }}</h2>
              </div>
              <p class="mb-4 text-body text-ink-2">{{ copy.table.lead }}</p>
              <table class="who w-full">
                <caption class="sr-only">{{ copy.table.caption }}</caption>
                <colgroup><col /><col class="c-aud" /><col class="c-aud" /><col class="c-aud" /></colgroup>
                <thead>
                  <tr>
                    <th scope="col" class="sr-only">{{ copy.table.info }}</th>
                    @for (a of copy.table.audiences; track a.key) {
                      <th scope="col" class="col-head" [class.is-you]="a.key === audience()">
                        <span class="flex flex-col items-center gap-1">
                          <span class="head-icon inline-flex h-9 w-9 items-center justify-center rounded-full">
                            <ui-icon [name]="a.icon" [size]="18" />
                          </span>
                          <span class="text-caption font-bold">{{ a.label }}</span>
                          @if (a.key === audience()) {
                            <span class="you-badge">{{ copy.table.you }}</span>
                          }
                        </span>
                      </th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (r of copy.table.rows; track r.label) {
                    <tr>
                      <th scope="row" class="row-head text-left text-body font-semibold text-ink">{{ r.label }}</th>
                      @for (a of copy.table.audiences; track a.key) {
                        <td class="cell text-center" [class.is-you]="a.key === audience()">
                          @if (r.sees[a.key]) {
                            <span class="yes inline-flex h-8 w-8 items-center justify-center rounded-full"><ui-icon name="check" [size]="18" [stroke]="2.5" /></span>
                            <span class="sr-only">{{ copy.table.visible }}</span>
                          } @else {
                            <span class="no inline-flex h-8 w-8 items-center justify-center rounded-full"><ui-icon name="eye-off" [size]="16" /></span>
                            <span class="sr-only">{{ copy.table.hidden }}</span>
                          }
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </section>
          </ui-card>

          <!-- Never -->
          <ui-card class="enter" padding="lg" tone="accent" style="animation-delay: 120ms">
            <section aria-labelledby="never-title">
              <div class="mb-3 flex items-center gap-2">
                <ui-icon name="shield" [size]="22" />
                <h2 id="never-title">{{ copy.never.title }}</h2>
              </div>
              <ul class="flex flex-col gap-3" role="list">
                @for (n of copy.never.items; track n.text) {
                  <li class="flex items-start gap-3 text-body text-ink">
                    <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-accent-ink"><ui-icon [name]="n.icon" [size]="18" /></span>
                    <span class="pt-1.5">{{ n.text }}</span>
                  </li>
                }
              </ul>
            </section>
          </ui-card>
        </div>

        <div class="flex flex-col gap-4 lg:gap-6">
          <!-- Access journal -->
          <ui-card class="enter" padding="lg" style="animation-delay: 90ms">
            <section aria-labelledby="journal-title">
              <div class="mb-1 flex items-center gap-2">
                <ui-icon name="history" [size]="22" class="text-primary-700" />
                <h2 id="journal-title">{{ copy.journal.title }}</h2>
              </div>
              <p class="mb-4 text-body text-ink-2">{{ copy.journal.lead }}</p>
              @if (journal().length > 1) {
                <ol class="timeline flex flex-col" role="list">
                  @for (j of journal(); track j.id; let last = $last) {
                    <li class="relative flex gap-3 pb-4" [class.pb-0]="last">
                      @if (!last) {
                        <span class="line absolute bottom-0 left-[19px] top-11 w-0.5 rounded-full bg-border" aria-hidden="true"></span>
                      }
                      @if (j.avatarSeed) {
                        <ui-avatar [seed]="j.avatarSeed" [name]="j.actor" [size]="40" [decorative]="true" />
                      } @else {
                        <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center"><app-brand-mark [size]="34" [withName]="false" /></span>
                      }
                      <div class="min-w-0 flex-1 pt-0.5">
                        <p class="text-body text-ink" [class.font-semibold]="j.you">{{ j.text }}</p>
                        <p class="text-caption text-ink-2">{{ j.when }}</p>
                      </div>
                    </li>
                  }
                </ol>
              } @else {
                <ui-empty icon="history" [title]="copy.journal.empty" [text]="copy.journal.emptyText" />
              }
            </section>
          </ui-card>

          <!-- Consents -->
          <ui-card class="enter" padding="lg" style="animation-delay: 150ms">
            <section aria-labelledby="consents-title">
              <div class="mb-3 flex items-center gap-2">
                <ui-icon name="shield-check" [size]="22" class="text-primary-700" />
                <h2 id="consents-title">{{ copy.consents.title }}</h2>
              </div>
              <ul class="flex flex-col divide-y divide-border" role="list">
                @for (c of consentRows(); track c.title) {
                  <li class="flex min-h-touch items-center gap-3 py-2">
                    <ui-icon [name]="c.icon" [size]="20" class="text-ink-2" />
                    <span class="min-w-0 flex-1 text-body text-ink">{{ c.title }}</span>
                    @if (c.on) {
                      <ui-pill tone="calm" icon="check" size="sm" [label]="copy.consents.on" />
                    } @else {
                      <ui-pill tone="neutral" icon="minus" size="sm" [label]="copy.consents.off" />
                    }
                  </li>
                }
              </ul>
              <div class="mt-3">
                <ui-button variant="ghost" icon="settings-2" link="/reglages">{{ copy.consents.edit }}</ui-button>
              </div>
            </section>
          </ui-card>

          <!-- Rights -->
          <ui-card class="enter" padding="lg" style="animation-delay: 210ms">
            <section aria-labelledby="rights-title">
              <div class="mb-3 flex items-center gap-2">
                <ui-icon name="scale" [size]="22" class="text-primary-700" />
                <h2 id="rights-title">{{ copy.rights.title }}</h2>
              </div>
              <div class="flex flex-col gap-2">
                <button type="button" class="right press flex min-h-touch-lg items-center gap-4 rounded-md border border-border px-3 py-3 text-left hover:bg-surface-2" (click)="downloadOpen.set(true)">
                  <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700"><ui-icon name="download" [size]="20" /></span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-body font-bold text-ink">{{ copy.rights.download }}</span>
                    <span class="block text-caption text-ink-2">{{ copy.rights.downloadText }}</span>
                  </span>
                  <ui-icon name="chevron-right" class="text-ink-3" />
                </button>
                <button type="button" class="right press flex min-h-touch-lg items-center gap-4 rounded-md border border-border px-3 py-3 text-left hover:bg-surface-2" (click)="deleteOpen.set(true)">
                  <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger-ink"><ui-icon name="trash-2" [size]="20" /></span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-body font-bold text-danger-ink">{{ copy.rights.delete }}</span>
                    <span class="block text-caption text-ink-2">{{ copy.rights.deleteText }}</span>
                  </span>
                  <ui-icon name="chevron-right" class="text-ink-3" />
                </button>
              </div>
              <p class="mt-3 flex items-center gap-1.5 text-caption text-ink-2"><ui-icon name="flask-conical" [size]="14" />{{ copy.rights.demo }}</p>
            </section>
          </ui-card>
        </div>
      </div>
    </div>

    <ui-sheet [(open)]="downloadOpen" [title]="copy.rights.downloadTitle">
      <p class="mb-6 text-body text-ink-2">{{ copy.rights.downloadBody }}</p>
      <div class="grid grid-cols-2 gap-3">
        <ui-button variant="secondary" [block]="true" (click)="downloadOpen.set(false)">{{ copy.rights.cancel }}</ui-button>
        <ui-button variant="primary" icon="download" [block]="true" (click)="confirmDownload()">{{ copy.rights.downloadConfirm }}</ui-button>
      </div>
    </ui-sheet>

    <ui-sheet [(open)]="deleteOpen" [title]="copy.rights.deleteTitle" tone="danger">
      <p class="mb-6 text-body text-ink-2">{{ copy.rights.deleteBody }}</p>
      <div class="grid grid-cols-2 gap-3">
        <ui-button variant="secondary" [block]="true" (click)="deleteOpen.set(false)">{{ copy.rights.cancel }}</ui-button>
        <ui-button variant="danger" icon="trash-2" [block]="true" (click)="confirmDelete()">{{ copy.rights.deleteConfirm }}</ui-button>
      </div>
    </ui-sheet>
  `,
  styles: `
    .enter { animation: relais-rise-in var(--d-slow) var(--e-standard) both; }
    .who { border-collapse: separate; border-spacing: 0; table-layout: fixed; }
    .who col.c-aud { width: 22%; }
    @media (min-width: 480px) { .who col.c-aud { width: 19%; } }
    .who thead th { padding-inline: 0; }
    .who th, .who td { padding: var(--sp-2) var(--sp-1); }
    .who tbody tr + tr > * { border-top: 1px solid var(--c-border); }
    .row-head { padding-left: 0; font-size: var(--fs-caption); line-height: var(--lh-caption); }
    @media (min-width: 480px) { .row-head { font-size: var(--fs-body); line-height: var(--lh-body); } }
    .col-head { color: var(--c-ink-2); vertical-align: bottom; }
    .head-icon { background: var(--c-surface-2); }
    .is-you { background: var(--c-primary-50); }
    .col-head.is-you { color: var(--c-primary-700); border-radius: var(--r-md) var(--r-md) 0 0; }
    .col-head.is-you .head-icon { background: var(--c-primary-700); color: var(--c-on-primary); }
    tbody tr:last-child td.is-you { border-radius: 0 0 var(--r-md) var(--r-md); }
    .you-badge {
      padding: 0 var(--sp-2);
      border-radius: var(--r-full);
      background: var(--c-primary-700);
      color: var(--c-on-primary);
      font-size: var(--fs-caption);
      line-height: 1.25rem;
      font-weight: 700;
    }
    .yes { background: var(--c-calm-soft); color: var(--c-calm-ink); }
    .no { color: var(--c-ink-3); }
  `,
})
export class PrivacyPage {
  private readonly session = inject(SessionStore);
  private readonly clock = inject(ClockService);
  private readonly toast = inject(ToastService);

  protected readonly copy = PRIVACY_COPY;
  protected readonly audience = computed<Audience>(() => this.session.audience() ?? 'parent');
  protected readonly downloadOpen = signal(false);
  protected readonly deleteOpen = signal(false);

  /** "You opened this page" + the seeded lines about the persona's children, newest first. */
  protected readonly journal = computed<JournalRow[]>(() => {
    const ids = new Set(this.session.children().map((c) => c.id));
    const persona = this.session.persona();
    const audience = this.audience();
    const seeded = ACCESS_JOURNAL.filter((l) => ids.has(l.childId))
      // "Valérie a lu votre retour du soir" only makes sense for the parent.
      .filter((l) => l.action !== 'feedback_viewed' || audience === 'parent')
      .sort((a, b) => b.at.localeCompare(a.at))
      .map((l) => this.row(l, persona?.id));
    const you: JournalRow = {
      id: 'you',
      avatarSeed: persona?.avatarSeed ?? 'vous',
      actor: persona?.firstName ?? '',
      text: this.copy.journal.youOpened,
      when: this.copy.journal.now,
      you: true,
    };
    return [you, ...seeded];
  });

  protected readonly consentRows = computed(() => {
    const c = this.session.settings().consents;
    return [
      ...CONSENT_ITEMS.map((i) => ({ icon: i.icon, title: i.title, on: c[i.key] })),
      { icon: 'scan-eye', title: this.copy.consents.imageRights, on: c.imageRights },
    ];
  });

  protected confirmDownload(): void {
    this.downloadOpen.set(false);
    this.toast.success(this.copy.rights.downloadDone);
  }

  protected confirmDelete(): void {
    this.deleteOpen.set(false);
    this.toast.show(this.copy.rights.deleteDone, { icon: 'info' });
  }

  private row(l: AccessLine, personaId: string | undefined): JournalRow {
    const day = this.clock.relativeDay(l.at);
    return {
      id: l.id,
      avatarSeed: l.action === 'brief_updated' ? null : l.avatarSeed,
      actor: l.actor,
      text: l.text,
      when: this.copy.journal.at(day.charAt(0).toUpperCase() + day.slice(1), this.clock.time(l.at.slice(11, 16))),
      you: l.avatarSeed === personaId,
    };
  }
}
