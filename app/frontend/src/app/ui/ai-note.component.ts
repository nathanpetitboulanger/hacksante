import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { BRAND } from '../core/brand';
import { IconComponent } from './icon.component';

/**
 * Footer for every AI-made output: "Généré par IA … · à vérifier", with a sparkle.
 *   <ui-ai-note />   <ui-ai-note text="Résumé généré par IA à partir du dossier et de 22 épisodes · à vérifier avec l’équipe" />
 */
@Component({
  selector: 'ui-ai-note',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex items-start gap-2 text-caption text-ink-2' },
  template: `
    <ui-icon name="sparkles" [size]="16" class="mt-0.5 text-accent-ink" />
    <p>{{ text() }}</p>
  `,
})
export class AiNoteComponent {
  readonly text = input<string>(BRAND.aiNote);
}
