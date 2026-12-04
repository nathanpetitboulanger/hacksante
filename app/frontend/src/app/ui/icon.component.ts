import { ChangeDetectionStrategy, Component, computed, input, isDevMode } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { APP_ICON_NAMES } from './icons';

const KNOWN = new Set(APP_ICON_NAMES);
const warned = new Set<string>();

/**
 * Lucide icon by kebab-case name (1.75 px stroke, 24 px default). Decorative: always
 * aria-hidden; pair it with a visible word or an aria-label on the control.
 * Unknown names fall back to "circle-help" instead of throwing (add them to scripts/icons.txt).
 */
@Component({
  selector: 'ui-icon',
  standalone: true,
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0 items-center justify-center', 'aria-hidden': 'true' },
  template: `<lucide-icon [name]="safeName()" [size]="size()" [strokeWidth]="stroke()" />`,
})
export class IconComponent {
  readonly name = input.required<string>();
  readonly size = input<number>(24);
  readonly stroke = input<number>(1.75);

  protected readonly safeName = computed(() => {
    const n = this.name();
    if (KNOWN.has(n)) return n;
    if (isDevMode() && !warned.has(n)) {
      warned.add(n);
      console.warn(`[ui-icon] "${n}" is not registered; add it to scripts/icons.txt and run node scripts/make-icons.cjs`);
    }
    return 'circle-help';
  });
}
