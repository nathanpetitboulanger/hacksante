import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PagePlaceholderComponent } from '../../shell/page-placeholder.component';
import { PLAN_B_COPY } from './plan-b.copy';

/** T0 placeholder for this route. The feature worker replaces it. */
@Component({
  selector: 'app-plan-b-page',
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
export class PlanBPage {
  protected readonly copy = PLAN_B_COPY;
}
