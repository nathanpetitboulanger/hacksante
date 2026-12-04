import { Audience } from '../../core/api/models';
import { de } from '../../core/fr';

// French copy of the child list (SPEC §3.5 children/, §7.7).
export const CHILDREN_COPY = {
  pageTitle: 'Enfants',
  eyebrow: {
    parent: 'Mon enfant',
    transport: 'Ma tournée',
    referent: 'Mes enfants référés',
  } satisfies Record<Audience, string>,
  title: 'Avec qui êtes-vous ?',
  lead: {
    parent: 'Choisissez un enfant pour voir sa journée.',
    transport: 'Les enfants du taxi collectif, unité « Les Sources ». Touchez un prénom pour voir l’essentiel.',
    referent: 'Les enfants dont vous êtes la référente. Touchez un prénom pour voir sa journée.',
  } satisfies Record<Audience, string>,
  /** "7 ans · Les Sources"; age and unit are optional in the contract. */
  subtitle: (age?: number | null, unit?: string | null) =>
    [age != null ? `${age} ans` : undefined, unit].filter(Boolean).join(' · '),
  selected: 'Affiché',
  today: 'Aujourd’hui',
  last: 'Dernier moment difficile',
  lastExpert: 'Dernier incident',
  noEpisode: 'Aucun moment difficile noté',
  episodes30d: (n: number, word: string, wordPlural: string) =>
    n === 0 ? `Aucun ${word} en 30 jours` : n === 1 ? `1 ${word} en 30 jours, en tout` : `${n} ${wordPlural} en 30 jours, en tout`,
  summaryTitle: 'Aujourd’hui',
  summary: {
    tension: (n: number) => (n === 1 ? '1 moment sensible' : `${n} moments sensibles`),
    watch: (n: number) => (n === 1 ? '1 à surveiller' : `${n} à surveiller`),
    calm: (n: number) => (n === 1 ? '1 plutôt serein' : `${n} plutôt sereins`),
  },
  open: (name: string) => `Voir la journée ${de(name)}`,
  loading: 'Chargement des enfants…',
  empty: 'Aucun enfant pour ce profil.',
  emptyText: 'Changez de profil pour découvrir Relais avec un autre adulte.',
  emptyAction: 'Changer de profil',
} as const;
