import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { ContactDto, EmergencyNumberDto } from '../../core/api/models';
import { AvatarComponent } from '../../ui/avatar.component';
import { IconComponent } from '../../ui/icon.component';
import { SheetComponent } from '../../ui/sheet.component';
import { CALL_COPY } from './rising.copy';

/** The three numbers of §4.6, used when the API has not answered yet. */
export const DEFAULT_EMERGENCY: EmergencyNumberDto[] = [
  { number: '15', label: 'SAMU · urgence médicale' },
  { number: '17', label: 'Police ou gendarmerie' },
  { number: '112', label: 'Numéro d’urgence européen' },
];

const SHORT: Record<string, string> = { '15': 'SAMU', '17': 'Police', '112': 'Urgences' };

/** "tel:" href from a display number ("06 00 00 00 01" → "tel:0600000001"). */
export const telHref = (phone: string): string => `tel:${phone.replace(/[^\d+]/g, '')}`;

/**
 * Emergency numbers as three large `tel:` buttons (15 · 17 · 112). Nothing is ever dialled
 * by the app: the adult taps.
 */
@Component({
  selector: 'app-emergency-buttons',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ul class="grid grid-cols-3 gap-2" role="list">
      @for (e of numbers(); track e.number) {
        <li>
          <a
            [href]="tel(e.number)"
            class="press flex min-h-[88px] flex-col items-center justify-center gap-0.5 rounded-md border-2 border-danger bg-surface px-1 py-2 text-center text-danger-ink hover:bg-danger-soft emergency"
            [attr.aria-label]="copy.emergencyAria(e.number, e.label)"
          >
            <span class="t-num text-display font-extrabold leading-none">{{ e.number }}</span>
            <span class="text-caption font-semibold leading-tight">{{ short(e) }}</span>
          </a>
        </li>
      }
    </ul>
  `,
  styles: `
    :host-context([data-theme='calm-dark']) .emergency { color: var(--c-ink); border-color: var(--c-danger); background: color-mix(in srgb, var(--c-danger) 16%, var(--c-surface)); }
    :host-context([data-theme='calm-dark']) .emergency:hover { background: color-mix(in srgb, var(--c-danger) 28%, var(--c-surface)); }
  `,
})
export class EmergencyButtonsComponent {
  readonly numbers = input<EmergencyNumberDto[]>(DEFAULT_EMERGENCY);
  protected readonly copy = CALL_COPY;
  protected readonly tel = telHref;
  /** One word under the big number; the full label is in aria-label. */
  protected short(e: EmergencyNumberDto): string {
    return SHORT[e.number] ?? e.label.split('·')[0].trim();
  }
}

/** A circle contact as a 64 px row with a call link. */
@Component({
  selector: 'app-contact-row',
  standalone: true,
  imports: [AvatarComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <a
      [href]="tel(contact().phone)"
      class="press flex min-h-touch-lg items-center gap-3 rounded-md border border-border bg-surface px-3 py-2 hover:bg-surface-2"
      [attr.aria-label]="copy.callAria(contact().name, contact().phone)"
    >
      <ui-avatar [seed]="contact().name" [name]="contact().name" [size]="48" [decorative]="true" />
      <span class="min-w-0 flex-1">
        <span class="block truncate text-body-lg font-bold text-ink">{{ contact().name }}</span>
        <span class="line-clamp-2 block text-caption text-ink-2">{{ contact().relation }}</span>
      </span>
      <span class="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-700 text-on-primary" aria-hidden="true">
        <ui-icon name="phone" [size]="22" />
      </span>
    </a>
  `,
})
export class ContactRowComponent {
  readonly contact = input.required<ContactDto>();
  protected readonly copy = CALL_COPY;
  protected readonly tel = telHref;
}

/** "Qui appeler ?" sheet: the child's circle with `tel:` links, then 15 · 17 · 112. */
@Component({
  selector: 'app-call-sheet',
  standalone: true,
  imports: [SheetComponent, IconComponent, ContactRowComponent, EmergencyButtonsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-sheet [(open)]="open" [title]="copy.title">
      @if (contacts().length) {
        <h3 class="mb-2 text-caption font-bold uppercase tracking-wide text-ink-2">{{ copy.circle }}</h3>
        <ul class="mb-6 flex flex-col gap-2" role="list">
          @for (c of contacts(); track c.id) {
            <li><app-contact-row [contact]="c" /></li>
          }
        </ul>
      } @else {
        <p class="mb-4 text-body text-ink-2">{{ copy.empty }}</p>
      }
      <h3 class="mb-2 text-caption font-bold uppercase tracking-wide text-ink-2">{{ copy.emergency }}</h3>
      <app-emergency-buttons [numbers]="emergency()" />
      <p class="mt-3 flex items-center gap-2 text-caption text-ink-2">
        <ui-icon name="shield-check" [size]="18" />
        <span>{{ copy.never }}</span>
      </p>
    </ui-sheet>
  `,
})
export class CallSheetComponent {
  readonly open = model(false);
  readonly contacts = input<ContactDto[]>([]);
  readonly emergency = input<EmergencyNumberDto[]>(DEFAULT_EMERGENCY);
  protected readonly copy = CALL_COPY;
}
