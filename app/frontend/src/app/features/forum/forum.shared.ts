import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AuthorDto, IsoDateTime } from '../../core/api/models';
import { ClockService } from '../../core/clock.service';
import { AvatarComponent } from '../../ui/avatar.component';
import { IconComponent } from '../../ui/icon.component';
import { TONE_SOFT } from '../../ui/tone';
import { BADGES } from './forum.copy';

/** French typography for texts coming from the seed: typographic apostrophe. */
export const typo = (text: string | null | undefined): string => (text ?? '').replace(/'/g, '’');

/** Role without the child's name (moderation): "Maman d'Axel" → "Maman". Mirrors the API. */
export const publicRole = (role: string | null | undefined): string =>
  (role ?? '').replace(/\s+(d['’]\s?|de\s+|du\s+)\p{Lu}[\p{L}-]*$/u, '').trim();

/** Applies a like toggle result locally (optimistic: ±1 before the server answers). */
export function optimisticLike<T extends { likes: number; likedByMe: boolean }>(item: T, liked: boolean): T {
  if (item.likedByMe === liked) return item;
  return { ...item, likedByMe: liked, likes: Math.max(0, item.likes + (liked ? 1 : -1)) };
}

/**
 * Author line: avatar, first name, badge (word + icon), role and day.
 *   <app-forum-author [author]="post.author" [date]="post.createdOn" />
 */
@Component({
  selector: 'app-forum-author',
  standalone: true,
  imports: [AvatarComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-w-0 items-center gap-3' },
  template: `
    <ui-avatar [seed]="author().avatarSeed" [name]="author().name" [size]="size()" [decorative]="true" />
    <div class="min-w-0 flex-1">
      <p class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span class="text-body font-bold text-ink">{{ author().name }}</span>
        <span
          class="inline-flex items-center gap-1 rounded-full px-2 py-px text-caption font-semibold"
          [class]="badgeClass()"
        >
          <ui-icon [name]="badge().icon" [size]="14" [stroke]="2" />
          {{ badge().label }}
        </span>
      </p>
      <p class="truncate text-caption text-ink-2">
        {{ role() }}@if (role() && day()) { · }{{ day() }}
      </p>
    </div>
  `,
})
export class ForumAuthorComponent {
  private readonly clock = inject(ClockService);

  readonly author = input.required<AuthorDto>();
  readonly date = input<IsoDateTime | null>(null);
  readonly size = input(40);
  /** Replaces the day ("à l’instant"). */
  readonly when = input<string | null>(null);

  protected readonly badge = computed(() => BADGES[this.author().badge] ?? BADGES.parent);
  protected readonly badgeClass = computed(() =>
    this.author().badge === 'pro' ? 'bg-primary-50 text-primary-700' : TONE_SOFT[this.badge().tone],
  );
  protected readonly role = computed(() => typo(this.author().roleLabel));
  protected readonly day = computed(() => {
    const when = this.when();
    if (when) return when;
    const d = this.date();
    return d ? this.clock.relativeDay(d) : '';
  });
}
