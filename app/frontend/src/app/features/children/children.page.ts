import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { SessionStore } from '../../core/session.store';
import { AvatarComponent } from '../../ui/avatar.component';
import { EmptyComponent } from '../../ui/empty.component';
import { IconComponent } from '../../ui/icon.component';
import { PillComponent } from '../../ui/pill.component';
import { CHILDREN_COPY } from './children.copy';

/** T0 first version of /enfants: the persona's children (from the session). F2 polishes it. */
@Component({
  selector: 'app-children-page',
  standalone: true,
  imports: [AvatarComponent, EmptyComponent, IconComponent, PillComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="content-wrap animate-rise-in py-6 md:py-10">
      <p class="t-eyebrow mb-2">{{ copy.eyebrow }}</p>
      <h1 class="t-display mb-2">{{ copy.title }}</h1>
      <p class="mb-6 text-body-lg text-ink-2">{{ copy.lead }}</p>
      <ul class="grid grid-cols-1 gap-3 md:grid-cols-2" role="list">
        @for (c of session.children(); track c.id) {
          <li>
            <button
              type="button"
              class="press flex w-full items-center gap-4 rounded-lg border bg-surface p-4 text-left shadow-1 transition-[box-shadow,border-color] duration-base hover:shadow-2"
              [class]="c.id === session.selectedChild()?.id ? 'border-primary-600' : 'border-border'"
              [attr.aria-current]="c.id === session.selectedChild()?.id ? 'true' : null"
              (click)="choose(c.id)"
            >
              <ui-avatar [seed]="c.avatarSeed" [name]="c.firstName" [size]="72" [decorative]="true" />
              <span class="min-w-0 flex-1">
                <span class="block text-h2 font-extrabold text-ink">{{ c.firstName }}</span>
                <span class="block text-body text-ink-2">{{ copy.age(c.age) }} · {{ c.unitName }}</span>
                <span class="mt-2 flex flex-wrap items-center gap-2">
                  <ui-pill [level]="c.todayLevel" size="sm" />
                </span>
                <span class="mt-1 block text-caption text-ink-2">{{ c.todayReason ?? copy.episodes30d(c.episodes30d) }}</span>
              </span>
              <ui-icon name="chevron-right" class="text-ink-3" />
            </button>
          </li>
        } @empty {
          <li class="md:col-span-2"><ui-empty icon="users" [title]="copy.empty" /></li>
        }
      </ul>
    </div>
  `,
})
export class ChildrenPage {
  protected readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  protected readonly copy = CHILDREN_COPY;

  protected choose(id: string): void {
    this.session.selectChild(id);
    void this.router.navigateByUrl('/aujourdhui');
  }
}
