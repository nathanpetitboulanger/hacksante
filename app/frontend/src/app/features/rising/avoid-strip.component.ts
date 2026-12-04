import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { ActionDto } from '../../core/api/models';
import { IconComponent } from '../../ui/icon.component';

let nextId = 0;

/**
 * "À éviter avec {prénom}" (SPEC §4.6 step 4): always visible, collapsible. Collapsed, it shows
 * the first thing to avoid on one line; expanded, every item with its reason.
 */
@Component({
  selector: 'app-avoid-strip',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section class="strip rounded-md border border-border" [attr.aria-labelledby]="headId">
      <button
        type="button"
        class="press flex min-h-touch-lg w-full items-center gap-3 px-4 py-2 text-left"
        [attr.aria-expanded]="open()"
        [attr.aria-controls]="listId"
        (click)="open.set(!open())"
      >
        <span class="ban inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full" aria-hidden="true">
          <ui-icon name="ban" [size]="20" />
        </span>
        <span class="min-w-0 flex-1">
          <span [id]="headId" class="block text-body font-extrabold text-ink">{{ title() }}</span>
          @if (!open() && first(); as f) {
            <span class="block truncate text-caption text-ink-2">{{ f.action }}@if (items().length > 1) { · +{{ items().length - 1 }}}</span>
          }
        </span>
        <ui-icon [name]="open() ? 'chevron-down' : 'chevron-up'" [size]="22" class="text-ink-2" />
      </button>
      @if (open()) {
        <ul [id]="listId" class="flex flex-col gap-2 px-4 pb-4" role="list">
          @for (a of items(); track a.code) {
            <li class="item flex items-start gap-3 rounded-sm px-3 py-2.5">
              <ui-icon [name]="a.icon" [size]="22" class="mt-0.5 shrink-0 text-ink-2" />
              <span class="min-w-0">
                <span class="block text-body-lg font-bold leading-snug text-ink">{{ a.action }}</span>
                <span class="block text-caption text-ink-2">{{ a.why }}</span>
              </span>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .strip { background: var(--c-surface); box-shadow: inset 4px 0 0 var(--c-tension); }
    .ban { background: var(--c-tension-soft); color: var(--c-tension-ink); }
    .item { background: var(--c-surface-2); }
    :host-context([data-theme='calm-dark']) .ban { background: color-mix(in srgb, var(--c-tension) 30%, var(--c-surface)); color: var(--c-ink); }
  `,
})
export class AvoidStripComponent {
  readonly items = input<ActionDto[]>([]);
  readonly title = input.required<string>();
  readonly open = model(false);
  protected readonly first = computed(() => this.items()[0] ?? null);
  protected readonly headId = `avoid-head-${++nextId}`;
  protected readonly listId = `avoid-list-${nextId}`;
}
