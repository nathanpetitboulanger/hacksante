import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CardComponent } from '../ui/card.component';
import { IconComponent } from '../ui/icon.component';
import { PillComponent } from '../ui/pill.component';

/**
 * Temporary page body used by the T0 placeholders (one h1, a sentence, a "bientôt" card).
 * Feature workers replace their page; delete this component once no page uses it.
 */
@Component({
  selector: 'app-page-placeholder',
  standalone: true,
  imports: [CardComponent, IconComponent, PillComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="content-wrap animate-rise-in py-6 md:py-10">
      <p class="t-eyebrow mb-2">{{ eyebrow() }}</p>
      <h1 class="t-display mb-2">{{ title() }}</h1>
      <p class="mb-6 max-w-[56ch] text-body-lg text-ink-2">{{ lead() }}</p>
      <ng-content />
      <ui-card [hero]="true" padding="lg">
        <div class="flex items-start gap-4">
          <span class="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-primary-100 text-primary-700">
            <ui-icon [name]="icon()" [size]="28" />
          </span>
          <div class="min-w-0">
            <ui-pill tone="accent" icon="construction" label="En préparation" class="mb-2" />
            <p class="text-body text-ink-2">{{ note() }}</p>
          </div>
        </div>
      </ui-card>
    </div>
  `,
})
export class PagePlaceholderComponent {
  readonly title = input.required<string>();
  readonly lead = input<string>('');
  readonly eyebrow = input<string>('Relais');
  readonly icon = input<string>('sparkles');
  readonly note = input<string>('Cet écran arrive très bientôt.');
}
