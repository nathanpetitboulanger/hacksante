import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { IconComponent } from './icon.component';

let nextId = 0;

/**
 * "Pourquoi ?" disclosure: the counts and sources behind a piece of advice.
 *   <ui-evidence [lines]="item.evidence" source="Dossier DITEP et 22 épisodes" />
 * `lines` takes one string (BriefItemDto.evidence) or several.
 */
@Component({
  selector: 'ui-evidence',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <button
      type="button"
      class="press inline-flex min-h-touch items-center gap-1.5 rounded-full px-2 -mx-2 text-body font-bold text-primary-700 hover:bg-surface-2"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="panelId"
      (click)="open.set(!open())"
    >
      <ui-icon name="circle-help" [size]="20" />
      <span>{{ summary() }}</span>
      <ui-icon name="chevron-down" [size]="18" class="transition-transform duration-base" [class.rotate-180]="open()" />
    </button>
    @if (open()) {
      <div [id]="panelId" class="evidence mt-1 rounded-md border border-border bg-surface-2 px-4 py-3">
        @if (items().length) {
          <ul class="flex flex-col gap-1.5" role="list">
            @for (line of items(); track $index) {
              <li class="flex gap-2 text-body text-ink">
                <ui-icon name="check" [size]="18" class="mt-0.5 text-primary-600" />
                <span>{{ line }}</span>
              </li>
            }
          </ul>
        }
        <ng-content />
        @if (source()) {
          <p class="mt-2 flex items-center gap-1.5 text-caption text-ink-2">
            <ui-icon name="file-text" [size]="16" />
            <span>Source : {{ source() }}</span>
          </p>
        }
      </div>
    }
  `,
  styles: `.evidence { animation: relais-rise-in var(--d-base) var(--e-standard) both; }`,
})
export class EvidenceComponent {
  readonly lines = input<string | readonly string[] | null | undefined>([]);
  protected readonly items = computed(() => {
    const value = this.lines();
    return typeof value === 'string' ? (value.trim() ? [value] : []) : (value ?? []);
  });
  readonly source = input<string | null>(null);
  readonly summary = input('Pourquoi ?');
  readonly open = model(false);
  protected readonly panelId = `ui-evidence-${++nextId}`;
}
