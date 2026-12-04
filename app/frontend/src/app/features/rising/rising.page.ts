import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { SessionStore } from '../../core/session.store';
import { PagePlaceholderComponent } from '../../shell/page-placeholder.component';
import { ButtonComponent } from '../../ui/button.component';
import { RISING_COPY } from './rising.copy';

/** T0 placeholder for /ca-monte (calm-dark, immersive). F5 replaces it. */
@Component({
  selector: 'app-rising-page',
  standalone: true,
  imports: [PagePlaceholderComponent, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-placeholder eyebrow="Agir" [title]="copy.title" [lead]="copy.reassurance" icon="hand-heart" [note]="note()">
      <div class="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <ui-button variant="secondary" size="lg" icon="phone" [block]="true">{{ copy.call }}</ui-button>
        <ui-button variant="secondary" size="lg" icon="shield-alert" link="/ca-monte/plan-b" [block]="true">{{ copy.planB }}</ui-button>
        <ui-button variant="ghost" size="lg" icon="notebook-pen" link="/ca-monte/apres" [block]="true">{{ copy.after }}</ui-button>
      </div>
    </app-page-placeholder>
  `,
})
export class RisingPage {
  private readonly session = inject(SessionStore);
  protected readonly copy = RISING_COPY;
  protected readonly note = computed(() => RISING_COPY.note(this.session.selectedChild()?.firstName ?? 'l’enfant'));
}
