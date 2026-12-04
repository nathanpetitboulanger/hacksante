import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthApi } from '../../core/api/auth.api';
import { ConsentsDto, PersonaDto, SessionDto } from '../../core/api/models';
import { SettingsApi } from '../../core/api/settings.api';
import { withFixture } from '../../core/api/with-fixture';
import { BRAND } from '../../core/brand';
import { SessionStore } from '../../core/session.store';
import { BrandMarkComponent } from '../../shell/brand-mark.component';
import { AvatarComponent } from '../../ui/avatar.component';
import { ButtonComponent } from '../../ui/button.component';
import { EmptyComponent } from '../../ui/empty.component';
import { IconComponent } from '../../ui/icon.component';
import { SheetComponent } from '../../ui/sheet.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { ToastService } from '../../ui/toast/toast.service';
import { CONSENT_ITEMS, ConsentKey } from '../settings/consent.copy';
import { SwitchRowComponent } from '../settings/switch-row.component';
import { WelcomeHeroComponent } from './welcome-hero.component';
import { typo } from './typo';
import { WELCOME_COPY } from './welcome.copy';
import { PERSONAS_FIXTURE, SESSIONS_FIXTURE } from './welcome.fixture';

/** Seed strings use straight apostrophes: show typographic ones. */
const tidy = (p: PersonaDto): PersonaDto => ({ ...p, roleLabel: typo(p.roleLabel), tagline: p.tagline ? typo(p.tagline) : p.tagline });

const ROLE_ICON: Record<PersonaDto['audience'], string> = {
  parent: 'house-heart',
  transport: 'bus',
  referent: 'graduation-cap',
};

/**
 * /bienvenue: the first screen the jury sees. Persona picker (hero + three cards), then
 * the consent sheet "Vos données restent les vôtres", then /aujourdhui.
 * Nadia → /aujourdhui in 2 taps: the persona card, then "Tout accepter" (or "Tout refuser").
 * The demo login starts on the first tap, so the second tap is instant.
 */
@Component({
  selector: 'app-welcome-page',
  standalone: true,
  imports: [
    AvatarComponent,
    ButtonComponent,
    EmptyComponent,
    IconComponent,
    SheetComponent,
    SkeletonComponent,
    BrandMarkComponent,
    SwitchRowComponent,
    WelcomeHeroComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="welcome relative min-h-full overflow-hidden">
      <span class="blob blob-a" aria-hidden="true"></span>
      <span class="blob blob-b" aria-hidden="true"></span>

      <div class="content-wrap relative flex flex-col pb-10 pt-6 md:pb-16 md:pt-10">
        <app-brand-mark class="enter mb-6 md:mb-10" [size]="36" />

        <div class="grid items-center gap-6 lg:grid-cols-[1fr_minmax(300px,380px)] lg:gap-12">
          <div class="lg:order-1">
            <p class="enter eyebrow mb-4 inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1 text-caption font-bold text-primary-700 shadow-1" style="animation-delay: 60ms">
              <ui-icon name="sparkles" [size]="16" />
              {{ copy.eyebrow }}
            </p>
            <h1 class="enter title mb-3" style="animation-delay: 120ms">
              <span class="block text-primary-700">{{ copy.hello }}</span>
              <span class="block">{{ copy.title }}</span>
            </h1>
            <p class="enter max-w-[34rem] text-body-lg text-ink-2" style="animation-delay: 180ms">{{ copy.sub }}</p>
          </div>
          <app-welcome-hero class="order-first lg:order-2" [personas]="personas() ?? []" />
        </div>

        <section class="mt-8 md:mt-12" aria-labelledby="persona-list-title">
          <h2 id="persona-list-title" class="sr-only">{{ copy.title }}</h2>
          @if (personas(); as list) {
            <ul class="grid grid-cols-1 gap-3 md:gap-4 lg:grid-cols-3" role="list">
              @for (p of list; track p.id; let i = $index) {
                <li class="persona" [style.animation-delay.ms]="260 + i * 90">
                  <button
                    type="button"
                    class="card press group relative flex h-full w-full flex-col gap-3 rounded-lg border border-border bg-surface p-4 text-left shadow-1 md:p-5"
                    [class.is-busy]="busy() === p.id"
                    [disabled]="busy() !== null && busy() !== p.id"
                    [attr.aria-label]="copy.choose(p.firstName, p.roleLabel)"
                    aria-haspopup="dialog"
                    (click)="choose(p)"
                  >
                    <span class="head flex items-center gap-4">
                      <span class="avatar-ring inline-flex rounded-full p-1">
                        <ui-avatar [seed]="p.avatarSeed" [name]="p.firstName" [size]="64" [decorative]="true" />
                      </span>
                      <span class="who min-w-0 flex-1">
                        <span class="block text-h2 font-extrabold text-ink">{{ p.firstName }}</span>
                        <span class="flex items-center gap-1.5 text-body font-semibold text-primary-700">
                          <ui-icon [name]="roleIcon[p.audience]" [size]="18" />
                          <span class="min-w-0">{{ p.roleLabel }}</span>
                        </span>
                      </span>
                      <span class="go inline-flex h-touch w-touch shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700">
                        @if (busy() === p.id && !consentOpen()) {
                          <span class="inline-flex animate-spin"><ui-icon name="loader-circle" /></span>
                        } @else {
                          <ui-icon name="arrow-right" />
                        }
                      </span>
                    </span>
                    @if (p.tagline) {
                      <span class="quote block flex-1 text-body text-ink-2">«&#8239;{{ p.tagline }}&#8239;»</span>
                    }
                    <span class="flex flex-wrap gap-2">
                      <span class="meta-chip"><ui-icon name="users-round" [size]="16" />{{ copy.childCount(p.childCount) }}</span>
                      <span class="meta-chip">
                        <ui-icon [name]="p.trainingLevel === 'expert' ? 'graduation-cap' : 'sprout'" [size]="16" />{{ copy.level[p.trainingLevel] }}
                      </span>
                    </span>
                  </button>
                </li>
              }
            </ul>
          } @else if (failed()) {
            <div class="rounded-lg border border-border bg-surface p-4 shadow-1">
              <ui-empty icon="wifi-off" [title]="copy.error" [text]="copy.errorText" [actionLabel]="copy.retry" actionIcon="refresh-cw" (action)="load()" />
            </div>
          } @else {
            <div class="grid grid-cols-1 gap-3 md:gap-4 lg:grid-cols-3" role="status" [attr.aria-label]="copy.loading">
              @for (i of [1, 2, 3]; track i) {
                <div class="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 md:p-5">
                  <div class="flex items-center gap-4">
                    <ui-skeleton variant="circle" width="72px" />
                    <ui-skeleton class="flex-1" [lines]="2" />
                  </div>
                  <ui-skeleton [lines]="2" />
                </div>
              }
            </div>
          }
        </section>

        <p class="enter mt-8 flex items-start gap-2 text-caption text-ink-2 md:mt-10" style="animation-delay: 560ms">
          <ui-icon name="shield-check" [size]="18" class="mt-0.5 text-primary-700" />
          <span>{{ copy.footer }}</span>
        </p>
      </div>
    </div>

    <ui-sheet [(open)]="consentOpen" [title]="copy.consent.title" (closed)="cancelConsent()">
      @if (chosen(); as p) {
        <div class="flex flex-col gap-4">
          <div class="flex items-start gap-3">
            <ui-avatar [seed]="p.avatarSeed" [name]="p.firstName" [size]="48" [decorative]="true" />
            <p class="text-body text-ink-2">{{ copy.consent.lead(p.firstName) }}</p>
          </div>

          <ul class="-mx-3 flex flex-col" role="list">
            @for (c of consentItems; track c.key) {
              <li>
                <app-switch-row [icon]="c.icon" [title]="c.title" [text]="c.text" [checked]="consents()[c.key]" (checkedChange)="setConsent(c.key, $event)" />
              </li>
            }
          </ul>

          <p class="flex items-center gap-2 rounded-md bg-accent-soft px-3 py-2 text-caption font-semibold text-accent-ink">
            <ui-icon name="flask-conical" [size]="16" />
            <span>{{ copy.consent.demo }}</span>
          </p>

          <p class="sr-only" aria-live="polite">{{ selectionSummary() }}</p>

          <div class="grid grid-cols-2 gap-3">
            <ui-button variant="secondary" size="lg" [block]="true" [disabled]="finishing()" (click)="answer('refuse')">
              {{ copy.consent.refuseAll }}
            </ui-button>
            <ui-button variant="primary" size="lg" [block]="true" [loading]="finishing()" (click)="answer('accept')">
              {{ selectedCount() ? copy.consent.acceptSome : copy.consent.acceptAll }}
            </ui-button>
          </div>
        </div>
      }
    </ui-sheet>
  `,
  styles: `
    .welcome {
      background:
        radial-gradient(90% 60% at 100% 0%, var(--c-primary-50) 0%, transparent 70%),
        radial-gradient(70% 50% at 0% 100%, var(--c-accent-soft) 0%, transparent 70%),
        var(--c-bg);
    }
    .blob {
      position: absolute;
      border-radius: var(--r-full);
      filter: blur(48px);
      opacity: 0.55;
      pointer-events: none;
    }
    .blob-a { width: 320px; height: 320px; right: -120px; top: 40px; background: var(--c-primary-100); }
    .blob-b { width: 260px; height: 260px; left: -140px; top: 520px; background: var(--c-accent-soft); }
    .title {
      font-size: clamp(2rem, 1.4rem + 2.6vw, 3.25rem);
      line-height: 1.12;
      font-weight: var(--fw-display);
      letter-spacing: -0.02em;
      color: var(--c-ink);
    }
    .enter { animation: relais-rise-in var(--d-slow) var(--e-standard) both; }
    .persona { animation: relais-rise-in var(--d-slow) var(--e-standard) both; }
    .card {
      transition:
        box-shadow var(--d-base) var(--e-standard),
        border-color var(--d-base) var(--e-standard),
        transform var(--d-base) var(--e-standard);
    }
    .card:hover:not(:disabled) { transform: translateY(-2px); border-color: var(--c-primary-300); box-shadow: var(--sh-2); }
    .card:disabled { opacity: 0.55; }
    @media (min-width: 1024px) {
      .head { flex-wrap: wrap; }
      .head .go { margin-left: auto; }
      .head .who { order: 3; flex-basis: 100%; }
    }
    .card.is-busy { border-color: var(--c-primary-600); box-shadow: var(--sh-2); }
    .avatar-ring { background: linear-gradient(135deg, var(--c-primary-100), var(--c-accent-soft)); }
    .go { transition: background-color var(--d-fast) var(--e-standard), color var(--d-fast) var(--e-standard), transform var(--d-base) var(--e-spring); }
    .card:hover:not(:disabled) .go, .card.is-busy .go { background: var(--c-primary-700); color: var(--c-on-primary); transform: translateX(2px); }
    .meta-chip {
      display: inline-flex;
      align-items: center;
      gap: var(--sp-1);
      min-height: 32px;
      padding: 0 var(--sp-3);
      border-radius: var(--r-full);
      background: var(--c-surface-2);
      color: var(--c-ink-2);
      font-size: var(--fs-caption);
      line-height: var(--lh-caption);
      font-weight: 600;
    }
  `,
})
export class WelcomePage {
  private readonly auth = inject(AuthApi);
  private readonly settingsApi = inject(SettingsApi);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly copy = WELCOME_COPY;
  protected readonly brand = BRAND;
  protected readonly roleIcon = ROLE_ICON;
  protected readonly consentItems = CONSENT_ITEMS;

  protected readonly personas = signal<PersonaDto[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly chosen = signal<PersonaDto | null>(null);
  protected readonly consentOpen = signal(false);
  protected readonly finishing = signal(false);
  protected readonly consents = signal<Record<ConsentKey, boolean>>({ audio: false, location: false, shareCircle: false });
  protected readonly selectedCount = computed(() => Object.values(this.consents()).filter(Boolean).length);
  protected readonly selectionSummary = computed(() =>
    this.selectedCount() ? this.copy.consent.selected(this.selectedCount()) : this.copy.consent.nothingSelected,
  );

  /** The session from demo-login, fetched as soon as a card is tapped. */
  private pending: SessionDto | null = null;
  private loginSub: Subscription | null = null;
  private answerWhenReady: 'accept' | 'refuse' | null = null;

  constructor() {
    this.load();
  }

  protected load(): void {
    this.failed.set(false);
    withFixture(this.auth.personas(), PERSONAS_FIXTURE).subscribe({
      next: (list) => this.personas.set(list.map(tidy)),
      error: () => this.failed.set(true),
    });
  }

  protected choose(p: PersonaDto): void {
    this.busy.set(p.id);
    this.chosen.set(p);
    this.pending = null;
    this.answerWhenReady = null;
    this.consents.set({ audio: false, location: false, shareCircle: false });
    this.consentOpen.set(true);
    this.loginSub?.unsubscribe();
    this.loginSub = withFixture(this.auth.demoLogin(p.id), () => SESSIONS_FIXTURE[p.id] ?? SESSIONS_FIXTURE['nadia']).subscribe({
      next: (session) => {
        this.pending = session;
        if (this.answerWhenReady) this.finish(this.answerWhenReady);
      },
      error: () => {
        this.toast.show(this.copy.loginError, { tone: 'watch', icon: 'wifi-off' });
        this.reset();
      },
    });
  }

  protected setConsent(key: ConsentKey, value: boolean): void {
    this.consents.update((c) => ({ ...c, [key]: value }));
  }

  /** "Tout refuser" or "Tout accepter" / "Valider mon choix". */
  protected answer(kind: 'accept' | 'refuse'): void {
    this.finishing.set(true);
    if (this.pending) this.finish(kind);
    else this.answerWhenReady = kind;
  }

  /** Sheet closed with ✕, Esc or the backdrop: back to the picker. */
  protected cancelConsent(): void {
    if (this.finishing()) return;
    this.loginSub?.unsubscribe();
    this.reset();
  }

  private finish(kind: 'accept' | 'refuse'): void {
    const session = this.pending;
    if (!session) return;
    const picked = this.consents();
    const none = this.selectedCount() === 0;
    const consents: ConsentsDto = {
      ...session.settings.consents,
      audio: kind === 'accept' && (none || picked.audio),
      location: kind === 'accept' && (none || picked.location),
      shareCircle: kind === 'accept' && (none || picked.shareCircle),
    };
    this.session.start({ ...session, persona: tidy(session.persona), settings: { ...session.settings, consents } });
    this.session.markConsentAnswered();
    this.settingsApi.update(this.session.settings()).subscribe({ error: () => undefined });
    void this.router.navigateByUrl('/aujourdhui').then(() => this.reset());
  }

  private reset(): void {
    this.busy.set(null);
    this.finishing.set(false);
    this.consentOpen.set(false);
    this.pending = null;
    this.answerWhenReady = null;
  }
}
