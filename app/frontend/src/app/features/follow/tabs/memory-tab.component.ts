import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MemoryKind, MemoryNoteDto } from '../../../core/api/models';
import { ClockService } from '../../../core/clock.service';
import { AiNoteComponent } from '../../../ui/ai-note.component';
import { ButtonComponent } from '../../../ui/button.component';
import { CardComponent } from '../../../ui/card.component';
import { ChipComponent } from '../../../ui/chip.component';
import { EmptyComponent } from '../../../ui/empty.component';
import { IconButtonComponent } from '../../../ui/icon-button.component';
import { IconComponent } from '../../../ui/icon.component';
import { PillComponent } from '../../../ui/pill.component';
import { ToastService } from '../../../ui/toast/toast.service';
import { FOLLOW_COPY } from '../follow.copy';
import { FollowStore } from '../follow.store';
import { longDate } from '../follow.util';

const KIND_ORDER: MemoryKind[] = ['file', 'ai', 'parent', 'team'];

/** Suivi → Mémoire (P1-2): notes with their origin, add, pin, delete (with undo). */
@Component({
  selector: 'app-follow-memory-tab',
  standalone: true,
  imports: [AiNoteComponent, ButtonComponent, CardComponent, ChipComponent, EmptyComponent, IconButtonComponent, IconComponent, PillComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="mb-5">
      <h2 class="text-h2">{{ copy.title(store.firstName()) }}</h2>
      <p class="mt-1 text-body text-ink-2">{{ copy.lead }}</p>
    </div>
    <div class="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:items-start lg:gap-6">
      <div class="flex min-w-0 flex-col gap-4">

        @if (store.memory().length) {
          <div class="-mx-4 overflow-x-auto px-4 scrollbar-none md:mx-0 md:px-0">
            <div class="flex w-max gap-2" role="radiogroup" [attr.aria-label]="copy.filterLabel">
              <ui-chip mode="radio" [toggle]="false" [showCheck]="false" [selected]="filter() === null" (click)="filter.set(null)">
                {{ copy.all }} · {{ store.memory().length }}
              </ui-chip>
              @for (k of kindsPresent(); track k.kind) {
                <ui-chip mode="radio" [toggle]="false" [showCheck]="false" [icon]="k.icon" [selected]="filter() === k.kind" (click)="filter.set(k.kind)">
                  {{ k.label }} · {{ k.count }}
                </ui-chip>
              }
            </div>
          </div>
        }

        @if (store.memory().length === 0) {
          <div class="rounded-lg border border-border bg-surface shadow-1">
            <ui-empty icon="notebook-pen" [title]="copy.emptyTitle(store.firstName())" />
          </div>
        } @else if (shown().length === 0) {
          <p class="rounded-md bg-surface-2 px-4 py-3 text-body text-ink-2">{{ copy.emptyFiltered }}</p>
        } @else {
          @for (group of groups(); track group.title) {
            <section [attr.aria-label]="group.title || null" class="mt-1">
              @if (group.title) {
                <h3 class="mb-2 flex items-center gap-1.5 text-caption font-bold uppercase tracking-wide text-ink-2">
                  @if (group.pinned) {
                    <ui-icon name="pin" [size]="16" />
                  }
                  {{ group.title }}
                </h3>
              }
              <ul class="flex flex-col gap-3" role="list">
                @for (note of group.notes; track note.id) {
                  <li class="note">
                    <ui-card [padding]="'md'" [class.pinned]="note.pinned">
                      <div class="flex items-start gap-3">
                        <div class="min-w-0 flex-1">
                          <div class="mb-1.5 flex flex-wrap items-center gap-2">
                            <ui-pill [tone]="kinds[note.kind].tone" [icon]="kinds[note.kind].icon" size="sm" [label]="kinds[note.kind].label" />
                            @if (note.pinned) {
                              <span class="inline-flex items-center gap-1 text-caption font-semibold text-primary-700"><ui-icon name="pin" [size]="14" />{{ copy.pinned }}</span>
                            }
                          </div>
                          <p class="text-body-lg text-ink">{{ note.text }}</p>
                          <p class="mt-1 text-caption text-ink-3">{{ note.source }} · {{ date(note) }}</p>
                        </div>
                        <div class="flex shrink-0 flex-col items-center gap-1 sm:flex-row">
                          <ui-icon-button
                            [icon]="note.pinned ? 'pin-off' : 'pin'"
                            [label]="(note.pinned ? copy.unpin : copy.pin) + ', ' + short(note.text)"
                            [pressed]="note.pinned"
                            (click)="store.togglePin(note)"
                          />
                          @if (note.kind !== 'file') {
                            <ui-icon-button icon="trash-2" [label]="copy.remove + ', ' + short(note.text)" (click)="remove(note)" />
                          }
                        </div>
                      </div>
                    </ui-card>
                  </li>
                }
              </ul>
            </section>
          }
          @if (hasAi()) {
            <ui-ai-note [text]="copy.aiNote" />
          }
        }
      </div>

      <!-- add -->
      <ui-card padding="lg" class="order-first lg:sticky lg:top-[calc(var(--header-h)+48px)] lg:order-none">
        <form (submit)="add($event)" class="flex flex-col gap-3">
          <h2 class="flex items-center gap-2 text-h2">
            <span class="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary-50 text-primary-700"><ui-icon name="plus" [size]="20" /></span>
            {{ copy.addTitle }}
          </h2>
          <label for="memory-new" class="text-body font-semibold text-ink">{{ copy.addLabel(store.firstName()) }}</label>
          <textarea
            id="memory-new"
            rows="3"
            maxlength="500"
            class="w-full resize-y rounded-md border border-border bg-surface px-4 py-3 text-body text-ink shadow-1 placeholder:text-ink-3 focus-visible:border-primary-700"
            [placeholder]="copy.addPlaceholder"
            [value]="draft()"
            [attr.aria-describedby]="'memory-hint'"
            [attr.aria-invalid]="error() ? true : null"
            (input)="draft.set($any($event.target).value); error.set('')"
          ></textarea>
          <p id="memory-hint" class="text-caption" [class]="error() ? 'font-semibold text-danger-ink' : 'text-ink-2'">
            {{ error() || copy.addHint }}
          </p>
          <ui-button type="submit" icon="notebook-pen" [loading]="saving()" [block]="true">{{ copy.addButton }}</ui-button>
        </form>
      </ui-card>
    </div>
  `,
  styles: `
    .note { animation: relais-rise-in var(--d-base) var(--e-standard) both; }
    :host ::ng-deep ui-card.pinned { box-shadow: inset 4px 0 0 var(--c-primary-500), var(--sh-1); }
  `,
})
export class MemoryTabComponent {
  protected readonly store = inject(FollowStore);
  private readonly clock = inject(ClockService);
  private readonly toast = inject(ToastService);
  protected readonly copy = FOLLOW_COPY.memory;
  protected readonly kinds = FOLLOW_COPY.memory.kinds;

  protected readonly filter = signal<MemoryKind | null>(null);
  protected readonly draft = signal('');
  protected readonly error = signal('');
  protected readonly saving = signal(false);

  protected readonly kindsPresent = computed(() =>
    KIND_ORDER.map((kind) => ({ kind, ...this.kinds[kind], count: this.store.memory().filter((n) => n.kind === kind).length })).filter(
      (k) => k.count > 0,
    ),
  );

  protected readonly shown = computed(() => {
    const f = this.filter();
    return this.store
      .memory()
      .filter((n) => !f || n.kind === f)
      .sort((a, b) => b.createdOn.localeCompare(a.createdOn) || b.id - a.id);
  });

  protected readonly groups = computed(() => {
    const pinned = this.shown().filter((n) => n.pinned);
    const others = this.shown().filter((n) => !n.pinned);
    const groups: { title: string; pinned: boolean; notes: MemoryNoteDto[] }[] = [];
    if (pinned.length) groups.push({ title: this.copy.pinnedTitle, pinned: true, notes: pinned });
    if (others.length) groups.push({ title: pinned.length ? this.copy.othersTitle : '', pinned: false, notes: others });
    return groups;
  });

  protected readonly hasAi = computed(() => this.shown().some((n) => n.kind === 'ai'));

  protected date(note: MemoryNoteDto): string {
    return note.kind === 'file' ? longDate(note.createdOn) : this.clock.relativeDay(note.createdOn);
  }

  protected short(text: string): string {
    return text.length > 40 ? `${text.slice(0, 40)}…` : text;
  }

  protected add(event: Event): void {
    event.preventDefault();
    const text = this.draft().trim();
    if (text.length < 3) {
      this.error.set(this.copy.tooShort);
      return;
    }
    this.saving.set(true);
    this.store.addNote(text).subscribe({
      next: () => {
        this.saving.set(false);
        this.draft.set('');
        this.filter.set(null);
        this.toast.success(this.copy.added);
      },
      error: () => this.saving.set(false),
    });
  }

  protected remove(note: MemoryNoteDto): void {
    this.store.removeNote(note).subscribe({
      next: () =>
        this.toast.show(this.copy.removed, {
          icon: 'trash-2',
          actionLabel: this.copy.undo,
          durationMs: 6000,
          action: () => this.store.addNote(note.text, note.kind, note.pinned).subscribe(),
        }),
    });
  }
}
