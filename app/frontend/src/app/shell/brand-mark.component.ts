import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { BRAND } from '../core/brand';

/** "Relais" wordmark: two overlapping rounded marks (a hand-over between two people). */
@Component({
  selector: 'app-brand-mark',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex items-center gap-2' },
  template: `
    <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="10" fill="var(--c-primary-700)" />
      <circle cx="12.5" cy="16" r="6" fill="none" stroke="var(--c-on-primary)" stroke-width="2.4" />
      <circle cx="19.5" cy="16" r="6" fill="none" stroke="var(--c-accent)" stroke-width="2.4" />
    </svg>
    @if (withName()) {
      <span class="text-h2 font-extrabold tracking-tight text-ink">{{ name }}</span>
    }
  `,
})
export class BrandMarkComponent {
  readonly size = input(32);
  readonly withName = input(true);
  protected readonly name = BRAND.name;
}
