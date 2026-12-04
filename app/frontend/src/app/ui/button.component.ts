import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from './icon.component';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'lg';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary-700 text-on-primary shadow-1 hover:bg-primary-hover hover:shadow-2',
  secondary: 'bg-surface text-primary-700 border border-border shadow-1 hover:bg-surface-2',
  ghost: 'bg-transparent text-primary-700 hover:bg-surface-2',
  danger: 'bg-danger text-on-solid shadow-1 hover:bg-danger-ink',
};
const SIZES: Record<ButtonSize, string> = {
  md: 'min-h-touch px-5 text-body gap-2',
  lg: 'min-h-touch-lg px-5 text-body-lg gap-2.5',
};

/**
 * Button. Variants primary | secondary | ghost | danger; sizes md (48 px) | lg (64 px).
 * Renders a <button> (or an <a routerLink> when `link` is set); (click) on <ui-button> works.
 *   <ui-button variant="primary" size="lg" icon="phone" (click)="call()">Appeler</ui-button>
 */
@Component({
  selector: 'ui-button',
  styles: `
    .is-loading { cursor: progress; }
    .is-loading:active { transform: none; }
  `,
  standalone: true,
  imports: [IconComponent, RouterLink, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'block() ? "flex w-full" : "inline-flex"' },
  template: `
    <ng-template #content>
      @if (loading()) {
        <span class="inline-flex animate-spin" aria-hidden="true"><ui-icon name="loader-circle" [size]="iconSize()" /></span>
      } @else if (icon()) {
        <ui-icon [name]="icon()!" [size]="iconSize()" />
      }
      <span class="min-w-0"><ng-content /></span>
      @if (iconRight(); as r) {
        <ui-icon [name]="r" [size]="iconSize()" />
      }
    </ng-template>
    @if (link(); as l) {
      <a [routerLink]="l" [class]="classes()" [attr.aria-label]="ariaLabel()">
        <ng-container [ngTemplateOutlet]="content" />
      </a>
    } @else {
      <button
        [type]="type()"
        [class]="classes()"
        [disabled]="disabled()"
        [attr.aria-disabled]="loading() || null"
        [attr.aria-busy]="loading() || null"
        [class.is-loading]="loading()"
        (click)="guard($event)"
        [attr.aria-label]="ariaLabel()"
      >
        <ng-container [ngTemplateOutlet]="content" />
      </button>
    }
  `,
})
export class ButtonComponent {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly icon = input<string | null>(null);
  readonly iconRight = input<string | null>(null);
  readonly loading = input(false);
  readonly disabled = input(false);
  /** Full width. */
  readonly block = input(false);
  /** Router link: renders an <a> instead of a <button>. */
  readonly link = input<string | unknown[] | null>(null);
  readonly ariaLabel = input<string | null>(null);

  /** While loading, swallow clicks (mouse or keyboard) so (click) on <ui-button> does not fire. */
  protected guard(event: Event): void {
    if (this.loading()) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }

  protected readonly iconSize = computed(() => (this.size() === 'lg' ? 28 : 20));
  protected readonly classes = computed(
    () =>
      `press inline-flex w-full items-center justify-center rounded-full font-bold leading-tight text-center ` +
      `transition-[background-color,box-shadow,color] duration-fast ease-standard select-none ` +
      `disabled:opacity-50 disabled:shadow-none ${SIZES[this.size()]} ${VARIANTS[this.variant()]}`,
  );
}
