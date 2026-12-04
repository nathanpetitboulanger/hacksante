import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { LegacyApi } from '../../core/api/legacy.api';
import { InstructionPriority, InstructionType, SupportInstructionCreateDto, SupportInstructionDto } from '../../core/api/legacy.models';
import { ClockService } from '../../core/clock.service';
import { SessionStore } from '../../core/session.store';
import { ButtonComponent } from '../../ui/button.component';
import { CardComponent } from '../../ui/card.component';
import { ChipComponent } from '../../ui/chip.component';
import { EmptyComponent } from '../../ui/empty.component';
import { IconButtonComponent } from '../../ui/icon-button.component';
import { IconComponent } from '../../ui/icon.component';
import { SegmentedComponent } from '../../ui/segmented.component';
import { SheetComponent } from '../../ui/sheet.component';
import { SkeletonComponent } from '../../ui/skeleton.component';
import { ToastService } from '../../ui/toast/toast.service';
import { FOLLOW_COPY } from './follow.copy';
import { longDate } from './follow.util';

const TYPES: InstructionType[] = ['DO', 'DONT'];
const PRIORITIES: InstructionPriority[] = ['Standard', 'High', 'Critical'];
const PRIORITY_ICON: Record<InstructionPriority, string> = { Standard: 'circle-check', High: 'star', Critical: 'triangle-alert' };
const RANK: Record<InstructionPriority, number> = { Critical: 0, High: 1, Standard: 2 };

interface FormState {
  id: number | null;
  type: InstructionType;
  text: string;
  priority: InstructionPriority;
  source: string;
}

/**
 * Suivi → Dossier, referent only (SPEC §4.9, §8.2 P1-4): the child's DO / DON'T instructions
 * (« À faire » / « À éviter »), served by the colleague's CRUD (`/api/supportinstructions`,
 * seeded from the Excel crisis plan). Add and edit in a sheet, delete with an inline confirm.
 */
@Component({
  selector: 'app-follow-instructions-editor',
  standalone: true,
  imports: [ButtonComponent, CardComponent, ChipComponent, EmptyComponent, IconButtonComponent, IconComponent, SegmentedComponent, SheetComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ui-card padding="lg" class="anim">
      <div class="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div class="flex min-w-0 items-start gap-3">
          <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700">
            <ui-icon name="list-checks" [size]="22" />
          </span>
          <div class="min-w-0">
            <h2 class="text-h2">{{ copy.title }}</h2>
            <p class="max-w-[52ch] text-body text-ink-2">{{ copy.lead(childName()) }}</p>
          </div>
        </div>
        @if (state() === 'ready') {
          <ui-button variant="secondary" icon="plus" (click)="openNew('DO')">{{ copy.add }}</ui-button>
        }
      </div>

      @switch (state()) {
        @case ('loading') {
          <div class="grid gap-5 md:grid-cols-2" aria-busy="true">
            <ui-skeleton variant="block" height="180px" />
            <ui-skeleton variant="block" height="180px" />
          </div>
        }
        @case ('error') {
          <ui-empty icon="wifi-off" [title]="copy.loadError" [actionLabel]="copy.retry" actionIcon="refresh-cw" (action)="load()" />
        }
        @default {
          <div class="grid gap-5 md:grid-cols-2">
            @for (g of groups(); track g.type) {
              <section [attr.aria-labelledby]="'instr-' + g.type">
                <h3 [id]="'instr-' + g.type" class="mb-3 flex items-center gap-2 text-body-lg font-bold" [class]="g.type === 'DO' ? 'text-calm-ink' : 'text-tension-ink'">
                  <span class="inline-flex h-8 w-8 items-center justify-center rounded-full" [class]="g.type === 'DO' ? 'bg-calm-soft' : 'bg-tension-soft'">
                    <ui-icon [name]="copy.typeIcon[g.type]" [size]="18" />
                  </span>
                  {{ copy.types[g.type] }}
                  <span class="text-caption font-semibold text-ink-2">· {{ copy.count(g.items.length) }}</span>
                </h3>
                <ul class="flex flex-col gap-3" role="list">
                  @for (i of g.items; track i.instructionId) {
                    <li class="item rounded-md border border-border bg-surface px-4 py-3" [class.do]="g.type === 'DO'" [class.dont]="g.type === 'DONT'">
                      @if (confirming() === i.instructionId) {
                        <p class="text-body font-bold text-ink">{{ copy.confirmRemove }}</p>
                        <p class="mt-1 text-body text-ink-2">{{ i.instructionText }}</p>
                        <div class="mt-3 flex flex-wrap gap-2">
                          <ui-button variant="danger" icon="trash-2" [loading]="busy() === i.instructionId" (click)="remove(i)">{{ copy.confirmYes }}</ui-button>
                          <ui-button variant="ghost" (click)="confirming.set(null)">{{ copy.confirmNo }}</ui-button>
                        </div>
                      } @else {
                        <!-- The instruction gets the full width; edit / delete sit with the details below (48 px targets). -->
                        <p class="text-body font-semibold text-ink">{{ i.instructionText }}</p>
                        <div class="mt-2 flex items-end gap-2">
                          <p class="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5 pb-1.5 text-caption text-ink-2">
                            @if (i.priority !== 'Standard') {
                              <span class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold" [class]="i.priority === 'Critical' ? 'bg-tension-soft text-tension-ink' : 'bg-watch-soft text-watch-ink'">
                                <ui-icon [name]="i.priority === 'Critical' ? 'triangle-alert' : 'star'" [size]="14" />{{ copy.priorities[i.priority] }}
                              </span>
                            }
                            <span class="inline-flex items-center gap-1"><ui-icon name="file-text" [size]="14" />{{ i.source }}</span>
                            @if (i.lastReviewedAt) {
                              <span class="inline-flex items-center gap-1"><ui-icon name="calendar" [size]="14" />{{ copy.reviewed(date(i.lastReviewedAt), i.validatedBy) }}</span>
                            }
                          </p>
                          <div class="-mb-1 -mr-2 flex shrink-0">
                            <ui-icon-button icon="square-pen" [label]="copy.edit(i.instructionText)" (click)="openEdit(i)" />
                            <ui-icon-button icon="trash-2" [label]="copy.remove(i.instructionText)" (click)="confirming.set(i.instructionId)" />
                          </div>
                        </div>
                      }
                    </li>
                  } @empty {
                    <li class="rounded-md border border-dashed border-border px-4 py-4 text-body text-ink-2">
                      {{ copy.typeEmpty[g.type] }}
                      <button type="button" class="press ml-1 font-bold text-primary-700 underline-offset-2 hover:underline" (click)="openNew(g.type)">{{ copy.add }}</button>
                    </li>
                  }
                </ul>
              </section>
            }
          </div>
        }
      }
    </ui-card>

    <ui-sheet [open]="formOpen()" (openChange)="formOpen.set($event)" [title]="form().id === null ? copy.addTitle : copy.editTitle">
      <form class="flex flex-col gap-5 pt-2" (submit)="$event.preventDefault(); save()">
        <div>
          <p class="field-label">{{ copy.typeLabel }}</p>
          <ui-segmented [label]="copy.typeLabel" [options]="typeOptions" [value]="form().type" (valueChange)="patch({ type: $any($event) })" />
        </div>
        <div>
          <label class="field-label" for="instr-text">{{ copy.textLabel }}</label>
          <textarea
            id="instr-text"
            rows="3"
            maxlength="500"
            class="w-full resize-y rounded-md border border-border bg-surface px-4 py-3 text-body-lg text-ink shadow-1 placeholder:text-ink-3 focus-visible:border-primary-700"
            [placeholder]="copy.textPlaceholder"
            [value]="form().text"
            aria-describedby="instr-hint"
            [attr.aria-invalid]="error() ? true : null"
            (input)="patch({ text: $any($event.target).value }); error.set('')"
          ></textarea>
          <p id="instr-hint" class="mt-1.5 text-caption" [class]="error() ? 'font-semibold text-danger-ink' : 'text-ink-2'">{{ error() || copy.textHint }}</p>
        </div>
        <div>
          <p class="field-label">{{ copy.priorityLabel }}</p>
          <div class="flex flex-wrap gap-2" role="radiogroup" [attr.aria-label]="copy.priorityLabel">
            @for (o of priorityOptions; track o.value) {
              <ui-chip mode="radio" [toggle]="false" [selected]="form().priority === o.value" [icon]="o.icon" (click)="patch({ priority: o.value })">{{ o.label }}</ui-chip>
            }
          </div>
        </div>
        <div class="flex flex-wrap gap-3 pt-1">
          <ui-button type="submit" icon="check" [loading]="saving()">{{ copy.save }}</ui-button>
          <ui-button variant="ghost" [disabled]="saving()" (click)="formOpen.set(false)">{{ copy.cancel }}</ui-button>
        </div>
      </form>
    </ui-sheet>
  `,
  styles: `
    .anim { animation: relais-rise-in var(--d-base) var(--e-standard) both; }
    .item { animation: relais-rise-in var(--d-base) var(--e-standard) both; }
    .item.do { box-shadow: inset 3px 0 0 var(--c-calm); }
    .item.dont { box-shadow: inset 3px 0 0 var(--c-tension); }
    .field-label { display: block; margin-bottom: var(--sp-2); font-size: var(--fs-caption); line-height: var(--lh-caption); font-weight: 700; color: var(--c-ink-2); }
  `,
})
export class InstructionsEditorComponent {
  readonly childId = input.required<string>();
  readonly childName = input('');

  private readonly api = inject(LegacyApi);
  private readonly clock = inject(ClockService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  protected readonly copy = FOLLOW_COPY.instructions;

  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  private readonly list = signal<SupportInstructionDto[]>([]);
  protected readonly confirming = signal<number | null>(null);
  protected readonly busy = signal<number | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly form = signal<FormState>({ id: null, type: 'DO', text: '', priority: 'Standard', source: '' });

  protected readonly typeOptions = TYPES.map((t) => ({ value: t, label: this.copy.types[t] }));
  protected readonly priorityOptions = PRIORITIES.map((p) => ({ value: p, label: this.copy.priorities[p], icon: PRIORITY_ICON[p] }));

  protected readonly groups = computed(() =>
    TYPES.map((type) => ({
      type,
      items: this.list()
        .filter((i) => i.instructionType === type)
        .sort((a, b) => RANK[a.priority] - RANK[b.priority] || a.instructionId - b.instructionId),
    })),
  );

  private sub: Subscription | null = null;

  constructor() {
    effect(() => {
      this.childId();
      untracked(() => this.load());
    });
    inject(DestroyRef).onDestroy(() => this.sub?.unsubscribe());
  }

  load(): void {
    this.sub?.unsubscribe();
    this.state.set('loading');
    this.sub = this.api.getInstructions(this.childId()).subscribe({
      next: (list) => {
        this.list.set(list);
        this.state.set('ready');
      },
      error: () => this.state.set('error'),
    });
  }

  protected date(iso: string): string {
    return longDate(iso);
  }

  protected patch(p: Partial<FormState>): void {
    this.form.update((f) => ({ ...f, ...p }));
  }

  protected openNew(type: InstructionType): void {
    this.confirming.set(null);
    this.error.set('');
    this.form.set({ id: null, type, text: '', priority: type === 'DONT' ? 'High' : 'Standard', source: this.copy.sourceNew });
    this.formOpen.set(true);
  }

  protected openEdit(i: SupportInstructionDto): void {
    this.confirming.set(null);
    this.error.set('');
    this.form.set({ id: i.instructionId, type: i.instructionType, text: i.instructionText, priority: i.priority, source: i.source });
    this.formOpen.set(true);
  }

  protected save(): void {
    const f = this.form();
    const text = f.text.trim();
    if (text.length < 5) {
      this.error.set(this.copy.tooShort);
      return;
    }
    const dto: SupportInstructionCreateDto = {
      childId: this.childId(),
      instructionType: f.type,
      instructionText: text,
      priority: f.priority,
      source: f.source || this.copy.sourceNew,
      validatedBy: this.session.persona()?.firstName,
      // The demo clock's today (the colleague's API would otherwise use the real date).
      lastReviewedAt: `${this.clock.today()}T00:00:00`,
    };
    this.saving.set(true);
    const id = f.id;
    const done = (msg: string) => {
      this.saving.set(false);
      this.formOpen.set(false);
      this.toast.success(msg);
    };
    const fail = () => {
      this.saving.set(false);
      this.toast.show(this.copy.error, { tone: 'watch', icon: 'circle-alert' });
    };
    if (id === null) {
      this.api.createInstruction(dto).subscribe({
        next: (created) => {
          this.list.update((l) => [...l, created]);
          done(this.copy.added);
        },
        error: fail,
      });
    } else {
      this.api.updateInstruction(id, dto).subscribe({
        next: () => {
          this.list.update((l) =>
            l.map((i) =>
              i.instructionId === id
                ? { ...i, ...dto, lastReviewedAt: dto.lastReviewedAt ?? null, lastReviewedDisplay: i.lastReviewedDisplay }
                : i,
            ),
          );
          done(this.copy.saved);
        },
        error: fail,
      });
    }
  }

  protected remove(i: SupportInstructionDto): void {
    this.busy.set(i.instructionId);
    this.api.deleteInstruction(i.instructionId).subscribe({
      next: () => {
        this.busy.set(null);
        this.confirming.set(null);
        this.list.update((l) => l.filter((x) => x.instructionId !== i.instructionId));
        this.toast.show(this.copy.removed, { tone: 'neutral', icon: 'trash-2' });
      },
      error: () => {
        this.busy.set(null);
        this.toast.show(this.copy.error, { tone: 'watch', icon: 'circle-alert' });
      },
    });
  }
}
