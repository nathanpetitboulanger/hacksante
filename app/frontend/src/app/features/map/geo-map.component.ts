import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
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
import type { GeoJSONSource, Map as MlMap, Marker } from 'maplibre-gl';
import { MapApi } from '../../core/api/map.api';
import { GeoMapDto, ZoneDto, ZoneKind } from '../../core/api/models';
import { ClockService } from '../../core/clock.service';
import { animate, prefersReducedMotion } from '../../core/motion';
import { ButtonComponent } from '../../ui/button.component';
import { EmptyComponent } from '../../ui/empty.component';
import { IconButtonComponent } from '../../ui/icon-button.component';
import { IconComponent } from '../../ui/icon.component';
import { PillComponent } from '../../ui/pill.component';
import { SheetComponent } from '../../ui/sheet.component';
import { ToastService } from '../../ui/toast/toast.service';
import { iconSvg } from './map-icons';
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
  imports: [ButtonComponent, EmptyComponent, IconButtonComponent, IconComponent, PillComponent, SheetComponent],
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
  readonly openDitep = output<void>();

  protected readonly copy = MAP_COPY;
  protected readonly kindIcon = KIND_ICON;
  private readonly api = inject(MapApi);
  private readonly toast = inject(ToastService);
  private readonly clock = inject(ClockService);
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
  private readonly markers = new Map<number, Marker>();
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
        attributionControl: { compact: true },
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
    map.on('error', () => {
      if (this.status() === 'loading') this.fallback();
    });
    map.on('load', () => {
      if (this.loadTimer) clearTimeout(this.loadTimer);
      if (this.status() === 'fallback') return;
      this.addLayers();
      this.status.set('ready');
    });
    map.on('click', (e) => {
      if (this.picking()) this.pick(e.lngLat.lat, e.lngLat.lng);
    });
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
    this.markers.clear();
  }

  private addLayers(): void {
    const map = this.map;
    if (!map) return;
    const calm = cssVar('--c-zone-calm');
    const stress = cssVar('--c-zone-stress');
    const kindColor = ['match', ['get', 'kind'], 'calm', calm, stress];
    map.addSource('zones', { type: 'geojson', data: this.zonesData() });
    map.addLayer({
      id: 'zones-fill',
      type: 'fill',
      source: 'zones',
      paint: {
        'fill-color': kindColor as never,
        'fill-opacity': ['case', ['boolean', ['get', 'focused'], false], 0.34, 0.2] as never,
      },
    });
    map.addLayer({
      id: 'zones-line',
      type: 'line',
      source: 'zones',
      paint: {
        'line-color': kindColor as never,
        'line-width': ['case', ['boolean', ['get', 'focused'], false], 3, 1.5] as never,
        'line-opacity': 0.75,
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
        'circle-radius': 6,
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
        'circle-stroke-width': 2.5,
        'circle-stroke-color': cssVar('--c-surface'),
      },
    });
    for (const z of this.zones()) this.addZoneMarker(z, false);
    this.addFixedMarkers();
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

  private refreshZones(): void {
    (this.map?.getSource('zones') as GeoJSONSource | undefined)?.setData(this.zonesData());
  }

  private addZoneMarker(z: ZoneDto, isNew: boolean): void {
    if (!this.map || !this.ml) return;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `geo-zone-marker${isNew ? ' is-new' : ''}`;
    el.dataset['kind'] = z.kind;
    el.setAttribute('aria-label', `${MAP_COPY.zoneKinds[z.kind]} : ${z.label}`);
    const dot = document.createElement('span');
    dot.className = 'geo-zone-dot';
    dot.appendChild(iconSvg(KIND_ICON[z.kind], 16, 2));
    const label = document.createElement('span');
    label.className = 'geo-zone-label';
    label.textContent = z.label;
    el.append(dot, label);
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.focusZone(z.id, false);
    });
    const marker = new this.ml.Marker({ element: el, anchor: 'center' }).setLngLat([z.lng, z.lat]).addTo(this.map);
    this.markers.set(z.id, marker);
  }

  private addFixedMarkers(): void {
    if (!this.map || !this.ml) return;
    const g = this.geo();
    if (g.home) {
      const home = document.createElement('div');
      home.className = 'geo-home-marker';
      home.setAttribute('aria-hidden', 'true');
      const dot = document.createElement('span');
      dot.className = 'geo-home-dot';
      dot.appendChild(iconSvg('house', 18, 2));
      const label = document.createElement('span');
      label.className = 'geo-home-label';
      label.textContent = MAP_COPY.homeLabel;
      home.append(dot, label);
      new this.ml.Marker({ element: home, anchor: 'center' }).setLngLat([g.home.lng, g.home.lat]).addTo(this.map);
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
    this.markers.forEach((m, mid) => m.getElement().classList.toggle('is-focused', mid === id));
    this.refreshZones();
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
          this.added.update((list) => [...list, zone]);
          this.grow(zone);
          this.addZoneMarker(zone, true);
          this.focusZone(zone.id, false);
          this.toast.success(MAP_COPY.saved(zone.label));
        },
        error: () => {
          this.saving.set(false);
          this.toast.show(MAP_COPY.saveError, { tone: 'watch', icon: 'wifi-off', durationMs: 5000 });
        },
      });
  }

  /** New circle grows from 0 with a spring (SPEC §7.5, 800 ms). */
  private grow(zone: ZoneDto): void {
    if (!this.map || prefersReducedMotion()) {
      this.refreshZones();
      return;
    }
    this.growing = { id: zone.id, factor: 0 };
    animate(0, 1, {
      type: 'spring',
      stiffness: 140,
      damping: 11,
      duration: 0.8,
      onUpdate: (v: number) => {
        this.growing = { id: zone.id, factor: Math.max(0, v) };
        this.refreshZones();
      },
      onComplete: () => {
        this.growing = null;
        this.refreshZones();
      },
    });
  }

  protected remove(z: ZoneDto): void {
    this.api.deleteZone(z.id).subscribe({
      next: () => {
        this.removed.update((s) => new Set([...s, z.id]));
        this.markers.get(z.id)?.remove();
        this.markers.delete(z.id);
        if (this.focusedId() === z.id) this.focusedId.set(null);
        this.refreshZones();
        this.toast.show(MAP_COPY.deleted(z.label), { tone: 'neutral', icon: 'trash-2' });
      },
      error: () => this.toast.show(MAP_COPY.deleteError, { tone: 'watch', icon: 'wifi-off' }),
    });
  }

  protected kindWord(kind: ZoneKind): string {
    return MAP_COPY.zoneKinds[kind];
  }

  protected pointsDate(iso: string): string {
    return this.clock.shortDate(iso);
  }
}
