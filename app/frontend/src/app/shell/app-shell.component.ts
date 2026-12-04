import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationCancel, NavigationEnd, NavigationError, Router, RouterLink, RouterLinkActive, RouterOutlet, TitleStrategy } from '@angular/router';
import { filter, map } from 'rxjs';
import { clearReveal, prepareReveal, tokenSeconds } from '../core/motion';
import { RelaisTitleStrategy } from '../core/title.strategy';
import { SessionStore } from '../core/session.store';
import { SettingsService } from '../core/settings.service';
import { VocabService } from '../core/vocab.service';
import { AvatarComponent } from '../ui/avatar.component';
import { BannerComponent } from '../ui/banner.component';
import { IconButtonComponent } from '../ui/icon-button.component';
import { IconComponent } from '../ui/icon.component';
import { PillComponent } from '../ui/pill.component';
import { SheetComponent } from '../ui/sheet.component';
import { ToastHostComponent } from '../ui/toast/toast.component';
import { BrandMarkComponent } from './brand-mark.component';
import { ChatLauncherComponent } from './chat-launcher.component';
import { NAV_ITEMS, ShellRouteData, TEAM_NAV_ITEM } from './nav-items';

/**
 * App shell: data banner, skip link, header (child + level chip + settings), mobile bottom
 * bar with the raised "Ça monte" button, desktop left rail (≥ 1024 px), toast host,
 * route-title announcement, per-route theme (calm-dark) and immersive mode.
 */
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    AvatarComponent,
    BannerComponent,
    IconButtonComponent,
    IconComponent,
    PillComponent,
    SheetComponent,
    ToastHostComponent,
    BrandMarkComponent,
    ChatLauncherComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app-shell.component.html',
  styleUrl: './app-shell.component.css',
  host: {
    class: 'block min-h-dvh',
    '[class.has-nav]': 'showNav()',
    '[class.has-rail]': 'showNav()',
  },
})
export class AppShellComponent {
  protected readonly session = inject(SessionStore);
  protected readonly vocab = inject(VocabService);
  private readonly router = inject(Router);
  private readonly doc = inject(DOCUMENT);
  private readonly settings = inject(SettingsService);
  private readonly titles = inject(TitleStrategy) as RelaisTitleStrategy;

  protected readonly nav = NAV_ITEMS;
  protected readonly teamNav = TEAM_NAV_ITEM;
  /** "L'équipe" is only offered to the referent persona. */
  protected readonly isReferent = computed(() => this.session.audience() === 'referent');
  protected readonly switcherOpen = signal(false);

  private readonly routeData = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(() => collectData(this.router.routerState.snapshot.root)),
    ),
    { initialValue: {} as ShellRouteData },
  );

  protected readonly chrome = computed(() => this.session.hasSession() && this.routeData().chrome !== false);
  protected readonly immersive = computed(() => this.chrome() && !!this.routeData().immersive);
  protected readonly showNav = computed(() => this.chrome() && !this.immersive());
  protected readonly child = this.session.selectedChild;
  protected readonly announcement = computed(() => {
    const t = this.titles.pageTitle?.() ?? '';
    return t ? `Page : ${t}` : '';
  });

  constructor() {
    // Per-route theme on <html data-theme>, applied synchronously on NavigationEnd: that runs
    // inside the View Transition update, so the old page is captured in its theme and the new
    // one (e.g. Ça monte, calm-dark) in its own: the cross-fade / circular reveal carries it.
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        const theme = collectData(this.router.routerState.snapshot.root).theme;
        const html = this.doc.documentElement;
        if (theme) html.setAttribute('data-theme', theme);
        else html.removeAttribute('data-theme');
        if (html.hasAttribute('data-reveal')) setTimeout(clearReveal, tokenSeconds('d-hero') * 1000 + 150);
      });
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationCancel || e instanceof NavigationError),
        takeUntilDestroyed(),
      )
      .subscribe(() => clearReveal());
  }

  /** The raised centre button: Ça monte opens with a circular reveal from the button. */
  protected openRising(event: MouseEvent): void {
    if (this.router.url.startsWith('/ca-monte')) return;
    const target = event.currentTarget as HTMLElement;
    prepareReveal(target.querySelector('.primary-btn') ?? target);
  }

  protected toggleLevel(): void {
    // Labels switch at once; once saved, screens refetch their server-built wording.
    this.settings.toggleTrainingLevel();
  }

  protected openSwitcher(): void {
    if (this.session.hasSeveralChildren()) this.switcherOpen.set(true);
  }

  protected chooseChild(id: string): void {
    this.session.selectChild(id);
    this.switcherOpen.set(false);
  }

  protected closeImmersive(): void {
    void this.router.navigateByUrl('/aujourdhui');
  }

  protected focusMain(event: Event): void {
    event.preventDefault();
    const main = this.doc.getElementById('main');
    main?.focus();
    main?.scrollIntoView({ block: 'start' });
  }
}

/** Merges `data` from the root to the deepest activated route. */
function collectData(route: ActivatedRouteSnapshot): ShellRouteData {
  let data: ShellRouteData = {};
  let r: ActivatedRouteSnapshot | null = route;
  while (r) {
    data = { ...data, ...(r.data as ShellRouteData) };
    r = r.firstChild;
  }
  return data;
}
