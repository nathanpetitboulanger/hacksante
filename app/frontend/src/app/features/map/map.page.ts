import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PagePlaceholderComponent } from '../../shell/page-placeholder.component';
import { MAP_COPY } from './map.copy';

/** T0 placeholder for this route. The feature worker replaces it. */
@Component({
  selector: 'app-map-page',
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
export class MapPage {
  protected readonly copy = MAP_COPY;
}
