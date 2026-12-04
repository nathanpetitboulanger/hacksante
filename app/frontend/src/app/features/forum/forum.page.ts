import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, debounceTime, distinctUntilChanged, map, of, switchMap, tap, timer } from 'rxjs';
import { ForumApi } from '../../core/api/forum.api';
import { ForumSort, PostSummaryDto } from '../../core/api/models';
import { MetaStore } from '../../core/meta.store';
import { staggerIn } from '../../core/motion';
import { SessionStore } from '../../core/session.store';
import { ButtonComponent } from '../../ui/button.component';
import { ChipComponent } from '../../ui/chip.component';
import { EmptyComponent } from '../../ui/empty.component';
import { IconComponent } from '../../ui/icon.component';
import { SegmentedComponent, SegmentOption } from '../../ui/segmented.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { ToastService } from '../../ui/toast/toast.service';
import { FORUM_COPY, MODERATION_NOTICE } from './forum.copy';
import { optimisticLike } from './forum.shared';
import { ForumState } from './forum.state';
import { PostCardComponent } from './post-card.component';

interface FeedQuery {
  sort: ForumSort;
  topic: string | null;
  q: string;
  childId: string | null;
}

/** /entraide: the feed (SPEC §4.8). Pour vous · Les plus utiles · Récents, 8 topics, search. */
@Component({
  selector: 'app-forum-page',
  standalone: true,
  imports: [
    RouterLink,
    ButtonComponent,
    ChipComponent,
    EmptyComponent,
    IconComponent,
    SegmentedComponent,
    SkeletonComponent,
    PostCardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="content-wrap animate-rise-in py-6 md:py-10">
      <div class="lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section class="min-w-0" aria-labelledby="forum-title">
          <!-- Title -->
          <div class="mb-5 flex items-end justify-between gap-4">
            <div class="min-w-0">
              <h1 id="forum-title" class="t-display">{{ copy.title }}</h1>
              <p class="mt-1 text-body-lg text-ink-2">{{ copy.lead }}</p>
            </div>
            <ui-button class="hidden md:inline-flex lg:hidden" icon="square-pen" link="/entraide/nouveau">{{ copy.ask }}</ui-button>
          </div>

          <!-- Search -->
          <label class="search group relative mb-4 flex items-center">
            <span class="sr-only">{{ copy.searchLabel }}</span>
            <ui-icon name="search" [size]="22" class="pointer-events-none absolute left-4 text-ink-2" />
            <input
              #searchInput
              type="search"
              enterkeyhint="search"
              autocomplete="off"
              class="min-h-touch w-full rounded-full border border-border bg-surface pl-12 pr-12 text-body text-ink shadow-1 outline-none transition-[border-color,box-shadow] duration-fast placeholder:text-ink-3 focus:border-primary-500 focus:shadow-2"
              [placeholder]="copy.searchPlaceholder"
              [value]="state.search()"
              (input)="onSearch($any($event.target).value)"
              (keydown.escape)="clearSearch()"
            />
            @if (state.search()) {
              <button
                type="button"
                class="press absolute right-1 inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink"
                [attr.aria-label]="copy.searchClear"
                (click)="clearSearch()"
              >
                <ui-icon name="x" [size]="20" />
              </button>
            }
          </label>

          <!-- Sort -->
          <ui-segmented class="sort-seg mb-2" [label]="copy.sortLabel" [options]="sortOptions()" [value]="sort()" (valueChange)="setSort($any($event))" />
          <p class="mb-4 flex items-center gap-1.5 px-1 text-caption text-ink-2" aria-live="polite">
            @if (sort() === 'foryou') {
              <ui-icon name="sparkles" [size]="16" class="text-accent-ink" />
            }
            {{ sortHint() }}
          </p>

          <!-- Topics -->
          <div
            role="radiogroup"
            [attr.aria-label]="copy.topicsLabel"
            class="scrollbar-none -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
          >
            <ui-chip class="shrink-0" mode="radio" [toggle]="false" icon="layers" [selected]="!state.topic()" (click)="setTopic(null)">
              <span class="whitespace-nowrap">{{ copy.allTopics }}</span>
            </ui-chip>
            @for (t of topics(); track t.id) {
              <ui-chip class="shrink-0" mode="radio" [toggle]="false" [icon]="t.icon ?? 'message-circle'" [selected]="state.topic() === t.id" (click)="setTopic(t.id)">
                <span class="whitespace-nowrap">{{ t.label }}</span>
              </ui-chip>
            }
          </div>

          <!-- Feed -->
          @if (posts(); as list) {
            @if (list.length) {
              <p class="sr-only" aria-live="polite">{{ copy.count(list.length) }}</p>
              <ul #feed role="list" class="flex flex-col gap-4 transition-opacity duration-base" [class.opacity-60]="loading()" [attr.aria-busy]="loading()">
                @for (p of list; track p.id) {
                  <li>
                    <app-post-card [post]="p" [showReason]="sort() === 'foryou'" (like)="like(p, $event)" />
                  </li>
                }
              </ul>
            } @else {
              <div class="rounded-lg border border-dashed border-border bg-surface">
                <ui-empty
                  icon="message-circle-heart"
                  [title]="emptyTitle()"
                  [text]="copy.emptyText"
                  [actionLabel]="copy.emptyAction"
                  actionIcon="square-pen"
                  (action)="askFromSearch()"
                />
              </div>
            }
          } @else {
            <ul role="list" class="flex flex-col gap-4" aria-hidden="true">
              @for (i of [0, 1, 2]; track i) {
                <li class="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-1 md:p-5">
                  <div class="flex items-center gap-3">
                    <ui-skeleton variant="circle" width="40px" />
                    <ui-skeleton class="flex-1" [lines]="2" width="50%" />
                  </div>
                  <ui-skeleton height="22px" width="85%" variant="block" />
                  <ui-skeleton [lines]="3" />
                  <ui-skeleton variant="block" height="64px" />
                </li>
              }
            </ul>
          }
        </section>

        <!-- Desktop aside -->
        <aside class="hidden lg:block" aria-label="Participer">
          <div class="aside flex flex-col gap-4">
            <div class="hero-glow rounded-lg border border-border p-5 shadow-1">
              <span class="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary-100 text-primary-700">
                <ui-icon name="message-circle-heart" [size]="26" />
              </span>
              <h2 class="mb-1 text-body-lg font-bold">{{ copy.aside.askTitle }}</h2>
              <p class="mb-4 text-body text-ink-2">{{ copy.aside.askText }}</p>
              <ui-button [block]="true" icon="square-pen" link="/entraide/nouveau">{{ copy.ask }}</ui-button>
              <p class="mt-4 flex gap-2 text-caption text-ink-2">
                <ui-icon name="shield-check" [size]="18" class="text-primary-700" />
                <span>{{ moderation }}</span>
              </p>
            </div>
            <div class="rounded-lg border border-border bg-surface-2 p-5">
              <h2 class="mb-1 flex items-center gap-2 text-body font-bold">
                <ui-icon name="layers" [size]="20" class="text-primary-700" />
                {{ copy.aside.sourceTitle }}
              </h2>
              <p class="text-body text-ink-2">{{ copy.aside.sourceText }}</p>
            </div>
          </div>
        </aside>
      </div>
    </div>

    <!-- Mobile: ask button in the thumb zone (the empty state carries its own) -->
    @if (posts()?.length !== 0) {
    <a
      routerLink="/entraide/nouveau"
      [queryParams]="{ theme: state.topic() }"
      class="fab press fixed right-4 z-[15] inline-flex min-h-touch items-center gap-2 rounded-full bg-primary-700 pl-4 pr-5 text-body font-bold text-on-primary shadow-3 md:hidden"
    >
      <ui-icon name="square-pen" [size]="20" />
      {{ copy.ask }}
    </a>
    }
  `,
  styles: `
    .fab {
      bottom: calc(var(--nav-h) + var(--sp-4) + env(safe-area-inset-bottom));
      animation: relais-rise-in var(--d-slow) var(--e-standard) both;
      animation-delay: var(--d-base);
    }
    .aside {
      position: sticky;
      top: calc(var(--banner-h) + var(--header-h) + var(--sp-6));
    }
    /* Phones: keep « Les plus utiles » whole (three equal thirds of 358 px). */
    @media (max-width: 479px) {
      :host ::ng-deep .sort-seg [role='radio'] {
        padding-inline: 2px;
        letter-spacing: -0.01em;
      }
    }
    .search input::-webkit-search-cancel-button {
      display: none;
    }
  `,
})
export class ForumPage {
  private readonly api = inject(ForumApi);
  private readonly session = inject(SessionStore);
  private readonly metaStore = inject(MetaStore);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  protected readonly state = inject(ForumState);

  protected readonly copy = FORUM_COPY;
  protected readonly moderation = MODERATION_NOTICE;
  protected readonly topics = this.metaStore.forumTopics;

  private readonly child = this.session.selectedChild;
  private readonly feed = viewChild<ElementRef<HTMLElement>>('feed');

  protected readonly sort = computed<ForumSort>(() => {
    const s = this.state.sort();
    if (s === 'foryou' && !this.child()) return 'top';
    return s ?? (this.child() ? 'foryou' : 'top');
  });

  protected readonly sortOptions = computed<SegmentOption[]>(() => [
    ...(this.child() ? [{ value: 'foryou', label: this.copy.sorts.foryou }] : []),
    { value: 'top', label: this.copy.sorts.top },
    { value: 'recent', label: this.copy.sorts.recent },
  ]);

  protected readonly sortHint = computed(() => this.copy.sortHint[this.sort()](this.child()?.firstName ?? ''));

  private readonly q = toSignal(
    toObservable(this.state.search).pipe(
      map((v) => v.trim()),
      debounceTime(280),
      distinctUntilChanged(),
    ),
    { initialValue: this.state.search().trim() },
  );

  private readonly query = computed<FeedQuery>(() => ({
    sort: this.sort(),
    topic: this.state.topic(),
    q: this.q(),
    childId: this.child()?.id ?? null,
  }));

  protected readonly posts = signal<PostSummaryDto[] | null>(null);
  protected readonly loading = signal(false);

  protected readonly emptyTitle = computed(() =>
    this.q() ? `${this.copy.emptySearchFor(this.q())} ${this.copy.emptyTitle}` : this.copy.emptyTitle,
  );

  constructor() {
    this.state.claim(this.session.personaId());
    // The saved vocabulary is part of the key: the "Pour vous" reasons are worded by the server.
    toObservable(computed(() => ({ query: this.query(), vocab: this.session.settingsVersion() })))
      .pipe(
        map(({ query, vocab }) => ({ query, key: JSON.stringify([this.session.personaId(), query, vocab]) })),
        distinctUntilChanged((a, b) => a.key === b.key),
        tap(({ key }) => {
          const cached = this.state.cache;
          if (cached?.key === key) this.posts.set(cached.posts);
          this.loading.set(true);
        }),
        switchMap(({ query, key }) => {
          const first = this.posts() === null;
          return combineLatest([
            this.api.posts({
              sort: query.sort,
              topic: query.topic ?? undefined,
              q: query.q || undefined,
              childId: query.sort === 'foryou' ? (query.childId ?? undefined) : undefined,
            }),
            // Skeletons stay at least 300 ms on the first load (SPEC §7.6).
            timer(first ? 300 : 0),
          ]).pipe(
            map(([posts]) => ({ posts, key })),
            catchError(() => of({ posts: null, key })),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ posts, key }) => {
        this.loading.set(false);
        if (posts === null) {
          // Connection toast comes from the interceptor; keep what is on screen.
          if (this.posts() === null) this.posts.set([]);
          return;
        }
        const changed = this.state.cache?.key !== key;
        this.state.cache = { key, posts };
        this.posts.set(posts);
        if (changed) this.animateFeed();
      });
  }

  protected setSort(value: ForumSort): void {
    this.state.sort.set(value);
  }

  protected setTopic(topic: string | null): void {
    this.state.topic.set(topic);
  }

  protected onSearch(value: string): void {
    this.state.search.set(value);
  }

  protected clearSearch(): void {
    this.state.search.set('');
  }

  protected askFromSearch(): void {
    const topic = this.state.topic();
    void this.router.navigate(['/entraide/nouveau'], {
      queryParams: { titre: this.q() || null, theme: topic },
    });
  }

  protected like(post: PostSummaryDto, liked: boolean): void {
    this.patch(post.id, (p) => optimisticLike(p, liked));
    this.api.likePost(post.id).subscribe({
      next: (res) => this.patch(post.id, (p) => ({ ...p, likes: res.likes, likedByMe: res.likedByMe })),
      error: () => {
        this.patch(post.id, (p) => optimisticLike(p, !liked));
        this.toast.show(this.copy.likeError, { tone: 'watch', icon: 'heart-crack' });
      },
    });
  }

  private patch(id: number, fn: (p: PostSummaryDto) => PostSummaryDto): void {
    this.posts.update((list) => list?.map((p) => (p.id === id ? fn(p) : p)) ?? list);
    const updated = this.posts()?.find((p) => p.id === id);
    if (updated) this.state.patchPost(id, { likes: updated.likes, likedByMe: updated.likedByMe });
  }

  private animateFeed(): void {
    afterNextRender(
      () => {
        const el = this.feed()?.nativeElement;
        if (el) staggerIn(Array.from(el.children).slice(0, 6), 0.05);
      },
      { injector: this.injector },
    );
  }
}
