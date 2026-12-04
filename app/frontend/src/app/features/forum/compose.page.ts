import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { ForumApi } from '../../core/api/forum.api';
import { ProblemDetails } from '../../core/api/models';
import { MetaStore } from '../../core/meta.store';
import { SessionStore } from '../../core/session.store';
import { AvatarComponent } from '../../ui/avatar.component';
import { ButtonComponent } from '../../ui/button.component';
import { ChipComponent } from '../../ui/chip.component';
import { IconComponent } from '../../ui/icon.component';
import { ToastService } from '../../ui/toast/toast.service';
import { COMPOSE_COPY } from './compose.copy';
import { MODERATION_NOTICE } from './forum.copy';
import { ForumState } from './forum.state';

const TITLE_MAX = 200;
const BODY_MAX = 4000;

type Field = 'topic' | 'title' | 'body';

/** /entraide/nouveau: topic, title, text; posted as the current persona (SPEC §4.8). */
@Component({
  selector: 'app-compose-page',
  standalone: true,
  imports: [AvatarComponent, ButtonComponent, ChipComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="content-wrap animate-rise-in py-4 md:py-8">
      <div class="mx-auto max-w-[720px]">
        <ui-button class="-ml-3 mb-3" variant="ghost" icon="arrow-left" link="/entraide">{{ copy.back }}</ui-button>

        <h1 class="t-display mb-1">{{ copy.title }}</h1>
        <p class="mb-6 text-body-lg text-ink-2">{{ copy.lead }}</p>

        <form class="flex flex-col gap-6" (submit)="submit($event)" novalidate>
          <!-- Topic -->
          <fieldset class="m-0 min-w-0 border-0 p-0">
            <legend class="mb-3 p-0 text-body-lg font-bold text-ink">{{ copy.topicLabel }}</legend>
            <div role="radiogroup" [attr.aria-label]="copy.topicLabel" class="flex flex-wrap gap-2" [attr.aria-describedby]="errors().topic ? 'err-topic' : null">
              @for (t of topics(); track t.id) {
                <ui-chip mode="radio" [toggle]="false" [icon]="t.icon ?? 'message-circle'" [selected]="topic() === t.id" (click)="pickTopic(t.id)">
                  {{ t.label }}
                </ui-chip>
              }
            </div>
            @if (errors().topic; as e) {
              <p id="err-topic" class="err" role="alert"><ui-icon name="circle-alert" [size]="18" />{{ e }}</p>
            }
          </fieldset>

          <!-- Title -->
          <div class="flex flex-col gap-2">
            <label for="compose-title" class="text-body-lg font-bold text-ink">{{ copy.titleLabel }}</label>
            <p id="hint-title" class="-mt-1 text-caption text-ink-2">{{ copy.titleHint }}</p>
            <input
              #titleField
              id="compose-title"
              type="text"
              autocomplete="off"
              [attr.maxlength]="titleMax"
              class="field min-h-touch"
              [value]="title()"
              [attr.aria-invalid]="!!errors().title || null"
              [attr.aria-describedby]="errors().title ? 'hint-title err-title' : 'hint-title'"
              (input)="setField('title', $any($event.target).value)"
            />
            @if (errors().title; as e) {
              <p id="err-title" class="err" role="alert"><ui-icon name="circle-alert" [size]="18" />{{ e }}</p>
            }
          </div>

          <!-- Body -->
          <div class="flex flex-col gap-2">
            <label for="compose-body" class="text-body-lg font-bold text-ink">{{ copy.bodyLabel }}</label>
            <p id="hint-body" class="-mt-1 text-caption text-ink-2">{{ copy.bodyHint }}</p>
            <textarea
              #bodyField
              id="compose-body"
              rows="7"
              [attr.maxlength]="bodyMax"
              class="field min-h-[180px] resize-y py-3"
              [placeholder]="copy.bodyPlaceholder"
              [value]="body()"
              [attr.aria-invalid]="!!errors().body || null"
              [attr.aria-describedby]="errors().body ? 'hint-body err-body notice' : 'hint-body notice'"
              (input)="setField('body', $any($event.target).value)"
            ></textarea>
            <div class="flex items-start justify-between gap-3">
              @if (errors().body; as e) {
                <p id="err-body" class="err !mt-0" role="alert"><ui-icon name="circle-alert" [size]="18" />{{ e }}</p>
              } @else {
                <span></span>
              }
              @if (body().length > bodyMax * 0.8) {
                <span class="t-num shrink-0 text-caption text-ink-2">{{ copy.counter(body().length, bodyMax) }}</span>
              }
            </div>
          </div>

          <!-- Moderation notice -->
          <p id="notice" class="flex items-start gap-3 rounded-lg bg-accent-soft px-4 py-3.5 text-body font-semibold text-accent-ink">
            <ui-icon name="shield-check" [size]="22" class="mt-px" />
            <span>{{ moderation }}</span>
          </p>

          @if (serverError(); as e) {
            <p class="err !mt-0 rounded-md bg-danger-soft px-4 py-3" role="alert"><ui-icon name="circle-alert" [size]="18" />{{ e }}</p>
          }

          <div class="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row-reverse sm:items-center">
            <ui-button type="submit" size="lg" icon="send" class="sm:w-auto" [block]="true" [loading]="sending()">
              {{ sending() ? copy.publishing : copy.publish }}
            </ui-button>
            @if (persona(); as me) {
              <p class="flex flex-1 items-center gap-2 text-caption text-ink-2">
                <ui-avatar [seed]="me.avatarSeed" [name]="me.firstName" [size]="32" [decorative]="true" />
                {{ copy.postedAs(me.firstName) }}
              </p>
            }
          </div>
        </form>
      </div>
    </div>
  `,
  styles: `
    .field {
      width: 100%;
      border: 1px solid var(--c-border);
      border-radius: var(--r-md);
      background: var(--c-surface);
      padding-inline: var(--sp-4);
      font-size: var(--fs-body);
      line-height: var(--lh-body);
      color: var(--c-ink);
      box-shadow: var(--sh-1);
      outline: none;
      transition:
        border-color var(--d-fast) var(--e-standard),
        box-shadow var(--d-fast) var(--e-standard);
    }
    .field::placeholder {
      color: var(--c-ink-3);
    }
    .field:focus {
      border-color: var(--c-primary-500);
      box-shadow: var(--sh-2);
    }
    .field[aria-invalid='true'] {
      border-color: var(--c-danger);
    }
    .err {
      display: flex;
      align-items: flex-start;
      gap: var(--sp-2);
      margin-top: var(--sp-2);
      font-size: var(--fs-caption);
      line-height: var(--lh-caption);
      font-weight: 600;
      color: var(--c-danger-ink);
    }
  `,
})
export class ComposePage {
  private readonly api = inject(ForumApi);
  private readonly session = inject(SessionStore);
  private readonly metaStore = inject(MetaStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly forumState = inject(ForumState);

  /** Query params (withComponentInputBinding): prefilled from the feed's empty search. */
  readonly titre = input<string | undefined>();
  readonly theme = input<string | undefined>();

  protected readonly copy = COMPOSE_COPY;
  protected readonly moderation = MODERATION_NOTICE;
  protected readonly titleMax = TITLE_MAX;
  protected readonly bodyMax = BODY_MAX;
  protected readonly topics = this.metaStore.forumTopics;
  protected readonly persona = this.session.persona;

  protected readonly topic = signal<string | null>(null);
  protected readonly title = signal('');
  protected readonly body = signal('');
  protected readonly errors = signal<Partial<Record<Field, string>>>({});
  protected readonly serverError = signal<string | null>(null);
  protected readonly sending = signal(false);

  private readonly titleField = viewChild<ElementRef<HTMLInputElement>>('titleField');
  private readonly bodyField = viewChild<ElementRef<HTMLTextAreaElement>>('bodyField');

  constructor() {
    effect(() => {
      const titre = this.titre();
      const theme = this.theme();
      untracked(() => {
        if (titre && !this.title()) this.title.set(titre.slice(0, TITLE_MAX));
        if (theme && !this.topic()) this.topic.set(theme);
      });
    });
  }

  protected pickTopic(id: string): void {
    this.topic.set(id);
    this.clearError('topic');
  }

  protected setField(field: 'title' | 'body', value: string): void {
    (field === 'title' ? this.title : this.body).set(value);
    this.clearError(field);
  }

  private clearError(field: Field): void {
    if (this.errors()[field]) this.errors.update((e) => ({ ...e, [field]: undefined }));
    this.serverError.set(null);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.sending()) return;
    const topic = this.topic();
    const title = this.title().trim();
    const body = this.body().trim();
    const errors: Partial<Record<Field, string>> = {};
    if (!topic) errors.topic = this.copy.errors.topic;
    if (title.length < 3) errors.title = this.copy.errors.title;
    if (!body) errors.body = this.copy.errors.body;
    this.errors.set(errors);
    if (errors.title) this.titleField()?.nativeElement.focus();
    else if (errors.body) this.bodyField()?.nativeElement.focus();
    if (Object.keys(errors).length || !topic) return;

    this.sending.set(true);
    this.serverError.set(null);
    this.api.createPost({ topic, title, body }).subscribe({
      next: (post) => {
        this.sending.set(false);
        this.forumState.cache = null;
        this.toast.success(this.copy.published);
        void this.router.navigate(['/entraide', post.id], { replaceUrl: true });
      },
      error: (e: unknown) => {
        this.sending.set(false);
        const problem = e instanceof HttpErrorResponse ? (e.error as ProblemDetails | null) : null;
        this.serverError.set(problem?.detail ?? this.copy.errors.generic);
      },
    });
  }
}
