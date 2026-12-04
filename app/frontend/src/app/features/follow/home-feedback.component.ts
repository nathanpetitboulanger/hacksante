import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FeedbackDto, Tone } from '../../core/api/models';
import { ClockService } from '../../core/clock.service';
import { NNBSP, capitalize } from '../../core/fr';
import { VocabService } from '../../core/vocab.service';
import { CardComponent } from '../../ui/card.component';
import { IconComponent } from '../../ui/icon.component';
import { PillComponent } from '../../ui/pill.component';
import { TONE_SOFT } from '../../ui/tone';
import { FOLLOW_COPY } from './follow.copy';

const FIRST = 3;

/**
 * "Retours de la maison" (SPEC P1-4): the family's evening feedback, newest first, as the
 * referent reads it the next morning. Mood word + icon, tired moments, low moment, sleep,
 * what happened and what helped (code labels follow the vocabulary switch).
 */
@Component({
  selector: 'app-follow-home-feedback',
  standalone: true,
  imports: [CardComponent, IconComponent, PillComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ui-card padding="lg">
      <div class="mb-4 flex items-start gap-3">
        <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
          <ui-icon name="house-heart" [size]="22" />
        </span>
        <div class="min-w-0">
          <h2 class="text-h2">{{ copy.title }}</h2>
          <p class="text-body text-ink-2">{{ lead() }}</p>
        </div>
      </div>

      @if (rows().length === 0) {
        <p class="rounded-md bg-surface-2 px-4 py-3 text-body text-ink-2">{{ copy.empty }}</p>
      } @else {
        <ul class="flex flex-col gap-3" role="list">
          @for (f of shown(); track f.id) {
            <li class="rounded-md border border-border bg-surface px-4 py-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-body font-bold text-ink">{{ f.day }}</p>
                <span class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-caption font-semibold" [class]="f.moodClass">
                  <ui-icon [name]="f.moodIcon" [size]="16" [stroke]="2" />
                  {{ f.moodLabel }}
                </span>
              </div>
              <ul class="mt-2 flex flex-col gap-1.5 text-body text-ink-2" role="list">
                @for (line of f.lines; track line.text) {
                  <li class="flex items-start gap-2">
                    <ui-icon [name]="line.icon" [size]="18" class="mt-0.5 text-ink-3" />
                    <span>{{ line.text }}</span>
                  </li>
                }
              </ul>
              @if (f.note) {
                <p class="mt-2 rounded-sm bg-surface-2 px-3 py-2 text-body italic text-ink">{{ f.note }}</p>
              }
              <p class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-3">
                @if (f.author) {
                  <span>{{ copy.by(f.author) }}</span>
                }
                @if (f.viaVoice) {
                  <span class="inline-flex items-center gap-1"><ui-icon name="mic" [size]="14" />{{ copy.viaVoice }}</span>
                }
              </p>
            </li>
          }
        </ul>
        @if (rows().length > first) {
          <button
            type="button"
            class="press mt-3 inline-flex min-h-touch items-center gap-1.5 rounded-full px-3 text-body font-bold text-primary-700 hover:bg-surface-2"
            [attr.aria-expanded]="all()"
            (click)="all.set(!all())"
          >
            <ui-icon [name]="all() ? 'chevron-up' : 'chevron-down'" [size]="18" />
            {{ all() ? copy.less : copy.more }}
          </button>
        }
      }
    </ui-card>
  `,
})
export class HomeFeedbackComponent {
  readonly feedbacks = input.required<FeedbackDto[]>();

  private readonly clock = inject(ClockService);
  private readonly vocab = inject(VocabService);
  protected readonly copy = FOLLOW_COPY.homeFeedback;
  protected readonly first = FIRST;
  protected readonly all = signal(false);

  protected readonly lead = computed(() => {
    const author = this.feedbacks().find((f) => f.authorName)?.authorName;
    return author ? this.copy.lead(author) : this.copy.leadGeneric;
  });

  protected readonly rows = computed(() =>
    [...this.feedbacks()]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .map((f) => {
        const mood = FOLLOW_COPY.moods[f.mood] ?? FOLLOW_COPY.moods[3];
        const lines: { icon: string; text: string }[] = [];
        if (f.tiredSlots.length) {
          lines.push({ icon: 'bed', text: this.copy.tiredAt(f.tiredSlots.map((s) => this.vocab.slotLabel(s).toLowerCase()).join(', ')) });
        }
        if (f.lowMoment !== 'none') {
          const label = this.copy.low[f.lowMoment];
          lines.push({ icon: 'cloud-rain', text: f.lowSlot ? this.copy.lowAt(label, this.vocab.slotLabel(f.lowSlot).toLowerCase()) : label });
        }
        lines.push({ icon: f.sleep === 'bad' ? 'moon-star' : 'moon', text: this.copy.sleep[f.sleep] });
        for (const t of f.tags) lines.push({ icon: this.vocab.icon(t), text: capitalize(this.vocab.label(t)) });
        for (const h of f.helped) lines.push({ icon: 'check-circle-2', text: `${capitalize(this.vocab.label(h))}${NNBSP}: ça a aidé` });
        const days = this.clock.daysBetween(f.date, this.clock.today());
        return {
          id: f.id,
          day: days === 0 ? this.copy.today : capitalize(this.clock.relativeDay(f.date)),
          moodLabel: mood.label,
          moodIcon: mood.icon,
          moodClass: TONE_SOFT[mood.tone as Tone],
          lines,
          note: f.note,
          author: f.authorName,
          viaVoice: f.viaVoice,
        };
      }),
  );

  protected readonly shown = computed(() => (this.all() ? this.rows() : this.rows().slice(0, FIRST)));
}
