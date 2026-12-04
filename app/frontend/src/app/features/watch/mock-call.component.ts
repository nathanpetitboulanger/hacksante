import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { ContactDto } from '../../core/api/models';
import { AvatarComponent } from '../../ui/avatar.component';
import { IconComponent } from '../../ui/icon.component';
import { WATCH_COPY } from './watch.copy';

const CONNECT_MS = 2400;

/**
 * Full-screen mock call (SPEC §4.4 "no feedback"): "Relais appelle Mamie Jo…" then "En ligne",
 * with the speaker hint. Pure simulation: nothing is dialled.
 */
@Component({
  selector: 'app-mock-call',
  standalone: true,
  imports: [AvatarComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      #root
      class="call fixed inset-0 flex flex-col items-center px-6 text-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="call-name"
      tabindex="-1"
    >
      <p class="mt-10 inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1 text-caption font-bold text-ink-2">
        <ui-icon name="flask-conical" [size]="16" />
        {{ copy.callSim }}
      </p>
      <p class="mt-6 max-w-[320px] text-body text-ink-2">{{ reason() }}</p>

      <div class="relative mt-10 flex items-center justify-center">
        @if (!online()) {
          <span class="ripple r1" aria-hidden="true"></span>
          <span class="ripple r2" aria-hidden="true"></span>
        }
        <ui-avatar class="relative" [seed]="contact().name" [name]="contact().name" [size]="120" [decorative]="true" />
      </div>
      <h2 id="call-name" class="mt-6 text-display font-extrabold text-ink">{{ contact().name }}</h2>
      <p class="text-body-lg text-ink-2">{{ contact().relation }}</p>
      <p class="t-num mt-3 text-body-lg font-bold" [class]="online() ? 'text-primary-700' : 'text-ink-2'" aria-live="polite">
        {{ online() ? copy.online(elapsed()) : copy.calling }}
      </p>

      @if (online()) {
        <p class="hint mt-8 flex max-w-[360px] items-start gap-3 rounded-md px-4 py-3 text-left text-body-lg text-ink">
          <ui-icon name="volume-2" [size]="24" class="mt-0.5 shrink-0 text-primary-600" />
          <span>{{ copy.speakerHint }}</span>
        </p>
      }

      <div class="mb-12 mt-auto flex items-end gap-10">
        <div class="flex flex-col items-center gap-2">
          <button
            type="button"
            class="press round"
            [class.is-on]="speaker()"
            [attr.aria-pressed]="speaker()"
            [attr.aria-label]="copy.speaker"
            (click)="speaker.set(!speaker())"
          >
            <ui-icon name="volume-2" [size]="30" />
          </button>
          <span class="text-caption font-bold text-ink-2" aria-hidden="true">{{ copy.speaker }}</span>
        </div>
        <div class="flex flex-col items-center gap-2">
          <button type="button" class="press round hang" [attr.aria-label]="copy.hangUp" (click)="hangUp.emit()">
            <ui-icon name="phone-off" [size]="32" />
          </button>
          <span class="text-caption font-bold text-ink-2" aria-hidden="true">{{ copy.hangUp }}</span>
        </div>
      </div>
    </div>
  `,
  styles: `
    .call {
      z-index: calc(var(--z-toast) - 1);
      background: radial-gradient(120% 70% at 50% 30%, var(--c-surface-2) 0%, var(--c-bg) 70%);
      animation: call-in var(--d-slow) var(--e-standard) both;
      padding-bottom: env(safe-area-inset-bottom);
    }
    @keyframes call-in { from { opacity: 0; transform: scale(1.03); } to { opacity: 1; transform: none; } }
    .ripple { position: absolute; width: 120px; height: 120px; border-radius: 999px; border: 2px solid var(--c-primary-500); animation: ripple 2.4s var(--e-standard) infinite; }
    .r2 { animation-delay: 1.2s; }
    @keyframes ripple { from { transform: scale(1); opacity: .7; } to { transform: scale(1.9); opacity: 0; } }
    .hint { background: var(--c-surface); border: 1px solid var(--c-border); animation: relais-rise-in var(--d-slow) var(--e-standard) both; }
    .round { display: inline-flex; width: 76px; height: 76px; align-items: center; justify-content: center; border-radius: 999px; background: var(--c-surface-2); color: var(--c-ink); border: 1px solid var(--c-border); }
    .round.is-on { background: var(--c-primary-700); color: var(--c-on-primary); }
    .hang { background: var(--c-danger); color: var(--c-on-solid); border-color: var(--c-danger); }
  `,
})
export class MockCallComponent {
  readonly contact = input.required<ContactDto>();
  readonly reason = input<string>('');
  readonly hangUp = output<void>();

  protected readonly copy = WATCH_COPY;
  protected readonly online = signal(false);
  protected readonly speaker = signal(false);
  private readonly seconds = signal(0);
  protected readonly elapsed = computed(() => {
    const s = this.seconds();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  constructor() {
    // Rendered on <body>: full screen above the shell header (main is its own stacking context).
    const root: ElementRef<HTMLElement> = inject(ElementRef);
    const host = root.nativeElement;
    afterNextRender(() => {
      host.ownerDocument.body.appendChild(host);
      host.querySelector<HTMLElement>('[role="dialog"]')?.focus();
    });
    let tick: ReturnType<typeof setInterval> | null = null;
    const connect = setTimeout(() => {
      this.online.set(true);
      tick = setInterval(() => this.seconds.update((n) => n + 1), 1000);
    }, CONNECT_MS);
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(connect);
      host.remove();
      if (tick) clearInterval(tick);
    });
  }
}
