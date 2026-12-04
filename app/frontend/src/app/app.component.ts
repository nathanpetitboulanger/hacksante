import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AppShellComponent } from './shell/app-shell.component';
import { PhoneFrameComponent } from './shell/phone-frame.component';
import { PresentationService } from './shell/presentation.service';

/**
 * Root: the shell hosts the router outlet, the banner, navigation and toasts. In presentation
 * mode (« cadre téléphone », desktop only) the page shows the app inside a phone instead.
 */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [AppShellComponent, PhoneFrameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (presentation.framed()) {
      <app-phone-frame />
    } @else {
      <app-shell />
    }
  `,
})
export class AppComponent {
  protected readonly presentation = inject(PresentationService);
}
