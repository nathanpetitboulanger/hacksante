import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription, catchError, of } from 'rxjs';
import { MapApi } from '../../core/api/map.api';
import { ZoneDto, ZoneProposalDto } from '../../core/api/models';
import { ButtonComponent } from '../../ui/button.component';
import { IconComponent } from '../../ui/icon.component';
import { ToastService } from '../../ui/toast/toast.service';
import { MAP_COPY } from './map.copy';

/** « Plus tard » on Nos lieux: not asked again for that episode during this visit. */
const LATER_KEY = 'relais.zoneProposal.later';

/** Decorative dots around the centre of the mini radar (deterministic, up to 6). */
const DOTS: ReadonlyArray<readonly [number, number]> = [
  [-9, -6],
  [8, -9],
  [10, 7],
  [-6, 10],
  [0, -13],
  [-13, 3],
];

function laterSet(): Set<number> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(LATER_KEY) ?? '[]') as number[]);
  } catch {
    return new Set();
  }
}

/**
 * « 2 épisodes ici. En faire un lieu difficile ? » (SPEC §4.3, P1-3). Asks the API whether
 * located episodes cluster around a point no zone covers; « Oui » saves a red zone with
 * source = auto. `card` on the Veille saved screen (keeps a thank-you with a link to the
 * map), `banner` on Nos lieux (hands the new zone to the map, which grows it).
 */
@Component({
  selector: 'app-zone-proposal',
  standalone: true,
  imports: [RouterLink, ButtonComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (proposal(); as p) {
      @if (state() !== 'hidden') {
        <section
          class="zp relative overflow-hidden rounded-lg border bg-surface text-left"
          [class.is-banner]="variant() === 'banner'"
          [class.is-done]="state() === 'done'"
          [attr.aria-label]="copy.proposalAria(p.episodes, p.label)"
        >
          <div class="zp-row flex gap-4 p-4 md:p-5">
            <svg class="zp-radar shrink-0" viewBox="-32 -32 64 64" aria-hidden="true">
              <circle r="30" class="zp-pulse" />
              <circle r="24" class="zp-zone" />
              @for (d of dots(); track $index) {
                <circle [attr.cx]="d[0]" [attr.cy]="d[1]" r="3.2" class="zp-dot" [style.animation-delay]="$index * 90 + 'ms'" />
              }
            </svg>

            <div class="min-w-0 flex-1" aria-live="polite">
              @if (state() === 'done') {
                <p class="flex items-center gap-1.5 text-caption font-bold text-calm-ink">
                  <ui-icon name="circle-check-big" [size]="16" />{{ copy.proposalEyebrow }}
                </p>
                <p class="mt-0.5 text-body-lg font-bold text-ink">{{ copy.proposalDone(p.label) }}</p>
                <p class="mt-0.5 text-body text-ink-2">{{ copy.proposalDoneSub(childName()) }}</p>
                @if (variant() === 'card') {
                  <a routerLink="/carte" [queryParams]="{ vue: 'lieux', lieu: zoneId() }" class="press mt-3 inline-flex min-h-touch items-center gap-2 rounded-full bg-surface-2 px-4 text-body font-bold text-primary-700 hover:bg-primary-50">
                    <ui-icon name="map-pinned" [size]="20" />{{ copy.proposalSee }}
                    <ui-icon name="chevron-right" [size]="18" />
                  </a>
                }
              } @else {
                <div class="zp-body">
                  <div class="min-w-0">
                    <p class="flex items-center gap-1.5 text-caption font-bold text-tension-ink">
                      <ui-icon name="sparkles" [size]="16" />{{ copy.proposalEyebrow }}
                    </p>
                    <p class="mt-0.5 text-body-lg font-bold text-ink">{{ copy.proposalQuestion(p.episodes) }}</p>
                    <p class="mt-1 flex items-center gap-1.5 text-body font-semibold text-ink-2">
                      <ui-icon name="map-pin" [size]="18" class="shrink-0 text-tension-ink" />
                      <span class="min-w-0">{{ p.label }}</span>
                    </p>
                  </div>
                  <div class="zp-cta">
                    <div class="zp-actions flex flex-wrap items-center gap-x-2 gap-y-1">
                      <ui-button class="zp-yes" icon="check" [loading]="state() === 'saving'" (click)="accept(p)">{{ copy.proposalYes }}</ui-button>
                      <ui-button variant="ghost" (click)="later(p)">{{ copy.proposalLater }}</ui-button>
                    </div>
                    <p class="mt-1 text-caption text-ink-3">{{ copy.proposalWhy }}</p>
                  </div>
                </div>
              }
            </div>
          </div>
        </section>
      }
    }
  `,
  styles: `
    .zp { border-color: color-mix(in srgb, var(--c-zone-stress) 35%, var(--c-border)); box-shadow: var(--sh-2); animation: relais-rise-in var(--d-slow) var(--e-standard) 300ms both; }
    .zp::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 6px; background: var(--c-zone-stress); opacity: .85; }
    .zp.is-done { border-color: color-mix(in srgb, var(--c-calm) 40%, var(--c-border)); }
    .zp.is-done::before { background: var(--c-calm); }
    .zp.is-banner { box-shadow: var(--sh-1); }
    .zp-row { padding-left: calc(var(--sp-4) + 6px); }
    .zp-radar { width: 52px; height: 52px; }
    @media (min-width: 768px) { .zp-radar { width: 64px; height: 64px; } }
    .zp-zone { fill: color-mix(in srgb, var(--c-zone-stress) 16%, transparent); stroke: var(--c-zone-stress); stroke-width: 1.5; stroke-dasharray: 4 3; }
    .zp.is-done .zp-zone { stroke-dasharray: none; fill: color-mix(in srgb, var(--c-zone-stress) 26%, transparent); }
    .zp-pulse { fill: none; stroke: var(--c-zone-stress); stroke-width: 1.5; opacity: 0; transform-origin: center; animation: zp-pulse 2.4s var(--e-standard) 800ms infinite; }
    .zp.is-done .zp-pulse { animation: none; }
    .zp-dot { fill: var(--c-tension); stroke: var(--c-surface); stroke-width: 1.5; transform-box: fill-box; transform-origin: center; animation: zp-pop var(--d-slow) var(--e-spring) 500ms both; }
    @keyframes zp-pulse { 0% { opacity: .55; transform: scale(.75); } 100% { opacity: 0; transform: scale(1.06); } }
    @keyframes zp-pop { from { transform: scale(0); } to { transform: scale(1); } }
    :host-context([data-motion='reduced']) .zp, :host-context([data-motion='reduced']) .zp-dot { animation: none; }
    :host-context([data-motion='reduced']) .zp-pulse { animation: none; }
    @media (prefers-reduced-motion: reduce) { .zp, .zp-dot, .zp-pulse { animation: none; } }
    .zp-cta { margin-top: var(--sp-3); }
    @media (min-width: 768px) {
      .zp.is-banner .zp-row { align-items: center; }
      .zp.is-banner .zp-body { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-6); }
      .zp.is-banner .zp-cta { margin-top: 0; flex-shrink: 0; text-align: right; }
      .zp.is-banner .zp-actions { justify-content: flex-end; }
    }
  `,
})
export class ZoneProposalComponent {
  readonly childId = input.required<string>();
  readonly childName = input('');
  /** The point to check (the episode just saved); without it, the API uses the latest located app episode. */
  readonly at = input<{ lat: number; lng: number } | null>(null);
  readonly variant = input<'card' | 'banner'>('card');
  readonly accepted = output<ZoneDto>();

  protected readonly copy = MAP_COPY;
  private readonly api = inject(MapApi);
  private readonly toast = inject(ToastService);

  protected readonly proposal = signal<ZoneProposalDto | null>(null);
  protected readonly state = signal<'asking' | 'saving' | 'done' | 'hidden'>('asking');
  /** The zone saved from this card (the map focuses it when opened from "Voir sur la carte"). */
  protected readonly zoneId = signal<number | null>(null);
  protected readonly dots = computed(() => DOTS.slice(0, Math.min(DOTS.length, this.proposal()?.episodes ?? 0)));
  private sub: Subscription | null = null;

  constructor() {
    effect(() => {
      const id = this.childId();
      const at = this.at();
      untracked(() => this.load(id, at));
    });
    inject(DestroyRef).onDestroy(() => this.sub?.unsubscribe());
  }

  private load(childId: string, at: { lat: number; lng: number } | null): void {
    this.sub?.unsubscribe();
    this.state.set('asking');
    this.sub = this.api
      .proposal(childId, at ?? undefined)
      .pipe(catchError(() => of(null)))
      .subscribe((p) => {
        const skipped = p?.episodeId != null && this.variant() === 'banner' && laterSet().has(p.episodeId);
        this.proposal.set(p && !skipped ? p : null);
      });
  }

  protected accept(p: ZoneProposalDto): void {
    if (this.state() === 'saving') return;
    this.state.set('saving');
    this.api
      .addZone(this.childId(), {
        label: p.label,
        kind: 'stress',
        lat: p.lat,
        lng: p.lng,
        radiusM: p.radiusM,
        note: p.note,
        source: 'auto',
      })
      .subscribe({
        next: (zone) => {
          this.zoneId.set(zone.id);
          this.accepted.emit(zone);
          if (this.variant() === 'banner') this.state.set('hidden');
          else this.state.set('done');
        },
        error: () => {
          this.state.set('asking');
          this.toast.show(MAP_COPY.proposalError, { tone: 'watch', icon: 'wifi-off' });
        },
      });
  }

  protected later(p: ZoneProposalDto): void {
    this.state.set('hidden');
    if (this.variant() !== 'banner' || p.episodeId == null) return;
    try {
      sessionStorage.setItem(LATER_KEY, JSON.stringify([...laterSet(), p.episodeId]));
    } catch {
      /* private mode: it will simply be asked again */
    }
  }
}
