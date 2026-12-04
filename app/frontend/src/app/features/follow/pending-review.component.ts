import { animate, style, transition, trigger } from '@angular/animations';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { EpisodeDraftDto, PendingEpisodeDto } from '../../core/api/models';
import { ClockService } from '../../core/clock.service';
import { capitalize } from '../../core/fr';
import { prefersReducedMotion } from '../../core/motion';
import { AiNoteComponent } from '../../ui/ai-note.component';
import { AvatarComponent } from '../../ui/avatar.component';
import { ButtonComponent } from '../../ui/button.component';
import { CardComponent } from '../../ui/card.component';
import { IconComponent } from '../../ui/icon.component';
import { ToastService } from '../../ui/toast/toast.service';
import { JournalEditorComponent } from '../rising/journal-editor/journal-editor.component';
import { FOLLOW_COPY } from './follow.copy';
import { FollowStore } from './follow.store';

/**
 * One episode waiting for the referent: who noted it and how, the plain summary, the journal
 * chips (read-only, or editable after « Corriger », with the shared journal editor) and two
 * actions. The draft is a local copy: nothing is saved until « Valider » / « Enregistrer et valider ».
 */
@Component({
  selector: 'app-follow-pending-item',
  standalone: true,
  imports: [AiNoteComponent, AvatarComponent, ButtonComponent, IconComponent, JournalEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <article class="rounded-lg border border-border bg-surface p-4 md:p-5" [attr.aria-labelledby]="titleId">
      <div class="flex items-center gap-3">
        <ui-avatar [seed]="item().recordedBy" [name]="item().recordedBy" [size]="48" [decorative]="true" />
        <div class="min-w-0 flex-1">
          <p class="truncate text-body font-bold text-ink">{{ copy.by(item().recordedBy, item().recordedByRole) }}</p>
          <p class="flex flex-wrap items-center gap-x-3 text-caption text-ink-2">
            <span class="inline-flex items-center gap-1 font-semibold text-accent-ink">
              <ui-icon [name]="copy.viaIcon[item().via]" [size]="14" />{{ copy.via[item().via] }}
            </span>
            <span class="inline-flex items-center gap-1"><ui-icon name="clock" [size]="14" />{{ when() }}</span>
          </p>
        </div>
      </div>

      <h3 [id]="titleId" class="mt-3 text-body-lg font-semibold text-ink">{{ item().episode.summary }}</h3>

      <div class="mt-4 rounded-md bg-surface-2 p-4" [class.editing]="correcting()">
        @if (correcting()) {
          <p class="mb-3 flex items-center gap-2 text-body font-semibold text-primary-900">
            <ui-icon name="square-pen" [size]="18" />{{ copy.correcting }}
          </p>
        }
        <app-journal-editor [(draft)]="draft" [editing]="correcting()" [reveal]="true" [preferredTriggers]="preferredTriggers()" />
      </div>
      <ui-ai-note class="mt-3" [text]="item().via === 'veille' ? copy.aiNote : copy.aiNoteManual" />

      <div class="mt-4 flex flex-wrap gap-3">
        @if (correcting()) {
          <ui-button icon="check" [loading]="busy()" (click)="validate(true)">{{ copy.saveCorrected }}</ui-button>
          <ui-button variant="ghost" [disabled]="busy()" (click)="cancel()">{{ copy.cancel }}</ui-button>
        } @else {
          <ui-button icon="check" [loading]="busy()" (click)="validate(false)">{{ copy.validate }}</ui-button>
          <ui-button variant="secondary" icon="square-pen" [disabled]="busy()" (click)="correcting.set(true)">{{ copy.correct }}</ui-button>
        }
      </div>
    </article>
  `,
  styles: `
    .editing { box-shadow: inset 0 0 0 2px var(--c-primary-100); background: var(--c-surface); }
  `,
})
export class PendingItemComponent implements OnInit {
  readonly item = input.required<PendingEpisodeDto>();
  readonly preferredTriggers = input<string[]>([]);

  private readonly store = inject(FollowStore);
  private readonly toast = inject(ToastService);
  private readonly clock = inject(ClockService);
  protected readonly copy = FOLLOW_COPY.review;
  protected readonly titleId = `pending-${Math.random().toString(36).slice(2, 8)}`;

  protected readonly correcting = signal(false);
  protected readonly busy = signal(false);
  /** Local copy of the draft, initialised from the item (and reset by « Annuler »). */
  protected readonly draft = signal<EpisodeDraftDto>({ signCodes: [], strategyCodes: [], helpedCodes: [], outcome: '', typeCode: '', minutes: 1, placeLabel: '' });

  protected readonly when = computed(() => {
    const e = this.item().episode;
    return `${capitalize(this.clock.relativeDay(e.date))}, ${this.clock.time(e.time)}`;
  });

  ngOnInit(): void {
    this.draft.set(structuredClone(this.item().draft));
  }

  protected cancel(): void {
    this.draft.set(structuredClone(this.item().draft));
    this.correcting.set(false);
  }

  protected validate(withCorrection: boolean): void {
    if (this.busy()) return;
    this.busy.set(true);
    const item = this.item();
    this.store.review(item, withCorrection ? this.draft() : undefined).subscribe({
      next: () => this.toast.success(withCorrection ? this.copy.corrected : this.copy.validated(item.recordedBy)),
      error: () => {
        this.busy.set(false);
        this.toast.show(this.copy.error, { tone: 'watch', icon: 'circle-alert' });
      },
    });
  }
}

/**
 * Suivi → Résumé, referent only (SPEC §8.2 P1-4): « À relire », the episodes noted with Relais by
 * the family or the driver (Veille, Ça monte) that the referent has not read yet. Each one leaves
 * the list once validated; then a calm « Tout est relu ».
 */
@Component({
  selector: 'app-follow-pending-review',
  standalone: true,
  imports: [CardComponent, IconComponent, PendingItemComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  animations: [
    trigger('leave', [
      transition(':leave', [
        style({ height: '*', opacity: 1, overflow: 'hidden' }),
        animate('260ms cubic-bezier(.4,0,1,1)', style({ height: 0, opacity: 0, transform: 'translateX(24px)', marginTop: 0 })),
      ]),
    ]),
  ],
  template: `
    @if (items().length) {
      <ui-card padding="lg" class="review">
        <div class="mb-4 flex items-start gap-3">
          <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
            <ui-icon name="notebook-pen" [size]="22" />
          </span>
          <div class="min-w-0">
            <h2 class="flex items-center gap-2 text-h2">
              {{ copy.title }}
              <span class="badge t-num" aria-hidden="true">{{ items().length }}</span>
              <span class="sr-only">({{ copy.count(items().length) }})</span>
            </h2>
            <p class="text-body text-ink-2">{{ copy.lead(childName()) }}</p>
          </div>
        </div>
        <ul class="flex flex-col gap-4" role="list" [@.disabled]="reduced">
          @for (item of items(); track item.episode.id) {
            <li @leave>
              <app-follow-pending-item [item]="item" [preferredTriggers]="preferredTriggers()" />
            </li>
          }
        </ul>
      </ui-card>
    } @else {
      <div class="done flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3.5 shadow-1 md:px-5" role="status">
        <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-calm-soft text-calm-ink">
          <ui-icon name="circle-check-big" [size]="20" />
        </span>
        <div class="min-w-0">
          <p class="text-body font-bold text-ink">{{ copy.allDoneTitle }}</p>
          <p class="text-caption text-ink-2">{{ copy.allDoneText }}</p>
        </div>
      </div>
    }
  `,
  styles: `
    :host ::ng-deep ui-card.review { box-shadow: inset 4px 0 0 var(--c-accent), var(--sh-1); }
    .badge {
      display: inline-flex; align-items: center; justify-content: center; min-width: 28px; height: 28px; padding: 0 8px;
      border-radius: var(--r-full); background: var(--c-accent); color: var(--c-on-bright);
      font-size: var(--fs-caption); font-weight: 800; line-height: 1;
      animation: badge-pop var(--d-slow) var(--e-spring) both;
    }
    .done { animation: relais-rise-in var(--d-base) var(--e-standard) both; }
    @keyframes badge-pop { from { transform: scale(.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .badge, .done { animation: none; } }
  `,
})
export class PendingReviewComponent {
  readonly items = input.required<PendingEpisodeDto[]>();
  readonly childName = input('');
  /** The child's known triggers first in the editor. */
  readonly preferredTriggers = input<string[]>([]);

  protected readonly copy = FOLLOW_COPY.review;
  protected readonly reduced = prefersReducedMotion();

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly injector = inject(Injector);

  constructor() {
    // The last item validated (often after a long correction, far down the page):
    // bring the calm « Tout est relu » back into view.
    let before = -1;
    effect(() => {
      const count = this.items().length;
      if (before > 0 && count === 0) {
        untracked(() =>
          afterNextRender(
            () => (this.host.nativeElement as HTMLElement).scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' }),
            { injector: this.injector },
          ),
        );
      }
      before = count;
    });
  }
}
