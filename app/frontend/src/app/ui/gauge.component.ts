import { ChangeDetectionStrategy, Component, ElementRef, input, model, viewChildren } from '@angular/core';
import { GuidanceLevel } from '../core/api/models';
import { IconComponent } from './icon.component';
import { pop } from '../core/motion';

interface Step {
  level: GuidanceLevel;
  label: string;
  icon: string;
  on: string;
  bar: string;
}

const STEPS: Step[] = [
  { level: 1, label: 'Premiers signes', icon: 'eye', on: 'bg-watch text-primary-900 border-watch', bar: 'bg-watch' },
  { level: 2, label: 'Ça monte', icon: 'flame', on: 'bg-tension text-on-solid border-tension', bar: 'bg-tension' },
  { level: 3, label: 'Danger', icon: 'siren', on: 'bg-danger text-on-solid border-danger', bar: 'bg-danger' },
];

/**
 * 3-step tension gauge the adult taps (64 px targets): "Premiers signes" · "Ça monte" · "Danger".
 * The bar fills up to the chosen step ("cette idée de barre qui monte petit à petit").
 *   <ui-gauge [(level)]="level" />
 */
@Component({
  selector: 'ui-gauge',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div role="radiogroup" [attr.aria-label]="label()" class="flex flex-col gap-3">
      <div class="flex h-2 gap-1.5" aria-hidden="true">
        @for (s of steps; track s.level) {
          <span class="h-full flex-1 rounded-full transition-colors duration-base" [class]="(level() ?? 0) >= s.level ? s.bar : 'bg-surface-2'"></span>
        }
      </div>
      <div class="grid grid-cols-3 gap-2">
        @for (s of steps; track s.level) {
          <button
            #step
            type="button"
            role="radio"
            [attr.aria-checked]="level() === s.level"
            class="press flex min-h-touch-lg flex-col items-center justify-center gap-1 rounded-md border-2 px-2 py-2 text-center text-body font-bold leading-tight transition-colors duration-fast"
            [class]="level() === s.level ? s.on : 'border-border bg-surface text-ink hover:bg-surface-2'"
            (click)="choose(s.level, $index)"
          >
            <ui-icon [name]="s.icon" [size]="28" />
            <span>{{ s.label }}</span>
          </button>
        }
      </div>
    </div>
  `,
})
export class GaugeComponent {
  readonly level = model<GuidanceLevel | null>(null);
  readonly label = input('Où en est la tension ?');
  protected readonly steps = STEPS;
  private readonly buttons = viewChildren<ElementRef<HTMLElement>>('step');

  protected choose(level: GuidanceLevel, index: number): void {
    this.level.set(level);
    const el = this.buttons()[index]?.nativeElement;
    if (el) pop(el, 1.05);
  }
}
