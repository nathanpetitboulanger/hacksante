import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BriefDto, Tone } from '../../core/api/models';
import { AiNoteComponent } from '../../ui/ai-note.component';
import { EvidenceComponent } from '../../ui/evidence.component';
import { IconComponent } from '../../ui/icon.component';
import { PillComponent } from '../../ui/pill.component';
import { ReadAloudComponent } from '../../ui/read-aloud.component';
import { TONE_SOFT } from '../../ui/tone';
import { TODAY_COPY } from './today.copy';
import { evidenceLines } from './today.data';
import { typo } from '../../core/fr';

/**
 * "Les 5 choses à savoir sur Axel" (SPEC §4.5): the AI-overview card. One light sweep when it
 * arrives, items stagger in 60 ms apart, each with "Pourquoi ?" (counts and dates), then
 * « En ses mots », the sentence to say, the vigilance note and the AI footer.
 */
@Component({
  selector: 'app-brief-card',
  standalone: true,
  imports: [AiNoteComponent, EvidenceComponent, IconComponent, PillComponent, ReadAloudComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section class="brief relative overflow-hidden rounded-lg border border-border bg-surface shadow-2" [attr.aria-labelledby]="'brief-title'">
      <span class="sweep pointer-events-none absolute inset-0" aria-hidden="true"></span>
      <header class="brief-head relative px-5 pb-4 pt-5 md:px-6">
        <div class="mb-2 flex flex-wrap items-center gap-2">
          <span class="inline-flex items-center gap-1.5 text-caption font-bold text-accent-ink">
            <ui-icon name="sparkles" [size]="18" />
            Relais
          </span>
          <ui-pill tone="neutral" icon="clock" size="sm" [label]="copy.briefRead(readMinutes())" />
        </div>
        <h2 id="brief-title" class="t-h1">{{ copy.briefTitle(brief().items.length, childName()) }}</h2>
        @if (transport()) {
          <p class="mt-1 text-body text-ink-2">{{ copy.briefTransportNote }}</p>
        }
        <ui-read-aloud class="relative z-[2] mt-3" [text]="spoken()" [what]="copy.briefListenWhat" />
      </header>

      <ol class="relative flex flex-col" role="list">
        @for (item of items(); track item.key; let i = $index) {
          <li class="brief-item border-t border-border px-5 py-4 md:px-6" [style.--i]="i">
            <div class="flex gap-3.5">
              <span class="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full" [class]="toneSoft(item.tone)">
                <ui-icon [name]="item.icon" [size]="20" />
              </span>
              <div class="min-w-0 flex-1">
                <p class="text-caption font-bold uppercase tracking-wide text-ink-2">{{ item.title }}</p>
                @if (item.isNew) {
                  <span class="new-tag my-1.5 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-0.5 text-caption font-bold text-accent-ink ring-1 ring-accent">
                    <ui-icon name="sparkles" [size]="14" [stroke]="2" />{{ copy.briefNew }}
                  </span>
                }
                <p class="text-body-lg text-ink">{{ item.text }}</p>
                <ui-evidence class="mt-1" [lines]="item.lines" [source]="source()" />
              </div>
            </div>
          </li>
        }
      </ol>

      @if (extras().sayThis || extras().inTheirWords || extras().vigilance) {
        <div class="brief-item flex flex-col gap-3 border-t border-border px-5 py-4 md:px-6" [style.--i]="brief().items.length">
          @if (extras().sayThis) {
            <div class="rounded-md bg-primary-50 px-4 py-3">
              <p class="mb-0.5 flex items-center gap-1.5 text-caption font-bold text-primary-700">
                <ui-icon name="message-circle-heart" [size]="16" />{{ copy.briefSay }}
              </p>
              <p class="text-body-lg font-semibold text-ink">{{ extras().sayThis }}</p>
            </div>
          }
          @if (extras().inTheirWords) {
            <figure class="rounded-md bg-accent-soft px-4 py-3">
              <figcaption class="mb-0.5 flex items-center gap-1.5 text-caption font-bold text-accent-ink">
                <ui-icon name="quote" [size]="16" />{{ copy.briefWords }}
              </figcaption>
              <blockquote class="text-body-lg font-semibold italic text-ink">{{ extras().inTheirWords }}</blockquote>
            </figure>
          }
          @if (extras().vigilance) {
            <div class="flex gap-3 rounded-md bg-danger-soft px-4 py-3 text-danger-ink" role="note">
              <ui-icon name="shield-alert" [size]="22" class="mt-0.5" />
              <p class="text-body"><strong>{{ copy.briefVigilance }}.</strong> {{ extras().vigilance }}</p>
            </div>
          }
        </div>
      }

      @if (contact(); as c) {
        <div class="brief-item border-t border-border px-5 py-4 md:px-6" [style.--i]="brief().items.length + 1">
          <p class="mb-2 text-caption font-bold uppercase tracking-wide text-ink-2">{{ copy.briefWhoToCall }}</p>
          <a
            class="press flex min-h-touch items-center gap-3 rounded-md bg-surface-2 px-4 py-2 hover:bg-primary-50"
            [href]="tel(c.phone)"
          >
            <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-700 text-on-primary">
              <ui-icon name="phone" [size]="18" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-body font-bold text-ink">{{ c.name }}</span>
              <span class="block text-caption text-ink-2">{{ typo(c.relation) }}</span>
            </span>
            <span class="text-caption font-bold text-primary-700">Appeler</span>
          </a>
        </div>
      }

      <footer class="border-t border-border bg-surface-2 px-5 py-3 md:px-6">
        <ui-ai-note [text]="copy.briefAiNote(brief().basedOn.episodes, brief().basedOn.feedbacks)" />
      </footer>
    </section>
  `,
  styles: `
    .brief-head { background-image: radial-gradient(120% 120% at 0% 0%, var(--c-accent-soft) 0%, var(--c-surface) 55%); }
    .brief-item { animation: relais-rise-in var(--d-base) var(--e-standard) both; animation-delay: calc(240ms + var(--i, 0) * 60ms); }
    .new-tag { animation: new-glow 1.6s var(--e-standard) 900ms 1 both; }
    @keyframes new-glow { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--c-accent) 60%, transparent); } 100% { box-shadow: 0 0 0 10px transparent; } }
    .sweep {
      z-index: 1;
      background: linear-gradient(105deg, transparent 30%, color-mix(in srgb, var(--c-accent) 18%, transparent) 45%, color-mix(in srgb, var(--c-primary-100) 55%, transparent) 52%, transparent 68%);
      transform: translateX(-110%);
      animation: brief-sweep 900ms var(--e-standard) 120ms 1 both;
    }
    @keyframes brief-sweep { from { transform: translateX(-110%); } to { transform: translateX(110%); } }
    :host-context([data-motion='reduced']) .sweep { display: none; }
    @media (prefers-reduced-motion: reduce) { .sweep { display: none; } }
  `,
})
export class BriefCardComponent {
  readonly brief = input.required<BriefDto>();
  readonly childName = input.required<string>();
  readonly transport = input(false);

  protected readonly copy = TODAY_COPY;
  protected readonly readMinutes = computed(() => Math.max(1, Math.round(this.brief().readSeconds / 60)));
  protected readonly source = computed(() =>
    TODAY_COPY.briefEvidenceSource(this.brief().basedOn.episodes, this.brief().basedOn.feedbacks),
  );
  protected readonly contact = computed(() => this.brief().whoToCall[0] ?? null);

  protected toneSoft(tone: Tone): string {
    return TONE_SOFT[tone] ?? TONE_SOFT.neutral;
  }
  protected readonly items = computed(() =>
    this.brief().items.map((i) => ({ ...i, title: typo(i.title), text: typo(i.text), lines: evidenceLines(typo(i.evidence)) })),
  );
  /** « Écouter »: the title, then the items in order (title, then sentence). */
  protected readonly spoken = computed(() => [
    TODAY_COPY.briefTitle(this.brief().items.length, this.childName()),
    ...this.items().map((i) => `${i.title}. ${i.text}`),
  ]);
  protected readonly extras = computed(() => {
    const b = this.brief();
    return { sayThis: typo(b.sayThis), inTheirWords: typo(b.inTheirWords), vigilance: typo(b.vigilance) };
  });

  protected readonly typo = typo;

  protected tel(phone: string): string {
    return `tel:${phone.replace(/\s/g, '')}`;
  }
}
