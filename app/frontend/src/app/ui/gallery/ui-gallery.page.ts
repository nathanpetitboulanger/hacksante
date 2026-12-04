import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { GuidanceLevel } from '../../core/api/models';
import { UI } from '../index';
import { ToastService } from '../toast/toast.service';
import { SAMPLE_BARS, SAMPLE_DAY, SAMPLE_HEATMAP, SAMPLE_TRIGGERS } from './gallery.samples';

/**
 * Hidden /ui gallery: every design-system component, in light and in calm-dark side by side.
 * For review only (not linked from the app). F1 owns and extends it.
 */
@Component({
  selector: 'app-ui-gallery-page',
  standalone: true,
  imports: [NgTemplateOutlet, ...UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="content-wrap py-8">
      <p class="t-eyebrow mb-2">Système de design</p>
      <h1 class="t-display mb-2">Composants Relais</h1>
      <p class="mb-8 text-body-lg text-ink-2">Chaque composant, en clair et en « calm-dark ».</p>
      <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section class="rounded-xl border border-border bg-bg p-4 md:p-6" aria-label="Thème clair">
          <ng-container [ngTemplateOutlet]="all" />
        </section>
        <section data-theme="calm-dark" class="rounded-xl border border-border bg-bg p-4 text-ink md:p-6" aria-label="Thème calm-dark">
          <ng-container [ngTemplateOutlet]="all" />
        </section>
      </div>
    </div>

    <ng-template #all>
      <div class="flex flex-col gap-8">
        <div>
          <h2 class="mb-3">Boutons</h2>
          <div class="flex flex-wrap gap-3">
            <ui-button icon="phone">Appeler</ui-button>
            <ui-button variant="secondary" icon="list">Tout voir</ui-button>
            <ui-button variant="ghost">Plus tard</ui-button>
            <ui-button variant="danger" icon="siren">Appeler le 15</ui-button>
            <ui-button [loading]="true">Envoi</ui-button>
          </div>
          <div class="mt-3 grid grid-cols-2 gap-3">
            <ui-button size="lg" icon="check" [block]="true">Ça aide</ui-button>
            <ui-button size="lg" variant="secondary" icon="x" [block]="true">Pas d’effet</ui-button>
          </div>
          <div class="mt-3 flex gap-2">
            <ui-icon-button icon="settings" label="Réglages" />
            <ui-icon-button icon="phone" label="Appeler" variant="soft" />
            <ui-icon-button icon="wind" label="Souffle" variant="outline" />
            <ui-icon-button icon="hand-heart" label="Ça monte" variant="primary" size="lg" />
          </div>
        </div>

        <div>
          <h2 class="mb-3">Cartes, pastilles, puces</h2>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ui-card [hero]="true">
              <p class="t-eyebrow mb-1">Aujourd’hui au DITEP</p>
              <p class="text-body-lg font-semibold">Ce midi, un moment de tension dans la cour. Apaisé en 3 minutes avec Olivier.</p>
            </ui-card>
            <ui-card tone="calm" [interactive]="true"><p class="font-semibold">Lieu qui apaise</p></ui-card>
            <ui-card tone="watch"><p class="font-semibold">À surveiller</p></ui-card>
            <ui-card tone="tension"><p class="font-semibold">Moment sensible</p></ui-card>
          </div>
          <div class="mt-3 flex flex-wrap gap-2">
            <ui-pill level="calm" />
            <ui-pill level="watch" />
            <ui-pill level="tension" />
            <ui-pill tone="danger" label="Passage à l’acte" />
            <ui-pill tone="accent" icon="sparkles" label="Nouveau · pas encore dans son dossier" />
            <ui-pill tone="calm" [solid]="true" icon="check-circle-2" label="Apaisé" />
          </div>
          <div class="mt-3 flex flex-wrap gap-2">
            <ui-chip icon="volume-x" [selected]="true">Il se tait et se referme</ui-chip>
            <ui-chip icon="laugh">Un rire nerveux</ui-chip>
            <ui-chip icon="hand">Se frotte les mains</ui-chip>
          </div>
        </div>

        <div>
          <h2 class="mb-3">Onglets et étapes</h2>
          <ui-segmented label="Vue de la carte" [options]="mapTabs" [(value)]="mapTab" />
          <div class="mt-4 flex items-center gap-4">
            <ui-progress-dots [total]="4" [current]="2" />
            <span class="text-caption text-ink-2">Étape 2 sur 4</span>
          </div>
        </div>

        <div>
          <h2 class="mb-3">Avatars</h2>
          <div class="flex items-end gap-3">
            <ui-avatar seed="J067" name="Axel" [size]="72" />
            <ui-avatar seed="nadia" name="Nadia" [size]="48" />
            <ui-avatar seed="karim" name="Karim" [size]="48" />
            <ui-avatar seed="P10" name="Valérie" [size]="48" />
            <ui-avatar seed="J059" name="Zoé" [size]="32" />
          </div>
        </div>

        <div>
          <h2 class="mb-3">Sa journée</h2>
          <ui-card><ui-day-ribbon [slots]="day" now="18:30" /></ui-card>
        </div>

        <div>
          <h2 class="mb-3">Chiffres</h2>
          <ui-card>
            <div class="grid grid-cols-2 gap-4">
              <ui-stat [value]="12" suffix=" sur 22" label="fois, ça s’est apaisé avant la crise." tone="calm" />
              <ui-stat [value]="9" suffix=" min" label="pour s’apaiser, contre 35 quand ça éclate." />
            </div>
          </ui-card>
        </div>

        <div>
          <h2 class="mb-3">Ce qui aide · ce qui déclenche</h2>
          <ui-card><ui-bar-list [items]="bars" /></ui-card>
          <ui-card class="mt-3"><ui-bar-list [items]="triggers" /></ui-card>
        </div>

        <div>
          <h2 class="mb-3">Rythme de la semaine</h2>
          <ui-card><ui-heatmap [cells]="heatmap" /></ui-card>
        </div>

        <div>
          <h2 class="mb-3">Jauge et Ça monte</h2>
          <ui-gauge [(level)]="level" />
        </div>

        <div>
          <h2 class="mb-3">Pourquoi ? et IA</h2>
          <ui-card>
            <p class="mb-2 text-body-lg font-semibold">Lui montrer la suite du programme, étape par étape.</p>
            <ui-evidence [lines]="['A aidé Axel 5 fois sur 5', 'Noté dans son plan de crise', 'Aide dans 88 % des situations au DITEP (22 sur 25)']" source="dossier DITEP et 27 épisodes" />
            <ui-ai-note class="mt-3" />
          </ui-card>
        </div>

        <div>
          <h2 class="mb-3">Entraide</h2>
          <div class="flex items-center gap-3">
            <ui-like [(liked)]="liked" [count]="liked() ? 15 : 14" />
          </div>
        </div>

        <div>
          <h2 class="mb-3">Veille et Souffle</h2>
          <div class="flex flex-wrap items-center gap-6">
            <ui-waveform [size]="140" />
            <ui-countdown-ring [seconds]="20" [running]="ringRunning()" [size]="160" (done)="ringRunning.set(false)">
              <ui-button size="lg" (click)="ringRunning.set(false)">Je gère</ui-button>
            </ui-countdown-ring>
            <ui-breath [size]="140" [running]="breathing()" />
          </div>
        </div>

        <div>
          <h2 class="mb-3">Chargement, vide, messages</h2>
          <ui-card>
            <div class="flex items-center gap-3">
              <ui-skeleton variant="circle" />
              <ui-skeleton class="flex-1" [lines]="2" />
            </div>
            <ui-skeleton class="mt-3" variant="block" height="80px" />
          </ui-card>
          <ui-card class="mt-3" padding="none">
            <ui-empty icon="notebook-pen" title="Aucun épisode noté pour l’instant. Tant mieux." actionLabel="Noter un moment difficile" />
          </ui-card>
          <div class="mt-3 flex flex-wrap gap-3">
            <ui-button variant="secondary" icon="bell" (click)="toast()">Afficher un message</ui-button>
            <ui-button variant="secondary" icon="phone" (click)="sheetOpen.set(true)">Qui appeler ?</ui-button>
          </div>
          <ui-banner class="mt-3 rounded-md" />
        </div>
      </div>
    </ng-template>

    <ui-sheet [(open)]="sheetOpen" title="Qui appeler ?">
      <div class="flex flex-col gap-3">
        <ui-button variant="secondary" size="lg" icon="phone" [block]="true">Valérie, sa référente</ui-button>
        <ui-button variant="secondary" size="lg" icon="phone" [block]="true">Mamie Jo</ui-button>
        <ui-button variant="danger" size="lg" icon="siren" [block]="true">Urgences : 15 · 17 · 112</ui-button>
      </div>
    </ui-sheet>
  `,
})
export class UiGalleryPage {
  private readonly toasts = inject(ToastService);
  protected readonly day = SAMPLE_DAY;
  protected readonly heatmap = SAMPLE_HEATMAP;
  protected readonly bars = SAMPLE_BARS;
  protected readonly triggers = SAMPLE_TRIGGERS;
  protected readonly mapTabs = [
    { value: 'ditep', label: 'Au DITEP', icon: 'school' },
    { value: 'lieux', label: 'Nos lieux', icon: 'map-pinned' },
  ];
  protected readonly mapTab = signal('ditep');
  protected readonly level = signal<GuidanceLevel | null>(1);
  protected readonly liked = signal(false);
  protected readonly sheetOpen = signal(false);
  protected readonly ringRunning = signal(true);
  protected readonly breathing = signal(true);

  protected toast(): void {
    this.toasts.success('C’est noté. Merci, ça aidera la prochaine personne.');
  }
}
