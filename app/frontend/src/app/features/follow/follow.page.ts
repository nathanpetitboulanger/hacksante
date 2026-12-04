import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { SessionStore } from '../../core/session.store';
import { PagePlaceholderComponent } from '../../shell/page-placeholder.component';
import { SegmentedComponent } from '../../ui/segmented.component';
import { FOLLOW_COPY, FollowTab } from './follow.copy';

/**
 * T0 placeholder for /suivi?onglet=resume|histoire|rythme|memoire|dossier.
 * `onglet` arrives through withComponentInputBinding(). F6 replaces it.
 */
@Component({
  selector: 'app-follow-page',
  standalone: true,
  imports: [PagePlaceholderComponent, SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-placeholder eyebrow="Comprendre" [title]="copy.title" [lead]="lead()" icon="book-heart" [note]="note()">
      <div class="mb-6 overflow-x-auto scrollbar-none">
        <ui-segmented class="min-w-[480px]" [label]="copy.tabsLabel" [options]="copy.tabs" [value]="tab()" (valueChange)="go($event)" />
      </div>
    </app-page-placeholder>
  `,
})
export class FollowPage {
  /** Query param ?onglet= */
  readonly onglet = input<string | undefined>();

  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);
  protected readonly copy = FOLLOW_COPY;
  protected readonly tab = computed<FollowTab>(() => {
    const t = this.onglet();
    return FOLLOW_COPY.tabs.some((x) => x.value === t) ? (t as FollowTab) : 'resume';
  });
  protected readonly lead = computed(() => FOLLOW_COPY.lead(this.session.selectedChild()?.firstName ?? 'l’enfant'));
  protected readonly note = computed(() =>
    FOLLOW_COPY.note(FOLLOW_COPY.tabs.find((x) => x.value === this.tab())?.label ?? ''),
  );

  protected go(tab: string): void {
    void this.router.navigate([], { queryParams: { onglet: tab }, replaceUrl: true });
  }
}
