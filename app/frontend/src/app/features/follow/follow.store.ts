import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Observable, Subscription, catchError, forkJoin, map, of, switchMap, timer } from 'rxjs';
import { ChildrenApi } from '../../core/api/children.api';
import { FeedbackApi } from '../../core/api/feedback.api';
import { MemoryApi } from '../../core/api/memory.api';
import {
  BriefDto,
  CalendarDto,
  ChildProfileDto,
  EpisodeDraftDto,
  EpisodeSource,
  EpisodeDto,
  FeedbackDto,
  InsightsDto,
  InsightsKpisDto,
  MemoryKind,
  MemoryNoteDto,
  PendingEpisodeDto,
} from '../../core/api/models';
import { SessionStore } from '../../core/session.store';

/** Minimum skeleton time, so loading never flickers (SPEC §7.6). */
const MIN_SKELETON_MS = 300;

export type LoadState = 'loading' | 'ready' | 'error';

/** Headline figures come from the DITEP journal only; home and app episodes are separate lines. */
export interface KpiScopes {
  ditep: InsightsKpisDto | null;
  home: InsightsKpisDto | null;
  app: InsightsKpisDto | null;
}

interface Bundle {
  profile: ChildProfileDto;
  brief: BriefDto | null;
  insights: InsightsDto | null;
  /** KPIs per scope: the DITEP journal (Excel), home (family), noted with Relais (app). */
  scopes: KpiScopes;
  episodes: EpisodeDto[];
  memory: MemoryNoteDto[];
  feedbacks: FeedbackDto[];
  /** Referent only: episodes noted in the app, waiting for review (P1-4). */
  pending: PendingEpisodeDto[];
}

/**
 * Data of the Suivi page for the selected child (provided by FollowPage).
 * Loads everything at once so switching tabs is instant, refetches when the child changes or
 * a vocabulary change is saved (session.settingsVersion: server-built sentences and the expert
 * `pro` fields follow the persona's saved level). Old content stays on screen while a refetch runs.
 */
@Injectable()
export class FollowStore {
  private readonly children = inject(ChildrenApi);
  private readonly memoryApi = inject(MemoryApi);
  private readonly feedbackApi = inject(FeedbackApi);
  private readonly session = inject(SessionStore);

  readonly childId = computed(() => this.session.selectedChild()?.id ?? null);
  readonly audience = this.session.audience;
  readonly isTransport = computed(() => this.audience() === 'transport');
  readonly isReferent = computed(() => this.audience() === 'referent');

  private readonly _state = signal<LoadState>('loading');
  private readonly _bundle = signal<Bundle | null>(null);
  private readonly _calendars = signal<Record<string, CalendarDto>>({});
  private readonly _calendarLoading = signal<string | null>(null);

  readonly state = this._state.asReadonly();
  readonly profile = computed(() => this._bundle()?.profile ?? null);
  readonly brief = computed(() => this._bundle()?.brief ?? null);
  readonly insights = computed(() => this._bundle()?.insights ?? null);
  readonly scopes = computed<KpiScopes>(() => this._bundle()?.scopes ?? { ditep: null, home: null, app: null });
  readonly episodes = computed(() => this._bundle()?.episodes ?? []);
  readonly memory = computed(() => this._bundle()?.memory ?? []);
  readonly feedbacks = computed(() => this._bundle()?.feedbacks ?? []);
  readonly pending = computed(() => this._bundle()?.pending ?? []);
  readonly calendars = this._calendars.asReadonly();
  readonly calendarLoading = this._calendarLoading.asReadonly();

  /** Child first name, from the profile or the session summary. */
  readonly firstName = computed(() => this.profile()?.firstName ?? this.session.selectedChild()?.firstName ?? '');

  private sub: Subscription | null = null;
  private loadedFor: string | null = null;

  constructor() {
    effect(() => {
      const id = this.childId();
      this.session.settingsVersion();
      untracked(() => this.load(id));
    });
    inject(DestroyRef).onDestroy(() => this.sub?.unsubscribe());
  }

  reload(): void {
    this.load(this.childId(), true);
  }

  private load(id: string | null, force = false): void {
    this.sub?.unsubscribe();
    if (!id) {
      this._bundle.set(null);
      this._state.set('ready');
      return;
    }
    const sameChild = this.loadedFor === id && this._bundle() !== null;
    if (!sameChild || force) {
      if (!sameChild) {
        this._bundle.set(null);
        this._calendars.set({});
      }
      this._state.set('loading');
    }
    const started = performance.now();
    this.sub = this.fetch(id)
      .pipe(
        switchMap((bundle) => {
          const wait = Math.max(0, MIN_SKELETON_MS - (performance.now() - started));
          return sameChild ? of(bundle) : timer(wait).pipe(map(() => bundle));
        }),
      )
      .subscribe({
        next: (bundle) => {
          this.loadedFor = id;
          this._bundle.set(bundle);
          this._state.set('ready');
          // Calendars carry server-built labels too: drop them so the open month refetches.
          if (sameChild) this._calendars.set({});
        },
        error: () => this._state.set(this._bundle() ? 'ready' : 'error'),
      });
  }

  private fetch(id: string): Observable<Bundle> {
    const soft = <T>(call: Observable<T>, fallback: T): Observable<T> => call.pipe(catchError(() => of(fallback)));
    return forkJoin({
      profile: this.children.profile(id),
      brief: soft<BriefDto | null>(this.children.brief(id), null),
      insights: soft<InsightsDto | null>(this.children.insights(id), null),
      scopes: forkJoin({
        ditep: this.kpis(id, 'EXCEL'),
        home: this.kpis(id, 'FAMILLE'),
        app: this.kpis(id, 'APP'),
      }),
      episodes: soft(this.children.episodes(id), [] as EpisodeDto[]),
      memory: soft(this.memoryApi.list(id), [] as MemoryNoteDto[]),
      feedbacks: this.isReferent() || this.audience() === 'parent' ? soft(this.feedbackApi.list(id, 14), [] as FeedbackDto[]) : of([]),
      pending: this.isReferent() ? soft(this.children.pendingEpisodes(id), [] as PendingEpisodeDto[]) : of([] as PendingEpisodeDto[]),
    });
  }

  private kpis(id: string, source: EpisodeSource): Observable<InsightsKpisDto | null> {
    return this.children.insights(id, source).pipe(
      map((i) => i.kpis),
      catchError(() => of(null)),
    );
  }

  // ------------------------------------------------------------- calendar

  loadCalendar(month: string): void {
    const id = this.childId();
    if (!id || this._calendars()[month] || this._calendarLoading() === month) return;
    this._calendarLoading.set(month);
    this.children.calendar(id, month).subscribe({
      next: (cal) => {
        this._calendars.update((all) => ({ ...all, [month]: cal }));
        this._calendarLoading.set(null);
      },
      error: () => this._calendarLoading.set(null),
    });
  }

  // ------------------------------------------------------------- review (referent, P1-4)

  /**
   * « Valider » (no draft) or « Corriger » then validate (draft). The reviewed episode replaces its
   * old version in Histoire and leaves « À relire ». A correction changes the statistics, so the
   * rest of the page refetches quietly (old content stays on screen).
   */
  review(item: PendingEpisodeDto, corrected?: EpisodeDraftDto): Observable<EpisodeDto> {
    const id = this.childId()!;
    return this.children.reviewEpisode(item.episode.id, corrected).pipe(
      map((episode) => {
        this._bundle.update((b) =>
          b
            ? {
                ...b,
                pending: b.pending.filter((p) => p.episode.id !== episode.id),
                episodes: b.episodes.map((e) => (e.id === episode.id ? episode : e)),
              }
            : b,
        );
        if (corrected) this.load(id);
        return episode;
      }),
    );
  }

  // ------------------------------------------------------------- memory

  addNote(text: string, kind?: MemoryKind, pinned = false): Observable<MemoryNoteDto> {
    const id = this.childId()!;
    return this.memoryApi.add(id, { text, kind, pinned }).pipe(
      map((note) => {
        this.patchMemory((list) => [note, ...list]);
        return note;
      }),
    );
  }

  togglePin(note: MemoryNoteDto): void {
    const id = this.childId();
    if (!id) return;
    const pinned = !note.pinned;
    this.patchMemory((list) => list.map((n) => (n.id === note.id ? { ...n, pinned } : n)));
    this.memoryApi.update(id, note.id, { pinned }).subscribe({
      error: () => this.patchMemory((list) => list.map((n) => (n.id === note.id ? { ...n, pinned: note.pinned } : n))),
    });
  }

  removeNote(note: MemoryNoteDto): Observable<void> {
    const id = this.childId()!;
    const before = this.memory();
    this.patchMemory((list) => list.filter((n) => n.id !== note.id));
    return this.memoryApi.remove(id, note.id).pipe(
      catchError((e) => {
        this.patchMemory(() => before);
        throw e;
      }),
    );
  }

  private patchMemory(fn: (list: MemoryNoteDto[]) => MemoryNoteDto[]): void {
    this._bundle.update((b) => (b ? { ...b, memory: fn(b.memory) } : b));
  }
}
