import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

const R = 46;
const CIRC = 2 * Math.PI * R;

/**
 * Countdown ring around projected content (e.g. the "Je gère" button). The stroke empties
 * linearly over `seconds`; the last 5 s turn tension. Emits `done` once. Announced
 * (aria-live) every 10 s and cancellable by the parent (running = false).
 *   <ui-countdown-ring [seconds]="20" [running]="waiting" (done)="escalate()">
 *     <ui-button size="lg">Je gère</ui-button>
 *   </ui-countdown-ring>
 */
@Component({
  selector: 'ui-countdown-ring',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative inline-flex items-center justify-center' },
  template: `
    <svg class="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" [attr.r]="r" fill="none" stroke="var(--c-surface-2)" stroke-width="5" />
      <circle
        cx="50"
        cy="50"
        [attr.r]="r"
        fill="none"
        [attr.stroke]="late() ? 'var(--c-tension)' : 'var(--c-primary-600)'"
        stroke-width="5"
        stroke-linecap="round"
        [attr.stroke-dasharray]="circ"
        [attr.stroke-dashoffset]="offset()"
        style="transition: stroke var(--d-base) var(--e-standard)"
      />
    </svg>
    <div class="relative flex flex-col items-center justify-center gap-1" [style.width.px]="size()" [style.height.px]="size()">
      <ng-content />
      @if (showSeconds()) {
        <span class="t-num text-caption font-semibold" [class]="late() ? 'text-tension-ink' : 'text-ink-2'" aria-hidden="true">{{ remaining() }} s</span>
      }
    </div>
    <span class="sr-only" aria-live="polite">{{ announcement() }}</span>
  `,
})
export class CountdownRingComponent {
  readonly seconds = input.required<number>();
  readonly running = input(true);
  readonly size = input(220);
  readonly showSeconds = input(true);
  readonly done = output<void>();

  protected readonly r = R;
  protected readonly circ = CIRC;
  private readonly elapsedMs = signal(0);
  protected readonly remaining = computed(() => Math.max(0, Math.ceil(this.seconds() - this.elapsedMs() / 1000)));
  protected readonly late = computed(() => this.remaining() <= 5);
  protected readonly offset = computed(() => CIRC * Math.min(1, this.elapsedMs() / (this.seconds() * 1000)));
  protected readonly announcement = computed(() => {
    const r = this.remaining();
    return r > 0 && (r % 10 === 0 || r === 5) ? `Encore ${r} secondes` : '';
  });

  constructor() {
    let timer: ReturnType<typeof setInterval> | null = null;
    let fired = false;
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    effect(() => {
      const running = this.running();
      const total = this.seconds() * 1000;
      untracked(() => {
        stop();
        if (!running) return;
        fired = false;
        const startedAt = performance.now() - this.elapsedMs();
        timer = setInterval(() => {
          const e = Math.min(total, performance.now() - startedAt);
          this.elapsedMs.set(e);
          if (e >= total && !fired) {
            fired = true;
            stop();
            this.done.emit();
          }
        }, 100);
      });
    });
    inject(DestroyRef).onDestroy(stop);
  }

  /** Restarts from full. */
  reset(): void {
    this.elapsedMs.set(0);
  }
}
