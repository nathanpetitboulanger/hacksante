import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { SitePlaceDto, SlotId } from '../../core/api/models';
import { ClockService } from '../../core/clock.service';
import { MetaStore } from '../../core/meta.store';
import { VocabService } from '../../core/vocab.service';
import { prefersReducedMotion } from '../../core/motion';
import { IconComponent } from '../../ui/icon.component';
import { SheetComponent } from '../../ui/sheet.component';
import { MAP_COPY, PLACE_SHORT, PLACE_WHERE, SLOT_COPY } from './map.copy';
import { ROOM_LEVEL_ICON, RoomLevel, SLOT_IDS, mediaSignal, roomCount, roomLevel } from './map.util';
import { RoomDetailComponent } from './room-detail.component';

const VB_W = 360;
const VB_H = 520;
/** "Play" sweeps S1 → S9 in about 6 s, then settles back on the whole day. */
const SWEEP_MS = 6000;

interface RoomView {
  place: SitePlaceDto;
  label: string;
  count: number;
  level: RoomLevel;
  heat: number;
  shape: 'box' | 'row' | 'narrow';
  outdoor: boolean;
  aria: string;
  style: Record<string, string>;
}

/**
 * "Au DITEP": the site plan of « Les Crêtes » tinted by this child's episodes, with a
 * time-of-day slider, a 6-second "play" sweep, and a room sheet (side panel on desktop).
 * Rooms are HTML buttons laid over an SVG ground, positioned from the plan geometry
 * (viewBox 0 0 360 520), so labels wrap and every room is keyboard-reachable.
 */
@Component({
  selector: 'app-site-plan',
  standalone: true,
  imports: [NgTemplateOutlet, IconComponent, SheetComponent, RoomDetailComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './site-plan.component.html',
  styleUrl: './site-plan.component.css',
})
export class SitePlanComponent {
  readonly places = input.required<SitePlaceDto[]>();
  readonly childName = input<string>('');

  protected readonly copy = MAP_COPY;
  protected readonly vocab = inject(VocabService);
  private readonly meta = inject(MetaStore);
  private readonly clock = inject(ClockService);
  protected readonly isDesktop = mediaSignal('(min-width: 1024px)');

  /** null = "Toute la journée". */
  protected readonly slot = signal<SlotId | null>(null);
  protected readonly playing = signal(false);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly sheetOpen = signal(false);
  private timer: ReturnType<typeof setInterval> | null = null;

  protected readonly slotIndex = computed(() => {
    const s = this.slot();
    return s ? SLOT_IDS.indexOf(s) + 1 : 0;
  });

  private readonly episodesWord = computed(() => (this.vocab.isExpert() ? 'incidents' : 'épisodes'));

  /** Highest count across rooms for the current view (all day → totals; slots → any slot). */
  private readonly maxCount = computed(() => {
    const places = this.places();
    if (!this.slot()) return Math.max(1, ...places.map((p) => p.total));
    return Math.max(1, ...places.flatMap((p) => SLOT_IDS.map((s) => p.bySlot[s] ?? 0)));
  });

  protected readonly rooms = computed<RoomView[]>(() => {
    const slot = this.slot();
    const max = this.maxCount();
    const word = this.episodesWord();
    return [...this.places()]
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .map((p) => {
        const count = roomCount(p, slot);
        const level = roomLevel(count);
        const shape: RoomView['shape'] = p.h < 60 ? 'row' : p.w < 90 ? 'narrow' : 'box';
        const label = shape === 'box' ? p.label : (PLACE_SHORT[p.id] ?? p.label);
        return {
          place: p,
          label,
          count,
          level,
          heat: count === 0 ? 0 : 0.25 + 0.75 * (count / max),
          shape,
          outdoor: p.kind === 'EXTERIEUR',
          aria: MAP_COPY.roomAria(p.label, count, word, MAP_COPY.legend[level]),
          style: {
            left: `${(p.x / VB_W) * 100}%`,
            top: `${(p.y / VB_H) * 100}%`,
            width: `${(p.w / VB_W) * 100}%`,
            height: `${(p.h / VB_H) * 100}%`,
          },
        };
      });
  });

  protected readonly selected = computed(() => this.places().find((p) => p.id === this.selectedId()) ?? null);

  protected readonly current = computed(() => {
    const s = this.slot();
    if (!s) return { title: MAP_COPY.allDay, hint: MAP_COPY.allDayHint };
    const meta = this.meta.slot(s);
    const hours = meta ? `${this.clock.time(meta.start)} – ${this.clock.time(meta.end)}` : '';
    return { title: SLOT_COPY[s].at, hint: hours };
  });

  /** The sentence that says what to conclude (SPEC §7.1, words before numbers). */
  protected readonly caption = computed(() => {
    const s = this.slot();
    const top = this.places()
      .map((p) => ({ p, n: roomCount(p, s) }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n || b.p.brokeOut - a.p.brokeOut)
      .slice(0, 2)
      .map((x) => PLACE_WHERE[x.p.id] ?? x.p.label);
    return s ? MAP_COPY.captionSlot(SLOT_COPY[s].at, top) : MAP_COPY.captionAllDay(this.childName(), top);
  });

  protected readonly ticks = computed(() =>
    SLOT_IDS.map((id, i) => ({
      id,
      icon: this.vocab.slotIcon(id),
      short: SLOT_COPY[id].short,
      pos: `calc(var(--thumb) / 2 + (100% - var(--thumb)) * ${i / 8})`,
    })),
  );

  protected readonly sliderText = computed(() => {
    const c = this.current();
    return c.hint ? `${c.title}, ${c.hint}` : c.title;
  });

  protected readonly levelIcon = ROOM_LEVEL_ICON;
  protected readonly legendLevels: RoomLevel[] = ['calm', 'watch', 'tension'];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  // ------------------------------------------------------------------ time

  protected onSlider(value: string): void {
    this.stop();
    const i = Number(value);
    this.slot.set(i >= 1 && i <= 9 ? SLOT_IDS[i - 1] : null);
  }

  protected showAllDay(): void {
    this.stop();
    this.slot.set(null);
  }

  protected togglePlay(): void {
    if (this.playing()) {
      this.stop();
      return;
    }
    this.playing.set(true);
    let i = 0;
    this.slot.set(SLOT_IDS[0]);
    const step = prefersReducedMotion() ? Math.max(SWEEP_MS / 9, 900) : SWEEP_MS / 9;
    this.timer = setInterval(() => {
      i++;
      if (i < SLOT_IDS.length) {
        this.slot.set(SLOT_IDS[i]);
      } else {
        this.stop();
        this.slot.set(null);
      }
    }, step);
  }

  private stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.playing.set(false);
  }

  // ------------------------------------------------------------------ rooms

  protected openRoom(id: string): void {
    this.selectedId.set(id);
    if (!this.isDesktop()) this.sheetOpen.set(true);
  }

  protected onSheetClosed(): void {
    this.selectedId.set(null);
  }
}
