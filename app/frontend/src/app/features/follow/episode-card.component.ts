import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { EpisodeDto, Sex, Tone } from '../../core/api/models';
import { ClockService } from '../../core/clock.service';
import { capitalize, quote } from '../../core/fr';
import { VocabService } from '../../core/vocab.service';
import { IconComponent } from '../../ui/icon.component';
import { TONE_SOFT } from '../../ui/tone';
import { FOLLOW_COPY, PRO_FIELDS, humanizeValue } from './follow.copy';

let nextId = 0;

/** Fields already shown elsewhere on the card (not repeated in the expert table). */
const HIDDEN_PRO = new Set(['id_incident']);

/**
 * One episode of Suivi → Histoire: date, plain summary, outcome pill, chips, source tag.
 * Expands to the Excel narrative (never sent to the transport audience) and, in expert
 * mode, every remaining structured Excel field (`pro`).
 */
@Component({
  selector: 'app-follow-episode-card',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <article class="rounded-lg border border-border bg-surface p-4 shadow-1 md:p-5" [attr.aria-labelledby]="titleId">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-caption font-semibold text-ink-2">
          <span>{{ dateLabel() }}</span>
          <span aria-hidden="true"> · </span>
          <span class="t-num">{{ time() }}</span>
        </p>
        <span class="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-caption font-semibold text-ink-2">
          <ui-icon [name]="source().icon" [size]="14" />{{ source().label }}
        </span>
      </div>

      <h3 [id]="titleId" class="mt-2 text-body-lg font-semibold text-ink">{{ episode().summary }}</h3>

      <div class="mt-3 flex flex-wrap items-center gap-2">
        <span class="inline-flex max-w-full items-start gap-1.5 rounded-md px-3 py-1 text-caption font-semibold" [class]="outcomeClass()">
          <ui-icon [name]="vocab.icon(episode().outcome)" [size]="16" [stroke]="2" class="mt-0.5" />
          <span>{{ vocab.label(episode().outcome) }}</span>
        </span>
        @if (episode().minutes) {
          <span class="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 text-caption font-semibold text-ink-2">
            <ui-icon name="timer" [size]="14" />{{ copy.minutes(episode().minutes!) }}
          </span>
        }
        @if (episode().place) {
          <span class="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 text-caption font-semibold text-ink-2">
            <ui-icon [name]="vocab.icon(episode().place!) === 'circle-help' ? 'map-pin' : vocab.icon(episode().place!)" [size]="14" />{{ placeLabel() }}
          </span>
        }
      </div>

      @if (chips().length) {
        <ul class="mt-3 flex flex-wrap gap-1.5" role="list" [attr.aria-label]="copy.trigger + ', ' + copy.signs + ', ' + copy.tried">
          @for (c of chips(); track c.key) {
            <li class="inline-flex max-w-full items-start gap-1.5 rounded-md px-2.5 py-1 text-caption font-semibold" [class]="c.cls">
              <ui-icon [name]="c.icon" [size]="14" [stroke]="2" class="mt-[3px]" />
              <span class="sr-only">{{ c.kind }} : </span>
              <span class="min-w-0">{{ c.label }}</span>
              @if (c.suffix) {
                <span class="sr-only">, {{ c.suffix }}</span>
              }
            </li>
          }
        </ul>
      }

      @if (episode().reviewed; as r) {
        <p class="mt-3 inline-flex items-center gap-1.5 rounded-full bg-calm-soft px-3 py-1 text-caption font-semibold text-calm-ink">
          <ui-icon name="badge-check" [size]="16" />{{ copy.reviewed(r.by, r.corrected) }}
        </p>
      }

      @if (episode().responder || showFamily()) {
        <p class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-2">
          @if (episode().responder; as r) {
            <span class="inline-flex items-center gap-1.5">
              <ui-icon [name]="r.knowsChild ? 'user-round-check' : 'user-x'" [size]="16" />{{ responderText() }}
            </span>
          }
          @if (showFamily()) {
            <span class="inline-flex items-center gap-1.5">
              <ui-icon [name]="episode().familyInformed ? 'phone-call' : 'phone-off'" [size]="16" />
              {{ episode().familyInformed ? copy.familyInformed : copy.familyNotInformed }}
            </span>
          }
        </p>
      }

      <button
        type="button"
        class="press -mx-2 mt-2 inline-flex min-h-touch items-center gap-1.5 rounded-full px-2 text-body font-bold text-primary-700 hover:bg-surface-2"
        [attr.aria-expanded]="open()"
        [attr.aria-controls]="panelId"
        (click)="open.set(!open())"
      >
        <ui-icon name="chevron-down" [size]="18" class="transition-transform duration-base" [class.rotate-180]="open()" />
        {{ open() ? copy.collapse : expert() && hasPro() ? copy.expandPro : copy.expand }}
      </button>

      @if (open()) {
        <div [id]="panelId" class="detail mt-2 flex flex-col gap-3">
          @if (transport()) {
            <p class="flex items-start gap-2 rounded-md bg-surface-2 px-4 py-3 text-body text-ink-2">
              <ui-icon name="lock" [size]="18" class="mt-0.5" />{{ copy.transportNote }}
            </p>
          } @else if (episode().narrative) {
            <div class="rounded-md bg-surface-2 px-4 py-3">
              <p class="mb-1 flex items-center gap-1.5 text-caption font-bold text-ink-2"><ui-icon name="scroll-text" [size]="16" />{{ copy.narrative }}</p>
              <p class="text-body text-ink">{{ episode().narrative }}</p>
            </div>
          } @else {
            <p class="text-body text-ink-3">{{ copy.noNarrative }}</p>
          }
          @if (episode().childWords; as w) {
            <blockquote class="rounded-md border-l-4 border-accent bg-accent-soft px-4 py-2.5">
              <p class="text-caption font-bold text-accent-ink">{{ copy.childWords }}</p>
              <p class="text-body-lg font-bold text-ink">{{ q(w) }}</p>
            </blockquote>
          }
          @if (expert() && proRows().length) {
            <div class="rounded-md border border-border px-4 py-3">
              <p class="mb-2 flex items-center gap-1.5 text-caption font-bold text-ink-2"><ui-icon name="clipboard-list" [size]="16" />{{ copy.proTitle }}</p>
              <dl class="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
                @for (row of proRows(); track row.key) {
                  <div class="flex min-w-0 justify-between gap-3 border-b border-border py-1 text-caption last:border-b-0">
                    <dt class="text-ink-2">{{ row.label }}</dt>
                    <dd class="text-right font-semibold text-ink">{{ row.value }}</dd>
                  </div>
                }
              </dl>
            </div>
          }
        </div>
      }
    </article>
  `,
  styles: `.detail { animation: relais-rise-in var(--d-base) var(--e-standard) both; }`,
})
export class EpisodeCardComponent {
  readonly episode = input.required<EpisodeDto>();
  readonly transport = input(false);
  readonly sex = input<Sex | undefined>(undefined);

  protected readonly vocab = inject(VocabService);
  private readonly clock = inject(ClockService);
  protected readonly copy = FOLLOW_COPY.history;
  protected readonly open = signal(false);
  protected readonly expert = this.vocab.isExpert;
  protected readonly q = quote;
  protected readonly titleId = `ep-title-${++nextId}`;
  protected readonly panelId = `ep-detail-${nextId}`;

  protected readonly dateLabel = computed(() => {
    const e = this.episode();
    const rel = this.clock.relativeDay(e.date);
    const day = this.clock.dayLabel(e.date);
    return rel === day ? capitalize(day) : `${capitalize(rel)}, ${day}`;
  });
  protected readonly time = computed(() => this.clock.time(this.episode().time));
  protected readonly source = computed(() => this.copy.sources[this.episode().source] ?? this.copy.sources.EXCEL);
  protected readonly outcomeTone = computed<Tone>(() => this.episode().outcome.tone ?? 'neutral');
  protected readonly outcomeClass = computed(() => TONE_SOFT[this.outcomeTone()] ?? TONE_SOFT.neutral);
  protected readonly placeLabel = computed(() => {
    const p = this.episode().place!;
    const label = this.vocab.placeLabel(p.code);
    return label && label !== p.code ? label : p.label;
  });
  protected readonly showFamily = computed(() => !this.transport() && this.episode().source !== 'FAMILLE');
  protected readonly hasPro = computed(() => !!this.episode().pro);

  protected readonly responderText = computed(() => {
    const r = this.episode().responder;
    if (!r) return '';
    return this.sex() === 'F' ? this.copy.responderF(r.firstName, r.knowsChild) : this.copy.responder(r.firstName, r.knowsChild);
  });

  protected readonly chips = computed(() => {
    const e = this.episode();
    const chips: { key: string; kind: string; icon: string; label: string; cls: string; suffix?: string }[] = [];
    if (e.trigger && e.trigger.code !== 'NON_IDENTIFIE') {
      chips.push({ key: `t-${e.trigger.code}`, kind: this.copy.trigger, icon: this.vocab.icon(e.trigger), label: capitalize(this.vocab.label(e.trigger)), cls: 'bg-accent-soft text-accent-ink' });
    }
    for (const s of e.signs) {
      chips.push({ key: `s-${s.code}`, kind: this.copy.signs, icon: this.vocab.icon(s), label: capitalize(this.vocab.label(s)), cls: 'bg-watch-soft text-watch-ink' });
    }
    for (const t of e.tried) {
      chips.push({
        key: `r-${t.code}`,
        kind: this.copy.tried,
        icon: t.helped ? 'check' : 'x',
        label: capitalize(this.vocab.label(t)),
        cls: t.helped ? 'bg-calm-soft text-calm-ink' : 'bg-surface-2 text-ink-2',
        suffix: t.helped ? this.copy.helped : this.copy.notHelped,
      });
    }
    return chips;
  });

  protected readonly proRows = computed(() => {
    const pro = this.episode().pro;
    if (!pro) return [];
    return Object.entries(pro)
      .filter(([key, value]) => !HIDDEN_PRO.has(key) && value !== null && value !== '')
      .map(([key, value]) => ({
        key,
        label: PRO_FIELDS[key] ?? humanizeValue(key.toUpperCase()),
        value: key === 'role_premier_intervenant' ? this.vocab.label(value!) || value! : humanizeValue(value),
      }));
  });
}
