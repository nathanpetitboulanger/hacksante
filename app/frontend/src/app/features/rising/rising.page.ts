import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';
import { ChildrenApi } from '../../core/api/children.api';
import { GuidanceApi } from '../../core/api/guidance.api';
import { ActionDto, AgeBand, Code, GuidanceDto, GuidanceLevel } from '../../core/api/models';
import { SessionStore } from '../../core/session.store';
import { VocabService } from '../../core/vocab.service';
import { prefersReducedMotion } from '../../core/motion';
import { ButtonComponent } from '../../ui/button.component';
import { ChipComponent } from '../../ui/chip.component';
import { GaugeComponent } from '../../ui/gauge.component';
import { IconComponent } from '../../ui/icon.component';
import { SheetComponent } from '../../ui/sheet.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { ActionCardComponent } from './action-card.component';
import { AvoidStripComponent } from './avoid-strip.component';
import { DEFAULT_EMERGENCY } from './call-sheet.component';
import { RisingBarComponent } from './rising-bar.component';
import { RisingLogService } from './rising-log.service';
import { RISING_COPY } from './rising.copy';

type Phase = 'act' | 'helped';
interface Query {
  childId: string | null;
  age: AgeBand | null;
  level: GuidanceLevel;
  signs: string[];
}

const AGE_BANDS: AgeBand[] = ['6-10', '11-14', '15-18'];
const LG = '(min-width: 1024px)';

/**
 * Ça monte (SPEC §4.6, §4.10): calm-dark, ≥ 64 px targets, one action at a time.
 * Gauge → "Que voyez-vous ?" → one action card ("Ça aide" / "Pas d'effet") → "À éviter" strip,
 * with the Appeler · Souffle · Plan B bar always visible. `?age=6-10` = "Un enfant que je ne
 * connais pas" (generic guidance by age band).
 */
@Component({
  selector: 'app-rising-page',
  standalone: true,
  imports: [
    ButtonComponent,
    ChipComponent,
    GaugeComponent,
    IconComponent,
    SheetComponent,
    SkeletonComponent,
    ActionCardComponent,
    AvoidStripComponent,
    RisingBarComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'rising block' },
  template: `
    <div class="content-wrap layout pt-3">
      <!-- Header: one line of reassurance -->
      <header class="area-head">
        <h1 class="sr-only">{{ copy.title }}{{ childName() ? ' · ' + copy.with(childName()!) : '' }}</h1>
        <p class="flex items-center gap-2 text-body-lg font-semibold text-ink-2">
          <ui-icon name="hand-heart" [size]="22" class="shrink-0 text-primary-600" />
          <span>{{ copy.reassurance }}</span>
        </p>
      </header>

      @if (age(); as band) {
        <div class="area-generic generic rounded-md px-4 py-3">
          <div class="flex items-start gap-3">
            <ui-icon name="users-round" [size]="22" class="mt-0.5 shrink-0 text-primary-600" />
            <div class="min-w-0 flex-1">
              <p class="text-body-lg font-extrabold text-ink">{{ copy.genericBanner(bandLabel(band)) }}</p>
              <p class="text-caption text-ink-2">{{ copy.genericSub }}</p>
            </div>
          </div>
          <div class="mt-2 flex flex-wrap gap-2 pl-8">
            <button type="button" class="press min-h-touch rounded-full border border-border px-4 text-body font-bold text-primary-700 hover:bg-surface" (click)="ageOpen.set(true)">{{ copy.changeAge }}</button>
            @if (child(); as c) {
              <button type="button" class="press min-h-touch rounded-full border border-border px-4 text-body font-bold text-primary-700 hover:bg-surface" (click)="setAge(null)">{{ copy.backToChild(c.firstName) }}</button>
            }
          </div>
        </div>
      }

      <div class="col col-left">
      <!-- 1. Gauge -->
      <section class="area-gauge" aria-label="Niveau de tension">
        <ui-gauge [level]="level()" (levelChange)="onLevel($event)" [label]="copy.gaugeLabel" />
      </section>

      <!-- 2. Que voyez-vous ? -->
      <section class="area-signs" aria-labelledby="signs-title">
        <h2 id="signs-title" class="mb-2 text-body-lg font-extrabold text-ink">
          {{ copy.signsTitle }} <span class="text-caption font-semibold text-ink-2">{{ copy.signsHint }}</span>
        </h2>
        @if (guidance(); as g) {
          <div class="signs-row scrollbar-none -mx-4 flex gap-2 px-4 pb-1" [class.signs-wrap]="moreSigns()">
            @for (s of visibleSigns(); track s.code) {
              <ui-chip size="lg" [toggle]="false" [selected]="signs().includes(s.code)" [icon]="vocab.icon(s)" (click)="toggleSign(s.code)" class="shrink-0">{{ vocab.label(s) }}</ui-chip>
            }
            <button
              type="button"
              class="press inline-flex min-h-touch-lg shrink-0 items-center gap-2 rounded-full border border-dashed border-border px-5 text-body-lg font-bold text-primary-700 hover:bg-surface-2"
              [attr.aria-expanded]="moreSigns()"
              (click)="moreSigns.set(!moreSigns())"
            >
              <ui-icon [name]="moreSigns() ? 'chevron-up' : 'plus'" [size]="22" />
              {{ moreSigns() ? copy.fewerSigns : copy.otherSign }}
            </button>
          </div>
        } @else {
          <div class="flex gap-2 overflow-hidden" aria-hidden="true">
            <ui-skeleton variant="block" width="220px" height="64px" />
            <ui-skeleton variant="block" width="240px" height="64px" />
          </div>
        }
      </section>

      <!-- Generic first: a child I do not know -->
      @if (!age()) {
        <div class="area-unknown">
          <button type="button" class="press flex min-h-touch-lg w-full items-center gap-3 rounded-md border border-dashed border-border px-4 py-3 text-left hover:bg-surface-2" aria-haspopup="dialog" (click)="ageOpen.set(true)">
            <ui-icon name="user-round" [size]="24" class="text-primary-600" />
            <span class="min-w-0 flex-1">
              <span class="block text-balance text-body-lg font-bold text-ink">{{ copy.unknownChild }}</span>
              <span class="block text-caption text-ink-2">{{ copy.unknownChildHint }}</span>
            </span>
            <ui-icon name="chevron-right" [size]="22" class="text-ink-2" />
          </button>
        </div>
      }
      </div>

      <div class="col col-right">
      <!-- 3. One action at a time (or the list) -->
      <section #actionArea class="area-action scroll-mt-28" aria-live="polite" aria-label="Que faire maintenant" (click)="keepFocus()">
        @if (guidance(); as g) {
          @if (view() === 'list') {
            <div class="rounded-lg border border-border bg-surface p-4 shadow-2">
              <div class="mb-1 flex justify-end">
                <button type="button" class="press inline-flex min-h-touch shrink-0 items-center gap-1.5 rounded-full px-3 text-body font-bold text-primary-700 hover:bg-surface-2" (click)="view.set('card')">
                  <ui-icon name="square-check" [size]="20" />
                  {{ copy.oneAtATime }}
                </button>
              </div>
              <h2 class="mb-3 text-h2 text-ink">{{ g.headline }}</h2>
              <ol class="flex flex-col gap-2" role="list">
                @for (a of g.steps; track a.code; let i = $index) {
                  <li>
                    <button
                      type="button"
                      class="press flex min-h-touch-lg w-full items-start gap-3 rounded-md border px-3 py-3 text-left hover:bg-surface-2"
                      [class]="i === index() ? 'border-primary-600 bg-surface-2' : 'border-border bg-surface'"
                      [attr.aria-label]="copy.tryThis + ' : ' + a.action"
                      (click)="pick(i)"
                    >
                      <span class="t-num mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-caption font-bold text-ink-2">{{ i + 1 }}</span>
                      <ui-icon [name]="a.icon" [size]="24" class="mt-1 shrink-0 text-primary-600" />
                      <span class="min-w-0 flex-1">
                        <span class="block text-body-lg font-bold leading-snug text-ink">{{ a.action }}</span>
                        <span class="block text-caption text-ink-2">{{ a.why }}</span>
                        @if (vocab.isExpert()) {
                          <span class="mt-0.5 block min-w-0 text-caption text-ink-3">{{ a.label }}<span class="block font-mono [overflow-wrap:anywhere]">{{ a.code }}</span></span>
                        }
                      </span>
                      @if (triedState(a.code); as t) {
                        <ui-icon [name]="t === 'helped' ? 'heart' : 'circle-x'" [size]="20" class="mt-1 shrink-0" [class]="t === 'helped' ? 'text-primary-600' : 'text-ink-3'" />
                      }
                    </button>
                  </li>
                }
              </ol>
            </div>
          } @else {
            @for (k of [cardKey()]; track k) {
              <div class="card-in">
                @if (phase() === 'helped') {
                  <article class="helped rounded-lg border p-5 shadow-2" aria-labelledby="helped-title">
                    <div class="mb-3 flex items-center gap-3">
                      <span class="check inline-flex h-14 w-14 items-center justify-center rounded-full" aria-hidden="true">
                        <ui-icon name="check" [size]="32" [stroke]="2.5" />
                      </span>
                      <h2 id="helped-title" class="flex-1 text-h1 font-extrabold text-ink">{{ copy.helpedTitle }}</h2>
                    </div>
                    <p class="text-body-lg text-ink">{{ copy.helpedLead }}</p>
                    @if (consolidate(); as c) {
                      <p class="mt-3 flex items-start gap-3 rounded-md bg-surface-2 px-4 py-3 text-body-lg font-semibold text-ink">
                        <ui-icon [name]="c.icon" [size]="24" class="mt-0.5 shrink-0 text-primary-600" />
                        <span>{{ c.action }}</span>
                      </p>
                    }
                    <div class="mt-5 grid gap-3 sm:grid-cols-2">
                      <ui-button size="lg" icon="leaf" [block]="true" link="/ca-monte/apres">{{ copy.calmedDown }}</ui-button>
                      <ui-button size="lg" variant="secondary" icon="flame" [block]="true" (click)="risingAgain()">{{ copy.risingAgain }}</ui-button>
                    </div>
                  </article>
                } @else if (current()) {
                  <app-action-card
                    [action]="current()!"
                    [index]="index()"
                    [total]="g.steps.length"
                    [childName]="age() ? null : childName()"
                    (helps)="onHelps(current()!)"
                    (noEffect)="onNoEffect(current()!)"
                    (seeAll)="view.set('list')"
                  />
                } @else {
                  <article class="rounded-lg border border-border bg-surface p-5 shadow-2" aria-labelledby="done-title">
                    <span class="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-full bg-surface-2 text-primary-600" aria-hidden="true">
                      <ui-icon name="heart-handshake" [size]="30" />
                    </span>
                    <h2 id="done-title" class="text-h1 font-extrabold text-ink">{{ copy.exhaustedTitle }}</h2>
                    <p class="mt-2 text-body-lg text-ink-2">{{ copy.exhaustedLead }}</p>
                    <div class="mt-5 grid gap-3 sm:grid-cols-2">
                      <ui-button size="lg" variant="danger" icon="shield-alert" [block]="true" link="/ca-monte/plan-b">{{ copy.planB }}</ui-button>
                      <ui-button size="lg" variant="secondary" icon="refresh-cw" [block]="true" (click)="pick(0)">{{ copy.startOver }}</ui-button>
                    </div>
                  </article>
                }
              </div>
            }
          }
        } @else if (failed()) {
          <article class="rounded-lg border border-border bg-surface p-5 shadow-2">
            <ui-icon name="wifi-off" [size]="28" class="text-ink-2" />
            <h2 class="mt-2 text-h2 text-ink">{{ copy.errorTitle }}</h2>
            <p class="mt-1 text-body-lg text-ink-2">{{ copy.errorText }}</p>
            <ui-button class="mt-4" variant="secondary" icon="refresh-cw" (click)="retry()">{{ copy.retry }}</ui-button>
          </article>
        } @else {
          <div class="rounded-lg border border-border bg-surface p-5 shadow-2" role="status" [attr.aria-label]="copy.loadingLabel">
            <ui-skeleton width="45%" height="28px" />
            <div class="mt-4 flex gap-4">
              <ui-skeleton variant="circle" width="56px" height="56px" />
              <div class="flex-1"><ui-skeleton [lines]="2" height="28px" /></div>
            </div>
            <ui-skeleton class="mt-4 block" variant="block" height="56px" />
            <div class="mt-4 grid grid-cols-2 gap-3">
              <ui-skeleton variant="block" height="64px" />
              <ui-skeleton variant="block" height="64px" />
            </div>
          </div>
        }
      </section>

      <!-- 4. À éviter (fixed above the bar on phones, in the left column on desktop) -->
      @if (guidance()?.avoid?.length) {
        <app-avoid-strip class="area-avoid avoid-dock" [items]="guidance()!.avoid" [title]="avoidTitle()" [(open)]="avoidOpen" />
      }

      </div>
    </div>

    <app-rising-bar [contacts]="guidance()?.whoToCall ?? []" [emergency]="emergency()" [queryParams]="{ age: age() ?? null }" />

    <ui-sheet [(open)]="ageOpen" [title]="copy.ageTitle">
      <p class="mb-4 text-body text-ink-2">{{ copy.ageLead }}</p>
      <div class="flex flex-col gap-3" role="list">
        @for (b of copy.ageBands; track b.id) {
          <button
            type="button"
            role="listitem"
            class="press flex min-h-touch-lg items-center justify-between rounded-md border px-5 text-body-lg font-bold hover:bg-surface-2"
            [class]="age() === b.id ? 'border-primary-600 bg-surface-2 text-ink' : 'border-border bg-surface text-ink'"
            (click)="setAge(b.id)"
          >
            {{ b.label }}
            <ui-icon name="chevron-right" [size]="22" class="text-ink-2" />
          </button>
        }
      </div>
    </ui-sheet>
  `,
  styles: `
    :host { --rising-bar-h: 84px; --avoid-h: 64px; }
    .layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-4); padding-bottom: calc(var(--rising-bar-h) + var(--avoid-h) + var(--sp-8) + env(safe-area-inset-bottom)); max-width: 640px; }
    .generic { background: var(--c-surface-2); }
    .signs-row { overflow-x: auto; scroll-snap-type: x proximity; }
    .signs-row > * { scroll-snap-align: start; }
    .signs-wrap { flex-wrap: wrap; overflow: visible; }
    .card-in { animation: card-in var(--d-slow) var(--e-standard) both; }
    @keyframes card-in { from { opacity: 0; transform: translateX(28px); } to { opacity: 1; transform: none; } }
    .helped { background: var(--c-surface); border-color: var(--c-calm); }
    .check { background: var(--c-calm); color: var(--c-on-solid); animation: check-pop var(--d-slow) var(--e-spring) both; }
    @keyframes check-pop { from { transform: scale(.4); opacity: 0; } to { transform: none; opacity: 1; } }
    .avoid-dock { position: fixed; left: var(--sp-3); right: var(--sp-3); bottom: calc(var(--rising-bar-h) + env(safe-area-inset-bottom) + var(--sp-2)); z-index: var(--z-nav); box-shadow: var(--sh-3); border-radius: var(--r-md); max-height: 60dvh; overflow-y: auto; }
    @media (min-width: 640px) { .avoid-dock { left: 50%; right: auto; width: min(616px, calc(100% - 24px)); transform: translateX(-50%); } }
    .col { display: contents; }
    .area-unknown { order: 10; }
    @media (min-width: 1024px) {
      :host { --avoid-h: 0px; }
      .layout { max-width: 1120px; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); column-gap: var(--sp-8); align-items: start; padding-top: var(--sp-6); }
      .area-head, .area-generic { grid-column: 1 / -1; }
      .col { display: flex; flex-direction: column; gap: var(--sp-5); }
      .avoid-dock { position: static; transform: none; width: auto; box-shadow: none; max-height: none; }
      .signs-row { flex-wrap: wrap; overflow: visible; }
    }
    @media (prefers-reduced-motion: reduce) { .card-in { animation: relais-fade-in var(--d-fast) linear both; } }
    :host-context([data-motion='reduced']) .card-in { animation: relais-fade-in var(--d-fast) linear both; }
  `,
})
export class RisingPage {
  /** `?age=6-10|11-14|15-18`: "Un enfant que je ne connais pas". */
  readonly ageParam = input<string | undefined>(undefined, { alias: 'age' });

  private readonly session = inject(SessionStore);
  private readonly guidanceApi = inject(GuidanceApi);
  private readonly childrenApi = inject(ChildrenApi);
  private readonly risingLog = inject(RisingLogService);
  private readonly router = inject(Router);
  protected readonly vocab = inject(VocabService);
  protected readonly copy = RISING_COPY;

  protected readonly child = this.session.selectedChild;
  protected readonly age = computed<AgeBand | null>(() => {
    const a = this.ageParam();
    return a && (AGE_BANDS as string[]).includes(a) ? (a as AgeBand) : null;
  });
  protected readonly childId = computed(() => (this.age() ? null : (this.child()?.id ?? null)));
  protected readonly childName = computed(() => this.child()?.firstName ?? null);

  protected readonly level = signal<GuidanceLevel>(1);
  protected readonly signs = signal<string[]>([]);
  protected readonly guidance = signal<GuidanceDto | null>(null);
  protected readonly failed = signal(false);
  protected readonly index = signal(0);
  protected readonly phase = signal<Phase>('act');
  protected readonly view = signal<'card' | 'list'>(this.session.isExpert() ? 'list' : 'card');
  protected readonly moreSigns = signal(false);
  protected readonly avoidOpen = signal(typeof matchMedia === 'function' && matchMedia(LG).matches);
  protected readonly ageOpen = signal(false);
  private readonly knownSigns = signal<string[]>([]);
  private readonly retryTick = signal(0);
  private readonly tried = signal<Map<string, boolean>>(new Map());

  private readonly actionArea = viewChild<ElementRef<HTMLElement>>('actionArea');

  protected readonly current = computed<ActionDto | null>(() => this.guidance()?.steps[this.index()] ?? null);
  protected readonly cardKey = computed(() => `${this.phase()}:${this.current()?.code ?? 'none'}`);
  protected readonly emergency = computed(() => this.guidance()?.emergency ?? DEFAULT_EMERGENCY);
  protected readonly avoidTitle = computed(() =>
    this.age() || !this.childName() ? RISING_COPY.avoidTitleGeneric : RISING_COPY.avoidTitle(this.childName()!),
  );
  /** Consolidating step after "Ça aide": the Excel's "rester présent après" containment code. */
  protected readonly consolidate = computed(
    () => this.guidance()?.planB.find((a) => a.code === 'CON_PRESENCE_CONTINUE') ?? null,
  );

  /** The child's own signs first (file + episodes), "Autre signe" reveals the rest. */
  protected readonly visibleSigns = computed<Code[]>(() => {
    const all = this.guidance()?.signChoices ?? [];
    if (this.moreSigns()) return all;
    const known = this.knownSigns();
    let own = all.filter((s) => known.includes(s.code));
    if (own.length < 2) own = all.slice(0, 3);
    const selected = all.filter((s) => this.signs().includes(s.code) && !own.includes(s));
    return [...own, ...selected];
  });

  constructor() {
    const destroyRef = inject(DestroyRef);

    // Professionnel → list view by default; Simple → one card at a time.
    effect(() => {
      const expert = this.session.isExpert();
      untracked(() => this.view.set(expert ? 'list' : 'card'));
    });

    // No child and no age band yet: ask the age first.
    effect(() => {
      if (!this.child() && !this.age()) untracked(() => this.ageOpen.set(true));
    });

    // The child's own signs (file), to order the chips.
    toObservable(this.childId)
      .pipe(
        switchMap((id) => (id ? this.childrenApi.profile(id).pipe(catchError(() => of(null))) : of(null))),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe((p) => this.knownSigns.set(p?.knownSigns.map((s) => s.code) ?? []));

    // Guidance follows child / age band / level / signs / saved vocabulary.
    const query = computed<Query & { tick: number; vocab: number }>(() => ({
      childId: this.childId(),
      age: this.age(),
      level: this.level(),
      signs: this.signs(),
      tick: this.retryTick(),
      // Why-lines and labels are built by the server in the saved vocabulary.
      vocab: this.session.settingsVersion(),
    }));
    toObservable(query)
      .pipe(
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        tap(() => this.failed.set(false)),
        switchMap((q) => {
          const call = q.age
            ? this.guidanceApi.generic(q.age, q.level)
            : q.childId
              ? this.guidanceApi.forChild(q.childId, { level: q.level, signs: q.signs })
              : null;
          if (!call) return of(null);
          return call.pipe(
            map((g) => ({ q, g })),
            catchError(() => {
              this.failed.set(true);
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe((res) => {
        if (!res) return;
        const prevTop = this.current()?.code;
        this.guidance.set(res.g);
        // Keep the card when the ranking did not change its top; else start from the best idea.
        if (res.g.steps[0]?.code !== prevTop || this.phase() !== 'act') {
          this.index.set(0);
          this.phase.set('act');
        }
      });

    if (this.childId() || !this.age()) this.risingLog.ensure(this.childId());
  }

  protected bandLabel(band: AgeBand): string {
    return RISING_COPY.ageBands.find((b) => b.id === band)?.label ?? band;
  }

  protected onLevel(level: GuidanceLevel | null): void {
    if (!level) return;
    this.level.set(level);
    this.risingLog.level(this.childId(), level);
    if (level === 3) {
      void this.router.navigate(['/ca-monte/plan-b'], { queryParams: { age: this.age() ?? null } });
    }
  }

  protected toggleSign(code: string): void {
    this.signs.update((list) => (list.includes(code) ? list.filter((c) => c !== code) : [...list, code]));
    this.risingLog.signs(this.childId(), this.signs());
    this.revealAction();
  }

  protected onHelps(a: ActionDto): void {
    this.observe(a.code, true);
    this.phase.set('helped');
    this.revealAction();
  }

  /**
   * "Pas d'effet", "Tout voir", "Une idée à la fois"… replace the button that had focus.
   * Keep keyboard and screen-reader users in place: move focus to the new heading.
   */
  protected keepFocus(): void {
    setTimeout(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const h = this.actionArea()?.nativeElement.querySelector<HTMLElement>('h2');
      if (!h) return;
      h.tabIndex = -1;
      h.focus({ preventScroll: true });
    });
  }

  protected onNoEffect(a: ActionDto): void {
    this.observe(a.code, false);
    this.index.update((i) => i + 1);
  }

  protected risingAgain(): void {
    this.phase.set('act');
    this.index.update((i) => i + 1);
    if (this.level() === 1) this.onLevel(2);
  }

  protected pick(i: number): void {
    this.index.set(i);
    this.phase.set('act');
    this.view.set('card');
    this.revealAction();
  }

  protected triedState(code: string): 'helped' | 'no' | null {
    const t = this.tried().get(code);
    return t === undefined ? null : t ? 'helped' : 'no';
  }

  protected setAge(band: AgeBand | null): void {
    this.ageOpen.set(false);
    this.signs.set([]);
    void this.router.navigate([], { queryParams: { age: band }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected retry(): void {
    this.retryTick.update((n) => n + 1);
  }

  private observe(code: string, helped: boolean): void {
    this.tried.update((m) => new Map(m).set(code, helped));
    const childId = this.childId();
    if (!childId) return;
    this.risingLog.tried(childId, code, helped);
    this.guidanceApi
      .observe(childId, { level: this.level(), signs: this.signs(), actionCode: code, helped })
      .subscribe({ error: () => undefined });
  }

  /** Brings the action card into view after a tap above it (phones). */
  private revealAction(): void {
    const el = this.actionArea()?.nativeElement;
    if (!el || (typeof matchMedia === 'function' && matchMedia(LG).matches)) return;
    setTimeout(() => {
      const r = el.getBoundingClientRect();
      if (r.bottom > innerHeight - 160 || r.top < 0) el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    }, 60);
  }
}
