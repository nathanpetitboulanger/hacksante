import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ClockService } from '../../core/clock.service';
import { SessionStore } from '../../core/session.store';
import { PagePlaceholderComponent } from '../../shell/page-placeholder.component';
import { ButtonComponent } from '../../ui/button.component';
import { TODAY_COPY } from './today.copy';

/** T0 placeholder for /aujourdhui (greeting from the demo clock). F3 replaces it. */
@Component({
  selector: 'app-today-page',
  standalone: true,
  imports: [PagePlaceholderComponent, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-placeholder [eyebrow]="dateLabel()" [title]="title()" [lead]="lead()" icon="sun" [note]="copy.note">
      <div class="mb-6 flex flex-wrap gap-3">
        <ui-button icon="moon" link="/retour-du-soir">{{ copy.eveningCta }}</ui-button>
      </div>
    </app-page-placeholder>
  `,
})
export class TodayPage {
  private readonly clock = inject(ClockService);
  private readonly session = inject(SessionStore);
  protected readonly copy = TODAY_COPY;

  protected readonly dateLabel = computed(() => {
    const now = this.clock.now();
    return `${this.clock.dayLabel(this.clock.today())} · ${this.clock.time(`${now.getHours()}:${now.getMinutes()}`)}`;
  });
  protected readonly title = computed(() =>
    TODAY_COPY.greeting(this.clock.greeting(), this.session.persona()?.firstName ?? ''),
  );
  protected readonly lead = computed(() => TODAY_COPY.lead(this.session.selectedChild()?.firstName ?? 'l’enfant'));
}
