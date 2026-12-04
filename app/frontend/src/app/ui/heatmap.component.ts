import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { HeatmapCellDto, SlotId } from '../core/api/models';
import { MetaStore } from '../core/meta.store';
import { VocabService } from '../core/vocab.service';

const WEEKDAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];
const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven'];

/**
 * Week heatmap: weekdays (rows) × slots (columns). Cells are buttons with a text
 * alternative ("Vendredi, le matin, en classe : 4 épisodes"). Colour + number, never colour alone.
 *   <ui-heatmap [cells]="insights.heatmap" (cellSelect)="open($event)" />
 */
@Component({
  selector: 'ui-heatmap',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="overflow-x-auto scrollbar-none">
      <table class="w-full min-w-[296px] border-separate" style="border-spacing: 3px">
        <caption class="sr-only">{{ caption() }}</caption>
        <thead>
          <tr>
            <th scope="col" class="w-9"><span class="sr-only">Jour</span></th>
            @for (s of slots(); track s.id) {
              <th scope="col" class="px-0.5 pb-1 text-center text-caption font-semibold text-ink-3">
                <span aria-hidden="true">{{ s.id }}</span>
                <span class="sr-only">{{ s.label }}</span>
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (day of days; track day; let d = $index) {
            <tr>
              <th scope="row" class="pr-1 text-left text-caption font-semibold text-ink-2">{{ short[d] }}</th>
              @for (cell of grid()[d]; track cell.slot; let c = $index) {
                <td class="p-0">
                  <button
                    type="button"
                    class="cell press flex h-10 w-full min-w-[24px] items-center justify-center rounded-sm text-caption font-bold transition-[filter,box-shadow] duration-fast hover:brightness-95 hover:shadow-1"
                    [class]="tint(cell.count)"
                    [style.animation-delay.ms]="c * 20"
                    [attr.aria-label]="day + ', ' + slots()[c].label + ' : ' + plural(cell.count)"
                    (click)="cellSelect.emit(cell)"
                  >
                    {{ cell.count || '' }}
                  </button>
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
    <p class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-2" aria-hidden="true">
      <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm bg-surface-2"></span>Aucun</span>
      <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm bg-watch-soft"></span>{{ legend()[0] }}</span>
      <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm bg-watch"></span>{{ legend()[1] }}</span>
      <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm bg-tension"></span>{{ legend()[2] }}</span>
    </p>
  `,
  styles: `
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

  protected readonly slots = computed(() => {
    const ids: SlotId[] = this.meta.slots().length
      ? this.meta.slots().map((s) => s.id)
      : ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9'];
    return ids.map((id) => ({ id, label: this.vocab.slotLabel(id) }));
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
