/**
 * User-facing brand. Code keeps the colleague's names (CareBridgeApi, carebridge-frontend);
 * the product shown on screen is "Relais" and that string lives only here.
 */
export const BRAND = {
  name: 'Relais',
  tagline: 'Vous n’êtes pas seul·e.',
  promise:
    'Relais donne à l’adulte qui est seul avec l’enfant ce que savent ceux qui le connaissent.',
  dataNotice: 'Données fictives · démonstration',
  aiNote: 'Généré par IA à partir du dossier et des épisodes · à vérifier',
} as const;

/** Page title suffix: "Aujourd’hui · Relais". */
export const titleOf = (page?: string): string => (page ? `${page} · ${BRAND.name}` : BRAND.name);
