import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { BRAND } from '../core/brand';
import { IconComponent } from './icon.component';

/**
 * The permanent "Données fictives · démonstration" strip (visible on every screen).
 */
@Component({
  selector: 'ui-banner',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex items-center justify-center gap-1.5 bg-accent-soft px-4 text-caption font-semibold text-accent-ink',
    style: 'min-height: var(--banner-h)',
    // A labelled region (landmark): screen-reader users find it, and all content sits in a landmark.
    role: 'region',
    'aria-label': 'Avertissement',
  },
  template: `
    <ui-icon name="flask-conical" [size]="14" [stroke]="2" />
    <span>{{ text() }}</span>
  `,
})
export class BannerComponent {
  readonly text = input<string>(BRAND.dataNotice);
}
