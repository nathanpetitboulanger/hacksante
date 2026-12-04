// French copy of the welcome screen (SPEC §7.7).
export const WELCOME_COPY = {
  pageTitle: 'Bienvenue',
  title: 'Bonjour. Qui êtes-vous aujourd’hui ?',
  sub: 'Choisissez un profil pour découvrir Relais. Toutes les données sont fictives.',
  continueAs: (name: string) => `Continuer en tant que ${name}`,
  childCount: (n: number) => (n > 1 ? `${n} enfants` : '1 enfant'),
  loading: 'Préparation des profils…',
  error: 'Les profils ne sont pas disponibles pour le moment. Réessayez dans un instant.',
  retry: 'Réessayer',
} as const;
