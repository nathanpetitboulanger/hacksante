import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, computed, input, viewChild } from '@angular/core';
import { BriefDto, Tone } from '../../core/api/models';
import { quote } from '../../core/fr';
import { prefersReducedMotion, staggerIn } from '../../core/motion';
import { AiNoteComponent } from '../../ui/ai-note.component';
import { CardComponent } from '../../ui/card.component';
import { EvidenceComponent } from '../../ui/evidence.component';
import { IconComponent } from '../../ui/icon.component';
import { APP_ICON_NAMES } from '../../ui/icons';
import { PillComponent } from '../../ui/pill.component';
import { FOLLOW_COPY } from './follow.copy';

const KNOWN_ICONS = new Set<string>(APP_ICON_NAMES);
const ICON_FALLBACK: Record<string, string> = { 'calendar-clock': 'calendar-days' };

const ICON_BG: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-ink-2',
  calm: 'bg-calm-soft text-calm-ink',
  watch: 'bg-watch-soft text-watch-ink',
  tension: 'bg-tension-soft text-tension-ink',
  danger: 'bg-danger-soft text-danger-ink',
  accent: 'bg-accent-soft text-accent-ink',
};

/**
 * "Les 5 choses à savoir" (SPEC §4.5) as shown in Suivi → Résumé: five items that stagger in,
 * one light sweep across the card, "Pourquoi ?" evidence per item, the sentence to say,
 * and the AI label. Fewer items for the transport audience (the backend decides).
 */
@Component({
  selector: 'app-follow-brief-card',
  standalone: true,
  imports: [CardComponent, IconComponent, PillComponent, EvidenceComponent, AiNoteComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ui-card [hero]="true" padding="none" class="brief relative">
      <span class="sweep" aria-hidden="true"></span>
      <div class="p-5 md:p-6">
        <div class="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div class="min-w-0">
            <h2 class="text-h2">{{ title() }}</h2>
            <p class="mt-1 text-caption text-ink-2">{{ copy.basedOn(brief().basedOn.episodes, brief().basedOn.feedbacks) }}</p>
          </div>
          <ui-pill tone="neutral" icon="clock" size="sm" [label]="copy.read(brief().readSeconds)" />
        </div>

        <ol #list class="flex flex-col gap-1" role="list">
          @for (item of brief().items; track item.key; let i = $index) {
            <li class="item py-3" [class.border-t]="i > 0" [class.border-border]="i > 0">
              <div class="flex gap-3">
                <span class="mt-0.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full" [class]="iconBg(item.tone)">
                  <ui-icon [name]="icon(item.icon)" [size]="22" />
                </span>
                <div class="min-w-0 flex-1">
                  <p class="text-caption font-bold uppercase tracking-wide text-ink-2">{{ item.title }}</p>
                  <p class="mt-0.5 text-body-lg font-semibold text-ink">{{ item.text }}</p>
                  @if (item.isNew) {
                    <p class="mt-2 inline-flex items-start gap-1.5 rounded-md bg-accent-soft px-2.5 py-1 text-caption font-bold text-accent-ink">
                      <ui-icon name="sparkles" [size]="16" class="mt-0.5" /><span>{{ copy.isNew }}</span>
                    </p>
                  }
                  <ui-evidence class="mt-1" [summary]="copy.why" [lines]="item.evidence" [source]="copy.evidenceSource" />
                </div>
              </div>
            </li>
          }
        </ol>

        @if (brief().sayThis; as say) {
          <div class="mt-3 flex gap-3 rounded-md bg-primary-50 px-4 py-3">
            <ui-icon name="message-square-quote" [size]="22" class="mt-0.5 text-primary-700" />
            <div class="min-w-0">
              <p class="text-caption font-bold text-primary-700">{{ copy.sayThis }}</p>
              <p class="text-body-lg font-semibold text-primary-900">{{ q(say) }}</p>
            </div>
          </div>
        }

        <ui-ai-note class="mt-4" [text]="copy.aiNote" />
      </div>
    </ui-card>
  `,
  styles: `
    .brief { position: relative; }
    .sweep {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background: linear-gradient(105deg, transparent 30%, var(--c-primary-50) 48%, var(--c-surface) 50%, var(--c-primary-50) 52%, transparent 70%);
      background-size: 250% 100%;
      background-position: 120% 0;
      opacity: 0;
      animation: brief-sweep 900ms var(--e-standard) 200ms 1 both;
      z-index: 1;
      mix-blend-mode: multiply;
    }
    @keyframes brief-sweep {
      0% { opacity: 0.0; background-position: 120% 0; }
      15% { opacity: 0.9; }
      100% { opacity: 0; background-position: -40% 0; }
    }
    :host-context([data-motion='reduced']) .sweep { display: none; }
    @media (prefers-reduced-motion: reduce) { .sweep { display: none; } }
  `,
})
export class BriefCardComponent implements AfterViewInit {
  readonly brief = input.required<BriefDto>();
  readonly childName = input.required<string>();

  protected readonly copy = FOLLOW_COPY.brief;
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');

  protected readonly title = computed(() =>
    this.brief().items.length === 5 ? this.copy.title(this.childName()) : this.copy.titleShort(this.childName(), this.brief().items.length),
  );

  ngAfterViewInit(): void {
    const el = this.list()?.nativeElement;
    if (el && !prefersReducedMotion()) staggerIn(el.querySelectorAll('.item'), 0.06);
  }

  protected readonly q = quote;

  protected icon(name: string): string {
    if (KNOWN_ICONS.has(name)) return name;
    return ICON_FALLBACK[name] ?? 'info';
  }

  protected iconBg(tone: Tone): string {
    return ICON_BG[tone] ?? ICON_BG.neutral;
  }
}
