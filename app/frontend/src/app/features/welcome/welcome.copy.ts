// French copy of the welcome screen and its consent sheet (SPEC §4.11, §7.7).
export const WELCOME_COPY = {
  pageTitle: 'Bienvenue',
  eyebrow: 'Démonstration · DITEP « Les Crêtes »',
  hello: 'Bonjour.',
  title: 'Qui êtes-vous aujourd’hui ?',
  sub: 'Choisissez un profil pour découvrir Relais. Toutes les données sont fictives.',
  heroLabel: 'Trois adultes autour du même enfant : sa maman, son chauffeur, sa référente.',
  heroRoles: { parent: 'Sa maman', transport: 'Son chauffeur', referent: 'Sa référente' },
  heroChild: 'L’enfant',
  choose: (name: string, role: string) => `Continuer en tant que ${name}, ${role}`,
  childCount: (n: number) => (n > 1 ? `${n} enfants` : '1 enfant'),
  level: { novice: 'Vocabulaire simple', expert: 'Vocabulaire pro' },
  loading: 'Préparation des profils…',
  error: 'Les profils ne sont pas disponibles pour le moment.',
  errorText: 'Vérifiez la connexion, puis réessayez.',
  retry: 'Réessayer',
  loginError: 'Ce profil ne répond pas. Réessayez dans un instant.',
  footer: 'Aucune donnée réelle. Les prénoms, les dossiers et les épisodes viennent d’un jeu de données fictif.',

  consent: {
    title: 'Vos données restent les vôtres',
    lead: (name: string) =>
      `${name}, Relais ne fait rien sans votre accord. Choisissez ce que vous autorisez. Vous pourrez changer d’avis à tout moment dans les réglages.`,
    demo: 'Démonstration : rien n’est enregistré ni envoyé.',
    refuseAll: 'Tout refuser',
    acceptAll: 'Tout accepter',
    acceptSome: 'Valider mon choix',
    nothingSelected: 'Aucune autorisation pour l’instant.',
    selected: (n: number) => (n === 1 ? '1 autorisation choisie.' : `${n} autorisations choisies.`),
  },
} as const;
