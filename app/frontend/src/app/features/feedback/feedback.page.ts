import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, of, switchMap } from 'rxjs';
import { ChildrenApi } from '../../core/api/children.api';
import { FeedbackApi } from '../../core/api/feedback.api';
import { MemoryApi } from '../../core/api/memory.api';
import {
  Code,
  DayDto,
  FeedbackDto,
  FeedbackResultDto,
  LowMoment,
  Mood,
  SleepQuality,
  SlotId,
} from '../../core/api/models';
import { ClockService } from '../../core/clock.service';
import { NNBSP, lowerFirst, typo } from '../../core/fr';
import { MetaStore } from '../../core/meta.store';
import { SessionStore } from '../../core/session.store';
import { VocabService } from '../../core/vocab.service';
import { ButtonComponent } from '../../ui/button.component';
import { ChipComponent } from '../../ui/chip.component';
import { EmptyComponent } from '../../ui/empty.component';
import { EvidenceComponent } from '../../ui/evidence.component';
import { IconComponent } from '../../ui/icon.component';
import { ProgressDotsComponent } from '../../ui/progress-dots.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { ToastService } from '../../ui/toast/toast.service';
import { DayCardComponent } from '../today/day-card.component';
import { LOADING, Load, dataOf, evidenceLines, load } from '../today/today.data';
import { FEEDBACK_COPY } from './feedback.copy';
import { MoodFaceComponent } from './mood-face.component';

type Step = 1 | 2 | 3 | 4 | 'result';
const TOTAL = 4;
const MOODS: Mood[] = [1, 2, 3, 4, 5];
const MOOD_TONE: Record<Mood, string> = {
  1: 'bg-calm-soft text-calm-ink border-calm',
  2: 'bg-calm-soft text-calm-ink border-calm',
  3: 'bg-surface-2 text-ink border-ink-2',
  4: 'bg-watch-soft text-watch-ink border-watch',
  5: 'bg-tension-soft text-tension-ink border-tension',
};
/** Slots a parent can mark as tired (the night is the sleep question). */
const DAY_SLOTS: SlotId[] = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8'];

interface Context {
  feedbacks: Load<FeedbackDto[]>;
}

/**
 * Retour du soir (SPEC §4.4, demo §9 step 9): four questions, one per screen, big targets,
 * auto-advance on single answers (≤ 8 taps), then the result: check mark, thanks from the
 * API, the ribbon with tonight's tired marks, the tip for tomorrow and the memory proposal.
 */
@Component({
  selector: 'app-feedback-page',
  standalone: true,
  imports: [
    RouterLink,
    ButtonComponent,
    ChipComponent,
    DayCardComponent,
    EmptyComponent,
    EvidenceComponent,
    IconComponent,
    MoodFaceComponent,
    ProgressDotsComponent,
    SkeletonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './feedback.page.html',
  styleUrl: './feedback.page.css',
})
export class FeedbackPage {
  private readonly children = inject(ChildrenApi);
  private readonly feedbackApi = inject(FeedbackApi);
  private readonly memoryApi = inject(MemoryApi);
  private readonly session = inject(SessionStore);
  private readonly meta = inject(MetaStore);
  private readonly clock = inject(ClockService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly vocab = inject(VocabService);
  protected readonly copy = FEEDBACK_COPY;
  protected readonly total = TOTAL;
  protected readonly moods = MOODS;

  protected readonly child = this.session.selectedChild;
  protected readonly childName = computed(() => this.child()?.firstName ?? '');
  protected readonly pronouns = computed(() => this.vocab.pronouns(this.child()?.sex));
  protected readonly personaName = computed(() => this.session.persona()?.firstName ?? '');

  // ------------------------------------------------------------- data

  private readonly childId = computed(() => this.child()?.id ?? null);
  private readonly context = toSignal(
    toObservable(this.childId).pipe(
      switchMap((id) => (id ? combineLatest({ feedbacks: load(this.feedbackApi.list(id, 5)) }) : of({ feedbacks: LOADING }))),
    ),
    { initialValue: { feedbacks: LOADING } as Context },
  );
  /** File + observed triggers and strategies, for the step-3 chips (loaded in the background). */
  private readonly choices = toSignal(
    toObservable(this.childId).pipe(
      switchMap((id) =>
        id
          ? combineLatest({ profile: this.children.profile(id), insights: this.children.insights(id) }).pipe(catchError(() => of(null)))
          : of(null),
      ),
    ),
    { initialValue: null },
  );

  protected readonly loading = computed(() => this.context().feedbacks.status === 'loading');
  /** Tonight's feedback by this persona, if any. */
  protected readonly existing = computed(() => {
    const list = dataOf(this.context().feedbacks) ?? [];
    const today = this.clock.today();
    return list.find((f) => f.date === today && (!f.authorName || f.authorName === this.personaName())) ?? null;
  });
  protected readonly editing = signal(false);
  protected readonly showDone = computed(() => !!this.existing() && !this.editing() && this.step() !== 'result');

  // ------------------------------------------------------------ answers

  protected readonly step = signal<Step>(1);
  protected readonly mood = signal<Mood | null>(null);
  protected readonly tired = signal<SlotId[]>([]);
  protected readonly noTired = signal(false);
  protected readonly low = signal<LowMoment | null>(null);
  protected readonly lowSlot = signal<SlotId | null>(null);
  protected readonly tags = signal<string[]>([]);
  protected readonly helped = signal<string[]>([]);
  protected readonly note = signal('');
  protected readonly viaVoice = signal(false);
  protected readonly dictating = signal(false);
  protected readonly sleep = signal<SleepQuality | null>(null);
  protected readonly sending = signal(false);

  protected readonly stepNumber = computed(() => (this.step() === 'result' ? TOTAL : (this.step() as number)));
  protected readonly daySlots = computed(() => DAY_SLOTS.map((id) => ({ id, label: this.vocab.slotLabel(id), icon: this.vocab.slotIcon(id) })));

  protected readonly triggerChoices = computed<Code[]>(() => {
    const c = this.choices();
    const file = c?.profile.knownTriggers ?? [];
    const seen = c?.insights.byTrigger.filter((t) => t.code !== 'NON_IDENTIFIE') ?? [];
    return uniqueCodes([...file, ...seen]).slice(0, 6);
  });
  protected readonly fileTriggers = computed(() => new Set((this.choices()?.profile.knownTriggers ?? []).map((t) => t.code)));
  protected readonly helpChoices = computed<Code[]>(() => {
    const c = this.choices();
    const file = c?.profile.knownHelps ?? [];
    const worked = [...(c?.insights.strategies ?? [])]
      .filter((s) => s.helped > 0 && s.inFile !== 'avoid')
      .sort((a, b) => b.helped - a.helped || b.rate - a.rate)
      .map((s) => ({ code: s.code, label: s.label, icon: s.icon }));
    return uniqueCodes([...file, ...worked]).slice(0, 5);
  });

  protected readonly canNext = computed(() => {
    switch (this.step()) {
      case 1:
        return this.mood() !== null;
      case 2:
        return this.noTired() || this.tired().length > 0;
      case 3:
        return this.low() === 'none' || (this.low() !== null && this.lowSlot() !== null);
      case 4:
        return this.sleep() !== null;
      default:
        return false;
    }
  });

  // ------------------------------------------------------------- result

  protected readonly result = signal<FeedbackResultDto | null>(null);
  protected readonly resultDay = signal<DayDto | null>(null);
  protected readonly memoryAnswer = signal<'yes' | 'no' | null>(null);
  protected readonly tipLines = computed(() => evidenceLines(this.result()?.tomorrowTip.why ?? ''));
  /** "Pour demain : montrer la suite du programme." under the thanks. */
  protected readonly tipTeaser = computed(() => {
    const code = this.result()?.tomorrowTip.actionCode;
    return code ? `${FEEDBACK_COPY.tomorrowTitle}${NNBSP}: ${lowerFirst(this.chipLabel({ code, label: code }))}.` : '';
  });

  private dictationTimer: ReturnType<typeof setInterval> | null = null;
  private advanceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.stopDictation();
      if (this.advanceTimer) clearTimeout(this.advanceTimer);
    });
  }

  // ------------------------------------------------------------- actions

  protected moodLabel(m: Mood): string {
    return FEEDBACK_COPY.moods[m - 1];
  }
  protected moodTone(m: Mood): string {
    return MOOD_TONE[m];
  }

  protected pickMood(m: Mood): void {
    this.mood.set(m);
    this.advance(2);
  }

  protected toggleTired(id: SlotId): void {
    this.noTired.set(false);
    this.tired.update((list) => (list.includes(id) ? list.filter((s) => s !== id) : [...list, id]));
  }
  protected pickNoTired(): void {
    this.tired.set([]);
    this.noTired.set(true);
    this.advance(3);
  }

  protected pickLow(value: LowMoment): void {
    this.low.set(value);
    if (value === 'none') {
      this.lowSlot.set(null);
      this.tags.set([]);
      this.helped.set([]);
      this.advance(4);
    } else if (!this.lowSlot()) {
      // Default the moment to the first tired slot, the parent can change it.
      this.lowSlot.set(this.tired()[0] ?? null);
    }
  }
  protected toggleTag(code: string): void {
    this.tags.update((l) => (l.includes(code) ? l.filter((c) => c !== code) : [...l, code]));
  }
  protected toggleHelped(code: string): void {
    this.helped.update((l) => (l.includes(code) ? l.filter((c) => c !== code) : [...l, code]));
  }

  protected chipLabel(code: Code): string {
    return typo(this.vocab.label(code).replace(/\s*\([^)]*\)\s*$/, ''));
  }

  protected next(): void {
    const s = this.step();
    if (s === 4) return this.submit();
    if (typeof s === 'number' && this.canNext()) this.goTo((s + 1) as Step);
  }
  protected back(): void {
    const s = this.step();
    if (typeof s === 'number' && s > 1) this.goTo((s - 1) as Step);
    else void this.router.navigateByUrl('/aujourdhui');
  }

  private advance(to: Step): void {
    if (this.advanceTimer) clearTimeout(this.advanceTimer);
    this.advanceTimer = setTimeout(() => this.goTo(to), 420);
  }
  private goTo(step: Step): void {
    if (this.advanceTimer) clearTimeout(this.advanceTimer);
    this.stopDictation();
    this.step.set(step);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  }

  protected dictate(): void {
    if (this.dictating()) return this.stopDictation();
    const text = FEEDBACK_COPY.dictation(this.childName(), this.pronouns());
    this.note.set('');
    this.viaVoice.set(true);
    this.dictating.set(true);
    let i = 0;
    this.dictationTimer = setInterval(() => {
      i += 2;
      this.note.set(text.slice(0, i));
      if (i >= text.length) this.stopDictation();
    }, 28);
  }
  private stopDictation(): void {
    if (this.dictationTimer) clearInterval(this.dictationTimer);
    this.dictationTimer = null;
    this.dictating.set(false);
  }
  protected onNoteInput(value: string): void {
    this.note.set(value);
  }

  protected edit(): void {
    const f = this.existing();
    if (f) {
      this.mood.set(f.mood);
      this.tired.set(f.tiredSlots);
      this.noTired.set(f.tiredSlots.length === 0);
      this.low.set(f.lowMoment);
      this.lowSlot.set(f.lowSlot ?? null);
      this.tags.set(f.tags);
      this.helped.set(f.helped);
      this.note.set(f.note ?? '');
      this.viaVoice.set(f.viaVoice);
      this.sleep.set(f.sleep);
    }
    this.editing.set(true);
    this.goTo(1);
  }

  private submit(): void {
    const id = this.childId();
    const mood = this.mood();
    const sleep = this.sleep();
    if (!id || mood === null || sleep === null || this.sending()) return;
    this.sending.set(true);
    const low = this.low() ?? 'none';
    this.feedbackApi
      .create(id, {
        date: this.clock.today(),
        mood,
        tiredSlots: this.tired(),
        lowMoment: low,
        lowSlot: low === 'none' ? undefined : (this.lowSlot() ?? undefined),
        sleep,
        tags: low === 'none' ? [] : this.tags(),
        helped: low === 'none' ? [] : this.helped(),
        note: this.note().trim() || undefined,
        viaVoice: this.viaVoice() && !!this.note().trim(),
      })
      .subscribe({
        next: (res) => {
          this.result.set({
            ...res,
            thanks: typo(res.thanks),
            tomorrowTip: { ...res.tomorrowTip, text: typo(res.tomorrowTip.text), why: typo(res.tomorrowTip.why) },
            memoryProposal: res.memoryProposal && { ...res.memoryProposal, text: typo(res.memoryProposal.text), source: typo(res.memoryProposal.source) },
          });
          this.memoryAnswer.set(null);
          this.sending.set(false);
          this.goTo('result');
          this.children.day(id).subscribe({ next: (d) => this.resultDay.set(d), error: () => undefined });
        },
        error: () => {
          this.sending.set(false);
          this.toast.show(FEEDBACK_COPY.sendError, { tone: 'watch', icon: 'wifi-off' });
        },
      });
  }

  protected answerMemory(yes: boolean): void {
    const proposal = this.result()?.memoryProposal;
    const id = this.childId();
    if (!proposal || !id) return;
    this.memoryAnswer.set(yes ? 'yes' : 'no');
    if (yes) {
      this.memoryApi.add(id, { text: proposal.text, kind: 'ai' }).subscribe({
        error: () => {
          this.memoryAnswer.set(null);
          this.toast.connectionProblem();
        },
      });
    }
  }
}

function uniqueCodes(list: Code[]): Code[] {
  const seen = new Set<string>();
  return list.filter((c) => (seen.has(c.code) ? false : (seen.add(c.code), true)));
}
