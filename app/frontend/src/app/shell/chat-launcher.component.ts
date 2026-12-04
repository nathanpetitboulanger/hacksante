import { HttpErrorResponse } from '@angular/common/http';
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
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { ChatApi, ChatMessageDto } from '../core/api/chat.api';
import { SessionStore } from '../core/session.store';
import { SpeechService } from '../core/speech.service';
import { VoiceInputService } from '../core/voice-input.service';
import { AssistantPanelService } from '../core/assistant-panel.service';
import { HelpApi, HelpRequestCreatedDto } from '../core/api/help.api';
import { EmergencyButtonsComponent, telHref } from '../features/rising/call-sheet.component';
import { IconButtonComponent } from '../ui/icon-button.component';
import { IconComponent } from '../ui/icon.component';
import { SheetComponent } from '../ui/sheet.component';
import { CHAT_COPY } from './chat.copy';

interface Turn {
  id: number;
  role: 'user' | 'assistant';
  text: string;
}

/** Screens with their own assistant, or before a profile is chosen. */
const HIDDEN_ROUTES = ['/bienvenue', '/aide'];
/** Server limits (POST /children/{id}/chat). */
const MAX_TURNS = 30;
const MAX_LENGTH = 1000;

/**
 * Floating 💬 button (bottom right, above the phone bottom bar) that opens a sheet to chat with the
 * local assistant about the selected child or the app, by typing or by voice. The conversation lives
 * only here: cleared on close and on persona or child change.
 */
@Component({
  selector: 'app-chat-launcher',
  standalone: true,
  imports: [EmergencyButtonsComponent, IconButtonComponent, IconComponent, SheetComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible() && floating()) {
      <button
        type="button"
        class="chat-fab press fixed right-4 z-nav inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary-700 text-on-primary shadow-2 transition-transform duration-fast hover:scale-105 lg:right-6"
        [class.above-nav]="withNav()"
        [attr.aria-label]="copy.open"
        aria-haspopup="dialog"
        [attr.aria-expanded]="open()"
        (click)="openPanel()"
      >
        <ui-icon name="message-circle" [size]="26" />
      </button>
    }

    <ui-sheet [open]="open()" (openChange)="setOpen($event)" [title]="mode() === 'help' ? copy.helpTitle : copy.title">
      <div class="flex flex-col gap-3">
        @if (mode() === 'help') {
          <div class="flex flex-col gap-2">
            <p class="flex items-center gap-2 rounded-md bg-surface-2 px-3 py-2 text-body font-semibold text-ink" role="status">
              <ui-icon [name]="helpStatus() === 'seen' ? 'circle-check' : 'bell'" [size]="20" />{{ helpStatusText() }}
            </p>
            <button
              type="button"
              class="press inline-flex min-h-touch items-center justify-center gap-2 rounded-full bg-danger-ink px-4 text-body font-bold text-on-solid shadow-1"
              (click)="setOpen(false)"
            >
              <ui-icon name="phone-off" [size]="20" />{{ copy.endCall }}
            </button>
          </div>
        }
        <p class="text-caption font-semibold text-ink-2">{{ mode() === 'help' ? copy.helpLabel : copy.label }}</p>

        <div #log class="flex max-h-[45vh] min-h-[6rem] flex-col gap-2 overflow-y-auto" aria-live="polite">
          @if (turns().length === 0 && mode() === 'chat') {
            <p class="text-body text-ink-2">{{ copy.intro(childName()) }}</p>
          }
          @for (t of turns(); track t.id) {
            @if (t.role === 'user') {
              <p class="max-w-[85%] self-end whitespace-pre-wrap rounded-lg bg-primary-700 px-3 py-2 text-body text-on-primary">
                <span class="sr-only">{{ copy.you }} : </span>{{ t.text }}
              </p>
            } @else {
              <div class="flex max-w-[92%] items-start gap-1 self-start">
                <p class="whitespace-pre-wrap rounded-lg bg-surface-2 px-3 py-2 text-body text-ink">
                  <span class="sr-only">{{ copy.assistant }} : </span>{{ t.text }}
                </p>
                @if (speech.supported) {
                  <ui-icon-button
                    icon="volume-2"
                    [label]="copy.listen"
                    [pressed]="speech.speakingId() === 'chat-' + t.id"
                    (click)="speech.toggle(t.text, 'chat-' + t.id)"
                  />
                }
              </div>
            }
          }
          @if (thinking()) {
            <p class="flex items-center gap-2 text-caption text-ink-2">
              <ui-icon name="loader-circle" [size]="16" class="animate-spin" />{{ copy.thinking }}
            </p>
          }
        </div>

        @if (error(); as e) {
          <p class="text-caption font-semibold text-danger-ink" role="alert">{{ e }}</p>
        }

        @if (mode() === 'help') {
          <p class="flex items-center justify-center gap-2 text-body font-semibold text-ink-2" aria-live="polite">
            @if (micBlocked()) {
              <ui-icon name="mic" [size]="20" />{{ copy.micBlocked }}
            } @else if (thinking()) {
              <ui-icon name="loader-circle" [size]="20" class="animate-spin" />{{ copy.thinking }}
            } @else if (speech.speakingId()) {
              <ui-icon name="volume-2" [size]="20" />{{ copy.assistantSpeaking }}
            } @else if (voice.listening()) {
              <span class="relative inline-flex h-3 w-3"><span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary-500 opacity-75"></span><span class="relative inline-flex h-3 w-3 rounded-full bg-primary-700"></span></span>{{ copy.listening }}
            }
          </p>
        }

        <form class="flex items-center gap-2" (submit)="$event.preventDefault(); send()">
          <input
            #field
            type="text"
            class="min-h-touch min-w-0 flex-1 rounded-md border border-border bg-surface px-3 text-body text-ink placeholder:text-ink-2"
            [placeholder]="voice.listening() ? copy.listening : copy.placeholder"
            [attr.aria-label]="copy.field"
            [maxLength]="maxLength"
            [value]="draft()"
            (input)="draft.set(field.value)"
            autocomplete="off"
            enterkeyhint="send"
          />
          @if (voice.supported && mode() === 'chat') {
            <ui-icon-button
              [icon]="voice.listening() ? 'square' : 'mic'"
              [label]="voice.listening() ? copy.stopListening : copy.speak"
              [pressed]="voice.listening()"
              [disabled]="thinking()"
              (click)="toggleVoice()"
            />
          }
          <ui-icon-button
            icon="send"
            variant="primary"
            [label]="copy.send"
            [disabled]="thinking() || !draft().trim()"
            (click)="send()"
          />
        </form>

        @if (mode() === 'help') {
          @if (help()?.directCallPhone; as phone) {
            <a
              [href]="tel(phone)"
              class="press inline-flex min-h-touch items-center justify-center gap-2 rounded-full border border-border bg-surface px-4 text-body font-bold text-ink hover:bg-surface-2"
            >
              <ui-icon name="phone" [size]="20" />{{ copy.callNow }}
            </a>
          }
          <app-emergency-buttons />
        }
      </div>
    </ui-sheet>
  `,
  styles: `
    .chat-fab {
      bottom: calc(var(--sp-4, 1rem) + env(safe-area-inset-bottom));
    }
    .chat-fab.above-nav {
      bottom: calc(var(--nav-h) + var(--sp-4, 1rem) + env(safe-area-inset-bottom));
    }
    @media (min-width: 1024px) {
      .chat-fab,
      .chat-fab.above-nav {
        bottom: var(--sp-6, 1.5rem);
      }
    }
  `,
})
export class ChatLauncherComponent {
  /** True when the phone bottom bar is shown: the button sits above it. */
  readonly withNav = input(false);
  /** False on immersive screens with their own bottom dock: the shell header opens the panel instead. */
  readonly floating = input(true);

  protected readonly copy = CHAT_COPY;
  protected readonly maxLength = MAX_LENGTH;
  protected readonly speech = inject(SpeechService);
  protected readonly voice = inject(VoiceInputService);
  private readonly session = inject(SessionStore);
  private readonly api = inject(ChatApi);
  private readonly router = inject(Router);
  private readonly helpApi = inject(HelpApi);
  private readonly panel = inject(AssistantPanelService);
  protected readonly tel = telHref;

  /** chat: free questions (💬). help: « Je veux de l’aide » — request sent, every reply spoken aloud. */
  protected readonly mode = signal<'chat' | 'help'>('chat');
  protected readonly help = signal<HelpRequestCreatedDto | null>(null);
  protected readonly helpStatus = signal<'starting' | 'open' | 'seen' | 'offline'>('starting');
  protected readonly helpStatusText = computed(() => {
    switch (this.helpStatus()) {
      case 'starting':
        return this.copy.helpStarting;
      case 'seen':
        return this.copy.helpSeen;
      case 'offline':
        return this.copy.helpOffline;
      default:
        return (this.help()?.notifiedCount ?? 0) > 0 ? this.copy.helpNotified : this.copy.helpNobody;
    }
  });
  private poll: ReturnType<typeof setInterval> | null = null;
  /** Speech id whose end opens the mic (help mode, hands-free). */
  private pendingListen: string | null = null;
  private pendingSeen = false;
  private quickFails = 0;
  protected readonly micBlocked = signal(false);

  protected readonly open = signal(false);
  protected readonly turns = signal<Turn[]>([]);
  protected readonly thinking = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly draft = signal('');
  private readonly log = viewChild<ElementRef<HTMLElement>>('log');
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly visible = computed(
    () =>
      this.session.hasSession() &&
      !!this.session.selectedChildId() &&
      !HIDDEN_ROUTES.some((r) => this.url().split(/[?#]/)[0].startsWith(r)),
  );
  protected readonly childName = computed(() => this.session.selectedChild()?.firstName ?? 'l’enfant');

  private nextId = 0;
  /** Bumped on every reset: replies to an older conversation are dropped. */
  private generation = 0;

  constructor() {
    effect(() => {
      this.session.personaId();
      this.session.selectedChildId();
      untracked(() => this.reset());
    });
    // Leaving to a hidden screen (e.g. « Je veux de l’aide ») closes the panel.
    effect(() => {
      if (!this.visible()) untracked(() => this.setOpen(false));
    });
    // « Je veux de l’aide » on any screen opens this panel in help mode.
    let lastHelp = untracked(() => this.panel.helpRequests());
    effect(() => {
      const n = this.panel.helpRequests();
      if (n !== lastHelp) {
        lastHelp = n;
        untracked(() => this.startHelp());
      }
    });
    inject(DestroyRef).onDestroy(() => this.stopPoll());
    // Help mode: when the reply being read aloud ends (or fails), listen for the answer.
    effect(() => {
      const speaking = this.speech.speakingId();
      untracked(() => {
        if (!this.pendingListen) return;
        if (speaking === this.pendingListen) {
          this.pendingSeen = true;
          return;
        }
        if (speaking !== null && this.pendingSeen) {
          this.pendingListen = null; // another sound (🔊 replay) took over: no auto-listen
          return;
        }
        if (speaking === null && this.pendingSeen && this.open() && this.mode() === 'help' && !this.thinking()) {
          this.pendingSeen = false;
          void this.listen();
        }
      });
    });
    // Keep the latest message in view.
    effect(() => {
      this.turns();
      this.thinking();
      const el = this.log()?.nativeElement;
      if (el) queueMicrotask(() => (el.scrollTop = el.scrollHeight));
    });
  }

  openPanel(): void {
    if (this.visible()) this.setOpen(true);
  }

  protected setOpen(value: boolean): void {
    if (value === this.open()) return;
    this.open.set(value);
    const childId = this.session.selectedChildId();
    // Best effort: a failed warm-up only means a slower first reply.
    if (value && childId && this.mode() === 'chat') this.api.prime(childId).subscribe({ error: () => undefined });
    if (!value) this.reset();
  }

  protected async toggleVoice(): Promise<void> {
    if (this.voice.listening()) {
      this.voice.stop();
      return;
    }
    await this.listen();
  }

  /** Listens for one sentence and sends it. Silence or refusal: nothing sent, the 🎤 button stays. */
  private async listen(): Promise<void> {
    this.pendingListen = null;
    this.speech.stop();
    const gen = this.generation;
    const started = Date.now();
    const heard = await this.voice.listenOnce();
    if (gen !== this.generation) return;
    if (heard) {
      this.quickFails = 0;
      this.draft.set(heard.slice(0, MAX_LENGTH));
      this.send();
      return;
    }
    // Help mode is a call: silence just means listen again. A mic that fails at once (refused,
    // unavailable) would loop: after 3 instant failures, stop and offer typing.
    if (this.mode() !== 'help' || !this.open() || this.thinking() || this.speech.speakingId()) return;
    this.quickFails = Date.now() - started < 1500 ? this.quickFails + 1 : 0;
    if (this.quickFails >= 3) {
      this.micBlocked.set(true);
      return;
    }
    void this.listen();
  }

  /** Sends the help request (notifies the accompagnateurs) and lets the assistant speak first. */
  private startHelp(): void {
    const childId = this.session.selectedChildId();
    if (!childId) return;
    this.open.set(false);
    this.reset();
    this.mode.set('help');
    this.helpStatus.set('starting');
    this.open.set(true);
    const gen = this.generation;
    this.helpApi.create(childId).subscribe({
      next: (created) => {
        if (gen !== this.generation) {
          this.helpApi.close(created.id).subscribe({ error: () => undefined });
          return;
        }
        this.help.set(created);
        this.helpStatus.set(created.status === 'seen' ? 'seen' : 'open');
        this.addAssistant(created.greeting);
        this.poll = setInterval(() => this.refreshStatus(created.id, gen), 5000);
      },
      error: () => {
        if (gen !== this.generation) return;
        this.helpStatus.set('offline');
      },
    });
  }

  private refreshStatus(id: number, gen: number): void {
    this.helpApi.get(id).subscribe({
      next: (r) => {
        if (gen === this.generation && r.status === 'seen') this.helpStatus.set('seen');
      },
      error: () => undefined,
    });
  }

  /** Adds an assistant bubble; in help mode it is also read aloud. */
  private addAssistant(text: string): void {
    const id = this.nextId++;
    this.turns.update((t) => [...t, { id, role: 'assistant', text }]);
    if (this.mode() !== 'help') return;
    // Hands-free: once the reply has been read aloud, the mic opens by itself.
    this.pendingSeen = false;
    if (this.voice.supported) this.pendingListen = 'chat-' + id;
    if (this.speech.supported) this.speech.speak(text, 'chat-' + id);
    else if (this.voice.supported) void this.listen();
  }

  private stopPoll(): void {
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
  }

  protected send(): void {
    const text = this.draft().trim();
    const childId = this.session.selectedChildId();
    if (!text || !childId || this.thinking()) return;

    this.error.set(null);
    this.draft.set('');
    // The [value] binding may not see a change (draft '' → '' within one tick): clear the element too.
    const el = this.field()?.nativeElement;
    if (el) el.value = '';
    this.turns.update((t) => [...t, { id: this.nextId++, role: 'user', text }]);
    const messages: ChatMessageDto[] = this.turns()
      .slice(-MAX_TURNS)
      .map(({ role, text }) => ({ role, text }));
    // The server wants the conversation to start anywhere but end with the adult.
    this.thinking.set(true);
    const gen = this.generation;
    const helpId = this.mode() === 'help' ? this.help()?.id : undefined;
    if (this.mode() === 'help' && helpId === undefined) {
      this.thinking.set(false);
      this.error.set(this.copy.failed);
      return;
    }
    const call = helpId !== undefined ? this.helpApi.messages(helpId, messages) : this.api.chat(childId, messages);
    call.subscribe({
      next: (r) => {
        if (gen !== this.generation) return;
        this.thinking.set(false);
        this.addAssistant(r.reply);
      },
      error: (e: unknown) => {
        if (gen !== this.generation) return;
        this.thinking.set(false);
        this.error.set(e instanceof HttpErrorResponse && e.status === 400 ? this.copy.tooLong : this.copy.failed);
        if (this.mode() === 'help' && this.voice.supported && !this.micBlocked()) void this.listen();
      },
    });
  }

  private reset(): void {
    this.generation++;
    this.pendingListen = null;
    this.pendingSeen = false;
    this.quickFails = 0;
    this.micBlocked.set(false);
    this.stopPoll();
    const help = this.help();
    if (help) this.helpApi.close(help.id).subscribe({ error: () => undefined });
    this.help.set(null);
    this.mode.set('chat');
    this.voice.stop();
    if (this.speech.speakingId()?.startsWith('chat-')) this.speech.stop();
    this.turns.set([]);
    this.thinking.set(false);
    this.error.set(null);
    this.draft.set('');
  }
}
