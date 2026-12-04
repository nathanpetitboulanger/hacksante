import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of, skip, timer } from 'rxjs';
import { CrisisApi } from '../../core/api/crisis.api';
import { GuidanceApi } from '../../core/api/guidance.api';
import {
  ActionDto,
  ContactDto,
  CrisisAnalysisDto,
  CrisisSessionDto,
  CrisisSeverity,
  EpisodeDraftDto,
  EpisodeDto,
} from '../../core/api/models';
import { NNBSP, quote } from '../../core/fr';
import { springUp, staggerIn } from '../../core/motion';
import { SessionStore } from '../../core/session.store';
import { SettingsService } from '../../core/settings.service';
import { AiNoteComponent } from '../../ui/ai-note.component';
import { AvatarComponent } from '../../ui/avatar.component';
import { ButtonComponent } from '../../ui/button.component';
import { CountdownRingComponent } from '../../ui/countdown-ring.component';
import { IconComponent } from '../../ui/icon.component';
import { ReadAloudComponent } from '../../ui/read-aloud.component';
import { SheetComponent } from '../../ui/sheet.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { ToastService } from '../../ui/toast/toast.service';
import { WaveformComponent } from '../../ui/waveform.component';
import { EmergencyButtonsComponent } from '../rising/call-sheet.component';
import { JournalEditorComponent } from '../rising/journal-editor/journal-editor.component';
import { ZoneProposalComponent } from '../map/zone-proposal.component';
import { MockCallComponent } from './mock-call.component';
import { WATCH_COPY } from './watch.copy';

/** SPEC §4.4: off → listening → recording ─┬─ acknowledged ─┐
 *                                            └─ calling ──────┴→ analysing → review → saved */
type WatchState = 'off' | 'listening' | 'recording' | 'analysing' | 'review' | 'saved';

const TICK_MS = 400;
const ANALYSIS_MIN_MS = 2000;

const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * Veille: the mocked on-device crisis detector (SPEC §4.4, V3–V6). Everything is a simulation:
 * no microphone is requested, no audio exists, nothing is dialled. The API keeps the session
 * (notified circle, "Je gère" deadline, escalation, transcript, journal → episode Source = APP).
 */
@Component({
  selector: 'app-watch-page',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    AiNoteComponent,
    AvatarComponent,
    ButtonComponent,
    CountdownRingComponent,
    IconComponent,
    ReadAloudComponent,
    SheetComponent,
    SkeletonComponent,
    WaveformComponent,
    EmergencyButtonsComponent,
    JournalEditorComponent,
    MockCallComponent,
    ZoneProposalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="content-wrap wrap mx-auto pb-16 pt-4" [class.wide]="state() === 'review'">
      @switch (state()) {
        <!-- ============================== OFF -->
        @case ('off') {
          <section class="state-in flex flex-col items-center pt-6 text-center" aria-labelledby="watch-title">
            <p class="demo-tag mb-6"><ui-icon name="flask-conical" [size]="16" />{{ copy.eyebrow }}</p>
            <ui-waveform [active]="false" [size]="148" />
            <h1 id="watch-title" class="t-display mt-6 text-ink">{{ copy.title }}</h1>
            <p class="mt-3 max-w-[480px] text-body-lg text-ink-2">{{ copy.lead }}</p>
            <ul class="mt-6 flex w-full max-w-[480px] flex-col gap-2 text-left" role="list">
              @for (p of copy.promises; track p.icon) {
                <li class="flex items-start gap-3 rounded-md bg-surface px-4 py-3">
                  <ui-icon [name]="p.icon" [size]="22" class="mt-0.5 shrink-0 text-primary-600" />
                  <span class="text-body text-ink">{{ p.text }}</span>
                </li>
              }
            </ul>
            @if (childId()) {
              <ui-button class="mt-8 w-full max-w-[480px]" size="lg" icon="audio-waveform" [block]="true" (click)="activate()">{{ copy.activate }}</ui-button>
            } @else {
              <p class="mt-8 text-body-lg text-ink-2">{{ copy.noChild }}</p>
            }
            <p class="mt-4 max-w-[420px] text-caption text-ink-2">{{ copy.demoNote }}</p>
          </section>
        }

        <!-- ============================== LISTENING (and RECORDING underneath its sheet) -->
        @case ('listening') {
          <ng-container *ngTemplateOutlet="listening" />
        }
        @case ('recording') {
          <ng-container *ngTemplateOutlet="listening" />
        }

        <!-- ============================== ANALYSING -->
        @case ('analysing') {
          <section class="state-in pt-4" aria-labelledby="prep-title" aria-busy="true">
            <div class="sweep-card relative overflow-hidden rounded-lg border border-border bg-surface p-5 shadow-2">
              <p class="flex items-center gap-2 text-caption font-bold text-ink-2">
                <ui-icon name="sparkles" [size]="18" class="text-accent" />
                {{ copy.reviewEyebrow }}
              </p>
              <h1 id="prep-title" class="mt-2 text-h1 text-ink" aria-live="polite">{{ copy.preparing }}</h1>
              <p class="mt-1 text-body text-ink-2">{{ copy.preparingSub }}</p>
              <div class="mt-6 flex flex-col gap-3">
                <ui-skeleton class="w-[70%]" variant="block" height="52px" />
                <ui-skeleton class="ml-auto w-[55%]" variant="block" height="52px" />
                <ui-skeleton class="w-[62%]" variant="block" height="52px" />
              </div>
              <div class="mt-6"><ui-skeleton [lines]="3" /></div>
              <div class="mt-6 flex flex-wrap gap-2">
                <ui-skeleton variant="block" width="150px" height="40px" />
                <ui-skeleton variant="block" width="120px" height="40px" />
                <ui-skeleton variant="block" width="170px" height="40px" />
              </div>
              <span class="sweep" aria-hidden="true"></span>
            </div>
          </section>
        }

        <!-- ============================== REVIEW -->
        @case ('review') {
          @if (analysis(); as a) {
            <section class="state-in" aria-labelledby="review-title">
              <p class="mb-1 flex items-center gap-1.5 text-caption font-bold text-ink-2">
                <ui-icon name="sparkles" [size]="16" class="text-accent" />
                {{ copy.reviewEyebrow }}
              </p>
              <h1 id="review-title" class="t-h1 text-ink">{{ copy.reviewTitle }}</h1>

              <div class="review-grid mt-5">
                <div class="review-left">
              <!-- Transcript -->
              <div class="rounded-lg border border-border bg-surface p-4 shadow-1">
                <div class="mb-3 flex items-center gap-2">
                  <ui-icon name="audio-waveform" [size]="20" class="text-primary-600" />
                  <h2 class="flex-1 text-body-lg font-extrabold text-ink">{{ copy.heard }}</h2>
                  <span class="t-num text-caption font-semibold text-ink-2">{{ copy.duration(minutes(a)) }}</span>
                </div>
                <ui-read-aloud class="mb-3" [text]="spokenTranscript(a)" [what]="copy.listenWhat" />
                <ol #bubbles class="flex flex-col gap-2" role="list">
                  @for (l of a.transcript; track $index) {
                    <li class="flex" [class.justify-end]="l.speaker === 'adulte'">
                      <div class="bubble max-w-[82%] rounded-md px-3.5 py-2" [class.me]="l.speaker === 'adulte'">
                        <p class="text-caption font-bold" [class]="l.speaker === 'adulte' ? 'text-primary-700' : 'text-ink-2'">
                          {{ l.speaker === 'adulte' ? copy.adult : childName() }} <span class="t-num font-semibold text-ink-3">· {{ mmss(l.at) }}</span>
                        </p>
                        <p class="text-body text-ink">{{ fr(l.text) }}</p>
                      </div>
                    </li>
                  }
                </ol>
              </div>

                </div>
                <div class="review-right">
              <!-- Summary -->
              <div class="rounded-lg border border-border bg-surface p-4 shadow-1">
                <h2 class="mb-2 text-body-lg font-extrabold text-ink">{{ copy.summary }}</h2>
                <ul class="flex flex-col gap-1.5" role="list">
                  @for (line of summaryLines(); track $index) {
                    <li class="flex gap-2 text-body-lg text-ink">
                      <span class="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary-500" aria-hidden="true"></span>
                      <span>{{ line }}</span>
                    </li>
                  }
                </ul>
                <ui-ai-note class="mt-3" [text]="a.confidenceNote" />
              </div>

              <!-- Journal -->
              <div class="mt-4 rounded-lg border border-border bg-surface p-4 shadow-2">
                <h2 class="text-body-lg font-extrabold text-ink">{{ copy.journalTitle }}</h2>
                <p class="mb-4 text-body text-ink-2">{{ copy.journalLead }}</p>
                <app-journal-editor [(draft)]="draft" [editing]="correcting()" [reveal]="true" />
              </div>

              <div class="actions flex flex-col gap-3 sm:flex-row-reverse">
                <ui-button class="sm:flex-[3]" size="lg" icon="notebook-pen" [block]="true" [loading]="saving()" (click)="save()">{{ copy.save }}</ui-button>
                <ui-button class="sm:flex-[2]" size="lg" variant="secondary" [icon]="correcting() ? 'check' : 'square-pen'" [block]="true" (click)="correcting.set(!correcting())">
                  {{ correcting() ? copy.doneCorrecting : copy.correct }}
                </ui-button>
              </div>
                </div>
              </div>
            </section>
          }
        }

        <!-- ============================== SAVED -->
        @case ('saved') {
          <section class="state-in flex flex-col items-center pt-8 text-center" aria-labelledby="saved-title">
            <svg class="check" viewBox="0 0 96 96" width="96" height="96" aria-hidden="true">
              <circle cx="48" cy="48" r="44" fill="none" stroke="var(--c-calm)" stroke-width="5" class="check-circle" />
              <path d="M30 49 L43 62 L67 36" fill="none" stroke="var(--c-calm)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" class="check-mark" />
            </svg>
            <h1 id="saved-title" class="t-display mt-5 text-ink">{{ copy.savedTitle }}</h1>
            <p class="mt-2 max-w-[440px] text-body-lg text-ink-2">{{ copy.savedLead }}</p>
            @if (episode(); as e) {
              <div class="mt-6 w-full rounded-lg border border-border bg-surface p-4 text-left shadow-1">
                <p class="mb-1 flex items-center gap-1.5 text-caption font-bold text-ink-2">
                  <ui-icon name="book-heart" [size]="16" class="text-primary-600" />
                  {{ copy.savedIn(childName()) }}
                </p>
                <p class="text-body-lg text-ink">{{ e.summary }}</p>
              </div>
              @if (savedAt() && childId(); as id) {
                <app-zone-proposal class="mt-4 w-full" variant="card" [childId]="id" [childName]="childName()" [at]="savedAt()" />
              }
            }
            <div class="mt-6 flex w-full flex-col gap-3 sm:flex-row">
              <a routerLink="/suivi" [queryParams]="{ onglet: 'histoire' }" class="link-btn press flex-1">
                <ui-icon name="book-heart" [size]="28" />
                {{ copy.seeHistory }}
              </a>
              <ui-button class="sm:min-w-0 sm:flex-1" size="lg" variant="secondary" icon="audio-waveform" [block]="true" (click)="resume()">{{ copy.resume }}</ui-button>
            </div>
          </section>
        }
      }
    </div>

    <!-- ============================== listening view (shared by recording) -->
    <ng-template #listening>
      <section class="state-in flex flex-col items-center pt-4 text-center" aria-labelledby="listen-title">
        <p class="demo-tag mb-6"><ui-icon name="flask-conical" [size]="16" />{{ copy.demo }}</p>
        <ui-waveform [active]="true" [size]="196" [tone]="state() === 'recording' && severity() === 'severe' ? 'danger' : 'primary'" />
        <h1 id="listen-title" class="t-display mt-6 text-ink">{{ copy.listeningTitle }}</h1>
        <p class="mt-2 text-body-lg text-ink-2">{{ copy.listeningLead }}</p>
        <p class="t-num mt-3 inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1 text-caption font-semibold text-ink-2">
          <span class="live-dot" aria-hidden="true"></span>
          {{ copy.listeningFor(mmss(listenSeconds())) }}
        </p>

        @if (circle().length) {
          <div class="mt-6 flex flex-col items-center gap-2">
            <p class="text-caption font-bold text-ink-2">{{ copy.circleReady }}</p>
            <ul class="flex gap-3" role="list">
              @for (c of circle(); track c.id) {
                <li class="flex flex-col items-center gap-1">
                  <ui-avatar [seed]="c.name" [name]="c.name" [size]="48" [decorative]="true" />
                  <span class="text-caption font-semibold text-ink">{{ c.name }}</span>
                </li>
              }
            </ul>
          </div>
        }

        <div class="mt-7 flex flex-wrap items-center justify-center gap-2">
          <ui-button variant="secondary" icon="pause" (click)="stop()">{{ copy.stop }}</ui-button>
          <!-- Discreet "Simuler" control (demo) -->
          <button type="button" class="press inline-flex min-h-touch items-center gap-2 rounded-full px-4 text-body font-semibold text-ink-2 hover:bg-surface-2" [attr.aria-expanded]="simOpen()" aria-controls="sim-panel" (click)="toggleSim()">
            <ui-icon name="flask-conical" [size]="18" />
            {{ copy.simulate }}
          </button>
        </div>
        @if (simOpen()) {
          <div id="sim-panel" #simPanel class="sim state-in mt-4 w-full max-w-[420px] rounded-md border border-dashed border-border p-3">
            <p class="mb-2 text-caption font-bold text-ink-2">{{ copy.simulate }} · {{ copy.simulateHint }}</p>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" class="press sim-btn" [disabled]="starting()" (click)="simulate('benign')">
                <ui-icon name="flame" [size]="22" class="text-tension" />
                {{ copy.simulateBenign }}
              </button>
              <button type="button" class="press sim-btn" [disabled]="starting()" (click)="simulate('severe')">
                <ui-icon name="siren" [size]="22" class="text-danger" />
                {{ copy.simulateSevere }}
              </button>
            </div>
          </div>
        }
      </section>

      <!-- Detected: the sheet springs up -->
      @if (state() === 'recording' && session(); as s) {
        <div class="detect-backdrop fixed inset-0" aria-hidden="true"></div>
        <section #detectPanel class="detect fixed inset-x-0 bottom-0 mx-auto flex max-w-[640px] flex-col overflow-y-auto rounded-t-xl border border-border bg-surface px-5 pb-6 pt-3 text-left shadow-3" aria-labelledby="detect-title" role="dialog" aria-modal="true" tabindex="-1">
          <div class="mb-3 flex justify-center" aria-hidden="true"><span class="h-1.5 w-10 rounded-full bg-border"></span></div>

          <div class="flex items-center gap-3">
            <span class="rec inline-flex items-center gap-2 rounded-full px-3 py-1 text-caption font-bold">
              <span class="rec-dot" aria-hidden="true"></span>
              {{ copy.recording }} <span class="t-num">{{ mmss(recSeconds()) }}</span>
            </span>
            <span class="flex-1"></span>
            <ui-waveform [active]="true" [size]="44" [barCount]="5" [tone]="s.severity === 'severe' ? 'danger' : 'primary'" />
          </div>

          <h2 id="detect-title" class="mt-4 text-h1 font-extrabold text-ink" aria-live="assertive">{{ copy.detected }}</h2>
          <p class="mt-1 text-caption text-ink-2">{{ s.severityReason }}</p>

          @if (topAction(); as t) {
            <div class="mt-4 rounded-md bg-surface-2 px-4 py-3">
              <p class="text-caption font-bold text-ink-2">{{ copy.topAction }}</p>
              <p class="mt-1 flex items-start gap-3 text-body-lg font-bold text-ink">
                <ui-icon [name]="t.icon" [size]="24" class="mt-0.5 shrink-0 text-primary-600" />
                <span>{{ t.action }}</span>
              </p>
              @if (t.say) {
                <p class="mt-1 pl-9 text-body text-ink-2">{{ say(t) }}</p>
              }
            </div>
          }

          <div class="mt-4">
            <p class="text-body font-bold text-ink">{{ copy.circleNotified }}</p>
            <ul class="mt-2 flex flex-col gap-2" role="list">
              @for (c of s.notified; track c.id; let i = $index) {
                <li class="flex items-center gap-3">
                  <ui-avatar [seed]="c.name" [name]="c.name" [size]="32" [decorative]="true" />
                  <span class="min-w-0 flex-1 text-body text-ink">{{ c.name }} <span class="text-caption text-ink-2">· {{ c.relation }}</span></span>
                  @if (ticked() > i) {
                    <span class="tick inline-flex h-7 w-7 items-center justify-center rounded-full" [attr.aria-label]="copy.notifiedAria(c.name)">
                      <ui-icon name="check" [size]="18" [stroke]="2.5" />
                    </span>
                  } @else {
                    <span class="h-7 w-7 rounded-full border-2 border-dashed border-border" aria-hidden="true"></span>
                  }
                </li>
              }
            </ul>
          </div>

          <div class="mt-6 flex flex-col items-center gap-4">
            @if (!acked() && !escalated()) {
              <ui-countdown-ring [seconds]="s.ackDeadlineSeconds" [running]="!severeOpen() && !calling()" [size]="196" (done)="escalate()">
                <button type="button" class="press manage" (click)="iManage()">
                  <ui-icon name="hand-heart" [size]="30" />
                  {{ copy.iManage }}
                </button>
              </ui-countdown-ring>
              @if (callTarget(); as c) {
                <p class="max-w-[340px] text-balance text-center text-caption text-ink-2">{{ copy.iManageHint(c.name, s.ackDeadlineSeconds) }}</p>
              }
              <ui-button variant="ghost" icon="leaf" (click)="end()">{{ copy.calmedDown }}</ui-button>
            } @else {
              <p class="flex items-center gap-2 text-body-lg font-semibold text-ink">
                <ui-icon name="check-circle-2" [size]="24" class="text-calm" />
                {{ escalated() && callTarget() ? copy.calledDone(callTarget()!.name) : copy.managing }}
              </p>
              <ui-button size="lg" icon="leaf" [block]="true" (click)="end()">{{ copy.calmedDown }}</ui-button>
            }
          </div>
        </section>
      }
    </ng-template>

    <!-- Consent (first activation) -->
    <ui-sheet [(open)]="consentOpen" [title]="copy.consentTitle">
      <p class="text-body-lg text-ink-2">{{ copy.consentLead }}</p>
      <ul class="mt-4 flex flex-col gap-2" role="list">
        @for (p of copy.consentPoints; track p.icon) {
          <li class="flex items-start gap-3 rounded-md bg-surface-2 px-4 py-3">
            <ui-icon [name]="p.icon" [size]="22" class="mt-0.5 shrink-0 text-primary-600" />
            <span class="text-body text-ink">{{ p.text }}</span>
          </li>
        }
      </ul>
      <p class="demo-tag mt-4"><ui-icon name="flask-conical" [size]="16" />{{ copy.consentDemo }}</p>
      <div class="mt-5 grid gap-3 sm:grid-cols-2">
        <ui-button size="lg" variant="secondary" [block]="true" (click)="consentOpen.set(false)">{{ copy.decline }}</ui-button>
        <ui-button size="lg" icon="check" [block]="true" (click)="acceptConsent()">{{ copy.accept }}</ui-button>
      </div>
    </ui-sheet>

    <!-- Severe: emergency numbers one gesture away, nothing dialled -->
    <ui-sheet [(open)]="severeOpen" [title]="copy.severeTitle" tone="danger">
      <p class="text-caption font-semibold text-ink-2">{{ session()?.severityReason }}</p>
      <p class="mt-2 text-h2 text-ink" aria-live="assertive">{{ copy.severeQuestion }}</p>
      <app-emergency-buttons class="mt-5" />
      @if (referent(); as r) {
        <p class="mt-4 flex items-center gap-2 text-body text-ink">
          <span class="tick inline-flex h-7 w-7 items-center justify-center rounded-full"><ui-icon name="check" [size]="18" [stroke]="2.5" /></span>
          {{ copy.severeNotified(r.name) }}
        </p>
      }
      <p class="mt-3 flex items-center gap-2 text-caption text-ink-2">
        <ui-icon name="shield-check" [size]="18" />
        {{ copy.never }}
      </p>
      <ui-button class="mt-5" variant="secondary" size="lg" [block]="true" (click)="severeOpen.set(false)">{{ copy.severeStay }}</ui-button>
    </ui-sheet>

    @if (calling(); as c) {
      <app-mock-call [contact]="c.contact" [reason]="c.reason" (hangUp)="hangUp()" />
    }
  `,
  styles: `
    .state-in { animation: relais-rise-in var(--d-slow) var(--e-standard) both; }
    .demo-tag { display: inline-flex; align-items: center; gap: var(--sp-2); border-radius: var(--r-full); background: var(--c-surface-2); padding: var(--sp-1) var(--sp-3); font-size: var(--fs-caption); line-height: var(--lh-caption); font-weight: 700; color: var(--c-ink-2); }
    .live-dot { width: 8px; height: 8px; border-radius: 999px; background: var(--c-calm); animation: relais-pulse 2.4s var(--e-standard) infinite; }
    .sim-btn { display: flex; min-height: var(--touch-lg); align-items: center; justify-content: center; gap: var(--sp-2); border-radius: var(--r-md); background: var(--c-surface); border: 1px solid var(--c-border); font-weight: 700; color: var(--c-ink); padding: 0 var(--sp-3); }
    .sim-btn:hover:not(:disabled) { background: var(--c-surface-2); }
    .sim-btn:disabled { opacity: .5; }
    .detect-backdrop { z-index: var(--z-sheet); background: color-mix(in srgb, var(--c-bg) 55%, transparent); backdrop-filter: blur(3px); animation: relais-fade-in var(--d-base) var(--e-standard) both; }
    .detect { z-index: var(--z-sheet); max-height: calc(100dvh - var(--banner-h) - var(--header-h) - var(--sp-2)); padding-bottom: max(var(--sp-6), env(safe-area-inset-bottom)); }
    @media (min-width: 768px) { .detect { bottom: var(--sp-6); border-radius: var(--r-xl); } }
    .rec { background: color-mix(in srgb, var(--c-danger) 22%, var(--c-surface)); color: var(--c-ink); }
    .rec-dot { width: 10px; height: 10px; border-radius: 999px; background: var(--c-danger); animation: relais-pulse 1.6s var(--e-standard) infinite; }
    .tick { background: var(--c-calm); color: var(--c-on-solid); animation: tick-in var(--d-slow) var(--e-spring) both; }
    @keyframes tick-in { from { transform: scale(.3); opacity: 0; } to { transform: none; opacity: 1; } }
    .manage {
      display: inline-flex; width: 128px; height: 128px; flex-direction: column; align-items: center; justify-content: center; gap: var(--sp-1);
      border-radius: 999px; background: var(--c-primary-700); color: var(--c-on-primary); font-size: var(--fs-h2); font-weight: 800; box-shadow: var(--sh-3);
    }
    .manage:hover { background: var(--c-primary-600); }
    .bubble { background: var(--c-surface-2); border-top-left-radius: var(--sp-1); }
    .bubble.me { background: color-mix(in srgb, var(--c-primary-500) 18%, var(--c-surface)); border-top-left-radius: var(--r-md); border-top-right-radius: var(--sp-1); }
    .sweep-card .sweep { position: absolute; inset: 0; background: linear-gradient(100deg, transparent 20%, color-mix(in srgb, var(--c-primary-300) 22%, transparent) 50%, transparent 80%); transform: translateX(-100%); animation: sweep 1.1s var(--e-standard) infinite; pointer-events: none; }
    @keyframes sweep { to { transform: translateX(100%); } }
    .check-circle { stroke-dasharray: 277; stroke-dashoffset: 277; animation: draw 600ms var(--e-standard) forwards; }
    .check-mark { stroke-dasharray: 60; stroke-dashoffset: 60; animation: draw 360ms var(--e-standard) 450ms forwards; }
    @keyframes draw { to { stroke-dashoffset: 0; } }
    .wrap { max-width: 640px; }
    .review-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-4); }
    .review-right { display: flex; flex-direction: column; gap: var(--sp-4); }
    @media (min-width: 1024px) {
      .wrap.wide { max-width: 1120px; }
      .review-grid { grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); column-gap: var(--sp-6); align-items: start; }
      .review-left { position: sticky; top: calc(var(--banner-h) + var(--header-h) + var(--sp-4)); }
    }
    .link-btn { display: inline-flex; min-height: var(--touch-lg); align-items: center; justify-content: center; gap: var(--sp-3); border-radius: var(--r-full); padding: 0 var(--sp-6); background: var(--c-primary-700); color: var(--c-on-primary); font-size: var(--fs-body-lg); font-weight: 700; box-shadow: var(--sh-1); }
    .link-btn:hover { background: var(--c-primary-600); }
    .actions { position: sticky; bottom: 0; padding: var(--sp-3) 0 max(var(--sp-3), env(safe-area-inset-bottom)); background: linear-gradient(to top, var(--c-bg) 70%, transparent); }
  `,
})
export class WatchPage {
  private readonly store = inject(SessionStore);
  private readonly crisisApi = inject(CrisisApi);
  private readonly guidanceApi = inject(GuidanceApi);
  private readonly settings = inject(SettingsService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  protected readonly copy = WATCH_COPY;
  protected readonly mmss = mmss;

  protected readonly childId = computed(() => this.store.selectedChild()?.id ?? null);
  protected readonly childName = computed(() => this.store.selectedChild()?.firstName ?? '');

  protected readonly state = signal<WatchState>('off');
  protected readonly consentOpen = signal(false);
  protected readonly simOpen = signal(false);
  protected readonly starting = signal(false);
  protected readonly session_ = signal<CrisisSessionDto | null>(null);
  protected readonly session = this.session_.asReadonly();
  protected readonly severity = computed<CrisisSeverity | null>(() => this.session_()?.severity ?? null);
  protected readonly severeOpen = signal(false);
  protected readonly acked = signal(false);
  protected readonly escalated = signal(false);
  protected readonly calling = signal<{ contact: ContactDto; reason: string } | null>(null);
  protected readonly ticked = signal(0);
  protected readonly listenSeconds = signal(0);
  protected readonly recSeconds = signal(0);
  protected readonly topAction = signal<ActionDto | null>(null);
  protected readonly circle = signal<ContactDto[]>([]);
  protected readonly analysis = signal<CrisisAnalysisDto | null>(null);
  protected readonly draft = signal<EpisodeDraftDto>({ signCodes: [], strategyCodes: [], helpedCodes: [], outcome: 'DESESCALADE_REUSSIE', typeCode: 'VIO_SYMBOLIQUE', minutes: 1, placeLabel: '' });
  protected readonly correcting = signal(false);
  protected readonly saving = signal(false);
  protected readonly episode = signal<EpisodeDto | null>(null);
  /** Where the saved episode happened (only with the location consent): asks for a difficult place there. */
  protected readonly savedAt = computed(() => {
    const e = this.episode();
    return e?.lat != null && e?.lng != null ? { lat: e.lat, lng: e.lng } : null;
  });

  /** Who Relais rings without "Je gère": the first circle contact flagged callIfNoFeedback. */
  protected readonly callTarget = computed<ContactDto | null>(() => {
    const me = this.store.persona()?.firstName;
    return this.circle().find((c) => c.callIfNoFeedback && c.name !== me) ?? null;
  });
  protected readonly referent = computed<ContactDto | null>(
    () => this.session_()?.notified.find((c) => /référent/i.test(c.relation)) ?? this.session_()?.notified[0] ?? null,
  );
  protected readonly summaryLines = computed(() =>
    (this.analysis()?.summary ?? '')
      .split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý«])/)
      .map((l) => l.trim())
      .filter(Boolean),
  );

  private readonly detectPanel = viewChild<ElementRef<HTMLElement>>('detectPanel');
  private readonly bubbles = viewChild<ElementRef<HTMLElement>>('bubbles');
  private readonly simPanel = viewChild<ElementRef<HTMLElement>>('simPanel');
  private listenTimer: ReturnType<typeof setInterval> | null = null;
  private recTimer: ReturnType<typeof setInterval> | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.clearTimers());
    // A saved vocabulary change while listening: re-word the prefetched top action.
    toObservable(this.store.settingsVersion)
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => {
        const id = this.childId();
        if (id && this.state() !== 'off') this.prefetchTopAction(id);
      });
  }

  // ------------------------------------------------------------------ off → listening

  protected activate(): void {
    if (!this.store.settings().consents.audio) {
      this.consentOpen.set(true);
      return;
    }
    this.startListening();
  }

  protected acceptConsent(): void {
    this.settings.patch({ consents: { ...this.store.settings().consents, audio: true, shareCircle: true } }, 0);
    this.consentOpen.set(false);
    this.startListening();
  }

  private startListening(): void {
    const id = this.childId();
    if (!id) return;
    this.state.set('listening');
    this.listenSeconds.set(0);
    this.restartTimer('listen');
    // Prefetch what the detected sheet shows: the top action ("ça monte") and the circle.
    this.prefetchTopAction(id);
    this.crisisApi
      .circle(id)
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        if (!list) return;
        const me = this.store.persona()?.firstName;
        this.circle.set(list.filter((c) => c.notifyOnCrisis && c.name !== me));
      });
  }

  private prefetchTopAction(id: string): void {
    this.guidanceApi
      .forChild(id, { level: 2 })
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((g) => {
        this.topAction.set(g?.steps[0] ?? null);
        if (g && !this.circle().length) this.circle.set(g.whoToCall.filter((c) => c.notifyOnCrisis));
      });
  }

  protected toggleSim(): void {
    this.simOpen.update((v) => !v);
    if (!this.simOpen()) return;
    afterNextRender(() => this.simPanel()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), {
      injector: this.injector,
    });
  }

  protected stop(): void {
    this.clearTimers();
    this.simOpen.set(false);
    this.state.set('off');
  }

  // ------------------------------------------------------------------ detection

  protected simulate(severity: CrisisSeverity): void {
    const id = this.childId();
    if (!id || this.starting()) return;
    this.starting.set(true);
    this.crisisApi
      .start(id, { source: 'detector', simulate: severity })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (s) => {
          this.starting.set(false);
          this.session_.set(s);
          this.acked.set(false);
          this.escalated.set(false);
          this.ticked.set(0);
          this.recSeconds.set(0);
          this.state.set('recording');
          this.simOpen.set(false);
          this.restartTimer('rec');
          this.tickCircle(s.notified.length);
          globalThis.navigator?.vibrate?.(160);
          afterNextRender(
            () => {
              const panel = this.detectPanel()?.nativeElement;
              if (panel) {
                springUp(panel, 48);
                panel.focus({ preventScroll: true });
              }
              if (s.severity === 'severe') this.severeOpen.set(true);
            },
            { injector: this.injector },
          );
        },
        error: () => {
          this.starting.set(false);
          this.toast.connectionProblem();
        },
      });
  }

  protected iManage(): void {
    const s = this.session_();
    if (!s) return;
    this.acked.set(true);
    this.crisisApi.ack(s.id).subscribe({ error: () => undefined });
  }

  /** The "Je gère" ring ran out: Relais rings the first circle contact (mock call). */
  protected escalate(): void {
    const s = this.session_();
    if (!s || this.acked() || this.escalated()) return;
    this.escalated.set(true);
    this.severeOpen.set(false);
    this.crisisApi
      .escalate(s.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (e) => this.calling.set({ contact: e.calling, reason: e.reason }),
        error: () => {
          const c = this.callTarget();
          if (c) this.calling.set({ contact: c, reason: `Pas de nouvelles. Relais appelle ${c.name}.` });
        },
      });
  }

  protected hangUp(): void {
    this.calling.set(null);
  }

  // ------------------------------------------------------------------ ended → analysing → review

  protected end(): void {
    const s = this.session_();
    if (!s) return;
    this.severeOpen.set(false);
    this.calling.set(null);
    this.clearTimers();
    this.state.set('analysing');
    this.correcting.set(false);
    window.scrollTo({ top: 0 });
    forkJoin({ a: this.crisisApi.end(s.id), wait: timer(ANALYSIS_MIN_MS) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ a }) => {
          this.analysis.set(a);
          this.draft.set({ ...a.draft });
          this.state.set('review');
          window.scrollTo({ top: 0 });
          afterNextRender(
            () => {
              const list = this.bubbles()?.nativeElement.querySelectorAll('li');
              if (list) staggerIn(list, 0.12, 6);
            },
            { injector: this.injector },
          );
        },
        error: () => {
          this.toast.connectionProblem(() => this.end());
          this.state.set('recording');
        },
      });
  }

  protected save(): void {
    const s = this.session_();
    if (!s || this.saving()) return;
    this.saving.set(true);
    this.crisisApi
      .saveJournal(s.id, this.draft())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (e) => {
          this.saving.set(false);
          this.episode.set(e);
          this.state.set('saved');
          window.scrollTo({ top: 0 });
          this.toast.success(WATCH_COPY.saved);
        },
        error: () => {
          this.saving.set(false);
          this.toast.show(WATCH_COPY.saveError, { tone: 'watch', icon: 'wifi-off' });
        },
      });
  }

  protected resume(): void {
    this.session_.set(null);
    this.analysis.set(null);
    this.episode.set(null);
    this.startListening();
  }

  // ------------------------------------------------------------------ helpers

  protected minutes(a: CrisisAnalysisDto): number {
    return Math.max(1, Math.round(a.durationSeconds / 60));
  }

  /** French typography on API text: thin no-break space inside « » and before ? ! : ; */
  protected fr(text: string): string {
    return text.replace(/« /g, `«${NNBSP}`).replace(/ ([»?!:;])/g, `${NNBSP}$1`);
  }

  /** « Écouter » on the transcript: each line in order, with who spoke. */
  protected spokenTranscript(a: CrisisAnalysisDto): string[] {
    return a.transcript.map((l) => `${l.speaker === 'adulte' ? this.copy.adult : this.childName()} : ${l.text}`);
  }

  protected say(a: ActionDto): string {
    return quote(a.say ?? '');
  }

  /** Contacts tick one by one, 400 ms apart (SPEC §7.5). */
  private tickCircle(total: number): void {
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = setInterval(() => {
      if (this.ticked() >= total) {
        if (this.tickTimer) clearInterval(this.tickTimer);
        this.tickTimer = null;
        return;
      }
      this.ticked.update((n) => n + 1);
    }, TICK_MS);
  }

  private restartTimer(kind: 'listen' | 'rec'): void {
    if (kind === 'listen') {
      if (this.listenTimer) clearInterval(this.listenTimer);
      this.listenTimer = setInterval(() => this.listenSeconds.update((n) => n + 1), 1000);
    } else {
      if (this.recTimer) clearInterval(this.recTimer);
      this.recTimer = setInterval(() => this.recSeconds.update((n) => n + 1), 1000);
    }
  }

  private clearTimers(): void {
    for (const t of [this.listenTimer, this.recTimer, this.tickTimer]) if (t) clearInterval(t);
    this.listenTimer = this.recTimer = this.tickTimer = null;
  }
}
