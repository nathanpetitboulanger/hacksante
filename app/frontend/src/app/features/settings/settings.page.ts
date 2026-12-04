import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { SettingsApi } from '../../core/api/settings.api';
import { TrainingLevel } from '../../core/api/models';
import { SessionStore } from '../../core/session.store';
import { PagePlaceholderComponent } from '../../shell/page-placeholder.component';
import { ButtonComponent } from '../../ui/button.component';
import { CardComponent } from '../../ui/card.component';
import { SegmentedComponent } from '../../ui/segmented.component';
import { SETTINGS_COPY } from './settings.copy';

/** T0 first version of /reglages: vocabulary switch + change profile. F2 completes it. */
@Component({
  selector: 'app-settings-page',
  standalone: true,
  imports: [PagePlaceholderComponent, ButtonComponent, CardComponent, SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-placeholder [eyebrow]="copy.eyebrow" [title]="copy.title" [lead]="copy.lead" icon="sliders-horizontal" [note]="copy.note">
      <ui-card class="mb-4" padding="lg">
        <h2 class="mb-1">{{ copy.vocabTitle }}</h2>
        <p class="mb-4 text-body text-ink-2">{{ copy.vocabLabel }}</p>
        <ui-segmented [label]="copy.vocabTitle" [options]="vocabOptions" [value]="session.trainingLevel()" (valueChange)="setLevel($event)" />
      </ui-card>
      <div class="mb-6 flex flex-wrap gap-3">
        <ui-button variant="secondary" icon="shield-check" link="/reglages/confidentialite">{{ copy.privacy }}</ui-button>
        <ui-button variant="ghost" icon="log-out" (click)="changeProfile()">{{ copy.changeProfile }}</ui-button>
      </div>
    </app-page-placeholder>
  `,
})
export class SettingsPage {
  protected readonly session = inject(SessionStore);
  private readonly api = inject(SettingsApi);
  private readonly router = inject(Router);
  protected readonly copy = SETTINGS_COPY;
  protected readonly vocabOptions = [...SETTINGS_COPY.vocabOptions];

  protected setLevel(level: string): void {
    this.session.setTrainingLevel(level as TrainingLevel);
    this.api.update(this.session.settings()).subscribe({ error: () => undefined });
  }

  protected changeProfile(): void {
    this.session.clear();
    void this.router.navigateByUrl('/bienvenue');
  }
}
