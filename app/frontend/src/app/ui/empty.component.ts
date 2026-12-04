import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IconComponent } from './icon.component';
import { ButtonComponent } from './button.component';

/**
 * Designed empty state: icon, title, one sentence, optional action. Never an error page.
 *   <ui-empty icon="notebook-pen" title="Aucun épisode noté pour l’instant. Tant mieux."
 *             actionLabel="Noter un moment difficile" (action)="note()" />
 */
@Component({
  selector: 'ui-empty',
  standalone: true,
  imports: [IconComponent, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'animate-rise-in flex flex-col items-center gap-3 px-6 py-10 text-center' },
  template: `
    <span class="mb-1 inline-flex h-16 w-16 items-center justify-center rounded-full bg-primary-50 text-primary-700 halo">
      <ui-icon [name]="icon()" [size]="30" />
    </span>
    <p class="max-w-[34ch] text-body-lg font-bold text-ink">{{ title() }}</p>
    @if (text()) {
      <p class="max-w-[42ch] text-body text-ink-2">{{ text() }}</p>
    }
    <ng-content />
    @if (actionLabel()) {
      <ui-button class="mt-2" variant="secondary" [icon]="actionIcon()" (click)="action.emit()">{{ actionLabel() }}</ui-button>
    }
  `,
  styles: `.halo { box-shadow: 0 0 0 8px color-mix(in srgb, var(--c-primary-50) 55%, transparent); }`,
})
export class EmptyComponent {
  readonly icon = input<string>('leaf');
  readonly title = input.required<string>();
  readonly text = input<string | null>(null);
  readonly actionLabel = input<string | null>(null);
  readonly actionIcon = input<string | null>('plus');
  readonly action = output<void>();
}
