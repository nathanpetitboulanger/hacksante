// French copy of the child list (SPEC §3.5 children/). The feature worker owns and extends it.
export const CHILDREN_COPY = {
  pageTitle: 'Enfants',
  eyebrow: 'Mes enfants',
  title: 'Avec qui êtes-vous ?',
  lead: 'Choisissez un enfant pour voir sa journée.',
  age: (n: number) => `${n} ans`,
  /** "11 ans · Unité Les Pins"; age and unit are optional in the contract. */
  subtitle: (age?: number, unit?: string) => [age != null ? `${age} ans` : undefined, unit].filter(Boolean).join(' · '),
  episodes30d: (n: number) => (n === 0 ? 'Aucun moment difficile ces 30 derniers jours' : n === 1 ? '1 moment difficile ces 30 derniers jours' : `${n} moments difficiles ces 30 derniers jours`),
  empty: 'Aucun enfant pour ce profil.',
} as const;
