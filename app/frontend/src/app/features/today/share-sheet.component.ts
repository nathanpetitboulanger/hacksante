import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, model, viewChild } from '@angular/core';
import { BriefDto, BriefItemKey, ContactDto, Tone } from '../../core/api/models';
import { ClockService } from '../../core/clock.service';
import { typo } from '../../core/fr';
import { SessionStore } from '../../core/session.store';
import { ButtonComponent } from '../../ui/button.component';
import { IconComponent } from '../../ui/icon.component';
import { SheetComponent } from '../../ui/sheet.component';
import { TONE_SOFT } from '../../ui/tone';
import { ToastService } from '../../ui/toast/toast.service';
import { encodeQr, qrPath } from './qr';
import { TODAY_COPY } from './today.copy';

/** Brief items a stand-in can use (signs, what helps, what to avoid); never the file, history or health notes. */
const SHARED_ITEMS: readonly BriefItemKey[] = ['signs', 'helps', 'avoid'];
const QR_MARGIN = 4;

/**
 * « Partager le résumé » (P2-2): for a summer or stand-in caregiver. A short summary built
 * from the brief (first signs, what helps, what to avoid, the sentence to say, who to call:
 * no diagnosis, no family history, no counts), a mock link with « Copier le lien » and a QR
 * code drawn on the device.
 */
@Component({
  selector: 'app-share-sheet',
  standalone: true,
  imports: [ButtonComponent, IconComponent, SheetComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-sheet [(open)]="open" [title]="copy.shareTitle">
      <p class="text-body-lg text-ink-2">{{ copy.shareLead(childName()) }}</p>

      <div class="share-grid mt-5">
        <!-- Link, QR, validity, minimisation -->
        <section class="link-col flex flex-col gap-4" aria-labelledby="share-link-title">
          <div>
            <p id="share-link-title" class="t-eyebrow mb-2">{{ copy.shareLinkLabel }}</p>
            <div class="flex items-center gap-2 rounded-md border border-border bg-surface-2 py-1.5 pl-3.5 pr-1.5">
              <ui-icon name="link" [size]="18" class="shrink-0 text-primary-600" />
              <span #linkText class="link-field t-num min-w-0 flex-1 truncate py-1.5 text-body font-bold text-ink">{{ link() }}</span>
            </div>
            <ui-button class="mt-3" size="lg" icon="copy" [block]="true" (click)="copyLink()">{{ copy.shareCopy }}</ui-button>
          </div>

          <div class="qr-card flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-surface p-3">
            <svg
              class="qr shrink-0"
              [attr.viewBox]="qr().viewBox"
              width="132"
              height="132"
              role="img"
              [attr.aria-label]="copy.shareQrAria(link())"
              shape-rendering="crispEdges"
            >
              <rect width="100%" height="100%" rx="3" fill="var(--c-surface)" />
              <path [attr.d]="qr().path" fill="var(--c-ink)" />
            </svg>
            <div class="qr-text min-w-0">
              <p class="flex items-center gap-1.5 text-body font-bold text-ink">
                <ui-icon name="qr-code" [size]="18" class="text-primary-600" />{{ copy.shareQr }}
              </p>
              <p class="mt-1 flex items-center gap-1.5 text-caption font-semibold text-ink-2">
                <ui-icon name="clock" [size]="16" />{{ copy.shareValid(until()) }}
              </p>
            </div>
          </div>

          <p class="flex gap-2.5 rounded-md bg-calm-soft px-4 py-3 text-body font-semibold text-calm-ink" role="note">
            <ui-icon name="shield-check" [size]="22" class="mt-0.5 shrink-0" />
            {{ copy.sharePrivacy }}
          </p>
          <p class="demo-tag flex items-center gap-1.5 text-caption text-ink-2">
            <ui-icon name="flask-conical" [size]="16" />{{ copy.shareDemo }}
          </p>
        </section>

        <!-- What the stand-in will see -->
        <section class="preview-col preview rounded-lg border border-border bg-surface shadow-1" aria-labelledby="share-preview-title">
          <header class="preview-head rounded-t-lg px-4 pb-3 pt-4">
            <p class="flex items-center gap-1.5 text-caption font-bold text-accent-ink">
              <ui-icon name="eye" [size]="16" />{{ copy.sharePreview }}
            </p>
            <h3 id="share-preview-title" class="t-h2 mt-1 text-ink">{{ copy.shareHeading(childName()) }}</h3>
          </header>
          <ul class="flex flex-col" role="list">
            @for (item of items(); track item.key) {
              <li class="flex gap-3 border-t border-border px-4 py-3">
                <span class="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full" [class]="toneSoft(item.tone)">
                  <ui-icon [name]="item.icon" [size]="18" />
                </span>
                <span class="min-w-0">
                  <span class="block text-caption font-bold uppercase tracking-wide text-ink-2">{{ item.title }}</span>
                  <span class="block text-body text-ink">{{ item.text }}</span>
                </span>
              </li>
            }
          </ul>
          @if (sayThis()) {
            <div class="border-t border-border px-4 py-3">
              <div class="rounded-md bg-primary-50 px-3.5 py-2.5">
                <p class="flex items-center gap-1.5 text-caption font-bold text-primary-700">
                  <ui-icon name="message-circle-heart" [size]="16" />{{ copy.shareSay }}
                </p>
                <p class="text-body font-semibold text-ink">{{ sayThis() }}</p>
              </div>
            </div>
          }
          @if (contacts().length) {
            <div class="border-t border-border px-4 py-3">
              <p class="mb-2 text-caption font-bold uppercase tracking-wide text-ink-2">{{ copy.shareCall }}</p>
              <ul class="flex flex-col gap-2" role="list">
                @for (c of contacts(); track c.id) {
                  <li class="flex items-center gap-3">
                    <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-700 text-on-primary">
                      <ui-icon name="phone" [size]="16" />
                    </span>
                    <span class="min-w-0 flex-1">
                      <span class="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span class="text-body font-bold text-ink">{{ c.name }}</span>
                        <span class="t-num text-caption font-semibold text-ink-2">{{ c.phone }}</span>
                      </span>
                      <span class="block text-caption text-ink-2">{{ relation(c) }}</span>
                    </span>
                  </li>
                }
              </ul>
            </div>
          }
        </section>
      </div>
    </ui-sheet>
  `,
  styles: `
    .preview-head { background-image: radial-gradient(120% 140% at 0% 0%, var(--c-accent-soft) 0%, var(--c-surface) 60%); }
    .link-field { user-select: all; }
    .qr { border-radius: var(--r-sm); }
    .qr-text { flex: 1 1 150px; }
    @media (min-width: 900px) { .qr-card { justify-content: center; text-align: left; } }
    .share-grid { display: grid; gap: var(--sp-5); grid-template-columns: minmax(0, 1fr); }
    @media (min-width: 900px) {
      .share-grid { grid-template-columns: minmax(0, 7fr) minmax(0, 6fr); align-items: start; }
      .preview-col { order: 1; }
      .link-col { order: 2; }
    }
  `,
})
export class ShareSheetComponent {
  readonly open = model(false);
  readonly brief = input.required<BriefDto>();
  readonly childName = input.required<string>();

  protected readonly copy = TODAY_COPY;
  private readonly clock = inject(ClockService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly linkText = viewChild<ElementRef<HTMLElement>>('linkText');

  /** Mock short link: two letters of the first name + a fixed demo code (relais.app/r/AX-7Q2). */
  protected readonly link = computed(() => {
    const letters = this.childName()
      .normalize('NFD')
      .replace(/[^A-Za-z]/g, '')
      .slice(0, 2)
      .toUpperCase();
    return `relais.app/r/${letters || 'RL'}-7Q2`;
  });
  protected readonly qr = computed(() => {
    const m = encodeQr(`https://${this.link()}`);
    const side = m.size + QR_MARGIN * 2;
    return { viewBox: `0 0 ${side} ${side}`, path: qrPath(m, QR_MARGIN) };
  });
  protected readonly until = computed(() => this.clock.dayLabel(this.clock.addDays(this.clock.today(), 7)));

  /** Plain words only: the "(5 fois sur 5)" counts stay in the app. */
  protected readonly items = computed(() =>
    SHARED_ITEMS.map((key) => this.brief().items.find((i) => i.key === key))
      .filter((i): i is NonNullable<typeof i> => !!i)
      .map((i) => ({ ...i, title: typo(i.title), text: plain(i.text) })),
  );
  protected readonly sayThis = computed(() => typo(this.brief().sayThis));
  /** Who to call, without the person sharing (they are not the stand-in's contact for themselves). */
  protected readonly contacts = computed<ContactDto[]>(() => {
    const me = this.session.persona()?.firstName;
    return this.brief()
      .whoToCall.filter((c) => c.name !== me)
      .slice(0, 2);
  });

  protected toneSoft(tone: Tone): string {
    return TONE_SOFT[tone] ?? TONE_SOFT.neutral;
  }

  protected relation(c: ContactDto): string {
    return typo(c.relation);
  }

  protected async copyLink(): Promise<void> {
    const text = `https://${this.link()}`;
    try {
      await navigator.clipboard.writeText(text);
      this.toast.success(TODAY_COPY.shareCopied, { icon: 'copy' });
    } catch {
      const el = this.linkText()?.nativeElement;
      if (el) globalThis.getSelection?.()?.selectAllChildren(el);
      this.toast.show(TODAY_COPY.shareCopyFailed, { tone: 'watch', icon: 'copy' });
    }
  }
}

/** "Lui montrer la suite du programme (5 fois sur 5). Prendre de la distance (3 sur 3)." → without the counts. */
function plain(text: string): string {
  return typo(text.replace(/\s*\([^)]*\)/g, '').replace(/\s+\./g, '.'));
}
