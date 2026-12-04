import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PagePlaceholderComponent } from '../../shell/page-placeholder.component';
import { ButtonComponent } from '../../ui/button.component';
import { POST_COPY } from './post.copy';

/** T0 placeholder for /entraide/:id (`id` via withComponentInputBinding). F7 replaces it. */
@Component({
  selector: 'app-post-page',
  standalone: true,
  imports: [PagePlaceholderComponent, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-placeholder eyebrow="Entraide" [title]="copy.title" [lead]="lead()" icon="message-square-heart" [note]="copy.note">
      <div class="mb-6">
        <ui-button variant="ghost" icon="arrow-left" link="/entraide">{{ copy.back }}</ui-button>
      </div>
    </app-page-placeholder>
  `,
})
export class PostPage {
  /** Route param :id */
  readonly id = input<string>('');
  protected readonly copy = POST_COPY;
  protected readonly lead = computed(() => POST_COPY.lead(this.id()));
}
