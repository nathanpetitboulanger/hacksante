import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { IconComponent } from '../../ui/icon.component';

let nextId = 0;

/**
 * A settings row with an icon, a title, one explaining sentence and an on/off switch
 * (role="switch"). The whole row is the hit target (≥ 64 px). Shared by Réglages and the
 * consent sheet of /bienvenue.
 *   <app-switch-row icon="mic" title="…" text="…" [(checked)]="audio" />
 */
@Component({
  selector: 'app-switch-row',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <button
      type="button"
      role="switch"
      class="row press flex min-h-touch-lg w-full items-center gap-4 rounded-md px-3 py-3 text-left transition-colors duration-fast hover:bg-surface-2"
      [attr.aria-checked]="checked()"
      [attr.aria-labelledby]="id + '-t'"
      [attr.aria-describedby]="text() ? id + '-d' : null"
      [disabled]="disabled()"
      (click)="checked.set(!checked())"
    >
      <span
        class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors duration-base"
        [class]="checked() ? 'bg-primary-100 text-primary-700' : 'bg-surface-2 text-ink-2'"
        aria-hidden="true"
      >
        <ui-icon [name]="icon()" [size]="22" />
      </span>
      <span class="min-w-0 flex-1">
        <span [id]="id + '-t'" class="block text-body font-bold text-ink">{{ title() }}</span>
        @if (text()) {
          <span [id]="id + '-d'" class="mt-0.5 block text-caption text-ink-2">{{ text() }}</span>
        }
      </span>
      <span class="track" [class.on]="checked()" aria-hidden="true">
        <span class="knob">
          @if (checked()) {
            <ui-icon name="check" [size]="14" [stroke]="3" />
          }
        </span>
      </span>
    </button>
  `,
  styles: `
    .row:disabled { opacity: 0.5; }
    .track {
      position: relative;
      flex-shrink: 0;
      width: 52px;
      height: 32px;
      border-radius: var(--r-full);
      background: var(--c-border);
      transition: background-color var(--d-base) var(--e-standard);
    }
    .track.on { background: var(--c-primary-700); }
    .knob {
      position: absolute;
      top: 3px;
      left: 3px;
      width: 26px;
      height: 26px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: var(--r-full);
      background: var(--c-surface);
      color: var(--c-primary-700);
      box-shadow: var(--sh-1);
      transition: transform var(--d-base) var(--e-spring);
    }
    .track.on .knob { transform: translateX(20px); }
    [data-theme='calm-dark'] .knob { background: var(--c-ink); }
  `,
})
export class SwitchRowComponent {
  readonly checked = model(false);
  readonly icon = input.required<string>();
  readonly title = input.required<string>();
  readonly text = input<string | null>(null);
  readonly disabled = input(false);

  protected readonly id = `switch-row-${++nextId}`;
}
