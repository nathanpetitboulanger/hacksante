import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, timer, forkJoin } from 'rxjs';
import { MapApi } from '../../core/api/map.api';
import { MapDto } from '../../core/api/models';
import { SessionStore } from '../../core/session.store';
import { SegmentOption, SegmentedComponent } from '../../ui/segmented.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { EmptyComponent } from '../../ui/empty.component';
import { ToastService } from '../../ui/toast/toast.service';
import { MAP_COPY } from './map.copy';
import { SitePlanComponent } from './site-plan.component';
import { GeoMapComponent } from './geo-map.component';
import { mediaSignal } from './map.util';

type MapTab = 'ditep' | 'lieux';

/** Carte (SPEC §4.3): "Au DITEP" (site plan with time) and "Nos lieux" (geographic zones). */
@Component({
  selector: 'app-map-page',
  standalone: true,
  imports: [SegmentedComponent, SkeletonComponent, EmptyComponent, SitePlanComponent, GeoMapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="content-wrap page-in pb-10 pt-5 md:pt-8">
      <header class="mb-4 flex items-center justify-between gap-3 md:mb-6 md:items-end">
        <div class="min-w-0">
          <p class="t-eyebrow mb-1 hidden md:block">{{ copy.eyebrow }}</p>
          <h1 class="t-display">{{ copy.title }}</h1>
          <p class="mt-1 hidden max-w-[56ch] text-body-lg text-ink-2 md:block">{{ lead() }}</p>
        </div>
        <ui-segmented class="w-[224px] shrink-0 md:w-[320px]" [label]="copy.tabsLabel" [options]="tabs()" [value]="tab()" (valueChange)="setTab($any($event))" />
      </header>

      @if (data(); as d) {
        @if (tab() === 'ditep') {
          <app-site-plan class="tab-in" [places]="d.site.places" [childName]="childName()" />
        } @else {
          <app-geo-map class="tab-in" [geo]="d.geo" [childId]="childId()!" [focusOnLoad]="focusZoneId" (openDitep)="setTab('ditep')" />
        }
      } @else if (failed()) {
        <ui-empty icon="wifi-off" [title]="copy.loadErrorTitle" [text]="copy.loadErrorText" [actionLabel]="copy.retry" actionIcon="refresh-cw" (action)="load()" />
      } @else {
        <!-- Skeleton matching the final layout -->
        <div class="sk-grid" aria-hidden="true">
          <div class="flex flex-col gap-4">
            <ui-skeleton variant="block" height="168px" />
          </div>
          <div class="flex flex-col gap-4">
            <ui-skeleton class="lg:hidden" variant="line" width="80%" />
            <!-- The site plan's own rooms, so the plan settles in without a jump -->
            <div class="sk-plan">
              @for (r of skRooms; track $index) {
                <ui-skeleton variant="block" height="100%" [style.grid-column]="'span ' + r" />
              }
            </div>
          </div>
        </div>
        <p class="sr-only" role="status">Chargement de la carte…</p>
      }
    </div>
  `,
  styles: `
    /* fill-mode backwards: no transform left behind (it would trap the fixed sheets) */
    .page-in, .tab-in { animation: relais-rise-in var(--d-base) var(--e-standard) backwards; }
    .sk-grid { display: flex; flex-direction: column; gap: var(--sp-5); }
    .sk-plan {
      width: 100%; max-width: 520px; margin-inline: auto; aspect-ratio: 360 / 520;
      display: grid; grid-template-columns: repeat(12, minmax(0, 1fr));
      grid-template-rows: 1.1fr .45fr 1fr 1.25fr .9fr .7fr; gap: var(--sp-3);
      padding: var(--sp-4); border-radius: var(--r-xl); background: var(--c-surface); border: 1px solid var(--c-border);
    }
    /* Phones: the plan first (the play dock sits at the bottom of the real screen). */
    @media (max-width: 1023px) { .sk-grid > :first-child { order: 2; } }
    @media (min-width: 1024px) {
      .sk-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 400px); gap: var(--sp-8); }
      .sk-grid > :first-child { order: 2; }
    }
  `,
})
export class MapPage {
  protected readonly copy = MAP_COPY;
  /** Column spans (out of 12) of the site plan's rooms, row by row, for the skeleton. */
  protected readonly skRooms = [6, 6, 12, 6, 3, 3, 7, 5, 5, 4, 3, 6, 6];
  private readonly api = inject(MapApi);
  private readonly session = inject(SessionStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  private readonly wide = mediaSignal('(min-width: 768px)');
  /** Icons only where there is room for them next to the words. */
  protected readonly tabs = computed<SegmentOption[]>(() => [
    { value: 'ditep', label: MAP_COPY.tabSite, icon: this.wide() ? 'school' : undefined },
    { value: 'lieux', label: MAP_COPY.tabGeo, icon: this.wide() ? 'map-pinned' : undefined },
  ]);

  protected readonly tab = signal<MapTab>(this.route.snapshot.queryParamMap.get('vue') === 'lieux' ? 'lieux' : 'ditep');
  protected readonly data = signal<MapDto | null>(null);
  /** ?lieu=<zone id>: Nos lieux opens focused on that zone. */
  protected readonly focusZoneId = Number(this.route.snapshot.queryParamMap.get('lieu')) || null;
  protected readonly failed = signal(false);
  protected readonly childId = computed(() => this.session.selectedChild()?.id ?? null);
  protected readonly childName = computed(() => this.session.selectedChild()?.firstName ?? '');
  protected readonly lead = computed(() => (this.tab() === 'ditep' ? MAP_COPY.siteLead(this.childName()) : MAP_COPY.geoLead));

  private sub: Subscription | null = null;

  constructor() {
    effect(() => {
      const id = this.childId();
      untracked(() => this.load(id));
    });
    // Room and trigger labels come resolved in the caller's vocabulary: refresh in place once
    // the new level is saved on the server (settingsVersion), not on the click itself.
    let firstLevel = true;
    effect(() => {
      this.session.settingsVersion();
      if (firstLevel) {
        firstLevel = false;
        return;
      }
      untracked(() => this.refresh());
    });
    inject(DestroyRef).onDestroy(() => this.sub?.unsubscribe());
  }

  protected setTab(tab: MapTab): void {
    this.tab.set(tab);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { vue: tab === 'lieux' ? 'lieux' : null, lieu: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Refetch without the skeleton (vocabulary switch). */
  private refresh(): void {
    const id = this.childId();
    if (!id || !this.data()) return;
    this.sub?.unsubscribe();
    this.sub = this.api.map(id).subscribe({ next: (map) => this.data.set(map), error: () => undefined });
  }

  load(id: string | null = this.childId()): void {
    this.sub?.unsubscribe();
    if (!id) return;
    this.data.set(null);
    this.failed.set(false);
    // Minimum skeleton display (SPEC §7.6) to avoid a flicker.
    this.sub = forkJoin([this.api.map(id), timer(300)]).subscribe({
      next: ([map]) => this.data.set(map),
      error: () => {
        this.failed.set(true);
        this.toast.connectionProblem(() => this.load());
      },
    });
  }
}
