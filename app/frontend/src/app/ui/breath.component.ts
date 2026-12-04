import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';

/**
 * Souffle: breathing circle for the adult. Scales 0.6 → 1 in 4 s ("Inspirez"), back in 6 s
 * ("Expirez"), until closed. Reduced motion: words with a slow opacity change only.
 *   <ui-breath [running]="open" />
 */
@Component({
  selector: 'ui-breath',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col items-center gap-6' },
  template: `
    <div class="relative flex items-center justify-center" [style.width.px]="size()" [style.height.px]="size()" aria-hidden="true">
      <span class="absolute inset-0 rounded-full border-2 border-primary-100 bg-primary-50"></span>
      <span
        class="circle absolute inset-0 rounded-full bg-primary-300"
        [class.inhale]="phase() === 'in'"
        [class.exhale]="phase() === 'out'"
      ></span>
      <span class="relative text-h1 font-extrabold text-ink">{{ phase() === 'in' ? 'Inspirez' : 'Expirez' }}</span>
    </div>
    <p class="sr-only" aria-live="polite">{{ phase() === 'in' ? 'Inspirez' : 'Expirez' }}</p>
    <ng-content />
  `,
  styles: `
    .circle { transform: scale(.6); opacity: .9; background: radial-gradient(circle at 35% 30%, var(--c-primary-100), var(--c-primary-300) 70%); box-shadow: 0 0 0 10px color-mix(in srgb, var(--c-primary-300) 25%, transparent); }
    .circle.inhale { transform: scale(1); transition: transform 4s cubic-bezier(.37,0,.63,1); }
    .circle.exhale { transform: scale(.6); transition: transform 6s cubic-bezier(.37,0,.63,1); }
    :host-context([data-motion='reduced']) .circle { transform: scale(.85) !important; transition: opacity 1.2s linear !important; }
    :host-context([data-motion='reduced']) .circle.exhale { opacity: .45; }
    @media (prefers-reduced-motion: reduce) {
      .circle { transform: scale(.85) !important; transition: opacity 1.2s linear !important; }
      .circle.exhale { opacity: .45; }
    }
  `,
})
export class BreathComponent {
  readonly running = input(true);
  readonly size = input(220);
  protected readonly phase = signal<'in' | 'out'>('out');

  constructor() {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const clear = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
    const step = (p: 'in' | 'out') => {
      this.phase.set(p);
      timer = setTimeout(() => step(p === 'in' ? 'out' : 'in'), p === 'in' ? 4000 : 6000);
    };
    effect(() => {
      const running = this.running();
      untracked(() => {
        clear();
        if (running) timer = setTimeout(() => step('in'), 50);
        else this.phase.set('out');
      });
    });
    inject(DestroyRef).onDestroy(clear);
  }
}
