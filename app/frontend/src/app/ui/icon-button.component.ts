import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from './icon.component';

export type IconButtonVariant = 'ghost' | 'soft' | 'primary' | 'outline';

const VARIANTS: Record<IconButtonVariant, string> = {
  ghost: 'text-ink-2 hover:bg-surface-2 hover:text-ink',
  soft: 'bg-surface-2 text-ink hover:bg-primary-100',
  primary: 'bg-primary-700 text-on-primary hover:bg-primary-hover shadow-1',
  outline: 'bg-surface text-ink border border-border hover:bg-surface-2 shadow-1',
};

/**
 * Round icon-only button, 48 px (64 px with size="lg"). `label` is required (aria-label).
 *   <ui-icon-button icon="settings" label="Réglages" link="/reglages" />
 */
@Component({
  selector: 'ui-icon-button',
  standalone: true,
  imports: [IconComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `
    @if (link(); as l) {
      <a [routerLink]="l" [class]="classes()" [attr.aria-label]="label()" [attr.title]="label()">
        <ui-icon [name]="icon()" [size]="iconSize()" />
      </a>
    } @else {
      <button
        type="button"
        [class]="classes()"
        [attr.aria-label]="label()"
        [attr.title]="label()"
        [attr.aria-pressed]="pressed()"
        [disabled]="disabled()"
      >
        <ui-icon [name]="icon()" [size]="iconSize()" />
      </button>
    }
  `,
})
export class IconButtonComponent {
  readonly icon = input.required<string>();
  readonly label = input.required<string>();
  readonly variant = input<IconButtonVariant>('ghost');
  readonly size = input<'md' | 'lg'>('md');
  readonly link = input<string | unknown[] | null>(null);
  /** For toggle buttons: true/false sets aria-pressed; null omits it. */
  readonly pressed = input<boolean | null>(null);
  readonly disabled = input(false);

  protected readonly iconSize = computed(() => (this.size() === 'lg' ? 30 : 22));
  protected readonly classes = computed(
    () =>
      `press inline-flex items-center justify-center rounded-full transition-colors duration-fast ease-standard ` +
      `disabled:opacity-50 ${this.size() === 'lg' ? 'h-touch-lg w-touch-lg' : 'h-touch w-touch'} ${VARIANTS[this.variant()]}`,
  );
}
