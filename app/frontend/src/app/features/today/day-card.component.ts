import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { DayDto, DaySlotDto, Sex } from '../../core/api/models';
import { ClockService } from '../../core/clock.service';
import { VocabService } from '../../core/vocab.service';
import { MetaStore } from '../../core/meta.store';
import { frPunct, quote, typo } from '../../core/fr';
import { CardComponent } from '../../ui/card.component';
import { DayRibbonComponent } from '../../ui/day-ribbon.component';
import { IconComponent } from '../../ui/icon.component';
import { PillComponent } from '../../ui/pill.component';
import { SheetComponent } from '../../ui/sheet.component';
import { TODAY_COPY } from './today.copy';
import { episodeSentences, joinFr } from './today.data';

/**
 * "Sa journée" card: the 9-slot ribbon, a row of "fatigue notée" marks from tonight's
 * feedback (aligned on the ribbon columns), the legend, and the slot sheet
 * (reasons + one tip). Used on Aujourd'hui and on the evening feedback result.
 */
@Component({
  selector: 'app-day-card',
  standalone: true,
  imports: [CardComponent, DayRibbonComponent, IconComponent, PillComponent, SheetComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ui-card padding="lg">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div class="min-w-0">
          <h2 class="flex items-center gap-2">
            <ui-icon name="clock" [size]="22" class="text-primary-700" />
            {{ title() }}
          </h2>
          @if (subtitle()) {
            <p class="mt-0.5 text-caption text-ink-2">{{ subtitle() }}</p>
          }
        </div>
        @if (closedReason(); as reason) {
          <ui-pill tone="accent" icon="calendar-heart" [label]="reason" />
        } @else if (sensitiveLabel()) {
          <ui-pill level="tension" [label]="sensitiveLabel()" class="sensitive-pill" />
        }
      </div>

      <ui-day-ribbon [slots]="day().slots" [showNow]="showNow()" [legend]="false" (slotSelect)="openSlot($event)" />

      @if (hasTired()) {
        <div class="mt-1 grid gap-1" [style.grid-template-columns]="'repeat(' + day().slots.length + ', minmax(0, 1fr))'" aria-hidden="true">
          @for (s of day().slots; track s.slot; let i = $index) {
            <span class="flex h-7 items-center justify-center">
              @if (s.feedback?.tired || s.feedback?.lowMoment) {
                <span
                  class="tired-mark inline-flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft text-accent-ink ring-2 ring-accent"
                  [class.animate]="animateFeedback()"
                  [style.animation-delay.ms]="animateFeedback() ? 500 + i * 90 : 0"
                >
                  <ui-icon [name]="s.feedback?.lowMoment ? 'cloud-rain' : 'bed'" [size]="15" [stroke]="2" />
                </span>
              }
            </span>
          }
        </div>
        <p class="tired-note mt-2 flex items-center gap-2 text-body font-semibold text-accent-ink" [class.animate]="animateFeedback()">
          <ui-icon name="bed" [size]="18" />
          {{ tiredSentence() }}
        </p>
      }

      <p class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-2" aria-hidden="true">
        <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm border-t-2 border-calm bg-calm-soft"></span>{{ copy.legend[0] }}</span>
        <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm border-t-2 border-watch bg-watch-soft"></span>{{ copy.legend[1] }}</span>
        <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-sm border-t-2 border-tension bg-tension-soft"></span>{{ copy.legend[2] }}</span>
        @if (hasTired()) {
          <span class="inline-flex items-center gap-1.5"><ui-icon name="bed" [size]="14" class="text-accent-ink" />{{ copy.legendTired }}</span>
        }
      </p>
      @if (!subtitle()) {
        <p class="mt-1 flex items-center gap-1.5 text-caption text-ink-2"><ui-icon name="hand" [size]="14" />{{ copy.dayHint }}</p>
      }
    </ui-card>

    <ui-sheet [open]="!!selected()" (openChange)="!$event && selected.set(null)" [title]="sheetTitle()">
      @if (selected(); as s) {
        <div class="flex flex-col gap-5">
          <div class="flex flex-wrap items-center gap-2">
            <ui-pill [level]="s.level" />
            <span class="inline-flex items-center gap-1.5 text-body text-ink-2">
              <ui-icon [name]="whereIcon(s)" [size]="18" />
              {{ whereLabel(s) }}
            </span>
          </div>

          <section>
            <h3 class="mb-2 text-body font-bold text-ink">{{ copy.slotReasonsTitle }}</h3>
            @if (s.reasons.length) {
              <ul class="flex flex-col gap-2" role="list">
                @for (r of s.reasons; track $index) {
                  <li class="flex gap-2.5 text-body text-ink">
                    <ui-icon name="check" [size]="18" class="mt-0.5 text-primary-600" />
                    <span>{{ typo(r) }}</span>
                  </li>
                }
              </ul>
            } @else {
              <p class="text-body text-ink-2">{{ copy.slotNoReason }}</p>
            }
            @if (s.feedback?.tired) {
              <p class="mt-2 flex gap-2.5 text-body text-accent-ink">
                <ui-icon name="bed" [size]="18" class="mt-0.5" />
                <span>{{ copy.slotTired }}</span>
              </p>
            }
            @if (s.feedback?.lowMoment) {
              <p class="mt-2 flex gap-2.5 text-body text-accent-ink">
                <ui-icon name="cloud-rain" [size]="18" class="mt-0.5" />
                <span>{{ copy.slotLow }}</span>
              </p>
            }
          </section>

          @if (s.episodes.length) {
            <section>
              <h3 class="mb-2 text-body font-bold text-ink">{{ copy.slotEpisodesTitle }}</h3>
              <ul class="flex flex-col gap-2" role="list">
                @for (e of s.episodes; track e.id) {
                  <li class="rounded-md bg-surface-2 px-4 py-3">
                    <p class="text-caption font-bold text-ink-2">{{ clock.time(e.time) }}</p>
                    <p class="text-body text-ink">{{ sentence(e).head }} {{ sentence(e).sub }}</p>
                  </li>
                }
              </ul>
            </section>
          }

          <section class="rounded-lg bg-primary-50 px-4 py-4">
            <h3 class="mb-1 flex items-center gap-2 text-body font-bold text-primary-700">
              <ui-icon name="lightbulb" [size]="20" />
              {{ copy.slotTipTitle }}
            </h3>
            <p class="text-body-lg text-ink">{{ slotTip(s) }}</p>
            @if (s.level !== 'calm' && say()) {
              <p class="mt-2 text-body italic text-ink-2">{{ say() }}</p>
            }
          </section>
        </div>
      }
    </ui-sheet>
  `,
  styles: `
    .tired-mark.animate { animation: tired-pop var(--d-slow) var(--e-spring) both; }
    .tired-note.animate { animation: relais-rise-in var(--d-slow) var(--e-standard) 1.1s both; }
    @keyframes tired-pop {
      from { transform: translateY(-14px) scale(0.4); opacity: 0; }
      to { transform: none; opacity: 1; }
    }
    .sensitive-pill { animation: relais-rise-in var(--d-slow) var(--e-standard) 0.5s both; }
  `,
})
export class DayCardComponent {
  readonly day = input.required<DayDto>();
  readonly childName = input('');
  readonly childSex = input<Sex | undefined>(undefined);
  readonly showNow = input(true);
  /** Pop the tired marks in (feedback result). */
  readonly animateFeedback = input(false);
  readonly title = input<string>(TODAY_COPY.dayTitle);
  readonly subtitle = input<string>('');

  protected readonly copy = TODAY_COPY;
  protected readonly clock = inject(ClockService);
  private readonly vocab = inject(VocabService);
  private readonly meta = inject(MetaStore);

  protected readonly selected = signal<DaySlotDto | null>(null);
  protected readonly typo = typo;

  protected readonly closedReason = computed(() => {
    const c = this.day().calendar;
    if (c.status === 'OUVERT') return null;
    return c.reason ?? (c.status === 'WEEKEND' ? 'Week-end' : 'Vacances');
  });
  protected readonly sensitive = computed(() => this.day().slots.find((s) => s.level === 'tension') ?? null);
  protected readonly sensitiveLabel = computed(() => {
    const s = this.sensitive();
    return s ? TODAY_COPY.daySensitive(this.slotName(s)) : '';
  });
  protected readonly hasTired = computed(() => this.day().slots.some((s) => s.feedback?.tired || s.feedback?.lowMoment));
  protected readonly tiredSentence = computed(() => {
    const names = this.day()
      .slots.filter((s) => s.feedback?.tired)
      .map((s) => this.vocab.slotLabel(s.slot).replace(/\s*\([^)]*\)\s*$/, '').toLowerCase());
    return names.length ? TODAY_COPY.tiredNote(joinFr(names)) : '';
  });

  private readonly tipAction = computed(() => {
    const code = this.day().tip?.actionCode;
    return code ? (this.vocab.action(code) ?? null) : null;
  });
  protected readonly say = computed(() => {
    const code = this.day().tip?.actionCode;
    const line = code ? this.vocab.say(code) : undefined;
    if (!line || line.includes('{referent}')) return null;
    return quote(frPunct(line.replace(/\{prenom\}/g, this.childName()).replace(/'/g, '’')));
  });

  protected readonly sheetTitle = computed(() => {
    const s = this.selected();
    if (!s) return '';
    // The time range wraps as one piece: « À midi (repas, récré) · » / « 12 h à 13 h 30 ».
    return `${this.slotName(s)} · ${this.clock.time(s.start)}\u00a0à\u00a0${this.clock.time(s.end)}`;
  });

  protected openSlot(s: DaySlotDto): void {
    this.selected.set(s);
  }

  protected slotName(s: DaySlotDto): string {
    return this.vocab.slotLabel(s.slot) || s.label;
  }

  protected whereLabel(s: DaySlotDto): string {
    const where = TODAY_COPY.where[s.where] ?? '';
    return s.activity && s.where !== 'home' ? `${where} · ${s.activity}` : where;
  }

  protected whereIcon(s: DaySlotDto): string {
    return { ditep: 'school', home: 'house', transport: 'bus' }[s.where] ?? 'map-pin';
  }

  protected slotTip(s: DaySlotDto): string {
    const action = this.tipAction();
    if (s.level === 'calm' || !action) return TODAY_COPY.slotTipCalm;
    return typo(TODAY_COPY.slotTipBefore(action.charAt(0).toLowerCase() + action.slice(1)));
  }

  protected sentence(e: DaySlotDto['episodes'][number]) {
    const place = e.place ? (this.meta.place(e.place.code)?.simple ?? e.place.label) : null;
    return episodeSentences(e, place, this.childSex());
  }
}
