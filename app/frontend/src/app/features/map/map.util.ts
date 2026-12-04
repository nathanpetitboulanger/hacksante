import { DestroyRef, Signal, inject, signal } from '@angular/core';
import { SitePlaceDto, SlotId } from '../../core/api/models';

export const SLOT_IDS: SlotId[] = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9'];

/** Room level on the plan: 0 → calm, 1–2 → watch, ≥ 3 → tension (SPEC §4.3). */
export type RoomLevel = 'calm' | 'watch' | 'tension';
export const roomLevel = (count: number): RoomLevel => (count >= 3 ? 'tension' : count >= 1 ? 'watch' : 'calm');

export const ROOM_LEVEL_ICON: Record<RoomLevel, string> = {
  calm: 'smile',
  watch: 'eye',
  tension: 'triangle-alert',
};

/** Episodes in a room for the selected moment (null = the whole day). */
export const roomCount = (p: SitePlaceDto, slot: SlotId | null): number => (slot ? (p.bySlot[slot] ?? 0) : p.total);

/** The slot with the most episodes in that room, if any. */
export function peakSlot(p: SitePlaceDto): SlotId | undefined {
  let best: SlotId | undefined;
  let max = 0;
  for (const s of SLOT_IDS) {
    const n = p.bySlot[s] ?? 0;
    if (n > max) {
      max = n;
      best = s;
    }
  }
  return best;
}

/** Signal that follows a media query (e.g. the desktop side panel from 1024 px). */
export function mediaSignal(query: string): Signal<boolean> {
  const mql = typeof matchMedia === 'function' ? matchMedia(query) : null;
  const s = signal(mql?.matches ?? false);
  if (mql) {
    const onChange = (e: MediaQueryListEvent) => s.set(e.matches);
    mql.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => mql.removeEventListener('change', onChange));
  }
  return s.asReadonly();
}

/** Great-circle distance in metres. */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Closed ring approximating a circle of `radiusM` metres around a point ([lng, lat] pairs). */
export function circleRing(lng: number, lat: number, radiusM: number, steps = 64): [number, number][] {
  const ring: [number, number][] = [];
  const dLat = radiusM / 111_320;
  const dLng = radiusM / (111_320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    ring.push([lng + dLng * Math.cos(t), lat + dLat * Math.sin(t)]);
  }
  return ring;
}

/** Resolved value of a design token (MapLibre paint needs concrete colours; no hex in code). */
export function cssVar(name: string, el: Element = document.documentElement): string {
  return getComputedStyle(el).getPropertyValue(name).trim();
}
