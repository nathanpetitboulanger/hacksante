import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { GuidanceLevel } from '../../core/api/models';
import { SessionStore } from '../../core/session.store';
import { UI } from '../index';
import { ToastService } from '../toast/toast.service';
import {
  SAMPLE_BARS,
  SAMPLE_DAY,
  SAMPLE_EMPTIES,
  SAMPLE_HEATMAP,
  SAMPLE_PLACES,
  SAMPLE_SIGNS,
  SAMPLE_TRIGGERS,
} from './gallery.samples';

type GalleryTheme = 'light' | 'calm-dark' | 'both';

/**
 * Hidden /ui gallery: every design-system component with Axel's real Excel values, in light,
 * calm-dark, or both side by side. `?theme=light|calm-dark|both` preselects the theme and
 * `?motion=reduced` the reduced-motion preview. For review only (not linked from the app).
 */
@Component({
  selector: 'app-ui-gallery-page',
  standalone: true,
  imports: [NgTemplateOutlet, ...UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="content-wrap py-8" [style.max-width]="mode() === 'both' ? '1440px' : null">
      <header class="mb-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p class="t-eyebrow mb-2">Système de design</p>
          <h1 class="t-display mb-2">Composants Relais</h1>
          <p class="max-w-[56ch] text-body-lg text-ink-2">
            Chaque composant avec les vraies données d’Axel, en clair et en « calm-dark ». Tout se manie au clavier.
          </p>
        </div>
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center lg:shrink-0">
          <ui-segmented class="sm:w-[380px] sm:shrink-0" label="Thème de la galerie" [options]="themeOptions" [value]="mode()" (valueChange)="setMode($event)" />
          <ui-chip class="shrink-0 self-start sm:self-auto" icon="pause" [selected]="reduced()" (selectedChange)="setReduced($event)">Mouvement réduit</ui-chip>
        </div>
      </header>

      @if (mode() === 'both') {
        <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <section class="rounded-xl border border-border bg-bg p-4 md:p-6" aria-label="Thème clair">
            <p class="t-eyebrow mb-6">Clair</p>
            <ng-container [ngTemplateOutlet]="all" [ngTemplateOutletContext]="{ wide: false }" />
          </section>
          <section data-theme="calm-dark" class="rounded-xl border border-border bg-bg p-4 text-ink md:p-6" aria-label="Thème calm-dark">
            <p class="t-eyebrow mb-6">Calm-dark</p>
            <ng-container [ngTemplateOutlet]="all" [ngTemplateOutletContext]="{ wide: false }" />
          </section>
        </div>
      } @else {
        <ng-container [ngTemplateOutlet]="all" [ngTemplateOutletContext]="{ wide: true }" />
      }
    </div>

    <ng-template #all let-wide="wide">
      <div class="grid grid-cols-1 gap-x-10 gap-y-10" [class]="wide ? 'lg:grid-cols-2' : ''">
        <!-- Boutons -->
        <section class="flex flex-col gap-3">
          <h2>Boutons</h2>
          <p class="t-muted">Survol, appui (0,97), focus 2 px, désactivé, chargement.</p>
          <div class="flex flex-wrap gap-3">
            <ui-button icon="phone">Appeler</ui-button>
            <ui-button variant="secondary" icon="list">Tout voir</ui-button>
            <ui-button variant="ghost">Plus tard</ui-button>
            <ui-button variant="danger" icon="siren">Appeler le 15</ui-button>
          </div>
          <div class="flex flex-wrap gap-3">
            <ui-button [loading]="true">Envoi…</ui-button>
            <ui-button [disabled]="true" icon="check">Désactivé</ui-button>
            <ui-button variant="secondary" [disabled]="true">Désactivé</ui-button>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <ui-button size="lg" icon="check" [block]="true">Ça aide</ui-button>
            <ui-button size="lg" variant="secondary" icon="x" [block]="true">Pas d’effet</ui-button>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <ui-icon-button icon="settings" label="Réglages" />
            <ui-icon-button icon="phone" label="Appeler" variant="soft" />
            <ui-icon-button icon="wind" label="Souffle" variant="outline" />
            <ui-icon-button icon="bell" label="Prévenir mon cercle" variant="outline" [pressed]="bell()" (click)="bell.set(!bell())" />
            <ui-icon-button icon="trash-2" label="Supprimer" [disabled]="true" />
            <ui-icon-button icon="hand-heart" label="Ça monte" variant="primary" size="lg" />
          </div>
        </section>

        <!-- Puces et onglets -->
        <section class="flex flex-col gap-3">
          <h2>Puces et onglets</h2>
          <p class="t-muted">Ce que vous voyez chez lui. Espace ou Entrée pour cocher ; flèches dans les onglets.</p>
          <div class="flex flex-wrap gap-2" role="group" aria-label="Signes observés">
            @for (s of signs; track s.code; let i = $index) {
              <ui-chip [icon]="s.icon" [selected]="i === 0">{{ s.label }}</ui-chip>
            }
            <ui-chip icon="ear-off" [disabled]="true">Mains sur les oreilles</ui-chip>
          </div>
          <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Qui est avec lui ?">
            @for (o of who; track o) {
              <ui-chip mode="radio" [toggle]="false" [selected]="whoValue() === o" (click)="whoValue.set(o)">{{ o }}</ui-chip>
            }
          </div>
          <ui-segmented label="Vue de la carte" [options]="mapTabs" [(value)]="mapTab" />
          <ui-segmented label="Trier les échanges" [options]="sortTabs" [(value)]="sortTab" />
          <div class="flex items-center gap-4">
            <ui-progress-dots [total]="4" [current]="step()" />
            <span class="t-num text-caption text-ink-2">Étape {{ step() }} sur 4</span>
            <ui-button variant="ghost" iconRight="chevron-right" (click)="step.set((step() % 4) + 1)">Suivante</ui-button>
          </div>
        </section>

        <!-- Cartes et pastilles -->
        <section class="flex flex-col gap-3">
          <h2>Cartes et pastilles</h2>
          <p class="t-muted">Une icône et un mot à chaque niveau, jamais la couleur seule.</p>
          <ui-card [hero]="true">
            <p class="t-eyebrow mb-1">Aujourd’hui au DITEP</p>
            <p class="text-body-lg font-semibold">Ce midi, un moment de tension dans la cour. Apaisé en 3 minutes avec Olivier.</p>
            <div class="mt-3 flex flex-wrap gap-2">
              <ui-pill tone="calm" icon="check-circle-2" label="Apaisé avant la crise" />
              <ui-pill tone="neutral" icon="clock" label="12 h 13" />
            </div>
          </ui-card>
          <div class="flex flex-col gap-2">
            @for (m of moments; track m.label) {
              <ui-card [tone]="m.level" [interactive]="true" padding="sm" tabindex="0" [attr.aria-label]="m.label + ' : ' + m.word">
                <div class="flex items-center justify-between gap-3 px-1">
                  <p class="font-semibold">{{ m.label }}</p>
                  <ui-pill [level]="m.level" [solid]="true" size="sm" />
                </div>
              </ui-card>
            }
          </div>
          <div class="flex flex-wrap gap-2">
            <ui-pill level="calm" />
            <ui-pill level="watch" />
            <ui-pill level="tension" />
            <ui-pill tone="tension" icon="cloud-lightning" label="Crise, sans blessure ni casse" />
            <ui-pill tone="danger" icon="zap" label="La crise a éclaté" />
            <ui-pill tone="accent" icon="sparkles" label="Nouveau · pas encore dans son dossier" />
          </div>
          <div class="flex items-end gap-3">
            <ui-avatar seed="J067" name="Axel" [size]="72" />
            <ui-avatar seed="nadia" name="Nadia" [size]="48" />
            <ui-avatar seed="karim" name="Karim" [size]="48" />
            <ui-avatar seed="P10" name="Valérie" [size]="48" />
            <ui-avatar seed="P19" name="Olivier" [size]="32" />
          </div>
        </section>

        <!-- Sa journée -->
        <section class="flex flex-col gap-3">
          <h2>Sa journée</h2>
          <p class="t-muted">Mardi 30 juin, 18 h 30. Les moments poussent de gauche à droite  ; « maintenant » respire doucement.</p>
          <ui-card>
            <ui-day-ribbon [slots]="day" now="18:30" />
          </ui-card>
          <ui-card>
            <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <ui-stat [value]="12" suffix=" sur 22" label="fois, ça s’est apaisé avant la crise." tone="calm" />
              <ui-stat [value]="10" suffix=" min" label="pour retrouver son calme, contre 36 quand ça éclate." />
            </div>
          </ui-card>
        </section>

        <!-- Rythme -->
        <section class="flex flex-col gap-3">
          <h2>Rythme de la semaine</h2>
          <p class="t-muted">Vendredi matin : 4 épisodes. Les cases arrivent colonne par colonne.</p>
          <ui-card><ui-heatmap [cells]="heatmap" /></ui-card>
          <ui-card>
            <h3 class="mb-3">Où ?</h3>
            <ui-bar-list [items]="places" />
          </ui-card>
        </section>

        <!-- Ce qui aide -->
        <section class="flex flex-col gap-3">
          <h2>Ce qui aide, ce qui déclenche</h2>
          <p class="t-muted">Des mots d’abord : « 3 fois sur 3 » avant les pourcentages.</p>
          <ui-card>
            <h3 class="mb-3">Ce qui l’aide</h3>
            <ui-bar-list [items]="bars" />
          </ui-card>
          <ui-card>
            <h3 class="mb-3">Ce qui déclenche</h3>
            <ui-bar-list [items]="triggers" />
          </ui-card>
        </section>

        <!-- Ça monte -->
        <section class="flex flex-col gap-3">
          <h2>Jauge et conseil</h2>
          <p class="t-muted">Trois marches de 64 px. Chaque conseil a son « Pourquoi ? ».</p>
          <ui-gauge [(level)]="level" />
          <ui-card>
            <p class="t-eyebrow mb-1">À faire maintenant</p>
            <p class="mb-2 text-body-lg font-semibold">Montrez la suite du programme, étape par étape.</p>
            <ui-evidence
              [lines]="['A aidé Axel 3 fois sur 3', 'Noté dans son plan de crise', 'Il se tait et se referme : 10 de ses 22 épisodes']"
              source="dossier DITEP et 22 épisodes"
            />
            <ui-ai-note class="mt-3" />
          </ui-card>
        </section>

        <!-- Entraide -->
        <section class="flex flex-col gap-3">
          <h2>Entraide</h2>
          <p class="t-muted">Le cœur s’anime et le compteur roule.</p>
          <ui-card>
            <p class="mb-1 font-semibold">« Quand son éducateur habituel n’est pas là, tout part de travers. »</p>
            <p class="mb-3 text-body text-ink-2">Ce qui a marché chez nous : prévenir la veille, avec une photo de la personne qui le remplace.</p>
            <ui-like [(liked)]="liked" [count]="liked() ? 15 : 14" />
          </ui-card>
        </section>

        <!-- Veille et Souffle -->
        <section class="flex flex-col gap-3">
          <h2>Veille et Souffle</h2>
          <p class="t-muted">Les seuls visuels qui bouclent. Le cercle : 4 s pour inspirer, 6 s pour expirer.</p>
          <div class="flex flex-wrap items-start justify-around gap-6 rounded-lg border border-border bg-surface p-5">
            <div class="flex flex-col items-center gap-2">
              <ui-waveform [size]="128" />
              <span class="text-caption text-ink-2">Relais veille</span>
            </div>
            <div class="flex flex-col items-center gap-2">
              <ui-waveform [size]="128" tone="danger" />
              <span class="text-caption text-ink-2">Détection</span>
            </div>
            <div class="flex flex-col items-center gap-2">
              @for (k of [ringKey()]; track k) {
                <ui-countdown-ring [seconds]="12" [running]="ringRunning()" [size]="156" (done)="ringRunning.set(false)">
                  <ui-button (click)="ringRunning.set(false)">Je gère</ui-button>
                </ui-countdown-ring>
              }
              <ui-button variant="ghost" icon="refresh-cw" (click)="restartRing()">Relancer</ui-button>
            </div>
          </div>
          <div class="flex flex-col items-center gap-2 rounded-lg border border-border bg-surface p-5">
            <ui-breath [size]="168" [running]="breathing()">
              <ui-button variant="secondary" [icon]="breathing() ? 'pause' : 'play'" (click)="breathing.set(!breathing())">
                {{ breathing() ? 'Pause' : 'Reprendre' }}
              </ui-button>
            </ui-breath>
          </div>
        </section>

        <!-- Chargement -->
        <section class="flex flex-col gap-3">
          <h2>Chargement</h2>
          <p class="t-muted">Des squelettes à la forme de l’écran final, jamais une page blanche.</p>
          <ui-card>
            <div class="flex items-center gap-3">
              <ui-skeleton variant="circle" />
              <ui-skeleton class="flex-1" [lines]="2" />
            </div>
            <ui-skeleton class="mt-4" variant="block" height="96px" />
            <ui-skeleton class="mt-4" [lines]="3" />
          </ui-card>
        </section>

        <!-- Vides -->
        <section class="flex flex-col gap-3" [class]="wide ? 'lg:col-span-2' : ''">
          <h2>États vides</h2>
          <p class="t-muted">Chaque écran sans données dit quoi faire ensuite, avec douceur.</p>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2" [class]="wide ? 'lg:grid-cols-3' : ''">
            @for (e of empties; track e.title) {
              <ui-card padding="none">
                <ui-empty [icon]="e.icon" [title]="e.title" [text]="e.text" [actionLabel]="e.action" (action)="toast()" />
              </ui-card>
            }
          </div>
        </section>

        <!-- Messages -->
        <section class="flex flex-col gap-3">
          <h2>Messages et fenêtres</h2>
          <p class="t-muted">Les messages s’affichent en bas ; la fenêtre se ferme avec Échap, le fond, ou en la glissant vers le bas.</p>
          <div class="flex flex-wrap gap-3">
            <ui-button variant="secondary" icon="check" (click)="toast()">Message de réussite</ui-button>
            <ui-button variant="secondary" icon="wifi-off" (click)="toastConnection()">Connexion difficile</ui-button>
            <ui-button variant="secondary" icon="phone" (click)="sheetOpen.set(true)">Qui appeler ?</ui-button>
            <ui-button variant="secondary" icon="siren" (click)="severeOpen.set(true)">Situation sérieuse</ui-button>
          </div>
          <ui-banner class="rounded-md" />
          <ui-ai-note />
        </section>
      </div>
    </ng-template>

    <ui-sheet [(open)]="sheetOpen" title="Qui appeler ?">
      <div class="flex flex-col gap-3">
        <ui-button variant="secondary" size="lg" icon="phone" [block]="true">Valérie, sa référente</ui-button>
        <ui-button variant="secondary" size="lg" icon="phone" [block]="true">Mamie Jo</ui-button>
        <ui-button variant="danger" size="lg" icon="siren" [block]="true">Urgences : 15 · 17 · 112</ui-button>
      </div>
    </ui-sheet>

    <ui-sheet [(open)]="severeOpen" tone="danger" title="La situation semble sérieuse.">
      <p class="mb-4 text-body-lg text-ink-2">Voulez-vous appeler les secours ? Rien n’est composé sans vous.</p>
      <div class="flex flex-col gap-3">
        <ui-button variant="danger" size="lg" icon="siren" [block]="true">Appeler le 15</ui-button>
        <ui-button variant="secondary" size="lg" [block]="true" (click)="severeOpen.set(false)">Non, ça va</ui-button>
      </div>
    </ui-sheet>
  `,
})
export class UiGalleryPage {
  /** Query params (router input binding): ?theme=light|calm-dark|both, ?motion=reduced. */
  readonly theme = input<string | undefined>(undefined);
  readonly motion = input<string | undefined>(undefined);

  private readonly toasts = inject(ToastService);
  private readonly doc = inject(DOCUMENT);
  private readonly session = inject(SessionStore);

  protected readonly day = SAMPLE_DAY;
  protected readonly heatmap = SAMPLE_HEATMAP;
  protected readonly bars = SAMPLE_BARS;
  protected readonly triggers = SAMPLE_TRIGGERS;
  protected readonly places = SAMPLE_PLACES;
  protected readonly signs = SAMPLE_SIGNS;
  protected readonly empties = SAMPLE_EMPTIES;
  protected readonly moments = [
    { label: 'Au lever', level: 'calm', word: 'Plutôt serein' },
    { label: 'Le matin, en classe', level: 'watch', word: 'À surveiller' },
    { label: 'À midi (repas, récré)', level: 'tension', word: 'Moment sensible' },
  ] as const;
  protected readonly who = ['Seul·e avec lui', 'Avec un collègue', 'En famille'];
  protected readonly themeOptions = [
    { value: 'light', label: 'Clair' },
    { value: 'calm-dark', label: 'Calm-dark' },
    { value: 'both', label: 'Les deux' },
  ];
  protected readonly mapTabs = [
    { value: 'ditep', label: 'Au DITEP', icon: 'school' },
    { value: 'lieux', label: 'Nos lieux', icon: 'map-pinned' },
  ];
  protected readonly sortTabs = [
    { value: 'foryou', label: 'Pour vous' },
    { value: 'top', label: 'Utiles' },
    { value: 'new', label: 'Récents' },
  ];

  protected readonly mode = signal<GalleryTheme>('both');
  protected readonly reduced = signal(false);
  protected readonly mapTab = signal('ditep');
  protected readonly sortTab = signal('foryou');
  protected readonly whoValue = signal('Seul·e avec lui');
  protected readonly step = signal(2);
  protected readonly bell = signal(false);
  protected readonly level = signal<GuidanceLevel | null>(1);
  protected readonly liked = signal(false);
  protected readonly sheetOpen = signal(false);
  protected readonly severeOpen = signal(false);
  protected readonly ringRunning = signal(true);
  protected readonly ringKey = signal(0);
  protected readonly breathing = signal(true);

  constructor() {
    effect(() => {
      const t = this.theme();
      if (t === 'light' || t === 'calm-dark' || t === 'both') untracked(() => this.mode.set(t));
    });
    effect(() => {
      if (this.motion() === 'reduced') untracked(() => this.setReduced(true));
    });
    // A single theme recolours the whole page (body included), like a real calm-dark route.
    effect(() => {
      const html = this.doc.documentElement;
      if (this.mode() === 'calm-dark') html.setAttribute('data-theme', 'calm-dark');
      else html.removeAttribute('data-theme');
    });
    inject(DestroyRef).onDestroy(() => {
      this.doc.documentElement.removeAttribute('data-theme');
      this.applyMotion(this.session.settings().reducedMotion);
    });
  }

  protected setMode(value: string): void {
    this.mode.set(value as GalleryTheme);
  }

  /** Preview only: mirrors the Réglages toggle on <html data-motion>, restored on leave. */
  protected setReduced(on: boolean): void {
    this.reduced.set(on);
    this.applyMotion(on);
  }

  private applyMotion(on: boolean): void {
    const html = this.doc.documentElement;
    if (on) html.setAttribute('data-motion', 'reduced');
    else html.removeAttribute('data-motion');
  }

  protected restartRing(): void {
    this.ringKey.update((k) => k + 1);
    this.ringRunning.set(true);
  }

  protected toast(): void {
    this.toasts.success('C’est noté. Merci, ça aidera la prochaine personne.');
  }

  protected toastConnection(): void {
    this.toasts.show('Connexion difficile. On réessaie.', {
      tone: 'watch',
      icon: 'wifi-off',
      actionLabel: 'Réessayer',
      action: () => this.toast(),
    });
  }
}
