import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AppShellComponent } from './shell/app-shell.component';

/** Root: the shell hosts the router outlet, the banner, navigation and toasts. */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [AppShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-shell />`,
})
export class AppComponent {}
