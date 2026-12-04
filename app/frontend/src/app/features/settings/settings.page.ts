import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { MetaApi } from '../../core/api/meta.api';
import { HealthCountsDto, SettingsDto, TrainingLevel } from '../../core/api/models';
import { SettingsApi } from '../../core/api/settings.api';
import { SettingsService } from '../../core/settings.service';
import { PwaInstallService } from '../../core/pwa';
import { PresentationService } from '../../shell/presentation.service';
import { capitalize, frPunct } from '../../core/fr';
import { typo } from '../welcome/typo';
import { MetaStore } from '../../core/meta.store';
import { SessionStore } from '../../core/session.store';
import { VocabService } from '../../core/vocab.service';
import { AvatarComponent } from '../../ui/avatar.component';
import { ButtonComponent } from '../../ui/button.component';
import { CardComponent } from '../../ui/card.component';
import { IconComponent } from '../../ui/icon.component';
import { SegmentedComponent } from '../../ui/segmented.component';
import { SheetComponent } from '../../ui/sheet.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { ToastService } from '../../ui/toast/toast.service';
import { CONSENT_ITEMS, ConsentKey } from './consent.copy';
import { SETTINGS_COPY } from './settings.copy';
import { SwitchRowComponent } from './switch-row.component';

type DisplayKey = 'largeText' | 'legibleFont' | 'reducedMotion';

/** One block of the LISEZMOI note: a heading, paragraphs, or "key : value" items. */
interface AboutBlock {
  heading?: string;
  paragraphs: string[];
  items: { key: string; value: string }[];
}

/** The sign used as a live example of the vocabulary switch (Axel's, SPEC §1.4). */
const EXAMPLE_SIGN = 'PRE_MUTISME_REPLI';

/**
 * /reglages: vocabulary (Simple / Professionnel), reading comfort (large text, legible
 * font, reduced motion), consents, privacy link, "À propos des données" (/meta.aboutData +
 * /health counts), change profile, demo reset. Every change applies live (SessionStore
 * mirrors it on <html>/<body>) and is saved with PUT /me/settings.
 */
@Component({
  selector: 'app-settings-page',
  standalone: true,
  imports: [
    AvatarComponent,
    ButtonComponent,
    CardComponent,
    IconComponent,
    RouterLink,
    SegmentedComponent,
    SheetComponent,
    SkeletonComponent,
    SwitchRowComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="content-wrap py-6 md:py-10">
      <header class="enter mb-6 md:mb-8">
        <p class="t-eyebrow mb-2">{{ copy.eyebrow }}</p>
        <h1 class="t-display mb-2">{{ copy.title }}</h1>
        <p class="text-body-lg text-ink-2">{{ copy.lead }}</p>
      </header>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">
        <div class="flex flex-col gap-4 lg:gap-6">
          <!-- Profile -->
          @if (session.persona(); as p) {
            <ui-card class="enter" [hero]="true" padding="lg" style="animation-delay: 40ms">
              <h2 class="sr-only">{{ copy.profile.title }}</h2>
              <div class="flex items-center gap-4">
                <span class="avatar-ring inline-flex rounded-full p-1">
                  <ui-avatar [seed]="p.avatarSeed" [name]="p.firstName" [size]="64" [decorative]="true" />
                </span>
                <div class="min-w-0 flex-1">
                  <p class="text-h2 font-extrabold text-ink">{{ p.firstName }}</p>
                  <p class="text-body font-semibold text-primary-700">{{ typo(p.roleLabel) }}</p>
                  <p class="text-caption text-ink-2">{{ copy.profile.children(session.children().length) }}</p>
                </div>
              </div>
              <div class="mt-4">
                <ui-button variant="secondary" icon="arrow-right-left" [block]="true" (click)="changeProfile()">{{ copy.profile.change }}</ui-button>
              </div>
            </ui-card>
          }

          <!-- Vocabulary -->
          <ui-card class="enter" padding="lg" style="animation-delay: 80ms">
            <section aria-labelledby="vocab-title">
              <div class="mb-1 flex items-center gap-2">
                <ui-icon name="graduation-cap" [size]="22" class="text-primary-700" />
                <h2 id="vocab-title">{{ copy.vocab.title }}</h2>
              </div>
              <p class="mb-4 text-body font-semibold text-ink">{{ copy.vocab.label }}</p>
              <ui-segmented [label]="copy.vocab.label" [options]="vocabOptions" [value]="session.trainingLevel()" (valueChange)="setLevel($event)" />
              <div class="example mt-4 rounded-md bg-surface-2 p-4" aria-live="polite">
                <p class="text-caption text-ink-2">{{ copy.vocab.example }}</p>
                <p class="mt-1 flex items-center gap-2 text-body-lg font-bold text-ink">
                  <ui-icon [name]="vocab.icon(exampleSign)" [size]="20" class="text-primary-700" />
                  <span>«&#8239;{{ exampleLabel() }}&#8239;»</span>
                </p>
                <p class="mt-3 text-caption text-ink-2">{{ copy.vocab.exampleNumbers }}</p>
                <p class="mt-1 text-body font-semibold text-ink">{{ exampleCount() }}</p>
              </div>
              <p class="mt-3 text-caption text-ink-2">{{ copy.vocab.help }}</p>
            </section>
          </ui-card>

          <!-- Reading comfort -->
          <ui-card class="enter" padding="md" style="animation-delay: 120ms">
            <section aria-labelledby="display-title">
              <div class="mb-2 flex items-center gap-2 px-1 pt-1">
                <ui-icon name="sun" [size]="22" class="text-primary-700" />
                <h2 id="display-title">{{ copy.display.title }}</h2>
              </div>
              <ul class="flex flex-col" role="list">
                @for (d of displayItems; track d.key) {
                  <li>
                    <app-switch-row [icon]="d.icon" [title]="d.title" [text]="d.text" [checked]="settings()[d.key]" (checkedChange)="setDisplay(d.key, $event)" />
                  </li>
                }
              </ul>
            </section>
          </ui-card>
        </div>

        <div class="flex flex-col gap-4 lg:gap-6">
          <!-- Consents + privacy -->
          <ui-card class="enter" padding="md" style="animation-delay: 160ms">
            <section aria-labelledby="data-title">
              <div class="mb-1 flex items-center gap-2 px-1 pt-1">
                <ui-icon name="shield-check" [size]="22" class="text-primary-700" />
                <h2 id="data-title">{{ copy.data.title }}</h2>
              </div>
              <p class="mb-2 px-1 text-body text-ink-2">{{ copy.data.lead }}</p>
              <ul class="flex flex-col" role="list">
                @for (c of consentItems; track c.key) {
                  <li>
                    <app-switch-row [icon]="c.icon" [title]="c.title" [text]="c.text" [checked]="settings().consents[c.key]" (checkedChange)="setConsent(c.key, $event)" />
                  </li>
                }
              </ul>
              <a
                routerLink="/reglages/confidentialite"
                class="press mt-2 flex min-h-touch-lg items-center gap-4 rounded-md border border-border bg-surface-2 px-3 py-3 transition-colors duration-fast hover:border-primary-300"
              >
                <span class="inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary-700 text-on-primary" aria-hidden="true">
                  <ui-icon name="lock" [size]="20" />
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block text-body font-bold text-ink">{{ copy.data.privacy }}</span>
                  <span class="block text-caption text-ink-2">{{ copy.data.privacyText }}</span>
                </span>
                <ui-icon name="chevron-right" class="text-ink-3" />
              </a>
            </section>
          </ui-card>

          <!-- The application: install (when the browser offers it) and the presentation frame (wide screens) -->
          @if (pwa.canInstall() || presentation.available()) {
            <ui-card class="enter" padding="md" style="animation-delay: 180ms">
              <section aria-labelledby="app-title">
                <div class="mb-1 flex items-center gap-2 px-1 pt-1">
                  <ui-icon name="smartphone" [size]="22" class="text-primary-700" />
                  <h2 id="app-title">{{ copy.app.title }}</h2>
                </div>
                @if (pwa.canInstall()) {
                  <div class="flex flex-col gap-3 px-1 py-3 sm:flex-row sm:items-center">
                    <span class="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-100 text-primary-700 sm:inline-flex" aria-hidden="true">
                      <ui-icon name="download" [size]="22" />
                    </span>
                    <div class="min-w-0 flex-1">
                      <p class="text-body font-bold text-ink">{{ copy.app.install }}</p>
                      <p class="text-caption text-ink-2">{{ copy.app.installText }}</p>
                    </div>
                    <ui-button variant="primary" icon="download" (click)="install()">{{ copy.app.installButton }}</ui-button>
                  </div>
                }
                @if (presentation.available()) {
                  <app-switch-row
                    [icon]="copy.app.frame.icon"
                    [title]="copy.app.frame.title"
                    [text]="copy.app.frame.text"
                    [checked]="presentation.enabled()"
                    (checkedChange)="presentation.set($event)"
                  />
                }
              </section>
            </ui-card>
          }

          <!-- About the data -->
          <ui-card class="enter" padding="lg" style="animation-delay: 200ms">
            <section aria-labelledby="about-title">
              <div class="mb-1 flex items-center gap-2">
                <ui-icon name="scroll-text" [size]="22" class="text-primary-700" />
                <h2 id="about-title">{{ copy.about.title }}</h2>
              </div>
              <p class="mb-4 text-body text-ink-2">{{ copy.about.lead }}</p>

              @if (counts(); as c) {
                <dl class="mb-4 grid grid-cols-2 gap-2">
                  @for (k of countKeys; track k) {
                    <div class="rounded-md bg-surface-2 px-3 py-2">
                      <dt class="sr-only">{{ copy.about.counts[k] }}</dt>
                      <dd class="t-num text-h2 font-extrabold text-primary-700">{{ c[k] }}</dd>
                      <dd class="text-caption text-ink-2" aria-hidden="true">{{ copy.about.counts[k] }}</dd>
                    </div>
                  }
                </dl>
              } @else if (counts() === undefined) {
                <div class="mb-4 grid grid-cols-2 gap-2" aria-hidden="true">
                  @for (k of countKeys; track k) {
                    <ui-skeleton variant="block" height="64px" />
                  }
                </div>
              }

              @if (about().length) {
                <button
                  type="button"
                  class="press flex min-h-touch w-full items-center justify-between gap-2 rounded-md px-1 text-body font-bold text-primary-700 hover:bg-surface-2"
                  [attr.aria-expanded]="aboutOpen()"
                  aria-controls="about-note"
                  (click)="aboutOpen.set(!aboutOpen())"
                >
                  <span>{{ aboutOpen() ? copy.about.hide : copy.about.show }}</span>
                  <ui-icon [name]="aboutOpen() ? 'chevron-up' : 'chevron-down'" />
                </button>
                @if (aboutOpen()) {
                  <div id="about-note" class="note mt-3 flex flex-col gap-4 border-l-2 border-primary-300 pl-4">
                    @for (b of about(); track $index) {
                      <div>
                        @if (b.heading) {
                          <h3 class="mb-1 text-body font-bold text-ink">{{ b.heading }}</h3>
                        }
                        @for (para of b.paragraphs; track $index) {
                          <p class="mb-1 text-body text-ink-2">{{ para }}</p>
                        }
                        @if (b.items.length) {
                          <dl class="flex flex-col gap-1">
                            @for (it of b.items; track it.key) {
                              <div class="text-body text-ink-2">
                                <dt class="inline font-bold text-ink">{{ it.key }}</dt>
                                <dd class="inline"> · {{ it.value }}</dd>
                              </div>
                            }
                          </dl>
                        }
                      </div>
                    }
                    <p class="text-caption text-ink-3">{{ copy.about.source }}</p>
                  </div>
                }
              }
            </section>
          </ui-card>

          <!-- Demo -->
          @if (resetAvailable()) {
            <ui-card class="enter" padding="md" [elevated]="false" style="animation-delay: 240ms">
              <section aria-labelledby="demo-title" class="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div class="min-w-0 flex-1 px-1">
                  <h2 id="demo-title" class="text-body font-bold">{{ copy.demo.title }}</h2>
                  <p class="text-caption text-ink-2">{{ copy.demo.resetText }}</p>
                </div>
                <ui-button variant="ghost" icon="refresh-cw" (click)="confirmReset.set(true)">{{ copy.demo.reset }}</ui-button>
              </section>
            </ui-card>
          }
        </div>
      </div>
    </div>

    <ui-sheet [(open)]="confirmReset" [title]="copy.demo.confirmTitle">
      <p class="mb-6 text-body text-ink-2">{{ copy.demo.confirmText }}</p>
      <div class="grid grid-cols-2 gap-3">
        <ui-button variant="secondary" [block]="true" [disabled]="resetting()" (click)="confirmReset.set(false)">{{ copy.demo.cancel }}</ui-button>
        <ui-button variant="primary" icon="refresh-cw" [block]="true" [loading]="resetting()" (click)="resetDemo()">{{ copy.demo.confirm }}</ui-button>
      </div>
    </ui-sheet>
  `,
  styles: `
    .enter { animation: relais-rise-in var(--d-slow) var(--e-standard) both; }
    .avatar-ring { background: linear-gradient(135deg, var(--c-primary-100), var(--c-accent-soft)); }
    .example span { transition: opacity var(--d-fast) var(--e-standard); }
    .note { animation: relais-rise-in var(--d-base) var(--e-standard) both; }
  `,
})
export class SettingsPage {
  protected readonly session = inject(SessionStore);
  protected readonly vocab = inject(VocabService);
  private readonly meta = inject(MetaStore);
  private readonly api = inject(SettingsApi);
  private readonly settingsService = inject(SettingsService);
  private readonly metaApi = inject(MetaApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly pwa = inject(PwaInstallService);
  protected readonly presentation = inject(PresentationService);

  protected readonly copy = SETTINGS_COPY;
  protected readonly vocabOptions = [...SETTINGS_COPY.vocab.options];
  protected readonly consentItems = CONSENT_ITEMS;
  protected readonly displayItems: { key: DisplayKey; icon: string; title: string; text: string }[] = (
    ['largeText', 'legibleFont', 'reducedMotion'] as const
  ).map((key) => ({ key, ...SETTINGS_COPY.display[key] }));
  protected readonly countKeys = ['children', 'incidents', 'events', 'staff'] as const;
  protected readonly exampleSign = EXAMPLE_SIGN;
  protected readonly typo = typo;

  protected readonly settings = this.session.settings;
  protected readonly exampleLabel = computed(() => capitalize(this.vocab.label(EXAMPLE_SIGN) || 'Il se tait et se referme'));
  protected readonly exampleCount = computed(() => this.vocab.count(3, 3));

  protected readonly aboutOpen = signal(false);
  protected readonly about = computed(() => parseAbout(this.meta.meta()?.aboutData ?? []));
  /** undefined while loading, null if unavailable. */
  protected readonly counts = toSignal(
    this.metaApi.health().pipe(
      map((h): HealthCountsDto | null => h.counts ?? null),
      catchError(() => of(null)),
    ),
    { initialValue: undefined },
  );

  protected readonly resetAvailable = signal(true);
  protected readonly confirmReset = signal(false);
  protected readonly resetting = signal(false);

  protected setLevel(level: string): void {
    this.settingsService.setTrainingLevel(level as TrainingLevel);
  }

  protected setDisplay(key: DisplayKey, value: boolean): void {
    this.settingsService.patch({ [key]: value } as Partial<SettingsDto>);
  }

  protected setConsent(key: ConsentKey, value: boolean): void {
    this.settingsService.patch({ consents: { ...this.session.settings().consents, [key]: value } });
  }

  protected async install(): Promise<void> {
    if (await this.pwa.install()) this.toast.success(this.copy.app.installed);
  }

  protected changeProfile(): void {
    this.settingsService.saveNow();
    this.session.clear();
    void this.router.navigateByUrl('/bienvenue');
  }

  protected resetDemo(): void {
    this.resetting.set(true);
    this.api.resetDemo().subscribe({
      next: () => {
        this.resetting.set(false);
        this.confirmReset.set(false);
        this.session.clear();
        void this.meta.load();
        this.toast.success(this.copy.demo.done);
        void this.router.navigateByUrl('/bienvenue');
      },
      error: (e: unknown) => {
        this.resetting.set(false);
        this.confirmReset.set(false);
        const status = e instanceof HttpErrorResponse ? e.status : 0;
        if (status === 501 || status === 404) {
          this.resetAvailable.set(false);
          this.toast.show(this.copy.demo.unavailable, { tone: 'watch', icon: 'info' });
        } else {
          this.toast.show(this.copy.demo.failed, { tone: 'watch', icon: 'circle-alert' });
        }
      },
    });
  }
}

/**
 * Turns the LISEZMOI lines into blocks: the first line is the title, UPPERCASE lines are
 * headings, "key : value" lines (sheet descriptions) become items, the rest paragraphs.
 */
export function parseAbout(lines: string[]): AboutBlock[] {
  const blocks: AboutBlock[] = [];
  let current: AboutBlock = { paragraphs: [], items: [] };
  const push = () => {
    if (current.heading || current.paragraphs.length || current.items.length) blocks.push(current);
  };
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    if (i === 0) {
      current.heading = frPunct(line);
      return;
    }
    const letters = line.replace(/[^A-Za-zÀ-ÿ]/g, '');
    if (letters.length > 3 && letters === letters.toUpperCase()) {
      push();
      current = { heading: sentenceCase(line), paragraphs: [], items: [] };
      return;
    }
    const m = /^([a-z_, ]{3,60}) : (.+)$/.exec(line);
    if (m) current.items.push({ key: m[1], value: frPunct(m[2]) });
    else current.paragraphs.push(frPunct(line));
  });
  push();
  return blocks;
}

function sentenceCase(text: string): string {
  const lower = text.toLowerCase();
  return lower[0].toUpperCase() + lower.slice(1);
}
