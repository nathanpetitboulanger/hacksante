import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PostSummaryDto } from '../../core/api/models';
import { IconComponent } from '../../ui/icon.component';
import { LikeComponent } from '../../ui/like.component';
import { FORUM_COPY } from './forum.copy';
import { ForumAuthorComponent, typo } from './forum.shared';

/**
 * One exchange in the feed. The whole card opens the thread (stretched link on the title);
 * the heart stays its own button above the link.
 */
@Component({
  selector: 'app-post-card',
  standalone: true,
  imports: [RouterLink, IconComponent, LikeComponent, ForumAuthorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <article
      class="card group relative overflow-hidden rounded-lg border border-border bg-surface shadow-1 transition-[box-shadow,transform] duration-base ease-standard hover:-translate-y-px hover:shadow-2"
      [attr.aria-labelledby]="'post-title-' + post().id"
    >
      @if (showReason() && post().forYouReason; as reason) {
        <p class="for-you flex items-start gap-2 bg-accent-soft px-4 py-2.5 text-caption font-semibold text-accent-ink md:px-5">
          <ui-icon name="sparkles" [size]="18" class="mt-px" />
          <span><span class="font-extrabold">{{ copy.forYou }}</span> · {{ fix(reason) }}</span>
        </p>
      }
      <div class="flex flex-col gap-3 p-4 md:p-5">
        <app-forum-author [author]="post().author" [date]="post().createdOn" />

        <h2 [id]="'post-title-' + post().id" class="text-body-lg font-bold leading-snug text-ink">
          <a
            [routerLink]="['/entraide', post().id]"
            class="stretched rounded-sm outline-none after:absolute after:inset-0 after:rounded-lg after:content-['']"
          >
            {{ fix(post().title) }}
          </a>
        </h2>

        <p class="line-clamp-3 text-body text-ink-2">{{ fix(post().excerpt) }}</p>

        @if (post().bestReplyExcerpt; as best) {
          <div class="best flex gap-3 rounded-md bg-primary-50 px-3.5 py-3">
            <ui-icon name="message-square-quote" [size]="20" class="mt-0.5 text-primary-700" />
            <div class="min-w-0">
              <p class="text-caption font-bold text-primary-700">{{ copy.bestReply }}</p>
              <p class="line-clamp-2 text-body text-ink">{{ fix(best) }}</p>
            </div>
          </div>
        }

        @if (post().validatedByPro || post().fromDataset) {
          <div class="flex flex-wrap gap-x-3 gap-y-1.5">
            @if (post().validatedByPro) {
              <span class="inline-flex items-center gap-1.5 text-caption font-semibold text-calm-ink">
                <ui-icon name="badge-check" [size]="18" />
                {{ copy.validated }}
              </span>
            }
            @if (post().fromDataset) {
              <span class="inline-flex items-center gap-1.5 text-caption text-ink-2" [attr.title]="copy.fromDatasetHint">
                <ui-icon name="layers" [size]="16" />
                {{ copy.fromDataset }}
              </span>
            }
          </div>
        }

        <div class="-mb-1 -ml-2 flex items-center gap-2 border-t border-border pt-2">
          <ui-like
            class="relative z-[1]"
            [liked]="post().likedByMe"
            [count]="post().likes"
            [showLabel]="false"
            [label]="copy.likeAria"
            (toggled)="like.emit($event)"
          />
          <span class="inline-flex items-center gap-1.5 text-body text-ink-2">
            <ui-icon name="message-circle" [size]="20" />
            {{ copy.replies(post().replies) }}
          </span>
          <span class="flex-1"></span>
          <ui-icon
            name="arrow-right"
            [size]="20"
            class="mr-1 text-primary-700 transition-transform duration-base ease-standard group-hover:translate-x-1"
          />
        </div>
      </div>
    </article>
  `,
  styles: `
    .stretched:focus-visible::after {
      outline: 2px solid var(--c-focus);
      outline-offset: 2px;
    }
    .card:has(.stretched:active) {
      transform: scale(0.99);
    }
  `,
})
export class PostCardComponent {
  readonly post = input.required<PostSummaryDto>();
  /** Show the "Pour vous" reason band (only in the "Pour vous" sort). */
  readonly showReason = input(false);
  readonly like = output<boolean>();

  protected readonly copy = FORUM_COPY;
  protected readonly fix = typo;
}
