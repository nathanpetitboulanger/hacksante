import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { IconComponent } from './icon.component';

let nextId = 0;

/**
 * "Pourquoi ?" disclosure: the counts and sources behind a piece of advice. The panel unfolds
 * smoothly (height via grid rows, lines rise in one after another); closed, it is inert.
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
      class="press -mx-2 inline-flex min-h-touch items-center gap-1.5 rounded-full px-2 text-body font-bold text-primary-700 transition-colors duration-fast hover:bg-primary-50"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="panelId"
      (click)="open.set(!open())"
    >
      <ui-icon name="circle-help" [size]="20" />
      <span>{{ summary() }}</span>
      <ui-icon name="chevron-down" [size]="18" class="chev" [class.is-open]="open()" />
    </button>
    <div class="fold" [class.is-open]="open()">
      <div [id]="panelId" class="min-h-0 overflow-hidden" [attr.inert]="open() ? null : ''" [attr.aria-hidden]="!open()">
        <div class="evidence mt-1 rounded-md border border-border bg-surface-2 px-4 py-3">
          @if (items().length) {
            <ul class="flex flex-col gap-1.5" role="list">
              @for (line of items(); track $index) {
                <li class="line flex gap-2 text-body text-ink" [style.animation-delay.ms]="60 + $index * 60">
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
              <span>Source&nbsp;: {{ source() }}</span>
            </p>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    .chev { transition: transform var(--d-base) var(--e-standard); }
    .chev.is-open { transform: rotate(180deg); }
    .fold { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows var(--d-base) var(--e-standard), opacity var(--d-base) var(--e-standard); }
    .fold.is-open { grid-template-rows: 1fr; opacity: 1; }
    .fold.is-open .line { animation: relais-rise-in var(--d-base) var(--e-standard) both; }
  `,
})
export class EvidenceComponent {
  readonly lines = input<string | readonly string[] | null | undefined>([]);
  protected readonly items = computed(() => {
    const value = this.lines();
    return typeof value === 'string' ? (value.trim() ? [value] : []) : (value ?? []);
  });
  readonly source = input<string | null>(null);
  readonly summary = input('Pourquoi ?');
  readonly open = model(false);
  protected readonly panelId = `ui-evidence-${++nextId}`;
}
