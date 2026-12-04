import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { ActionDto } from '../../core/api/models';
import { capitalize, frPunct, quote } from '../../core/fr';
import { VocabService } from '../../core/vocab.service';
import { EvidenceComponent } from '../../ui/evidence.component';
import { IconComponent } from '../../ui/icon.component';
import { ReadAloudComponent } from '../../ui/read-aloud.component';
import { RISING_COPY } from './rising.copy';

/**
 * One action at a time (SPEC §4.6 step 3): source tag, the action sentence, the « say » line,
 * "Pourquoi ?" evidence, then "Ça aide" / "Pas d'effet". "Tout voir" switches to the list.
 */
@Component({
  selector: 'app-action-card',
  standalone: true,
  imports: [IconComponent, EvidenceComponent, ReadAloudComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <article class="card hero-glow relative overflow-hidden rounded-lg border border-border p-5 shadow-2" [attr.aria-labelledby]="'action-' + action().code">
      <div class="mb-3 flex items-center gap-2">
        <span class="inline-flex min-h-[28px] items-center gap-1.5 rounded-full px-3 text-caption font-bold" [class]="sourceClass()">
          <ui-icon [name]="sourceIcon()" [size]="16" />
          {{ sourceLabel() }}
        </span>
        <span class="flex-1"></span>
        <button type="button" class="press inline-flex min-h-touch items-center gap-1.5 rounded-full px-3 text-body font-bold text-primary-700 hover:bg-surface-2" (click)="seeAll.emit()">
          <ui-icon name="list" [size]="20" />
          {{ copy.seeAll }}
        </button>
      </div>

      <p class="mb-1 text-caption font-semibold text-ink-2">
        {{ index() === 0 ? copy.firstTry : copy.nextTry }}<span class="sr-only"> · {{ copy.ideaOf(index() + 1, total()) }}</span>
      </p>
      <div class="flex items-start gap-4">
        <span class="mt-1 inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-700 text-on-primary shadow-1" aria-hidden="true">
          <ui-icon [name]="action().icon" [size]="30" />
        </span>
        <h2 [id]="'action-' + action().code" class="action-text">{{ action().action }}</h2>
      </div>

      @if (action().say) {
        <p class="say mt-4 rounded-md px-4 py-3 text-body-lg font-semibold text-ink">
          <ui-icon name="message-circle" [size]="20" class="mr-1 inline-block align-[-3px] text-primary-600" />
          <span class="sr-only">À dire : </span>{{ say() }}
        </p>
      }

      <div class="mt-3">
        <ui-read-aloud [text]="spoken()" [what]="copy.listenWhat" />
      </div>

      @if (vocab.isExpert() && action().label) {
        <p class="mt-3 min-w-0 text-caption text-ink-2">
          <span class="block">{{ action().label }}</span>
          <span class="code-ref block font-mono text-ink-3">{{ action().code }}</span>
        </p>
      }

      <ui-evidence class="mt-2" [lines]="whyLines()" [source]="copy.evidenceSource" />

      <div class="mt-4 grid grid-cols-2 gap-3">
        <button type="button" class="press btn btn-yes" (click)="helps.emit()">
          <ui-icon name="check" [size]="26" [stroke]="2.25" />
          {{ copy.helps }}
        </button>
        <button type="button" class="press btn btn-no" (click)="noEffect.emit()">
          <ui-icon name="skip-forward" [size]="24" />
          {{ copy.noEffect }}
        </button>
      </div>
    </article>
  `,
  styles: `
    .action-text { font-size: var(--fs-h1); line-height: var(--lh-h1); font-weight: 800; letter-spacing: -0.01em; color: var(--c-ink); }
    .code-ref { overflow-wrap: anywhere; }
    .say { background: color-mix(in srgb, var(--c-primary-500) 12%, transparent); border-left: 4px solid var(--c-primary-500); }
    .src-child { background: var(--c-calm-soft); color: var(--c-calm-ink); }
    :host-context([data-theme='calm-dark']) .src-child { background: color-mix(in srgb, var(--c-calm) 26%, var(--c-surface)); color: var(--c-ink); }
    .btn {
      display: inline-flex; min-height: var(--touch-lg); align-items: center; justify-content: center; gap: var(--sp-2);
      border-radius: var(--r-full); padding: 0 var(--sp-4); font-size: var(--fs-body-lg); font-weight: 800;
      transition: background-color var(--d-fast) var(--e-standard);
    }
    .btn-yes { background: var(--c-primary-700); color: var(--c-on-primary); box-shadow: var(--sh-1); }
    .btn-yes:hover { background: var(--c-primary-600); }
    /* Secondary answer: one size down, so « Pas d’effet » stays on one line at 390 px. */
    .btn-no { background: var(--c-surface-2); color: var(--c-ink); border: 1px solid var(--c-border); font-size: var(--fs-body); padding: 0 var(--sp-3); }
    .btn-no:hover { background: var(--c-border); }
  `,
})
export class ActionCardComponent {
  readonly action = input.required<ActionDto>();
  readonly index = input(0);
  readonly total = input(1);
  readonly childName = input<string | null>(null);
  readonly helps = output<void>();
  readonly noEffect = output<void>();
  readonly seeAll = output<void>();

  protected readonly vocab = inject(VocabService);
  protected readonly copy = RISING_COPY;

  protected readonly say = computed(() => quote(frPunct(this.action().say ?? '')));
  /** « Écouter »: the action, then the sentence to say. */
  protected readonly spoken = computed(() => {
    const a = this.action();
    return a.say ? [a.action, `${RISING_COPY.listenSay} : ${a.say}`] : [a.action];
  });
  protected readonly whyLines = computed(() => {
    const a = this.action();
    const lines = a.why.split(' · ').map((l) => capitalize(l.trim())).filter(Boolean);
    if (this.vocab.isExpert() && a.evidence.childTried > 0) lines.push(`Pour cet enfant : ${this.vocab.count(a.evidence.childHelped, a.evidence.childTried)}`);
    if (this.vocab.isExpert() && a.evidence.globalRate !== undefined) lines.push(`Au DITEP : ${this.vocab.percent(a.evidence.globalRate)}`);
    return lines;
  });
  protected readonly sourceLabel = computed(() => {
    const s = this.action().source;
    if (s === 'child') return this.childName() ? RISING_COPY.source.child(this.childName()!) : RISING_COPY.source.general;
    return s === 'file' ? RISING_COPY.source.file : RISING_COPY.source.general;
  });
  protected readonly sourceIcon = computed(() =>
    this.action().source === 'child' ? 'heart' : this.action().source === 'file' ? 'file-text' : 'users-round',
  );
  protected readonly sourceClass = computed(() =>
    this.action().source === 'general' ? 'bg-surface-2 text-ink-2' : 'src-child',
  );
}
