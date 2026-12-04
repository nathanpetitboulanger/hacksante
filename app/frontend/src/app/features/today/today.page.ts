import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { combineLatest, filter, of, switchMap } from 'rxjs';
import { ChildrenApi } from '../../core/api/children.api';
import { BriefDto, DayDto, EpisodeDto } from '../../core/api/models';
import { ClockService } from '../../core/clock.service';
import { MetaStore } from '../../core/meta.store';
import { lowerFirst, typo } from '../../core/fr';
import { SessionStore } from '../../core/session.store';
import { VocabService } from '../../core/vocab.service';
import { ButtonComponent } from '../../ui/button.component';
import { CardComponent } from '../../ui/card.component';
import { EvidenceComponent } from '../../ui/evidence.component';
import { IconComponent } from '../../ui/icon.component';
import { PillComponent } from '../../ui/pill.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { AssistantPanelService } from '../../core/assistant-panel.service';
import { HelpApi } from '../../core/api/help.api';
import { BriefCardComponent } from './brief-card.component';
import { DayCardComponent } from './day-card.component';
import { ShareSheetComponent } from './share-sheet.component';
import { TODAY_COPY } from './today.copy';
import { LOADING, Load, dataOf, episodeSentences, evidenceLines, homeSentences, load, todayWhen } from './today.data';

interface TodayState {
  day: Load<DayDto>;
  brief: Load<BriefDto>;
}
const INITIAL: TodayState = { day: LOADING, brief: LOADING };

/**
 * Aujourd'hui (SPEC §4.2, §4.5, §9 steps 2–4): greeting, "Aujourd'hui au DITEP", the day
 * ribbon, "Les 5 choses à savoir", the tip, the evening feedback entry and shortcuts.
 * Mobile: one column in that order. ≥ 1024 px: the brief and the tip move to a right column.
 */
@Component({
  selector: 'app-today-page',
  standalone: true,
  imports: [
    RouterLink,
    BriefCardComponent,
    ButtonComponent,
    CardComponent,
    DayCardComponent,
    EvidenceComponent,
    IconComponent,
    PillComponent,
    ShareSheetComponent,
    SkeletonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './today.page.html',
  styles: `
    .hero { animation: relais-rise-in var(--d-base) var(--e-standard) both; }
    .ep-card { animation: relais-rise-in var(--d-slow) var(--e-standard) 80ms both; }
    .cta { background-image: radial-gradient(130% 140% at 100% 0%, color-mix(in srgb, var(--c-primary-500) 55%, transparent) 0%, transparent 60%); }
    .cta:hover .cta-arrow { transform: translateX(3px); }
    .cta-arrow { transition: transform var(--d-fast) var(--e-standard); }
    .share-cta { transition: box-shadow var(--d-base) var(--e-standard), background-color var(--d-fast) var(--e-standard); animation: relais-rise-in var(--d-base) var(--e-standard) 600ms both; }
    .share-cta:hover { box-shadow: var(--sh-2); }
    .share-cta:hover .share-arrow { transform: translateX(3px); }
    .share-arrow { transition: transform var(--d-fast) var(--e-standard); }
  `,
})
export class TodayPage {
  private readonly api = inject(ChildrenApi);
  private readonly session = inject(SessionStore);
  private readonly meta = inject(MetaStore);
  protected readonly clock = inject(ClockService);
  protected readonly vocab = inject(VocabService);
  protected readonly copy = TODAY_COPY;

  protected readonly child = this.session.selectedChild;
  protected readonly persona = this.session.persona;
  protected readonly isParent = computed(() => this.session.audience() === 'parent');
  protected readonly isTransport = computed(() => this.session.audience() === 'transport');
  private readonly reload = signal(0);
  protected readonly shareOpen = signal(false);
  /** Phone-only « Je veux de l’aide »: opens the shell assistant in help mode. */
  protected readonly assistant = inject(AssistantPanelService);
  private readonly helpApi = inject(HelpApi);
  /** Phones show « Je veux de l’aide »: warm the model now so the first sentence gets a fast spoken reply. */
  private readonly primeHelp = effect(() => {
    const id = this.child()?.id;
    if (!id || !window.matchMedia('(max-width: 767.98px)').matches) return;
    untracked(() => this.helpApi.prime(id).subscribe({ error: () => undefined }));
  });

  private readonly request = computed(() => ({
    id: this.child()?.id ?? null,
    n: this.reload(),
    v: this.session.settingsVersion(),
  }));
  private shown: { id: string | null; n: number } | null = null;
  private readonly state = toSignal(
    toObservable(this.request).pipe(
      switchMap(({ id, n }) => {
        if (!id) return of(INITIAL);
        // Only the vocabulary changed: keep the page on screen and swap in the new wording.
        const soft = this.shown?.id === id && this.shown.n === n;
        this.shown = { id, n };
        const both = combineLatest({ day: load(this.api.day(id), soft ? 0 : 300), brief: load(this.api.brief(id), soft ? 0 : 300) });
        return soft ? both.pipe(filter((s) => s.day.status === 'ready' && s.brief.status === 'ready')) : both;
      }),
    ),
    { initialValue: INITIAL },
  );
  protected readonly dayState = computed(() => this.state().day);
  protected readonly briefState = computed(() => this.state().brief);
  protected readonly day = computed(() => dataOf(this.dayState()));
  protected readonly brief = computed(() => dataOf(this.briefState()));

  // ------------------------------------------------------------------ hero

  protected readonly dateLabel = computed(() => {
    const now = this.clock.now();
    return `${this.clock.dayLabel(this.clock.today())} · ${this.clock.time(`${now.getHours()}:${now.getMinutes()}`)}`;
  });
  protected readonly greeting = computed(() => TODAY_COPY.greeting(this.clock.greeting(), this.persona()?.firstName ?? ''));
  protected readonly lead = computed(() => {
    const c = this.child();
    return c ? TODAY_COPY.lead(c.firstName) : TODAY_COPY.leadNoChild;
  });

  // ------------------------------------------------------- today's episodes

  /** Today's episodes from the DITEP journal (Excel) only. */
  protected readonly ditepEpisodes = computed(() => {
    const d = this.day();
    if (!d) return [];
    return d.slots.flatMap((s) => s.episodes).filter((e) => e.source === 'EXCEL');
  });
  /** Today's episodes noted in the app or by the family (Veille, Après): their own card. Never for the driver. */
  protected readonly elsewhereEpisodes = computed(() => {
    const d = this.day();
    if (!d || this.isTransport()) return [];
    return d.slots.flatMap((s) => s.episodes).filter((e) => e.source !== 'EXCEL');
  });
  /** "Ce soir à la maison", "Cet après-midi dans la voiture"; generic when they differ. */
  protected readonly elsewhereTitle = computed(() => {
    const eps = this.elsewhereEpisodes();
    const whens = new Set(eps.map((e) => todayWhen(e.slot)));
    const places = new Set(eps.map((e) => this.placeText(e)));
    const place = places.size === 1 ? [...places][0] : null;
    if (!place) return TODAY_COPY.elsewhereFallback;
    return TODAY_COPY.elsewhereTitle(whens.size === 1 ? [...whens][0] : 'Aujourd’hui', lowerFirst(place));
  });
  protected readonly elsewhereAtHome = computed(() => this.elsewhereEpisodes().every((e) => e.place?.icon === 'house'));
  protected readonly ditepClosed = computed(() => {
    const c = this.day()?.calendar;
    if (!c || c.status === 'OUVERT') return null;
    return c.reason ?? (c.status === 'WEEKEND' ? 'c’est le week-end' : 'vacances');
  });

  private placeText(e: EpisodeDto): string | null {
    return e.place ? (this.meta.place(e.place.code)?.simple ?? e.place.label) : null;
  }

  protected sentence(e: EpisodeDto) {
    return episodeSentences(e, this.placeText(e), this.child()?.sex);
  }

  protected homeSentence(e: EpisodeDto) {
    return homeSentences(e, this.child()?.sex, this.persona()?.firstName);
  }

  // ------------------------------------------------------------ feedback

  protected readonly feedbackDone = computed(() => !!this.day()?.slots.some((s) => s.feedback));
  protected readonly tipLines = computed(() => evidenceLines(typo(this.day()?.tip?.why)));
  protected readonly tipText = computed(() => typo(this.day()?.tip?.text));

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }
}
