import { ChangeDetectionStrategy, Component, ElementRef, computed, input, model, output, viewChild } from '@angular/core';
import { IconComponent } from './icon.component';
import { heartBurst } from '../core/motion';

/**
 * "Ça m'a aidé" heart toggle with count (optimistic). Heart springs with six particles.
 *   <ui-like [(liked)]="post.likedByMe" [count]="post.likes" (toggled)="like(post)" />
 */
@Component({
  selector: 'ui-like',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `
    <button
      type="button"
      class="press inline-flex min-h-touch items-center gap-2 rounded-full px-3 text-body font-semibold transition-colors duration-fast"
      [class]="liked() ? 'bg-tension-soft text-tension-ink hover:bg-tension-soft' : 'text-ink-2 hover:bg-surface-2 hover:text-ink'"
      [attr.aria-pressed]="liked()"
      [attr.aria-label]="label() + ', ' + count() + (count() > 1 ? ' personnes' : ' personne')"
      (click)="toggle()"
    >
      <span #heart class="relative inline-flex">
        <ui-icon name="heart" [size]="22" [class.heart-on]="liked()" />
      </span>
      @if (showLabel()) {
        <span>{{ label() }}</span>
      }
      <!-- Rolling count (SPEC §7.5): the old value rolls out while the new one rolls in, in the
           direction of the change. Nothing moves on first paint; reduced motion swaps in place. -->
      <span class="roll t-num relative inline-flex overflow-hidden" aria-hidden="true">
        @for (r of [roll()]; track r.key) {
          @if (r.prev !== null) {
            <span class="roll-out" [class.down]="r.down">{{ r.prev }}</span>
          }
          <span class="roll-in" [class.moving]="r.prev !== null" [class.down]="r.down">{{ r.now }}</span>
        }
      </span>
    </button>
  `,
  styles: `
    :host ::ng-deep .heart-on svg { fill: var(--c-tension); stroke: var(--c-tension); }
    :host ::ng-deep .heart-on svg path { animation: heart-fill var(--d-base) var(--e-standard) both; }
    @keyframes heart-fill { from { fill-opacity: 0; } to { fill-opacity: 1; } }
    .roll { height: var(--lh-body); line-height: var(--lh-body); }
    .roll-in, .roll-out { display: inline-block; }
    .roll-in.moving { animation: roll-in-up var(--d-base) var(--e-spring) both; }
    .roll-in.moving.down { animation-name: roll-in-down; }
    .roll-out { position: absolute; left: 0; top: 0; animation: roll-out-up var(--d-base) var(--e-standard) forwards; }
    .roll-out.down { animation-name: roll-out-down; }
    @keyframes roll-in-up { from { transform: translateY(100%); opacity: 0; } to { transform: none; opacity: 1; } }
    @keyframes roll-in-down { from { transform: translateY(-100%); opacity: 0; } to { transform: none; opacity: 1; } }
    @keyframes roll-out-up { from { transform: none; opacity: 1; } to { transform: translateY(-100%); opacity: 0; } }
    @keyframes roll-out-down { from { transform: none; opacity: 1; } to { transform: translateY(100%); opacity: 0; } }
    /* Reduced motion: the global rule turns keyframes into a fade-in, so drop the leaving value. */
    @media (prefers-reduced-motion: reduce) { .roll-out { display: none; } }
    :host-context([data-motion='reduced']) .roll-out { display: none; }
  `,
})
export class LikeComponent {
  readonly liked = model(false);
  readonly count = input(0);
  readonly label = input('Ça m’a aidé');
  readonly showLabel = input(true);
  /** Emits the new liked state; the parent updates the count and calls the API. */
  readonly toggled = output<boolean>();

  private readonly heart = viewChild.required<ElementRef<HTMLElement>>('heart');
  private lastCount: number | null = null;
  private rolls = 0;
  /** Current and previous count; a new key per change so the digits re-render and roll. */
  protected readonly roll = computed(() => {
    const now = this.count();
    const prev = this.lastCount;
    this.lastCount = now;
    if (prev === null || prev === now) return { now, prev: null, down: false, key: this.rolls };
    return { now, prev, down: now < prev, key: ++this.rolls };
  });

  protected toggle(): void {
    const next = !this.liked();
    this.liked.set(next);
    if (next) heartBurst(this.heart().nativeElement);
    this.toggled.emit(next);
  }
}
