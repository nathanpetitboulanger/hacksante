import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { SitePlaceDto } from '../../core/api/models';
import { MetaStore } from '../../core/meta.store';
import { VocabService } from '../../core/vocab.service';
import { capitalize } from '../../core/fr';
import { IconComponent } from '../../ui/icon.component';
import { PillComponent } from '../../ui/pill.component';
import { MAP_COPY, PLACE_PLAIN, PLACE_WHERE, SLOT_COPY } from './map.copy';
import { ROOM_LEVEL_ICON, SLOT_IDS, peakSlot, roomLevel } from './map.util';

/**
 * What happened in one room of the DITEP for this child: count, share calmed in time, top
 * trigger, the place (Excel `caracteristiques` or its plain reading), when, and what helped.
 * Shown in the mobile sheet and in the desktop side panel.
 */
@Component({
  selector: 'app-room-detail',
  standalone: true,
  imports: [IconComponent, PillComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (place(); as p) {
    <div class="flex items-center gap-3">
      <span class="room-tile inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-md" [attr.data-level]="level()">
        <ui-icon [name]="p.icon ?? 'map-pin'" [size]="28" />
      </span>
      <div class="min-w-0">
        @if (showTitle()) {
          <h2 class="t-h2">{{ p.label }}</h2>
        }
        @if (vocab.isExpert() && expertLabel(); as el) {
          <p class="text-caption text-ink-2">{{ el }}</p>
        }
        <ui-pill class="mt-1" size="sm" [tone]="level()" [icon]="levelIcon()" [label]="levelWord()" />
      </div>
    </div>

    <p class="mt-4 text-body-lg font-bold text-ink">{{ headline() }}</p>

    @if (p.total > 0) {
      <!-- Calmed in time -->
      <section class="mt-5" aria-labelledby="rd-calmed">
        <h3 id="rd-calmed" class="t-eyebrow">{{ vocab.isExpert() ? copy.calmedTitleExpert : copy.calmedTitle }}</h3>
        <div class="mt-2 flex h-3 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
          <span class="calmed-bar h-full rounded-full bg-calm" [style.width.%]="calmedPct()"></span>
        </div>
        <p class="mt-2 text-body text-ink-2">{{ calmedText() }}</p>
      </section>

      <!-- When -->
      <section class="mt-5" aria-labelledby="rd-when">
        <h3 id="rd-when" class="t-eyebrow">{{ copy.whenTitle }}</h3>
        <ol class="when mt-2 grid grid-cols-9 items-end gap-1" role="list">
          @for (b of bars(); track b.slot) {
            <li class="flex flex-col items-center gap-1" [attr.aria-label]="b.aria">
              <span class="t-num text-caption font-bold" [class.invisible]="!b.count" [class]="b.peak ? 'text-tension-ink' : 'text-ink-2'" aria-hidden="true">{{ b.count }}</span>
              <span class="when-bar w-full rounded-sm" [attr.data-level]="b.level" [style.height.px]="b.height" aria-hidden="true"></span>
              <span class="text-ink-2" [class.text-ink]="b.peak" aria-hidden="true"><ui-icon [name]="b.icon" [size]="16" /></span>
            </li>
          }
        </ol>
      </section>

      @if (p.topTrigger; as t) {
        <section class="mt-5" aria-labelledby="rd-trigger">
          <h3 id="rd-trigger" class="t-eyebrow">{{ vocab.isExpert() ? copy.triggerTitleExpert : copy.triggerTitle }}</h3>
          <p class="mt-2 flex items-center gap-3 text-body font-semibold text-ink">
            <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
              <ui-icon [name]="vocab.icon(t)" [size]="20" />
            </span>
            <span>{{ vocab.label(t) }}</span>
          </p>
        </section>
      }
    }

    <section class="mt-5" aria-labelledby="rd-place">
      <h3 id="rd-place" class="t-eyebrow">{{ vocab.isExpert() ? copy.placeTitleExpert : copy.placeTitle }}</h3>
      <p class="mt-2 text-body text-ink">{{ placeText() }}</p>
    </section>

    @if (p.tip) {
      <section class="mt-5 rounded-md bg-calm-soft p-4 text-calm-ink" aria-labelledby="rd-help">
        <h3 id="rd-help" class="flex items-center gap-2 text-body font-bold">
          <ui-icon name="lightbulb" [size]="20" />
          {{ copy.helpTitle }}
        </h3>
        <p class="mt-1 text-body text-ink">{{ p.tip }}</p>
      </section>
    }
    }
  `,
  styles: `
    .room-tile { background: var(--c-calm-soft); color: var(--c-calm-ink); }
    .room-tile[data-level='watch'] { background: var(--c-watch-soft); color: var(--c-watch-ink); }
    .room-tile[data-level='tension'] { background: var(--c-tension-soft); color: var(--c-tension-ink); }
    .when-bar { background: var(--c-border); min-height: 4px; transition: height var(--d-slow) var(--e-standard); }
    .when-bar[data-level='watch'] { background: var(--c-watch); }
    .when-bar[data-level='tension'] { background: var(--c-tension); }
    .calmed-bar { transition: width var(--d-hero) var(--e-standard); }
  `,
})
export class RoomDetailComponent {
  readonly place = input.required<SitePlaceDto>();
  readonly childName = input<string>('');
  /** The sheet renders the title itself; the desktop panel asks for it here. */
  readonly showTitle = input(false);

  protected readonly vocab = inject(VocabService);
  private readonly meta = inject(MetaStore);
  protected readonly copy = MAP_COPY;

  protected readonly level = computed(() => roomLevel(this.place().total));
  protected readonly levelIcon = computed(() => ROOM_LEVEL_ICON[this.level()]);
  protected readonly levelWord = computed(() => MAP_COPY.legend[this.level()]);
  protected readonly expertLabel = computed(() => this.meta.place(this.place().id)?.label);
  private readonly episodesWord = computed(() => (this.vocab.isExpert() ? 'incidents' : 'épisodes'));

  protected readonly headline = computed(() => {
    const p = this.place();
    if (p.total === 0) return MAP_COPY.noEpisodeHere(this.childName());
    const peak = peakSlot(p);
    const where = capitalize(PLACE_WHERE[p.id] ?? p.label);
    return MAP_COPY.sheetHeadline(where, p.total, this.episodesWord(), peak ? SLOT_COPY[peak].when : undefined);
  });

  protected readonly calmedPct = computed(() => {
    const p = this.place();
    return p.total ? Math.round((p.calmed / p.total) * 100) : 0;
  });

  protected readonly calmedText = computed(() => {
    const p = this.place();
    return this.vocab.isExpert()
      ? MAP_COPY.calmedSentenceExpert(p.calmed, p.total, p.brokeOut)
      : MAP_COPY.calmedSentence(p.calmed, p.total);
  });

  protected readonly placeText = computed(() => {
    const p = this.place();
    if (this.vocab.isExpert()) return p.characteristics ?? PLACE_PLAIN[p.id] ?? '';
    return PLACE_PLAIN[p.id] ?? p.characteristics ?? '';
  });

  protected readonly bars = computed(() => {
    const p = this.place();
    const max = Math.max(1, ...SLOT_IDS.map((s) => p.bySlot[s] ?? 0));
    const peak = peakSlot(p);
    return SLOT_IDS.map((slot) => {
      const count = p.bySlot[slot] ?? 0;
      return {
        slot,
        count,
        peak: slot === peak,
        level: count === 0 ? 'none' : slot === peak ? 'tension' : 'watch',
        height: count === 0 ? 4 : 10 + Math.round((count / max) * 46),
        icon: this.vocab.slotIcon(slot),
        aria: `${SLOT_COPY[slot].at}\u202f: ${count}`,
      };
    });
  });
}
