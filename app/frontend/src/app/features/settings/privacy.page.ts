import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PagePlaceholderComponent } from '../../shell/page-placeholder.component';
import { PRIVACY_COPY } from './privacy.copy';

/** T0 placeholder for this route. The feature worker replaces it. */
@Component({
  selector: 'app-privacy-page',
  standalone: true,
  imports: [PagePlaceholderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-placeholder
      [eyebrow]="copy.eyebrow"
      [title]="copy.title"
      [lead]="copy.lead"
      [icon]="copy.icon"
      [note]="copy.note"
    />
  `,
})
export class PrivacyPage {
  protected readonly copy = PRIVACY_COPY;
}
