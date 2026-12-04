import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { timeFr } from '../core/fr';
import { HeatmapCellDto, SlotId } from '../core/api/models';
import { MetaStore } from '../core/meta.store';
import { VocabService } from '../core/vocab.service';
import { IconComponent } from './icon.component';

const WEEKDAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];
const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven'];

/**
 * Week heatmap: weekdays × the nine moments of the day, named with a word ("Lever", "Midi"…;
 * slot code and hours as tooltip). Wide containers show days in rows; phones turn the grid
 * (moments in rows) so every word stays readable at 390 px. Cells are buttons with a text
 * alternative ("Vendredi, le matin, en classe : 4 épisodes"). Colour + number, never colour alone.
 *   <ui-heatmap [cells]="insights.heatmap" (cellSelect)="open($event)" />
 */
@Component({
  selector: 'ui-heatmap',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  imports: [IconComponent, NgTemplateOutlet],
  template: `
    <!-- Wide (container ≥ 600 px): weekdays in rows, the nine moments as word columns. -->
    <div class="wide">
      <table class="w-full border-separate" style="border-spacing: 3px">
        <caption class="sr-only">{{ caption() }}</caption>
        <thead>
          <tr>
            <th scope="col" class="w-12"><span class="sr-only">Jour</span></th>
            @for (s of slots(); track s.id) {
              <th scope="col" class="px-0.5 pb-1.5 align-bottom text-center text-caption font-semibold leading-tight text-ink-2" [attr.title]="s.title">
                <span class="flex flex-col items-center gap-1">
                  <ui-icon [name]="s.icon" [size]="16" class="text-ink-3" />
                  <span aria-hidden="true" class="slot-word">{{ s.short }}</span>
                </span>
                <span class="sr-only">{{ s.label }}</span>
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (day of days; track day; let d = $index) {
            <tr>
              <th scope="row" class="pr-1 text-left text-caption font-semibold text-ink-2">
                <span aria-hidden="true">{{ short[d] }}</span><span class="sr-only">{{ day }}</span>
              </th>
              @for (cell of grid()[d]; track cell.slot; let c = $index) {
                <td class="p-0">
                  <ng-container *ngTemplateOutlet="cellBtn; context: { $implicit: cell, day: day, slot: slots()[c], i: c }" />
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>

    <!-- Narrow (phones): the grid turns, moments in rows with their word, weekdays in columns. -->
    <div class="narrow">
      <table class="w-full border-separate" style="border-spacing: 3px">
        <caption class="sr-only">{{ caption() }}</caption>
        <thead>
          <tr>
            <th scope="col" class="moment-col"><span class="sr-only">Moment</span></th>
            @for (day of days; track day; let d = $index) {
              <th scope="col" class="pb-1 text-center text-caption font-semibold text-ink-2">
                <span aria-hidden="true">{{ short[d] }}</span><span class="sr-only">{{ day }}</span>
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (s of slots(); track s.id; let c = $index) {
            <tr>
              <th scope="row" class="whitespace-nowrap p-0 text-left text-caption font-semibold text-ink-2" [attr.title]="s.title">
                <span class="mr-3 flex items-center gap-1.5">
                  <ui-icon [name]="s.icon" [size]="16" class="text-ink-3" />
                  <span aria-hidden="true">{{ s.short }}</span>
                </span>
                <span class="sr-only">{{ s.label }}</span>
              </th>
              @for (day of days; track day; let d = $index) {
                <td class="p-0">
                  <ng-container *ngTemplateOutlet="cellBtn; context: { $implicit: grid()[d][c], day: day, slot: s, i: d + c }" />
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>

    <ng-template #cellBtn let-cell let-day="day" let-slot="slot" let-i="i">
      <button
        type="button"
        class="cell press flex h-10 w-full min-w-[24px] items-center justify-center rounded-sm text-caption font-bold transition-[filter,box-shadow] duration-fast hover:brightness-95 hover:shadow-1"
        [class]="tint(cell.count)"
        [style.animation-delay.ms]="i * 20"
        [attr.aria-label]="day + ', ' + slot.label + ' : ' + plural(cell.count)"
        (click)="cellSelect.emit(cell)"
      >
        {{ cell.count || '' }}
      </button>
    </ng-template>

    <p class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-2" aria-hidden="true">
      <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm bg-surface-2"></span>Aucun</span>
      <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm bg-watch-soft"></span>{{ legend()[0] }}</span>
      <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm bg-watch"></span>{{ legend()[1] }}</span>
      <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm bg-tension"></span>{{ legend()[2] }}</span>
    </p>
  `,
  styles: `
    :host { container-type: inline-size; }
    .wide { display: none; }
    @container (min-width: 600px) {
      .wide { display: block; }
      .narrow { display: none; }
    }
    /* Fits "Après-midi" and its icon; scales with the large-text setting (rem). */
    .moment-col { width: 7.75rem; }
    /* "Après-midi" may break after its hyphen in a tight column. */
    .slot-word { display: block; }
    .cell { animation: cell-in var(--d-slow) var(--e-standard) both; }
    @keyframes cell-in { from { opacity: 0; transform: scale(.85); } to { opacity: 1; transform: none; } }
  `,
})
export class HeatmapComponent {
  readonly cells = input.required<HeatmapCellDto[]>();
  readonly caption = input('Épisodes par jour et par moment de la journée');
  /** Tint thresholds [watch, tension]: below the first = soft, from the second = tension (one child: 2, 4). */
  readonly steps = input<readonly [number, number]>([2, 4]);
  readonly cellSelect = output<HeatmapCellDto>();

  private readonly meta = inject(MetaStore);
  private readonly vocab = inject(VocabService);
  protected readonly days = WEEKDAYS;
  protected readonly short = WEEKDAYS_SHORT;

  /** Columns: one word on screen ("Midi"), the full label for screen readers, code and hours as tooltip. */
  protected readonly slots = computed(() => {
    const ids: SlotId[] = this.meta.slots().length
      ? this.meta.slots().map((s) => s.id)
      : ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9'];
    return ids.map((id) => {
      const label = this.vocab.slotLabel(id);
      const m = this.meta.slot(id);
      const hours = m ? ` · ${timeFr(m.start)} – ${timeFr(m.end)}` : '';
      return { id, label, short: this.vocab.slotShort(id), icon: this.vocab.slotIcon(id), title: `${id} · ${label}${hours}` };
    });
  });

  protected readonly grid = computed(() => {
    const byKey = new Map(this.cells().map((c) => [`${c.weekday}-${c.slot}`, c]));
    return WEEKDAYS.map((_, d) =>
      this.slots().map(
        (s) => byKey.get(`${d + 1}-${s.id}`) ?? ({ weekday: d + 1, slot: s.id, count: 0, brokeOut: 0 } as HeatmapCellDto),
      ),
    );
  });

  protected readonly legend = computed(() => {
    const [watch, tension] = this.steps();
    const range = (a: number, b: number) => (a === b ? String(a) : `${a} à ${b}`);
    return [range(1, watch - 1), range(watch, tension - 1), `${tension} et plus`];
  });

  protected tint(count: number): string {
    const [watch, tension] = this.steps();
    if (count <= 0) return 'bg-surface-2 text-ink-3';
    if (count < watch) return 'bg-watch-soft text-watch-ink';
    if (count < tension) return 'bg-watch text-on-bright';
    return 'bg-tension text-on-solid';
  }

  protected plural(n: number): string {
    return n === 0 ? 'aucun épisode' : n === 1 ? '1 épisode' : `${n} épisodes`;
  }
}
