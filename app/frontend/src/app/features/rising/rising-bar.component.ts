import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ContactDto, EmergencyNumberDto } from '../../core/api/models';
import { BreathComponent } from '../../ui/breath.component';
import { IconComponent } from '../../ui/icon.component';
import { SheetComponent } from '../../ui/sheet.component';
import { CallSheetComponent, DEFAULT_EMERGENCY } from './call-sheet.component';
import { RISING_COPY } from './rising.copy';

/**
 * Bottom bar of Ça monte and Plan B, always visible (SPEC §4.6 step 5): Appeler (circle sheet),
 * Souffle (breathing circle for the adult), and a third link (Plan B, or Après on Plan B).
 * Owns its two sheets. The page keeps a spacer of `--rising-bar-h` at its bottom.
 */
@Component({
  selector: 'app-rising-bar',
  standalone: true,
  imports: [RouterLink, IconComponent, SheetComponent, BreathComponent, CallSheetComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="bar fixed inset-x-0 bottom-0 z-nav border-t border-border" [attr.aria-label]="label()">
      <ul class="mx-auto grid max-w-[640px] grid-cols-3 gap-2 px-3 pt-2" role="list">
        <li>
          <button type="button" class="bar-btn press" aria-haspopup="dialog" (click)="callOpen.set(true)">
            <span class="bar-ico bg-primary-700 text-on-primary"><ui-icon name="phone" [size]="26" /></span>
            <span>{{ copy.call }}</span>
          </button>
        </li>
        <li>
          <button type="button" class="bar-btn press" aria-haspopup="dialog" (click)="breathOpen.set(true)">
            <span class="bar-ico bg-surface-2 text-primary-700"><ui-icon name="wind" [size]="26" /></span>
            <span>{{ copy.breath }}</span>
          </button>
        </li>
        <li>
          <a class="bar-btn press" [routerLink]="thirdLink()" [queryParams]="queryParams()" queryParamsHandling="merge">
            <span class="bar-ico" [class]="thirdTone() === 'danger' ? 'bar-ico-danger' : 'bg-surface-2 text-primary-700'"><ui-icon [name]="thirdIcon()" [size]="26" /></span>
            <span>{{ thirdLabel() }}</span>
          </a>
        </li>
      </ul>
    </nav>

    <app-call-sheet [(open)]="callOpen" [contacts]="contacts()" [emergency]="emergency()" />

    <ui-sheet [(open)]="breathOpen" [title]="copy.breathTitle">
      <div class="flex flex-col items-center gap-2 pb-2 pt-2 text-center">
        <ui-breath [running]="breathOpen()" [size]="220" />
        <p class="mt-2 text-h2 font-bold text-ink">{{ copy.breathLead }}</p>
        <p class="text-body text-ink-2">{{ copy.breathHint }}</p>
      </div>
    </ui-sheet>
  `,
  styles: `
    .bar {
      padding-bottom: max(var(--sp-2), env(safe-area-inset-bottom));
      background: color-mix(in srgb, var(--c-surface) 94%, transparent);
      backdrop-filter: blur(12px);
      box-shadow: 0 -8px 24px color-mix(in srgb, var(--c-primary-900) 18%, transparent);
    }
    .bar-btn {
      display: flex; width: 100%; min-height: var(--touch-lg); flex-direction: column; align-items: center; justify-content: center;
      gap: var(--sp-1); border-radius: var(--r-md); padding: var(--sp-1) var(--sp-1) var(--sp-2);
      font-weight: 700; font-size: var(--fs-caption); line-height: var(--lh-caption); color: var(--c-ink);
    }
    .bar-btn:hover { background: var(--c-surface-2); }
    .bar-ico { display: inline-flex; height: 44px; width: 64px; align-items: center; justify-content: center; border-radius: var(--r-full); }
    .bar-ico-danger { background: var(--c-danger); color: var(--c-on-solid); }
  `,
})
export class RisingBarComponent {
  readonly contacts = input<ContactDto[]>([]);
  readonly emergency = input<EmergencyNumberDto[]>(DEFAULT_EMERGENCY);
  readonly thirdLink = input<string>('/ca-monte/plan-b');
  readonly thirdLabel = input<string>(RISING_COPY.planB);
  readonly thirdIcon = input<string>('shield-alert');
  readonly thirdTone = input<'danger' | 'neutral'>('danger');
  readonly queryParams = input<Record<string, string | null>>({});
  readonly label = input('Aide immédiate');

  protected readonly copy = RISING_COPY;
  protected readonly callOpen = signal(false);
  protected readonly breathOpen = signal(false);
}
