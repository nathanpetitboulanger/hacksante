import { ChangeDetectionStrategy, Component, ElementRef, computed, input, model, viewChildren } from '@angular/core';
import { IconComponent } from './icon.component';

export interface SegmentOption<T extends string = string> {
  value: T;
  label: string;
  icon?: string;
}

/**
 * 2–5 options (tabs inside a screen, sort). From 5 options, phones get a denser style so
 * every label stays whole at 390 px. Radio-group semantics with arrow-key navigation.
 *   <ui-segmented label="Vue de la carte" [options]="tabs" [(value)]="tab" />
 */
@Component({
  selector: 'ui-segmented',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div
      role="radiogroup"
      [attr.aria-label]="label()"
      class="relative flex w-full rounded-full bg-surface-2 p-1"
      (keydown)="onKey($event)"
    >
      <!-- Sliding thumb under the selected option (springs to its place). -->
      @if (index() >= 0) {
        <span
          class="thumb pointer-events-none absolute bottom-1 left-1 top-1 rounded-full bg-surface shadow-1"
          [style.width]="'calc((100% - 8px) / ' + options().length + ')'"
          [style.transform]="'translateX(' + index() * 100 + '%)'"
          aria-hidden="true"
        ></span>
      }
      @for (o of options(); track o.value; let i = $index) {
        <button
          #opt
          type="button"
          role="radio"
          [attr.aria-checked]="o.value === value()"
          [tabindex]="i === focusIndex() ? 0 : -1"
          class="press relative flex min-h-[44px] min-w-0 flex-1 basis-0 items-center justify-center gap-2 rounded-full font-semibold transition-colors duration-base ease-standard"
          [class]="(o.value === value() ? 'text-primary-700 ' : 'text-ink-2 hover:text-ink ') + density()"
          (click)="value.set(o.value)"
        >
          @if (o.icon) {
            <ui-icon [name]="o.icon" [size]="18" />
          }
          <span class="truncate">{{ o.label }}</span>
        </button>
      }
    </div>
  `,
  styles: `
    .thumb { transition: transform var(--d-slow) var(--e-spring); }
    :host-context([data-theme='calm-dark']) .thumb { background: var(--c-surface); box-shadow: 0 0 0 1px var(--c-border); }
  `,
})
export class SegmentedComponent {
  readonly options = input.required<SegmentOption[]>();
  readonly value = model<string>('');
  /** Accessible name of the group. */
  readonly label = input.required<string>();

  protected readonly density = computed(() =>
    this.options().length >= 5 ? 'px-0.5 text-caption tracking-tight sm:px-3 sm:text-body sm:tracking-normal' : 'px-3 text-body',
  );
  protected readonly index = computed(() => this.options().findIndex((o) => o.value === this.value()));
  /** The option reachable with Tab: the selected one, else the first (never all -1). */
  protected readonly focusIndex = computed(() => Math.max(0, this.index()));

  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('opt');

  protected onKey(event: KeyboardEvent): void {
    const keys = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const opts = this.options();
    const current = Math.max(0, opts.findIndex((o) => o.value === this.value()));
    let next = current;
    if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = opts.length - 1;
    else next = (current + (event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;
    this.value.set(opts[next].value);
    this.buttons()[next]?.nativeElement.focus();
  }
}
