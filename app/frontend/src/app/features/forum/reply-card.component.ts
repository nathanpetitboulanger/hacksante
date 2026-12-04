import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { ReplyDto } from '../../core/api/models';
import { VocabService } from '../../core/vocab.service';
import { IconComponent } from '../../ui/icon.component';
import { LikeComponent } from '../../ui/like.component';
import { FORUM_COPY } from './forum.copy';
import { ForumAuthorComponent, typo } from './forum.shared';
import { POST_COPY } from './post.copy';

/** One reply: author, text, the strategy it describes with its evidence, and the heart. */
@Component({
  selector: 'app-reply-card',
  standalone: true,
  imports: [IconComponent, LikeComponent, ForumAuthorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <article
      class="reply flex flex-col gap-3 rounded-lg border p-4 shadow-1 transition-[border-color,background-color,box-shadow] duration-slow md:p-5"
      [class]="fresh() ? 'border-primary-300 bg-primary-50 shadow-2' : 'border-border bg-surface'"
      [attr.aria-busy]="pending() || null"
    >
      <div class="flex items-start gap-2">
        <app-forum-author class="flex-1" [author]="reply().author" [date]="reply().createdOn" [when]="fresh() ? copy.justPosted : null" />
        @if (top()) {
          <span class="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-caption font-bold text-accent-ink">
            <ui-icon name="star" [size]="14" [stroke]="2" />
            {{ forumCopy.bestReply }}
          </span>
        }
      </div>

      <p class="whitespace-pre-line text-body-lg text-ink">{{ text() }}</p>

      @if (reply().strategy || reply().evidence || reply().validatedByPro) {
        <div class="flex flex-wrap items-center gap-2">
          @if (reply().strategy; as s) {
            <span class="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-surface-2 px-3 py-1 text-caption font-semibold text-ink">
              <ui-icon [name]="vocab.icon(s)" [size]="16" class="text-primary-700" />
              <span class="sr-only">{{ copy.idea }} : </span>
              <span class="truncate">{{ fix(vocab.label(s)) }}</span>
            </span>
          }
          @if (evidence(); as e) {
            <span
              class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-caption font-bold"
              [class]="e.good ? 'bg-calm-soft text-calm-ink' : 'bg-surface-2 text-ink-2'"
              [attr.title]="copy.evidenceSource"
            >
              <ui-icon [name]="e.good ? 'circle-check' : 'circle-dashed'" [size]="16" [stroke]="2" />
              {{ e.text }}
            </span>
          }
          @if (reply().validatedByPro) {
            <span class="inline-flex items-center gap-1.5 text-caption font-semibold text-calm-ink">
              <ui-icon name="badge-check" [size]="18" />
              {{ forumCopy.validated }}
            </span>
          }
        </div>
      }

      <div class="-mb-1 -ml-2 flex items-center border-t border-border pt-2">
        <ui-like
          [liked]="reply().likedByMe"
          [count]="reply().likes"
          [label]="copy.like"
          [class.pointer-events-none]="pending()"
          (toggled)="like.emit($event)"
        />
      </div>
    </article>
  `,
  styles: `
    .reply {
      scroll-margin-top: calc(var(--banner-h) + var(--header-h) + var(--sp-6));
    }
  `,
})
export class ReplyCardComponent {
  protected readonly vocab = inject(VocabService);

  readonly reply = input.required<ReplyDto>();
  /** Most liked reply of the thread. */
  readonly top = input(false);
  /** Just posted by the current persona (highlighted). */
  readonly fresh = input(false);
  /** Not yet confirmed by the server. */
  readonly pending = input(false);
  readonly like = output<boolean>();

  protected readonly copy = POST_COPY;
  protected readonly forumCopy = FORUM_COPY;
  protected readonly fix = typo;
  protected readonly text = computed(() => typo(this.reply().text));

  protected readonly evidence = computed(() => {
    const e = this.reply().evidence;
    if (!e || !e.tried) return null;
    const count = this.vocab.count(e.helped, e.tried);
    return {
      good: e.helped / e.tried >= 0.5,
      text: this.vocab.isExpert() ? this.copy.evidenceExpert(count) : this.copy.evidenceNovice(count),
    };
  });
}
