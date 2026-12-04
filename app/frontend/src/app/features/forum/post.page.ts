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
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { combineLatest, timer } from 'rxjs';
import { ForumApi } from '../../core/api/forum.api';
import { AuthorBadge, PostDto, ProblemDetails, ReplyDto } from '../../core/api/models';
import { MetaStore } from '../../core/meta.store';
import { springUp } from '../../core/motion';
import { SessionStore } from '../../core/session.store';
import { VocabService } from '../../core/vocab.service';
import { ClockService } from '../../core/clock.service';
import { AvatarComponent } from '../../ui/avatar.component';
import { ButtonComponent } from '../../ui/button.component';
import { EmptyComponent } from '../../ui/empty.component';
import { IconComponent } from '../../ui/icon.component';
import { LikeComponent } from '../../ui/like.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { ToastService } from '../../ui/toast/toast.service';
import { BRAND } from '../../core/brand';
import { FORUM_COPY, MODERATION_NOTICE, ageBandLabel } from './forum.copy';
import { ForumAuthorComponent, optimisticLike, publicRole, typo } from './forum.shared';
import { ForumState } from './forum.state';
import { POST_COPY } from './post.copy';
import { ReplyCardComponent } from './reply-card.component';

let pendingSeq = 0;

/** /entraide/:id: the question, its situation, replies sorted by likes, and the reply box. */
@Component({
  selector: 'app-post-page',
  standalone: true,
  imports: [
    AvatarComponent,
    ButtonComponent,
    EmptyComponent,
    IconComponent,
    LikeComponent,
    SkeletonComponent,
    ForumAuthorComponent,
    ReplyCardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="content-wrap animate-rise-in py-4 md:py-8">
      <ui-button class="-ml-3 mb-3" variant="ghost" icon="arrow-left" link="/entraide">{{ copy.back }}</ui-button>

      @if (notFound()) {
        <div class="rounded-lg border border-dashed border-border bg-surface">
          <ui-empty icon="message-circle" [title]="copy.notFoundTitle" [text]="copy.notFoundText" />
        </div>
      } @else {
      @if (post(); as p) {
        <div class="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
          <div class="min-w-0">
            <!-- Question -->
            <article class="mb-8" aria-labelledby="post-title">
              @if (topic(); as t) {
                <p class="t-eyebrow mb-2 flex items-center gap-1.5">
                  <ui-icon [name]="t.icon ?? 'message-circle'" [size]="16" [stroke]="2" />
                  {{ t.label }}
                </p>
              }
              <h1 id="post-title" class="t-h1 mb-4 md:text-display md:leading-[var(--lh-display)]">{{ fix(p.title) }}</h1>
              <app-forum-author class="mb-5" [author]="p.author" [date]="p.createdOn" [size]="48" />

              @if (p.situation; as s) {
                <section class="mb-5" [attr.aria-label]="copy.situationLabel">
                  <ul role="list" class="flex flex-wrap gap-2">
                    <li class="sit">
                      <ui-icon [name]="vocab.icon(s.trigger)" [size]="18" class="text-primary-700" />
                      <span class="sr-only">{{ copy.trigger }} : </span>{{ fix(vocab.label(s.trigger)) }}
                    </li>
                    @if (s.ageBand) {
                      <li class="sit">
                        <ui-icon name="baby" [size]="18" class="text-primary-700" />
                        <span class="sr-only">{{ copy.age }} : </span>{{ age(s.ageBand) }}
                      </li>
                    }
                    @if (s.place; as pl) {
                      <li class="sit">
                        <ui-icon [name]="vocab.placeIcon(pl.code)" [size]="18" class="text-primary-700" />
                        <span class="sr-only">{{ copy.place }} : </span>{{ fix(vocab.placeLabel(pl.code) || pl.label) }}
                      </li>
                    }
                  </ul>
                </section>
              }

              <p class="mb-4 whitespace-pre-line text-body-lg text-ink">{{ fix(p.body) }}</p>

              @if (p.validatedByPro || p.fromDataset) {
                <div class="mb-3 flex flex-wrap gap-x-4 gap-y-1.5">
                  @if (p.validatedByPro) {
                    <span class="inline-flex items-center gap-1.5 text-caption font-semibold text-calm-ink">
                      <ui-icon name="badge-check" [size]="18" />
                      {{ forumCopy.validated }}
                    </span>
                  }
                  @if (p.fromDataset) {
                    <span class="inline-flex items-center gap-1.5 text-caption text-ink-2" [attr.title]="forumCopy.fromDatasetHint">
                      <ui-icon name="layers" [size]="16" />
                      {{ forumCopy.fromDataset }}
                    </span>
                  }
                </div>
              }

              <div class="-ml-2 flex items-center">
                <ui-like [liked]="p.likedByMe" [count]="p.likes" [label]="copy.like" (toggled)="likePost($event)" />
              </div>
            </article>

            <!-- Replies -->
            <section aria-labelledby="replies-title" class="mb-8">
              <div class="mb-4 flex items-baseline justify-between gap-3 border-t border-border pt-6">
                <h2 id="replies-title" class="t-h2">{{ copy.repliesTitle(replies().length) }}</h2>
                @if (replies().length > 1) {
                  <p class="text-caption text-ink-2">{{ copy.repliesHint }}</p>
                }
              </div>
              @if (replies().length) {
                <ol #list role="list" class="flex flex-col gap-4">
                  @for (r of replies(); track i; let i = $index) {
                    <li [attr.data-reply]="r.id">
                      <app-reply-card
                        [reply]="r"
                        [top]="i === 0 && replies().length > 1 && r.likes > 0 && !freshIds().has(r.id)"
                        [fresh]="freshIds().has(r.id)"
                        [pending]="r.id < 0"
                        (like)="likeReply(r, $event)"
                      />
                    </li>
                  }
                </ol>
              } @else {
                <p class="flex items-center gap-2 rounded-lg bg-surface-2 px-4 py-4 text-body text-ink-2">
                  <ui-icon name="message-circle-heart" [size]="22" class="text-primary-700" />
                  {{ copy.noReplies }}
                </p>
              }
            </section>
          </div>

          <!-- Reply box (end of thread on mobile, sticky aside on desktop) -->
          <aside class="min-w-0" [attr.aria-label]="copy.yourReply">
            <form class="replybox flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-2 md:p-5" (submit)="send($event)" novalidate>
              <div class="flex items-center gap-3">
                @if (persona(); as me) {
                  <ui-avatar [seed]="me.avatarSeed" [name]="me.firstName" [size]="40" [decorative]="true" />
                }
                <div class="min-w-0">
                  <label for="reply-text" class="block text-body-lg font-bold text-ink">{{ copy.yourReply }}</label>
                  @if (persona(); as me) {
                    <p class="text-caption text-ink-2">{{ copy.postedAs(me.firstName) }}</p>
                  }
                </div>
              </div>
              <textarea
                id="reply-text"
                #replyField
                rows="4"
                maxlength="4000"
                class="min-h-[120px] w-full resize-y rounded-md border border-border bg-bg px-4 py-3 text-body text-ink outline-none transition-[border-color,box-shadow] duration-fast placeholder:text-ink-3 focus:border-primary-500 focus:bg-surface focus:shadow-1 aria-[invalid=true]:border-danger"
                [placeholder]="copy.placeholder"
                [value]="draft()"
                [attr.aria-invalid]="!!error() || null"
                [attr.aria-describedby]="error() ? 'reply-error reply-notice' : 'reply-notice'"
                (input)="onDraft($any($event.target).value)"
              ></textarea>
              @if (error()) {
                <p id="reply-error" class="flex items-start gap-2 text-caption font-semibold text-danger-ink" role="alert">
                  <ui-icon name="circle-alert" [size]="18" />
                  {{ error() }}
                </p>
              }
              <p id="reply-notice" class="flex items-start gap-2 rounded-md bg-surface-2 px-3 py-2.5 text-caption text-ink-2">
                <ui-icon name="shield-check" [size]="18" class="text-primary-700" />
                <span>{{ moderation }}</span>
              </p>
              <ui-button type="submit" [block]="true" icon="send" [loading]="sending()">{{ sending() ? copy.sending : copy.send }}</ui-button>
            </form>
          </aside>
        </div>
      } @else {
        <!-- Skeleton matching the thread -->
        <div class="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10" aria-hidden="true">
          <div class="flex flex-col gap-4">
            <ui-skeleton width="140px" />
            <ui-skeleton variant="block" height="34px" width="90%" />
            <ui-skeleton variant="block" height="34px" width="60%" />
            <div class="flex items-center gap-3">
              <ui-skeleton variant="circle" width="48px" />
              <ui-skeleton class="flex-1" [lines]="2" width="40%" />
            </div>
            <div class="flex gap-2">
              <ui-skeleton variant="block" height="32px" width="200px" />
              <ui-skeleton variant="block" height="32px" width="100px" />
            </div>
            <ui-skeleton [lines]="4" />
            @for (i of [0, 1]; track i) {
              <ui-skeleton variant="block" height="150px" />
            }
          </div>
          <ui-skeleton class="hidden lg:block" variant="block" height="300px" />
        </div>
      }
      }
    </div>
  `,
  styles: `
    .sit {
      display: inline-flex;
      align-items: center;
      gap: var(--sp-2);
      min-height: 36px;
      padding: var(--sp-1) var(--sp-3);
      border-radius: var(--r-full);
      background: var(--c-primary-50);
      color: var(--c-ink);
      font-size: var(--fs-caption);
      line-height: var(--lh-caption);
      font-weight: 600;
    }
    @media (min-width: 1024px) {
      .replybox {
        position: sticky;
        top: calc(var(--banner-h) + var(--header-h) + var(--sp-6));
      }
    }
  `,
})
export class PostPage {
  private readonly api = inject(ForumApi);
  private readonly session = inject(SessionStore);
  private readonly metaStore = inject(MetaStore);
  private readonly toast = inject(ToastService);
  private readonly titleService = inject(Title);
  private readonly clock = inject(ClockService);
  private readonly injector = inject(Injector);
  private readonly forumState = inject(ForumState);
  protected readonly vocab = inject(VocabService);

  /** Route param :id */
  readonly id = input<string>('');

  protected readonly copy = POST_COPY;
  protected readonly forumCopy = FORUM_COPY;
  protected readonly moderation = MODERATION_NOTICE;
  protected readonly fix = typo;
  protected readonly age = ageBandLabel;
  protected readonly persona = this.session.persona;

  protected readonly post = signal<PostDto | null>(null);
  protected readonly notFound = signal(false);
  protected readonly replies = computed(() => this.post()?.replies ?? []);
  protected readonly freshIds = signal<ReadonlySet<number>>(new Set());
  protected readonly topic = computed(() => {
    const t = this.post()?.topic;
    return this.metaStore.forumTopics().find((x) => x.id === t) ?? null;
  });

  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);

  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  private readonly replyField = viewChild<ElementRef<HTMLTextAreaElement>>('replyField');

  constructor() {
    effect(() => {
      const id = Number(this.id());
      untracked(() => this.load(id));
    });
  }

  private load(id: number): void {
    this.post.set(null);
    this.notFound.set(false);
    this.freshIds.set(new Set());
    if (!Number.isFinite(id) || id <= 0) {
      this.notFound.set(true);
      return;
    }
    combineLatest([this.api.post(id), timer(300)]).subscribe({
      next: ([p]) => {
        this.post.set(p);
        this.titleService.setTitle(`${typo(p.title)} · ${BRAND.name}`);
      },
      error: (e: unknown) => {
        if (e instanceof HttpErrorResponse && e.status === 404) this.notFound.set(true);
      },
    });
  }

  // ------------------------------------------------------------------ likes

  protected likePost(liked: boolean): void {
    const p = this.post();
    if (!p) return;
    this.post.set(optimisticLike(p, liked));
    this.api.likePost(p.id).subscribe({
      next: (res) => {
        this.post.update((cur) => (cur ? { ...cur, ...res } : cur));
        this.forumState.patchPost(p.id, res);
      },
      error: () => {
        this.post.update((cur) => (cur ? optimisticLike(cur, !liked) : cur));
        this.toast.show(this.copy.likeError, { tone: 'watch', icon: 'heart-crack' });
      },
    });
  }

  protected likeReply(reply: ReplyDto, liked: boolean): void {
    if (reply.id < 0) return;
    this.patchReply(reply.id, (r) => optimisticLike(r, liked));
    this.api.likeReply(reply.id).subscribe({
      next: (res) => this.patchReply(reply.id, (r) => ({ ...r, ...res })),
      error: () => {
        this.patchReply(reply.id, (r) => optimisticLike(r, !liked));
        this.toast.show(this.copy.likeError, { tone: 'watch', icon: 'heart-crack' });
      },
    });
  }

  private patchReply(id: number, fn: (r: ReplyDto) => ReplyDto): void {
    this.post.update((p) => (p ? { ...p, replies: p.replies.map((r) => (r.id === id ? fn(r) : r)) } : p));
  }

  // ------------------------------------------------------------------ reply

  protected onDraft(value: string): void {
    this.draft.set(value);
    if (this.error()) this.error.set(null);
  }

  protected send(event: Event): void {
    event.preventDefault();
    const p = this.post();
    const me = this.persona();
    const text = this.draft().trim();
    if (!p || this.sending()) return;
    if (!text) {
      this.error.set(this.copy.emptyReply);
      this.replyField()?.nativeElement.focus();
      return;
    }

    // Optimistic: the reply appears at once, as the current persona.
    const tempId = -++pendingSeq;
    const temp: ReplyDto = {
      id: tempId,
      author: {
        name: me?.firstName ?? '',
        badge: badgeFor(me?.audience),
        roleLabel: publicRole(me?.roleLabel),
        avatarSeed: me?.avatarSeed ?? '',
      },
      text,
      likes: 0,
      likedByMe: false,
      validatedByPro: me?.audience === 'referent',
      createdOn: this.clock.nowIso(),
    };
    this.addReply(temp);
    this.draft.set('');
    this.error.set(null);
    this.sending.set(true);

    this.api.reply(p.id, { text }).subscribe({
      next: (saved) => {
        this.sending.set(false);
        this.post.update((cur) =>
          cur ? { ...cur, replies: cur.replies.map((r) => (r.id === tempId ? saved : r)), replyCount: cur.replyCount + 1 } : cur,
        );
        this.freshIds.update((s) => new Set([...s, saved.id]));
        this.forumState.patchPost(p.id, { replies: (p.replyCount ?? 0) + 1 });
        this.toast.success(this.copy.sent);
      },
      error: (e: unknown) => {
        this.sending.set(false);
        this.post.update((cur) => (cur ? { ...cur, replies: cur.replies.filter((r) => r.id !== tempId) } : cur));
        this.freshIds.update((s) => new Set([...s].filter((x) => x !== tempId)));
        this.draft.set(text);
        const problem = e instanceof HttpErrorResponse ? (e.error as ProblemDetails | null) : null;
        this.error.set(problem?.detail ?? this.copy.replyError);
      },
    });
  }

  private addReply(reply: ReplyDto): void {
    this.post.update((cur) => (cur ? { ...cur, replies: [...cur.replies, reply] } : cur));
    this.freshIds.update((s) => new Set([...s, reply.id]));
    afterNextRender(
      () => {
        const el = this.list()?.nativeElement.querySelector(`[data-reply="${reply.id}"]`);
        if (!el) return;
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        springUp(el);
      },
      { injector: this.injector },
    );
  }
}

function badgeFor(audience: string | undefined): AuthorBadge {
  return audience === 'parent' ? 'parent' : 'pro';
}
