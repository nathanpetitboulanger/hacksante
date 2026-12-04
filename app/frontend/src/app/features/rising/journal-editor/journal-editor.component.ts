import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { EpisodeDraftDto } from '../../../core/api/models';
import { MetaStore } from '../../../core/meta.store';
import { VocabService } from '../../../core/vocab.service';
import { staggerIn } from '../../../core/motion';
import { ChipComponent } from '../../../ui/chip.component';
import { IconButtonComponent } from '../../../ui/icon-button.component';
import { IconComponent } from '../../../ui/icon.component';
import { JOURNAL_COPY } from '../rising.copy';

type ListField = 'signCodes' | 'strategyCodes' | 'helpedCodes';
type Expandable = 'trigger' | 'signs' | 'tried' | 'place';

const OUTCOME_ORDER = ['DESESCALADE_REUSSIE', 'CRISE_SANS_ATTEINTE', 'PASSAGE_A_LACTE'];
const OUTCOME_ICON: Record<string, string> = {
  DESESCALADE_REUSSIE: 'leaf',
  CRISE_SANS_ATTEINTE: 'cloud-rain',
  PASSAGE_A_LACTE: 'cloud-lightning',
};
/** Chips shown before "Autres choix". */
const FIRST = 5;

const unique = (list: (string | undefined | null)[]): string[] => {
  const out: string[] = [];
  for (const v of list) if (v && !out.includes(v)) out.push(v);
  return out;
};

/**
 * Journal chips editor shared by Après (Ça monte) and Veille (SPEC §4.4, §4.6): ce qui a
 * déclenché, les signes, ce que vous avez fait, ce qui a aidé, comment ça s'est terminé, durée,
 * lieu. `editing = false` shows only what is filled (the AI draft, read-only); `editing = true`
 * shows every choice. `reveal` makes the filled chips appear one after another (80 ms), as if
 * typed by the AI.
 *   <app-journal-editor [(draft)]="draft" [editing]="correcting()" [reveal]="true" />
 */
@Component({
  selector: 'app-journal-editor',
  standalone: true,
  imports: [NgTemplateOutlet, ChipComponent, IconComponent, IconButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <dl class="flex flex-col gap-5">
      <!-- Ce qui a déclenché -->
      <div class="field">
        <dt class="field-label">{{ copy.trigger }}</dt>
        <dd>
          @if (editing()) {
            <div class="flex flex-wrap gap-2" role="radiogroup" [attr.aria-label]="copy.trigger">
              @for (c of shown('trigger', triggerOptions()); track c) {
                <ui-chip mode="radio" [toggle]="false" [selected]="draft().triggerCode === c" [icon]="vocab.icon(c)" (click)="setTrigger(c)">{{ vocab.label(c) }}</ui-chip>
              }
              <ui-chip mode="radio" [toggle]="false" [selected]="!draft().triggerCode" icon="circle-help" (click)="setTrigger(undefined)">{{ copy.unknown }}</ui-chip>
              <ng-container *ngTemplateOutlet="moreBtn; context: { key: 'trigger', total: triggerOptions().length }" />
            </div>
          } @else {
            <div class="flex flex-wrap gap-2">
              @if (draft().triggerCode; as t) {
                <span data-chip class="tag"><ui-icon [name]="vocab.icon(t)" [size]="18" />{{ vocab.chipLabel(t) }}</span>
              } @else {
                <span data-chip class="tag tag-empty">{{ copy.unknown }}</span>
              }
            </div>
          }
        </dd>
      </div>

      <!-- Les signes -->
      <div class="field">
        <dt class="field-label">{{ copy.signs }}</dt>
        <dd>
          @if (editing()) {
            <div class="flex flex-wrap gap-2">
              @for (c of shown('signs', signOptions()); track c) {
                <ui-chip [toggle]="false" [selected]="has('signCodes', c)" [icon]="vocab.icon(c)" (click)="toggle('signCodes', c)">{{ vocab.label(c) }}</ui-chip>
              }
              <ng-container *ngTemplateOutlet="moreBtn; context: { key: 'signs', total: signOptions().length }" />
            </div>
          } @else {
            <ng-container *ngTemplateOutlet="tags; context: { codes: draft().signCodes }" />
          }
        </dd>
      </div>

      <!-- Ce que vous avez fait -->
      <div class="field">
        <dt class="field-label">{{ copy.tried }}</dt>
        <dd>
          @if (editing()) {
            <div class="flex flex-wrap gap-2">
              @for (c of shown('tried', strategyOptions()); track c) {
                <ui-chip [toggle]="false" [selected]="has('strategyCodes', c)" [icon]="vocab.icon(c)" (click)="toggle('strategyCodes', c)">{{ vocab.label(c) }}</ui-chip>
              }
              <ng-container *ngTemplateOutlet="moreBtn; context: { key: 'tried', total: strategyOptions().length }" />
            </div>
          } @else {
            <ng-container *ngTemplateOutlet="tags; context: { codes: draft().strategyCodes }" />
          }
        </dd>
      </div>

      <!-- Ce qui a aidé -->
      <div class="field">
        <dt class="field-label">{{ copy.helped }}</dt>
        <dd>
          @if (editing()) {
            @if (draft().strategyCodes.length) {
              <p class="mb-2 text-caption text-ink-2">{{ copy.helpedHint }}</p>
              <div class="flex flex-wrap gap-2">
                @for (c of draft().strategyCodes; track c) {
                  <ui-chip [toggle]="false" [selected]="has('helpedCodes', c)" icon="heart" (click)="toggle('helpedCodes', c)">{{ vocab.label(c) }}</ui-chip>
                }
              </div>
            } @else {
              <p class="text-body text-ink-2">{{ copy.helpedEmpty }}</p>
            }
          } @else {
            <ng-container *ngTemplateOutlet="tags; context: { codes: draft().helpedCodes, icon: 'heart' }" />
          }
        </dd>
      </div>

      <!-- Comment ça s'est terminé -->
      <div class="field">
        <dt class="field-label">{{ copy.outcome }}</dt>
        <dd>
          @if (editing()) {
            <div class="flex flex-wrap gap-2" role="radiogroup" [attr.aria-label]="copy.outcome">
              @for (c of outcomes; track c) {
                <ui-chip mode="radio" [toggle]="false" [selected]="draft().outcome === c" [icon]="outcomeIcon(c)" (click)="patch({ outcome: c })">{{ vocab.label(c) }}</ui-chip>
              }
            </div>
          } @else {
            <span data-chip class="tag"><ui-icon [name]="outcomeIcon(draft().outcome)" [size]="18" />{{ vocab.chipLabel(draft().outcome) }}</span>
          }
        </dd>
      </div>

      <!-- Durée + lieu -->
      <div class="grid gap-5 sm:grid-cols-[auto_1fr]">
        <div class="field">
          <dt class="field-label">{{ copy.minutes }}</dt>
          <dd>
            @if (editing()) {
              <div class="inline-flex items-center gap-2 rounded-full border border-border bg-surface p-1">
                <ui-icon-button icon="minus" [label]="copy.less" [disabled]="draft().minutes <= 1" (click)="addMinutes(-1)" />
                <span class="t-num min-w-[4.5rem] text-center text-body-lg font-bold text-ink" aria-live="polite">{{ copy.minutesValue(draft().minutes) }}</span>
                <ui-icon-button icon="plus" [label]="copy.moreMin" (click)="addMinutes(1)" />
              </div>
            } @else {
              <span data-chip class="tag"><ui-icon name="timer" [size]="18" />{{ copy.minutesValue(draft().minutes) }}</span>
            }
          </dd>
        </div>
        <div class="field">
          <dt class="field-label">{{ copy.place }}</dt>
          <dd>
            @if (editing()) {
              <div class="flex flex-wrap gap-2" role="radiogroup" [attr.aria-label]="copy.place">
                @for (p of shown('place', placeOptions()); track p) {
                  <ui-chip mode="radio" [toggle]="false" [selected]="draft().placeLabel === p" icon="map-pin" (click)="patch({ placeLabel: p })">{{ copy.placeText(p) }}</ui-chip>
                }
                <ng-container *ngTemplateOutlet="moreBtn; context: { key: 'place', total: placeOptions().length }" />
              </div>
            } @else {
              @if (draft().placeLabel) {
                <span data-chip class="tag"><ui-icon name="map-pin" [size]="18" />{{ copy.placeText(draft().placeLabel!) }}</span>
              } @else {
                <span data-chip class="tag tag-empty">{{ copy.unknown }}</span>
              }
            }
          </dd>
        </div>
      </div>
    </dl>

    <ng-template #tags let-codes="codes" let-icon="icon">
      <div class="flex flex-wrap gap-2">
        @for (c of codes; track c) {
          <span data-chip class="tag"><ui-icon [name]="icon ?? vocab.icon(c)" [size]="18" />{{ vocab.chipLabel(c) }}</span>
        } @empty {
          <span data-chip class="tag tag-empty">{{ copy.nothing }}</span>
        }
      </div>
    </ng-template>

    <ng-template #moreBtn let-key="key" let-total="total">
      @if (total > first) {
        <button type="button" class="press inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-body font-bold text-primary-700 hover:bg-surface-2" [attr.aria-expanded]="expanded().has(key)" (click)="toggleMore(key)">
          <ui-icon [name]="expanded().has(key) ? 'chevron-up' : 'plus'" [size]="18" />
          {{ expanded().has(key) ? copy.fewer : copy.more }}
        </button>
      }
    </ng-template>
  `,
  styles: `
    .field-label { margin-bottom: var(--sp-2); font-size: var(--fs-caption); line-height: var(--lh-caption); font-weight: 700; letter-spacing: .02em; color: var(--c-ink-2); }
    .tag {
      display: inline-flex; align-items: center; gap: var(--sp-2); min-height: 40px; padding: 0 var(--sp-4);
      border-radius: var(--r-full); background: var(--c-primary-50); color: var(--c-primary-900);
      font-weight: 600; font-size: var(--fs-body); line-height: var(--lh-body); border: 1px solid var(--c-primary-100);
    }
    .tag-empty { background: transparent; color: var(--c-ink-2); border-style: dashed; border-color: var(--c-border); }
    :host-context([data-theme='calm-dark']) .tag { background: var(--c-surface-2); color: var(--c-ink); border-color: var(--c-border); }
    :host-context([data-theme='calm-dark']) .tag-empty { background: transparent; color: var(--c-ink-2); }
  `,
})
export class JournalEditorComponent {
  readonly draft = model.required<EpisodeDraftDto>();
  readonly editing = input(false);
  /** Stagger the filled chips in on first render. */
  readonly reveal = input(false);
  /** Codes shown first (the child's file and episodes). */
  readonly preferredTriggers = input<string[]>([]);
  readonly preferredSigns = input<string[]>([]);
  readonly preferredStrategies = input<string[]>([]);

  protected readonly vocab = inject(VocabService);
  private readonly meta = inject(MetaStore);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly injector = inject(Injector);

  protected readonly copy = JOURNAL_COPY;
  protected readonly first = FIRST;
  protected readonly outcomes = OUTCOME_ORDER;
  protected readonly expanded = signal<Set<Expandable>>(new Set());

  protected readonly triggerOptions = computed(() =>
    unique([this.draft().triggerCode, ...this.preferredTriggers(), ...this.meta.family('DECLENCHEUR').map((c) => c.code)]),
  );
  protected readonly signOptions = computed(() =>
    unique([...this.draft().signCodes, ...this.preferredSigns(), ...this.meta.family('SIGNE_PRECURSEUR').map((c) => c.code)]),
  );
  protected readonly strategyOptions = computed(() => {
    const all = this.meta.family('DESESCALADE');
    const doFirst = [...all.filter((c) => c.polarity !== 'avoid'), ...all.filter((c) => c.polarity === 'avoid')];
    return unique([...this.draft().strategyCodes, ...this.preferredStrategies(), ...doFirst.map((c) => c.code)]);
  });
  protected readonly placeOptions = computed(() =>
    unique([this.draft().placeLabel, ...JOURNAL_COPY.places, ...this.meta.places().map((p) => p.simple)]),
  );

  constructor() {
    // Chips "typed by the AI": once, when the read-only draft first shows.
    let revealed = false;
    effect(() => {
      if (!this.reveal() || this.editing() || revealed) return;
      revealed = true;
      untracked(() =>
        afterNextRender(
          () => staggerIn(this.host.nativeElement.querySelectorAll('[data-chip]'), 0.08, 6),
          { injector: this.injector },
        ),
      );
    });
  }

  protected shown(key: Expandable, options: string[]): string[] {
    if (this.expanded().has(key)) return options;
    const selected = key === 'signs' ? this.draft().signCodes : key === 'tried' ? this.draft().strategyCodes : [];
    const head = options.slice(0, FIRST);
    // Never hide a selected chip behind "Autres choix".
    return unique([...head, ...options.filter((o) => selected.includes(o))]);
  }

  protected toggleMore(key: Expandable): void {
    this.expanded.update((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  protected has(field: ListField, code: string): boolean {
    return this.draft()[field].includes(code);
  }

  protected toggle(field: ListField, code: string): void {
    const d = this.draft();
    const list = d[field].includes(code) ? d[field].filter((c) => c !== code) : [...d[field], code];
    const next: EpisodeDraftDto = { ...d, [field]: list };
    // "Ce qui a aidé" is a subset of "ce que vous avez fait".
    if (field === 'strategyCodes') next.helpedCodes = d.helpedCodes.filter((c) => list.includes(c));
    this.draft.set(next);
  }

  protected setTrigger(code: string | undefined): void {
    this.patch({ triggerCode: code });
  }

  protected patch(p: Partial<EpisodeDraftDto>): void {
    this.draft.set({ ...this.draft(), ...p });
  }

  protected addMinutes(delta: number): void {
    this.patch({ minutes: Math.min(600, Math.max(1, this.draft().minutes + delta)) });
  }

  protected outcomeIcon(code: string): string {
    return OUTCOME_ICON[code] ?? 'circle-dashed';
  }
}
