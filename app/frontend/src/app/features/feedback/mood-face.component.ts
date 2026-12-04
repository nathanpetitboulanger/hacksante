import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Mood } from '../../core/api/models';

/**
 * Five custom mood faces in the Lucide stroke style (24 × 24, round caps, currentColor),
 * from 1 "Très bien" to 5 "Très difficile" (SPEC §7.3). Decorative: the label is next to it.
 */
@Component({
  selector: 'app-mood-face',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex', 'aria-hidden': 'true' },
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      [attr.stroke-width]="stroke()"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      @switch (mood()) {
        @case (1) {
          <path d="M7.5 9.5c.6-.9 1.9-.9 2.5 0" />
          <path d="M14 9.5c.6-.9 1.9-.9 2.5 0" />
          <path d="M7 13.5h10a5 5 0 0 1-10 0Z" />
        }
        @case (2) {
          <line x1="9" x2="9.01" y1="9.5" y2="9.5" />
          <line x1="15" x2="15.01" y1="9.5" y2="9.5" />
          <path d="M8 14.5s1.5 2 4 2 4-2 4-2" />
        }
        @case (3) {
          <line x1="9" x2="9.01" y1="9.5" y2="9.5" />
          <line x1="15" x2="15.01" y1="9.5" y2="9.5" />
          <line x1="8.5" x2="15.5" y1="15.5" y2="15.5" />
        }
        @case (4) {
          <line x1="9" x2="9.01" y1="9.5" y2="9.5" />
          <line x1="15" x2="15.01" y1="9.5" y2="9.5" />
          <path d="M16 16.5s-1.5-2-4-2-4 2-4 2" />
        }
        @case (5) {
          <path d="M7.5 8 10 9" />
          <path d="M16.5 8 14 9" />
          <line x1="9" x2="9.01" y1="11" y2="11" />
          <line x1="15" x2="15.01" y1="11" y2="11" />
          <path d="M16 17.5s-1.5-2.5-4-2.5-4 2.5-4 2.5" />
        }
      }
    </svg>
  `,
})
export class MoodFaceComponent {
  readonly mood = input.required<Mood>();
  readonly size = input(40);
  readonly stroke = input(1.75);
}
