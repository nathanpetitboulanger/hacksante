import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { FollowTab } from './follow.copy';

/**
 * Suivi loading state shaped like the tab that is coming (SPEC §7.6): Résumé (identity, KPIs, brief | vigilance,
 * words, contacts), Histoire (filters | month + episode cards), Rythme (week insight + heatmap grid), and a
 * cards list for Mémoire / Dossier. Same grids and paddings as the real tabs, so nothing jumps on arrival.
 */
@Component({
  selector: 'app-follow-skeleton',
  standalone: true,
  imports: [SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', 'aria-hidden': 'true' },
  template: `
    @switch (tab()) {
      @case ('histoire') {
        <div class="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start lg:gap-8">
          <div>
            <ui-skeleton variant="line" width="70%" />
            <div class="mt-4 grid grid-cols-3 gap-2 lg:grid-cols-1 lg:gap-3">
              @for (f of [1, 2, 3]; track f) {
                <div class="flex flex-col gap-2">
                  <ui-skeleton variant="line" width="50%" />
                  <ui-skeleton class="sk-pill" variant="block" height="48px" />
                </div>
              }
            </div>
          </div>
          <div class="flex flex-col gap-4">
            <ui-skeleton variant="line" width="160px" />
            @for (e of [1, 2, 3]; track e) {
              <div class="sk-card">
                <ui-skeleton variant="line" width="45%" />
                <ui-skeleton class="mt-4" variant="line" [lines]="2" />
                <div class="mt-4 flex gap-2">
                  <ui-skeleton class="sk-pill" variant="block" width="132px" height="28px" />
                  <ui-skeleton class="sk-pill" variant="block" width="64px" height="28px" />
                  <ui-skeleton class="sk-pill hidden sm:block" variant="block" width="96px" height="28px" />
                </div>
                <ui-skeleton class="mt-4" variant="line" width="55%" />
              </div>
            }
          </div>
        </div>
      }
      @case ('rythme') {
        <div class="flex flex-col gap-5">
          <ui-skeleton variant="line" width="60%" />
          <div class="sk-card">
            <div class="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
              <div class="flex flex-col gap-3">
                <div class="flex items-center gap-3">
                  <ui-skeleton variant="circle" width="36px" />
                  <ui-skeleton variant="line" width="40%" />
                </div>
                <ui-skeleton variant="line" [lines]="2" />
                <ui-skeleton variant="line" [lines]="2" />
              </div>
              <!-- heatmap: 9 moments × 5 days -->
              <div class="sk-heat">
                @for (c of heatCells; track $index) {
                  <ui-skeleton variant="block" height="100%" />
                }
              </div>
            </div>
          </div>
        </div>
      }
      @case ('resume') {
        <div class="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-6">
          <div class="flex flex-col gap-5">
            <!-- identity -->
            <div class="sk-card sk-lg">
              <div class="flex items-center gap-4">
                <ui-skeleton variant="circle" width="72px" />
                <div class="flex flex-1 flex-col gap-3">
                  <ui-skeleton variant="block" width="40%" height="28px" />
                  <ui-skeleton variant="line" width="60%" />
                </div>
              </div>
              <div class="mt-5 grid gap-3 sm:grid-cols-2">
                @for (r of [1, 2, 3, 4]; track r) {
                  <div class="flex items-center gap-3">
                    <ui-skeleton variant="circle" width="36px" />
                    <ui-skeleton class="flex-1" variant="line" width="75%" />
                  </div>
                }
              </div>
            </div>
            <!-- KPIs -->
            <div class="sk-card sk-lg">
              <ui-skeleton variant="line" width="45%" />
              <div class="mt-5 grid gap-5 sm:grid-cols-2">
                @for (k of [1, 2]; track k) {
                  <div class="flex flex-col gap-2">
                    <ui-skeleton variant="block" width="120px" height="36px" />
                    <ui-skeleton variant="line" width="85%" />
                  </div>
                }
              </div>
              <ui-skeleton class="mt-5" variant="block" height="48px" />
            </div>
            <!-- brief -->
            <div class="sk-card sk-lg">
              <ui-skeleton variant="line" width="55%" />
              @for (b of [1, 2, 3]; track b) {
                <div class="mt-6 flex gap-3">
                  <ui-skeleton variant="circle" width="40px" />
                  <div class="flex flex-1 flex-col gap-2">
                    <ui-skeleton variant="line" width="35%" />
                    <ui-skeleton variant="line" [lines]="2" />
                  </div>
                </div>
              }
            </div>
          </div>
          <div class="flex flex-col gap-5">
            <ui-skeleton variant="block" height="104px" />
            <div class="sk-card sk-lg">
              <ui-skeleton variant="line" width="40%" />
              <ui-skeleton class="mt-4" variant="block" height="48px" />
              <ui-skeleton class="mt-3" variant="block" height="48px" />
            </div>
            <div class="sk-card sk-lg hidden lg:block">
              <ui-skeleton variant="line" width="35%" />
              @for (c of [1, 2, 3]; track c) {
                <div class="mt-4 flex items-center gap-3">
                  <ui-skeleton variant="circle" width="48px" />
                  <ui-skeleton class="flex-1" variant="line" [lines]="2" />
                  <ui-skeleton variant="circle" width="48px" />
                </div>
              }
            </div>
          </div>
        </div>
      }
      @default {
        <div class="grid gap-5 lg:grid-cols-2 lg:gap-6">
          @for (c of [1, 2, 3, 4]; track c) {
            <div class="sk-card sk-lg">
              <div class="flex items-center gap-3">
                <ui-skeleton variant="circle" width="36px" />
                <ui-skeleton variant="line" width="45%" />
              </div>
              <ui-skeleton class="mt-4" variant="line" [lines]="3" />
            </div>
          }
        </div>
      }
    }
  `,
  styles: `
    .sk-card { border: 1px solid var(--c-border); border-radius: var(--r-lg); background: var(--c-surface); padding: var(--sp-5); box-shadow: var(--sh-1); }
    .sk-lg { padding: var(--sp-6); }
    .sk-pill ::ng-deep .sk { border-radius: var(--r-full); }
    .sk-heat {
      display: grid; grid-template-columns: 72px repeat(5, minmax(0, 1fr)); grid-auto-rows: 36px; gap: 4px;
    }
    .sk-heat ::ng-deep .sk { border-radius: var(--r-sm); }
  `,
})
export class FollowSkeletonComponent {
  readonly tab = input<FollowTab>('resume');
  /** 9 rows × (label column + 5 days). */
  protected readonly heatCells = Array.from({ length: 54 });
}
