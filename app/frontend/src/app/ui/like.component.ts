import { ChangeDetectionStrategy, Component, ElementRef, input, model, output, viewChild } from '@angular/core';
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
      [class]="liked() ? 'bg-tension-soft text-tension-ink' : 'text-ink-2 hover:bg-surface-2'"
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
      <span class="t-num" aria-hidden="true">{{ count() }}</span>
    </button>
  `,
  styles: `:host ::ng-deep .heart-on svg { fill: var(--c-tension); stroke: var(--c-tension); }`,
})
export class LikeComponent {
  readonly liked = model(false);
  readonly count = input(0);
  readonly label = input('Ça m’a aidé');
  readonly showLabel = input(true);
  /** Emits the new liked state; the parent updates the count and calls the API. */
  readonly toggled = output<boolean>();

  private readonly heart = viewChild.required<ElementRef<HTMLElement>>('heart');

  protected toggle(): void {
    const next = !this.liked();
    this.liked.set(next);
    if (next) heartBurst(this.heart().nativeElement);
    this.toggled.emit(next);
  }
}
