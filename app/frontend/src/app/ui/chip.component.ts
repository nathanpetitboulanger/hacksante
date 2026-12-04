import { ChangeDetectionStrategy, Component, ElementRef, computed, input, model, viewChild } from '@angular/core';
import { IconComponent } from './icon.component';
import { pop } from '../core/motion';

/**
 * Selectable chip (≥ 44 px). Toggles `selected` on click (two-way: [(selected)]).
 * For single-select groups, set `[toggle]="false"` and handle (click) yourself, or set
 * `role="radio"` semantics with `mode="radio"`.
 *   <ui-chip icon="volume-2" [(selected)]="noise">Sa voix monte</ui-chip>
 */
@Component({
  selector: 'ui-chip',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `
    <button
      #btn
      type="button"
      [class]="classes()"
      [attr.role]="mode() === 'radio' ? 'radio' : null"
      [attr.aria-checked]="mode() === 'radio' ? selected() : null"
      [attr.aria-pressed]="mode() === 'toggle' ? selected() : null"
      [disabled]="disabled()"
      (click)="onClick()"
    >
      @if (selected() && showCheck()) {
        <!-- Lucide "check", drawn in (stroke-dashoffset) when the chip gets selected. -->
        <svg class="check" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M20 6 9 17l-5-5" pathLength="1" />
        </svg>
      } @else if (icon()) {
        <ui-icon [name]="icon()!" [size]="18" />
      }
      <span class="chip-text min-w-0 text-left"><ng-content /></span>
    </button>
  `,
  styles: `
    /* Excel labels are lower-case ("mutisme et repli"): a chip always starts with a capital. */
    .chip-text::first-letter { text-transform: uppercase; }
    .check path { stroke-dasharray: 1; stroke-dashoffset: 0; animation: chip-check var(--d-base) var(--e-standard) both; }
    @keyframes chip-check { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
  `,
})
export class ChipComponent {
  readonly selected = model(false);
  readonly icon = input<string | null>(null);
  /** Click toggles `selected` itself (default). */
  readonly toggle = input(true);
  readonly mode = input<'toggle' | 'radio'>('toggle');
  readonly showCheck = input(true);
  readonly disabled = input(false);
  readonly size = input<'md' | 'lg'>('md');

  private readonly btn = viewChild.required<ElementRef<HTMLButtonElement>>('btn');

  protected readonly classes = computed(() => {
    const on = this.selected();
    return [
      'press inline-flex items-center gap-2 rounded-full border font-semibold select-none transition-[background-color,border-color,color,box-shadow] duration-fast ease-standard disabled:opacity-50 disabled:shadow-none',
      this.size() === 'lg' ? 'min-h-touch-lg px-5 text-body-lg' : 'min-h-[44px] px-4 text-body',
      on
        ? 'bg-primary-700 border-primary-700 text-on-primary shadow-1'
        : 'bg-surface border-border text-ink hover:border-primary-300 hover:bg-primary-50 disabled:hover:bg-surface disabled:hover:border-border',
    ].join(' ');
  });

  protected onClick(): void {
    if (this.toggle()) this.selected.update((v) => !v);
    if (this.selected()) pop(this.btn().nativeElement, 1.06);
    else pop(this.btn().nativeElement, 0.96);
  }
}
