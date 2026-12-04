import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, input } from '@angular/core';
import { SpeechService } from '../core/speech.service';
import { IconComponent } from './icon.component';

export type ReadAloudVariant = 'soft' | 'ghost' | 'outline';

const VARIANTS: Record<ReadAloudVariant, string> = {
  soft: 'bg-primary-50 text-primary-700 hover:bg-primary-100',
  ghost: 'text-primary-700 hover:bg-surface-2',
  outline: 'bg-surface text-primary-700 border border-border shadow-1 hover:bg-surface-2',
};

let nextId = 0;

/**
 * « Écouter » / « Arrêter »: reads `text` aloud in French on the device (Web Speech API,
 * SpeechService). 48 px, aria-pressed while reading, three small level bars move while it
 * speaks (still under reduced motion). Hidden when the browser cannot speak. Text is cleaned
 * for the ear by the service (no « », ·, codes; "12 h 13" read naturally).
 *   <ui-read-aloud [text]="['Les 5 choses à savoir sur Axel', item1, item2]" what="les 5 choses à savoir" />
 *   <ui-read-aloud [text]="sentence" [compact]="true" />   (icon only, round)
 */
@Component({
  selector: 'ui-read-aloud',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex', '[class.hidden]': '!supported' },
  template: `
    @if (supported) {
      <button
        type="button"
        [class]="classes()"
        [attr.aria-pressed]="playing()"
        [attr.title]="compact() ? (playing() ? stopLabel() : label()) : null"
        (click)="toggle()"
      >
        <span class="relative inline-flex h-6 w-6 shrink-0 items-center justify-center" aria-hidden="true">
          @if (playing()) {
            <ui-icon name="square" [size]="16" [stroke]="2.5" class="stop-icon" />
          } @else {
            <ui-icon name="volume-2" [size]="22" />
          }
        </span>
        <span [class.sr-only]="compact()">{{ playing() ? stopLabel() : label() }}@if (what()) {<span class="sr-only"> {{ what() }}</span>}</span>
        @if (playing() && !compact()) {
          <span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>
        }
      </button>
    }
  `,
  styles: `
    .bars { display: inline-flex; align-items: flex-end; gap: 2px; height: 14px; margin-left: 2px; }
    .bars i { display: block; width: 3px; height: 100%; border-radius: var(--r-full); background: currentColor; opacity: 0.75; transform-origin: bottom; animation: ra-level 900ms var(--e-standard) infinite alternate; }
    .bars i:nth-child(2) { animation-delay: -300ms; }
    .bars i:nth-child(3) { animation-delay: -600ms; }
    @keyframes ra-level { from { transform: scaleY(0.3); } to { transform: scaleY(1); } }
    /* calm-dark (Ça monte, Plan B, Veille): primary-50/100 stay light there, so tint the surface instead. */
    :host-context([data-theme='calm-dark']) .ra-soft { background: color-mix(in srgb, var(--c-primary-500) 18%, var(--c-surface)); color: var(--c-ink); }
    :host-context([data-theme='calm-dark']) .ra-soft:hover { background: color-mix(in srgb, var(--c-primary-500) 28%, var(--c-surface)); }
    :host-context([data-theme='calm-dark']) .ra { --tw-ring-color: var(--c-primary-500); }
    .stop-icon { animation: relais-fade-in var(--d-fast) var(--e-standard) both; }
    :host-context([data-motion='reduced']) .bars i { animation: none; transform: scaleY(0.6); }
    @media (prefers-reduced-motion: reduce) { .bars i { animation: none; transform: scaleY(0.6); } }
  `,
})
export class ReadAloudComponent implements OnDestroy {
  /** What to read: one string, or parts read in order (each becomes a sentence). */
  readonly text = input.required<string | readonly string[]>();
  readonly label = input('Écouter');
  readonly stopLabel = input('Arrêter');
  /** Completes the accessible name for screen readers: « Écouter » + what, e.g. « le plan B ». */
  readonly what = input<string | null>(null);
  readonly variant = input<ReadAloudVariant>('soft');
  /** Icon only, round 48 px (the label stays for screen readers and as a tooltip). */
  readonly compact = input(false);

  private readonly speech = inject(SpeechService);
  private readonly id = `read-aloud-${++nextId}`;

  protected readonly supported = this.speech.supported;
  protected readonly playing = computed(() => this.speech.speakingId() === this.id);
  protected readonly classes = computed(
    () =>
      `ra ra-${this.variant()} press inline-flex min-h-touch items-center justify-center gap-2 rounded-full font-bold text-body leading-tight ` +
      `transition-colors duration-fast ease-standard select-none ` +
      `${this.compact() ? 'w-touch' : 'px-4'} ${VARIANTS[this.variant()]}` +
      (this.playing() ? ' ring-2 ring-primary-300' : ''),
  );

  protected toggle(): void {
    this.speech.toggle(this.text(), this.id);
  }

  ngOnDestroy(): void {
    if (this.playing()) this.speech.stop();
  }
}
