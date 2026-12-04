import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PagePlaceholderComponent } from '../../shell/page-placeholder.component';
import { FEEDBACK_COPY } from './feedback.copy';

/** T0 placeholder for this route. The feature worker replaces it. */
@Component({
  selector: 'app-feedback-page',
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
export class FeedbackPage {
  protected readonly copy = FEEDBACK_COPY;
}
