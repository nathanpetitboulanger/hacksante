import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PagePlaceholderComponent } from '../../shell/page-placeholder.component';
import { COMPOSE_COPY } from './compose.copy';

/** T0 placeholder for this route. The feature worker replaces it. */
@Component({
  selector: 'app-compose-page',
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
export class ComposePage {
  protected readonly copy = COMPOSE_COPY;
}
