import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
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
  imports: [IconButtonComponent, IconComponent, SheetComponent],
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

    <ui-sheet [open]="open()" (openChange)="setOpen($event)" [title]="copy.title">
      <div class="flex flex-col gap-3">
        <p class="text-caption font-semibold text-ink-2">{{ copy.label }}</p>

        <div #log class="flex max-h-[45vh] min-h-[6rem] flex-col gap-2 overflow-y-auto" aria-live="polite">
          @if (turns().length === 0) {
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
          @if (voice.supported) {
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

  protected readonly open = signal(false);
  protected readonly turns = signal<Turn[]>([]);
  protected readonly thinking = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly draft = signal('');
  private readonly log = viewChild<ElementRef<HTMLElement>>('log');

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
    if (value && childId) this.api.prime(childId).subscribe({ error: () => undefined });
    if (!value) this.reset();
  }

  protected async toggleVoice(): Promise<void> {
    if (this.voice.listening()) {
      this.voice.stop();
      return;
    }
    this.speech.stop();
    const gen = this.generation;
    const heard = await this.voice.listenOnce();
    if (!heard || gen !== this.generation) return;
    this.draft.set(heard.slice(0, MAX_LENGTH));
    this.send();
  }

  protected send(): void {
    const text = this.draft().trim();
    const childId = this.session.selectedChildId();
    if (!text || !childId || this.thinking()) return;

    this.error.set(null);
    this.draft.set('');
    this.turns.update((t) => [...t, { id: this.nextId++, role: 'user', text }]);
    const messages: ChatMessageDto[] = this.turns()
      .slice(-MAX_TURNS)
      .map(({ role, text }) => ({ role, text }));
    // The server wants the conversation to start anywhere but end with the adult.
    this.thinking.set(true);
    const gen = this.generation;
    this.api.chat(childId, messages).subscribe({
      next: (r) => {
        if (gen !== this.generation) return;
        this.thinking.set(false);
        this.turns.update((t) => [...t, { id: this.nextId++, role: 'assistant', text: r.reply }]);
      },
      error: (e: unknown) => {
        if (gen !== this.generation) return;
        this.thinking.set(false);
        this.error.set(e instanceof HttpErrorResponse && e.status === 400 ? this.copy.tooLong : this.copy.failed);
      },
    });
  }

  private reset(): void {
    this.generation++;
    this.voice.stop();
    if (this.speech.speakingId()?.startsWith('chat-')) this.speech.stop();
    this.turns.set([]);
    this.thinking.set(false);
    this.error.set(null);
    this.draft.set('');
  }
}
