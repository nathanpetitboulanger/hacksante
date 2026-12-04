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

type MapTab = 'ditep' | 'lieux';

/** Carte (SPEC §4.3): "Au DITEP" (site plan with time) and "Nos lieux" (geographic zones). */
@Component({
  selector: 'app-map-page',
  standalone: true,
  imports: [SegmentedComponent, SkeletonComponent, EmptyComponent, SitePlanComponent, GeoMapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="content-wrap animate-rise-in pb-10 pt-5 md:pt-8">
      <header class="mb-5 flex flex-col gap-4 md:mb-6 md:flex-row md:items-end md:justify-between">
        <div class="min-w-0">
          <p class="t-eyebrow mb-1 hidden md:block">{{ copy.eyebrow }}</p>
          <h1 class="t-display">{{ copy.title }}</h1>
          <p class="mt-1 max-w-[56ch] text-body text-ink-2 md:text-body-lg">{{ lead() }}</p>
        </div>
        <ui-segmented class="w-full md:w-[320px]" [label]="copy.tabsLabel" [options]="tabs" [value]="tab()" (valueChange)="setTab($any($event))" />
      </header>

      @if (data(); as d) {
        @if (tab() === 'ditep') {
          <app-site-plan class="tab-in" [places]="d.site.places" [childName]="childName()" />
        } @else {
          <app-geo-map class="tab-in" [geo]="d.geo" [childId]="childId()!" (openDitep)="setTab('ditep')" />
        }
      } @else if (failed()) {
        <ui-empty icon="wifi-off" [title]="copy.loadErrorTitle" [text]="copy.loadErrorText" [actionLabel]="copy.retry" actionIcon="refresh-cw" (action)="load()" />
      } @else {
        <!-- Skeleton matching the final layout -->
        <div class="sk-grid" aria-hidden="true">
          <div class="flex flex-col gap-4">
            <ui-skeleton variant="block" height="168px" />
          </div>
          <div class="sk-plan"><ui-skeleton variant="block" height="100%" /></div>
        </div>
        <p class="sr-only" role="status">Chargement de la carte…</p>
      }
    </div>
  `,
  styles: `
    .tab-in { animation: relais-rise-in var(--d-base) var(--e-standard) both; }
    .sk-grid { display: flex; flex-direction: column; gap: var(--sp-5); }
    .sk-plan { width: 100%; max-width: 520px; margin-inline: auto; aspect-ratio: 360 / 520; }
    @media (min-width: 1024px) {
      .sk-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 400px); gap: var(--sp-8); }
      .sk-grid > :first-child { order: 2; }
    }
  `,
})
export class MapPage {
  protected readonly copy = MAP_COPY;
  private readonly api = inject(MapApi);
  private readonly session = inject(SessionStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly tabs: SegmentOption[] = [
    { value: 'ditep', label: MAP_COPY.tabSite, icon: 'school' },
    { value: 'lieux', label: MAP_COPY.tabGeo, icon: 'map-pinned' },
  ];

  protected readonly tab = signal<MapTab>(this.route.snapshot.queryParamMap.get('vue') === 'lieux' ? 'lieux' : 'ditep');
  protected readonly data = signal<MapDto | null>(null);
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
    inject(DestroyRef).onDestroy(() => this.sub?.unsubscribe());
  }

  protected setTab(tab: MapTab): void {
    this.tab.set(tab);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { vue: tab === 'lieux' ? 'lieux' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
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
