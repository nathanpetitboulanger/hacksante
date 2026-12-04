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
      <!-- Rolling count: a new span per value, sliding in from the direction of the change. -->
      <span class="roll t-num relative inline-flex overflow-hidden" aria-hidden="true">
        @for (c of [count()]; track c) {
          <span class="roll-digit" [class.down]="direction() < 0">{{ c }}</span>
        }
      </span>
    </button>
  `,
  styles: `
    :host ::ng-deep .heart-on svg { fill: var(--c-tension); stroke: var(--c-tension); }
    :host ::ng-deep .heart-on svg path { animation: heart-fill var(--d-base) var(--e-standard) both; }
    @keyframes heart-fill { from { fill-opacity: 0; } to { fill-opacity: 1; } }
    .roll { height: var(--lh-body); }
    .roll-digit { display: inline-block; animation: roll-up var(--d-base) var(--e-standard) both; }
    .roll-digit.down { animation-name: roll-down; }
    @keyframes roll-up { from { transform: translateY(70%); opacity: 0; } to { transform: none; opacity: 1; } }
    @keyframes roll-down { from { transform: translateY(-70%); opacity: 0; } to { transform: none; opacity: 1; } }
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
  /** +1 when the count went up (roll up), -1 when it went down. */
  protected readonly direction = computed(() => {
    const c = this.count();
    const prev = this.lastCount;
    this.lastCount = c;
    return prev === null || c >= prev ? 1 : -1;
  });

  protected toggle(): void {
    const next = !this.liked();
    this.liked.set(next);
    if (next) heartBurst(this.heart().nativeElement);
    this.toggled.emit(next);
  }
}
