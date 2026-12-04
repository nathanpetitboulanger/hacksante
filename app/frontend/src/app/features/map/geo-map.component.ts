import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  ViewEncapsulation,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { FeatureCollection } from 'geojson';
import type { GeoJSONSource, MapLayerMouseEvent, Map as MlMap, Marker } from 'maplibre-gl';
import { MapApi } from '../../core/api/map.api';
import { GeoMapDto, ZoneDto, ZoneKind } from '../../core/api/models';
import { animate, prefersReducedMotion } from '../../core/motion';
import { ButtonComponent } from '../../ui/button.component';
import { EmptyComponent } from '../../ui/empty.component';
import { IconButtonComponent } from '../../ui/icon-button.component';
import { IconComponent } from '../../ui/icon.component';
import { PillComponent } from '../../ui/pill.component';
import { SheetComponent } from '../../ui/sheet.component';
import { ToastService } from '../../ui/toast/toast.service';
import { iconSvg } from './map-icons';
import { ZoneProposalComponent } from './zone-proposal.component';
import { MAP_COPY } from './map.copy';
import { circleRing, cssVar, distanceM, mediaSignal } from './map.util';

/** OpenFreeMap "positron" (no API key). */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
/** Without a loaded style after this delay, show the list fallback. */
const LOAD_TIMEOUT_MS = 9000;
const KIND_ICON: Record<ZoneKind, string> = { calm: 'leaf', stress: 'triangle-alert' };

type MapLib = typeof import('maplibre-gl');

interface ZoneRow {
  zone: ZoneDto;
  distance: number;
  distanceText: string;
}

/**
 * "Nos lieux": MapLibre GL + OpenFreeMap with the child's calm (green) and difficult (red)
 * zones, episode points, the home and the DITEP. "Ajouter un lieu" → tap the map or "Ma
 * position" → kind, name, note → POST /zones; the new circle grows with a spring. When tiles
 * cannot load, the zones stay available as a list with distances (never an error page).
 */
@Component({
  selector: 'app-geo-map',
  standalone: true,
  imports: [ButtonComponent, EmptyComponent, IconButtonComponent, IconComponent, PillComponent, SheetComponent, ZoneProposalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // MapLibre builds its own DOM (controls, markers): its stylesheet and ours must be global.
  encapsulation: ViewEncapsulation.None,
  host: { class: 'geo block' },
  templateUrl: './geo-map.component.html',
  // maplibre-gl.css is a global style (angular.json).
  styleUrl: './geo-map.component.css',
})
export class GeoMapComponent {
  readonly geo = input.required<GeoMapDto>();
  readonly childId = input.required<string>();
  /** Zone to focus once the map is ready (?lieu= from the Veille's « Voir sur la carte »). */
  readonly focusOnLoad = input<number | null>(null);
  readonly openDitep = output<void>();

  protected readonly copy = MAP_COPY;
  protected readonly kindIcon = KIND_ICON;
  private readonly api = inject(MapApi);
  private readonly toast = inject(ToastService);
  private readonly zone = inject(NgZone);
  protected readonly isDesktop = mediaSignal('(min-width: 1024px)');

  protected readonly status = signal<'loading' | 'ready' | 'fallback'>('loading');
  protected readonly picking = signal(false);
  protected readonly sheetOpen = signal(false);
  protected readonly focusedId = signal<number | null>(null);
  protected readonly locating = signal(false);

  // add-zone form
  protected readonly draft = signal<{ lat: number; lng: number } | null>(null);
  protected readonly kind = signal<ZoneKind>('calm');
  protected readonly name = signal('');
  protected readonly note = signal('');
  protected readonly nameError = signal(false);
  protected readonly saving = signal(false);

  private readonly added = signal<ZoneDto[]>([]);
  private readonly removed = signal<ReadonlySet<number>>(new Set());
  protected readonly zones = computed(() =>
    [...this.geo().zones, ...this.added()].filter((z) => !this.removed().has(z.id)),
  );

  private readonly origin = computed(() => {
    const g = this.geo();
    return g.home ?? { lat: g.center[1], lng: g.center[0] };
  });

  protected readonly rows = computed<ZoneRow[]>(() => {
    const o = this.origin();
    return this.zones()
      .map((zone) => {
        const distance = distanceM(o, zone);
        return { zone, distance, distanceText: MAP_COPY.distance(distance) };
      })
      .sort((a, b) => a.distance - b.distance);
  });
  protected readonly calmRows = computed(() => this.rows().filter((r) => r.zone.kind === 'calm'));
  protected readonly stressRows = computed(() => this.rows().filter((r) => r.zone.kind === 'stress'));
  protected readonly groups = computed(() => [
    { kind: 'calm' as ZoneKind, rows: this.calmRows() },
    { kind: 'stress' as ZoneKind, rows: this.stressRows() },
  ]);
  protected readonly kinds: ZoneKind[] = ['calm', 'stress'];

  private readonly mapEl = viewChild<ElementRef<HTMLElement>>('mapEl');
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');
  private ml: MapLib | null = null;
  private map: MlMap | null = null;
  private draftMarker: Marker | null = null;
  private growing: { id: number; factor: number } | null = null;
  private loadTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    afterNextRender(() => void this.initMap());
    inject(DestroyRef).onDestroy(() => {
      if (this.loadTimer) clearTimeout(this.loadTimer);
      this.map?.remove();
      this.map = null;
    });
  }

  // ------------------------------------------------------------------ map

  private async initMap(): Promise<void> {
    const el = this.mapEl()?.nativeElement;
    if (!el) return;
    try {
      const mod = (await import('maplibre-gl')) as MapLib & { default?: MapLib };
      this.ml = mod.default ?? mod;
    } catch {
      this.fallback();
      return;
    }
    const geo = this.geo();
    try {
      this.map = new this.ml.Map({
        container: el,
        style: STYLE_URL,
        bounds: [geo.bounds[0], geo.bounds[1]],
        fitBoundsOptions: { padding: { top: 72, bottom: 88, left: 32, right: 32 } },
        attributionControl: false, // French credits rendered by the template (the tile server's are in English)
        dragRotate: false,
        pitchWithRotate: false,
        maxZoom: 18,
        locale: { 'NavigationControl.ZoomIn': 'Zoomer', 'NavigationControl.ZoomOut': 'Dézoomer' },
      });
    } catch {
      this.fallback();
      return;
    }
    const map = this.map;
    map.touchZoomRotate.disableRotation();
    map.addControl(new this.ml.NavigationControl({ showCompass: false }), 'top-right');
    this.loadTimer = setTimeout(() => this.status() === 'loading' && this.fallback(), LOAD_TIMEOUT_MS);
    // MapLibre fires some events from its worker messages, outside Angular's zone.
    map.on('error', () =>
      this.zone.run(() => {
        if (this.status() === 'loading') this.fallback();
      }),
    );
    map.on('load', () =>
      this.zone.run(() => {
        if (this.loadTimer) clearTimeout(this.loadTimer);
        if (this.status() === 'fallback') return;
        this.status.set('ready');
        try {
          this.addLayers();
          const id = this.focusOnLoad();
          if (id !== null && this.zones().some((z) => z.id === id)) this.focusZone(id, false);
        } catch {
          /* the zones stay usable as a list */
        }
      }),
    );
    map.on('click', (e) =>
      this.zone.run(() => {
        if (this.picking()) this.pick(e.lngLat.lat, e.lngLat.lng);
      }),
    );
  }

  private fallback(): void {
    if (this.loadTimer) clearTimeout(this.loadTimer);
    this.status.set('fallback');
    this.picking.set(false);
    try {
      this.map?.remove();
    } catch {
      /* already gone */
    }
    this.map = null;
  }

  private addLayers(): void {
    const map = this.map;
    if (!map) return;
    const calm = cssVar('--c-zone-calm');
    const stress = cssVar('--c-zone-stress');
    const surface = cssVar('--c-surface');
    const kindColor = ['match', ['get', 'kind'], 'calm', calm, stress] as never;
    const focused = ['boolean', ['get', 'focused'], false];
    this.loadIcons(map);

    map.addSource('zones', { type: 'geojson', data: this.zonesData() });
    map.addSource('zone-points', { type: 'geojson', data: this.zonePointsData(), promoteId: 'id' });
    map.addLayer({
      id: 'zones-fill',
      type: 'fill',
      source: 'zones',
      paint: { 'fill-color': kindColor, 'fill-opacity': ['case', focused, 0.32, 0.18] as never },
    });
    map.addLayer({
      id: 'zones-line',
      type: 'line',
      source: 'zones',
      paint: {
        'line-color': kindColor,
        'line-width': ['case', focused, 3, 1.5] as never,
        'line-opacity': 0.8,
        'line-dasharray': [2, 1.5],
      },
    });

    const g = this.geo();
    map.addSource('points', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: g.points.map((p) => ({
          type: 'Feature',
          properties: { tone: p.tone },
          geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
        })),
      },
    });
    map.addLayer({
      id: 'points',
      type: 'circle',
      source: 'points',
      paint: {
        'circle-radius': 5,
        'circle-color': [
          'match',
          ['get', 'tone'],
          'calm',
          cssVar('--c-calm'),
          'watch',
          cssVar('--c-watch'),
          'tension',
          cssVar('--c-tension'),
          'danger',
          cssVar('--c-danger'),
          cssVar('--c-ink-2'),
        ] as never,
        'circle-stroke-width': 2,
        'circle-stroke-color': surface,
      },
    });

    // Zone centres: a coloured dot with an icon (shape + colour + word, never colour alone).
    const grow = ['coalesce', ['feature-state', 'grow'], 1];
    map.addLayer({
      id: 'zone-dot',
      type: 'circle',
      source: 'zone-points',
      paint: {
        'circle-radius': ['*', ['case', focused, 17, 14], grow] as never,
        'circle-color': kindColor,
        'circle-stroke-width': 3,
        'circle-stroke-color': surface,
      },
    });
    map.addLayer({
      id: 'zone-icon',
      type: 'symbol',
      source: 'zone-points',
      layout: {
        'icon-image': ['match', ['get', 'kind'], 'calm', 'relais-leaf', 'relais-alert'] as never,
        'icon-size': 0.72,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    });
    // Labels with MapLibre's collision placement: they move around the dot instead of overlapping.
    map.addLayer({
      id: 'zone-label',
      type: 'symbol',
      source: 'zone-points',
      layout: {
        'text-field': ['get', 'label'],
        'text-font': ['Noto Sans Bold'],
        'text-size': ['case', focused, 15, 13.5] as never,
        'text-variable-anchor': ['top', 'bottom', 'right', 'left'],
        'text-radial-offset': 1.5,
        'text-justify': 'auto',
        'text-max-width': 9,
        'text-padding': 4,
      },
      paint: {
        'text-color': cssVar('--c-ink'),
        'text-halo-color': surface,
        'text-halo-width': 2,
        'text-halo-blur': 0.5,
      },
    });
    const onZone = (e: MapLayerMouseEvent) =>
      this.zone.run(() => {
        if (this.picking()) return;
        const id = Number(e.features?.[0]?.properties?.['id']);
        if (Number.isFinite(id)) this.focusZone(id, false);
      });
    map.on('click', 'zone-dot', onZone);
    map.on('click', 'zone-label', onZone);
    for (const layer of ['zone-dot', 'zone-label']) {
      map.on('mouseenter', layer, () => (map.getCanvas().style.cursor = this.picking() ? 'crosshair' : 'pointer'));
      map.on('mouseleave', layer, () => (map.getCanvas().style.cursor = ''));
    }
    this.addFixedMarkers();
  }

  /** White Lucide icons as map images (2× for crisp rendering). */
  private loadIcons(map: MlMap): void {
    const stroke = cssVar('--c-surface') || 'white';
    for (const [id, name] of [
      ['relais-leaf', 'leaf'],
      ['relais-alert', 'triangle-alert'],
    ] as const) {
      const svg = iconSvg(name, 40, 2.25);
      svg.setAttribute('stroke', stroke);
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const img = new Image(40, 40);
      img.onload = () => {
        if (this.map === map && !map.hasImage(id)) map.addImage(id, img, { pixelRatio: 2 });
      };
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    }
  }

  private zonesData(): FeatureCollection {
    const focused = this.focusedId();
    return {
      type: 'FeatureCollection',
      features: this.zones().map((z) => {
        const factor = this.growing?.id === z.id ? this.growing.factor : 1;
        return {
          type: 'Feature',
          properties: { id: z.id, kind: z.kind, focused: z.id === focused },
          geometry: { type: 'Polygon', coordinates: [circleRing(z.lng, z.lat, Math.max(1, z.radiusM * factor))] },
        };
      }),
    };
  }

  private zonePointsData(): FeatureCollection {
    const focused = this.focusedId();
    return {
      type: 'FeatureCollection',
      features: this.zones().map((z) => ({
        type: 'Feature',
        properties: { id: z.id, kind: z.kind, label: z.label, focused: z.id === focused },
        geometry: { type: 'Point', coordinates: [z.lng, z.lat] },
      })),
    };
  }

  private refreshZones(): void {
    (this.map?.getSource('zones') as GeoJSONSource | undefined)?.setData(this.zonesData());
  }

  private refreshZonePoints(): void {
    (this.map?.getSource('zone-points') as GeoJSONSource | undefined)?.setData(this.zonePointsData());
  }

  private addFixedMarkers(): void {
    if (!this.map || !this.ml) return;
    const g = this.geo();
    // The home pin, unless a zone already sits on it (e.g. « Le jardin de la maison »).
    const home = g.home;
    if (home && !this.zones().some((z) => distanceM(home, z) < 60)) {
      const el = document.createElement('div');
      el.className = 'geo-home-marker';
      el.setAttribute('aria-hidden', 'true');
      const dot = document.createElement('span');
      dot.className = 'geo-home-dot';
      dot.appendChild(iconSvg('house', 18, 2));
      const label = document.createElement('span');
      label.className = 'geo-home-label';
      label.textContent = MAP_COPY.homeLabel;
      el.append(dot, label);
      new this.ml.Marker({ element: el, anchor: 'center' }).setLngLat([home.lng, home.lat]).addTo(this.map);
    }
    const ditep = document.createElement('button');
    ditep.type = 'button';
    ditep.className = 'geo-ditep-marker';
    ditep.setAttribute('aria-label', MAP_COPY.ditepAria(g.ditep.episodes));
    const icon = document.createElement('span');
    icon.className = 'geo-ditep-dot';
    icon.appendChild(iconSvg('school', 20, 2));
    const count = document.createElement('span');
    count.className = 'geo-ditep-count';
    count.textContent = String(g.ditep.episodes);
    ditep.append(icon, count);
    ditep.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.openDitep.emit();
    });
    new this.ml.Marker({ element: ditep, anchor: 'center' }).setLngLat([g.ditep.lng, g.ditep.lat]).addTo(this.map);
  }

  protected focusZone(id: number, scrollToMap = true): void {
    const z = this.zones().find((x) => x.id === id);
    if (!z) return;
    this.focusedId.set(id);
    this.refreshZones();
    this.refreshZonePoints();
    if (this.map) {
      const opts = { center: [z.lng, z.lat] as [number, number], zoom: Math.max(this.map.getZoom(), 16) };
      if (prefersReducedMotion()) this.map.jumpTo(opts);
      else this.map.flyTo({ ...opts, duration: 800, essential: true });
      if (scrollToMap && !this.isDesktop()) this.mapEl()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  // ------------------------------------------------------------------ add a place

  protected startPicking(): void {
    if (this.status() !== 'ready') return;
    this.picking.set(true);
    if (!this.isDesktop()) this.mapEl()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  protected cancelPicking(): void {
    this.picking.set(false);
    this.clearDraft();
  }

  protected useMyPosition(): void {
    if (!('geolocation' in navigator)) {
      this.toast.show(MAP_COPY.positionDenied, { tone: 'watch', icon: 'locate-fixed' });
      return;
    }
    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.locating.set(false);
        this.pick(pos.coords.latitude, pos.coords.longitude);
        this.map?.flyTo({ center: [pos.coords.longitude, pos.coords.latitude], zoom: 16, duration: 800 });
      },
      () => {
        this.locating.set(false);
        this.toast.show(MAP_COPY.positionDenied, { tone: 'watch', icon: 'locate-fixed' });
      },
      { timeout: 8000, maximumAge: 60_000 },
    );
  }

  private pick(lat: number, lng: number): void {
    this.picking.set(false);
    this.draft.set({ lat, lng });
    if (this.map && this.ml) {
      this.draftMarker?.remove();
      const el = document.createElement('div');
      el.className = 'geo-draft-marker';
      el.dataset['kind'] = this.kind();
      el.setAttribute('aria-hidden', 'true');
      this.draftMarker = new this.ml.Marker({ element: el, anchor: 'center' }).setLngLat([lng, lat]).addTo(this.map);
    }
    this.name.set('');
    this.note.set('');
    this.nameError.set(false);
    this.sheetOpen.set(true);
  }

  protected setKind(kind: ZoneKind): void {
    this.kind.set(kind);
    const el = this.draftMarker?.getElement();
    if (el) el.dataset['kind'] = kind;
  }

  protected onKindKey(event: KeyboardEvent): void {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      const next: ZoneKind = this.kind() === 'calm' ? 'stress' : 'calm';
      this.setKind(next);
      (event.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-kind="${next}"]`)?.focus();
    }
  }

  protected onSheetClosed(): void {
    if (!this.saving()) this.clearDraft();
  }

  private clearDraft(): void {
    this.draft.set(null);
    this.draftMarker?.remove();
    this.draftMarker = null;
  }

  protected save(): void {
    const d = this.draft();
    const label = this.name().trim();
    if (!label) {
      this.nameError.set(true);
      this.nameInput()?.nativeElement.focus();
      return;
    }
    if (!d || this.saving()) return;
    this.saving.set(true);
    this.api
      .addZone(this.childId(), { label, kind: this.kind(), lat: d.lat, lng: d.lng, note: this.note().trim() || undefined })
      .subscribe({
        next: (zone) => {
          this.saving.set(false);
          this.sheetOpen.set(false);
          this.clearDraft();
          this.onAdded(zone);
        },
        error: () => {
          this.saving.set(false);
          this.toast.show(MAP_COPY.saveError, { tone: 'watch', icon: 'wifi-off', durationMs: 5000 });
        },
      });
  }

  /** A new zone (added by hand, or accepted from Relais' proposal): grows in, focused, announced. */
  protected onAdded(zone: ZoneDto, scrollToMap = false): void {
    this.added.update((list) => [...list, zone]);
    this.focusedId.set(zone.id);
    this.grow(zone);
    this.focusZone(zone.id, scrollToMap);
    this.toast.success(MAP_COPY.saved(zone.label));
  }

  /** New circle grows from 0 with a spring (SPEC §7.5, 800 ms). */
  private grow(zone: ZoneDto): void {
    const map = this.map;
    this.refreshZonePoints();
    if (!map || prefersReducedMotion()) {
      this.refreshZones();
      return;
    }
    const setFactor = (v: number) => {
      this.growing = { id: zone.id, factor: Math.max(0, v) };
      this.refreshZones();
      map.setFeatureState({ source: 'zone-points', id: zone.id }, { grow: Math.max(0, v) });
    };
    setFactor(0);
    animate(0, 1, {
      type: 'spring',
      stiffness: 160,
      damping: 12,
      onUpdate: setFactor,
      onComplete: () => {
        this.growing = null;
        this.refreshZones();
        map.setFeatureState({ source: 'zone-points', id: zone.id }, { grow: 1 });
      },
    });
  }

  protected remove(z: ZoneDto): void {
    this.api.deleteZone(z.id).subscribe({
      next: () => {
        this.removed.update((s) => new Set([...s, z.id]));
        if (this.focusedId() === z.id) this.focusedId.set(null);
        this.refreshZones();
        this.refreshZonePoints();
        this.toast.show(MAP_COPY.deleted(z.label), { tone: 'neutral', icon: 'trash-2' });
      },
      error: () => this.toast.show(MAP_COPY.deleteError, { tone: 'watch', icon: 'wifi-off' }),
    });
  }

  protected kindWord(kind: ZoneKind): string {
    return MAP_COPY.zoneKinds[kind];
  }
}
