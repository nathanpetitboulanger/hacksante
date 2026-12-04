import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthApi } from '../../core/api/auth.api';
import { PersonaDto } from '../../core/api/models';
import { withFixture } from '../../core/api/with-fixture';
import { BRAND } from '../../core/brand';
import { SessionStore } from '../../core/session.store';
import { BrandMarkComponent } from '../../shell/brand-mark.component';
import { AvatarComponent } from '../../ui/avatar.component';
import { ButtonComponent } from '../../ui/button.component';
import { EmptyComponent } from '../../ui/empty.component';
import { IconComponent } from '../../ui/icon.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { WELCOME_COPY } from './welcome.copy';
import { PERSONAS_FIXTURE, SESSIONS_FIXTURE } from './welcome.fixture';

/**
 * T0 first version of /bienvenue: persona picker → demo login → /aujourdhui.
 * F2 adds the consent sheet ("Vos données restent les vôtres") and polish.
 */
@Component({
  selector: 'app-welcome-page',
  standalone: true,
  imports: [AvatarComponent, ButtonComponent, EmptyComponent, IconComponent, SkeletonComponent, BrandMarkComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="welcome relative min-h-full">
      <div class="content-wrap flex flex-col py-8 md:py-16" style="max-width: 720px">
        <app-brand-mark class="mb-10" [size]="40" />
        <h1 class="t-display mb-3">{{ copy.title }}</h1>
        <p class="mb-8 text-body-lg text-ink-2">{{ copy.sub }}</p>

        @if (personas(); as list) {
          <ul class="flex flex-col gap-3" role="list">
            @for (p of list; track p.id; let i = $index) {
              <li class="persona" [style.animation-delay.ms]="i * 60">
                <button
                  type="button"
                  class="press group flex w-full items-center gap-4 rounded-lg border border-border bg-surface p-4 text-left shadow-1 transition-[box-shadow,border-color,transform] duration-base ease-standard hover:-translate-y-px hover:border-primary-300 hover:shadow-2 disabled:opacity-60"
                  [disabled]="busy() !== null"
                  [attr.aria-busy]="busy() === p.id || null"
                  (click)="choose(p)"
                >
                  <ui-avatar [seed]="p.avatarSeed" [name]="p.firstName" [size]="72" [decorative]="true" />
                  <span class="min-w-0 flex-1">
                    <span class="block text-h2 font-extrabold text-ink">{{ p.firstName }}</span>
                    <span class="block text-body font-semibold text-primary-700">{{ p.roleLabel }}</span>
                    <span class="mt-1 block text-body text-ink-2">{{ p.tagline }}</span>
                  </span>
                  <span class="inline-flex h-touch w-touch shrink-0 items-center justify-center rounded-full bg-surface-2 text-primary-700 transition-colors duration-fast group-hover:bg-primary-700 group-hover:text-on-primary">
                    @if (busy() === p.id) {
                      <ui-icon name="loader-circle" class="animate-spin" />
                    } @else {
                      <ui-icon name="arrow-right" />
                    }
                  </span>
                </button>
              </li>
            }
          </ul>
        } @else if (failed()) {
          <ui-empty icon="wifi-off" [title]="copy.error" [actionLabel]="copy.retry" actionIcon="refresh-cw" (action)="load()" />
        } @else {
          <div class="flex flex-col gap-3" [attr.aria-label]="copy.loading" role="status">
            @for (i of [1, 2, 3]; track i) {
              <div class="flex items-center gap-4 rounded-lg border border-border bg-surface p-4">
                <ui-skeleton variant="circle" width="72px" />
                <ui-skeleton class="flex-1" [lines]="3" />
              </div>
            }
          </div>
        }

        <p class="mt-10 flex items-center gap-2 text-caption text-ink-2">
          <ui-icon name="shield-check" [size]="16" />
          <span>{{ brand.promise }}</span>
        </p>
      </div>
    </div>
  `,
  styles: `
    .welcome { background-image: radial-gradient(80% 50% at 100% 0%, var(--c-primary-50) 0%, transparent 70%); }
    .persona { animation: relais-rise-in var(--d-slow) var(--e-standard) both; }
  `,
})
export class WelcomePage {
  private readonly auth = inject(AuthApi);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);

  protected readonly copy = WELCOME_COPY;
  protected readonly brand = BRAND;
  protected readonly personas = signal<PersonaDto[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal<string | null>(null);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.failed.set(false);
    withFixture(this.auth.personas(), PERSONAS_FIXTURE).subscribe({
      next: (list) => this.personas.set(list),
      error: () => this.failed.set(true),
    });
  }

  protected choose(p: PersonaDto): void {
    this.busy.set(p.id);
    withFixture(this.auth.demoLogin(p.id), () => SESSIONS_FIXTURE[p.id] ?? SESSIONS_FIXTURE['nadia']).subscribe({
      next: (session) => {
        this.session.start(session);
        void this.router.navigateByUrl('/aujourdhui');
      },
      error: () => this.busy.set(null),
    });
  }
}
