// French copy of Réglages (SPEC §4.9, §4.11, §7.7).
export const SETTINGS_COPY = {
  pageTitle: 'Réglages',
  eyebrow: 'Réglages',
  title: 'Adaptez Relais à vous',
  lead: 'Chaque réglage s’applique tout de suite, et Relais s’en souvient.',

  profile: {
    title: 'Votre profil',
    change: 'Changer de profil',
    children: (n: number) => (n > 1 ? `${n} enfants suivis` : '1 enfant suivi'),
  },

  vocab: {
    title: 'Vocabulaire',
    label: 'Je suis formé·e à l’accompagnement',
    help: 'En mode « Professionnel », Relais utilise les termes du métier et montre les chiffres détaillés.',
    group: 'Vocabulaire',
    options: [
      { value: 'novice', label: 'Simple' },
      { value: 'expert', label: 'Professionnel' },
    ],
    example: 'Par exemple, un premier signe s’écrit :',
    exampleNumbers: 'Et un résultat :',
  },

  display: {
    title: 'Confort de lecture',
    largeText: { icon: 'type', title: 'Texte plus grand', text: 'Agrandit tous les textes de l’application.' },
    legibleFont: {
      icon: 'accessibility',
      title: 'Police très lisible',
      text: 'Une police dessinée pour les personnes qui ont du mal à lire.',
    },
    reducedMotion: { icon: 'pause', title: 'Réduire les animations', text: 'Moins de mouvements à l’écran.' },
  },

  data: {
    title: 'Vos autorisations',
    lead: 'Rien ne se fait sans votre accord.',
    privacy: 'Confidentialité et accès',
    privacyText: 'Qui voit quoi, journal des accès, vos droits.',
  },

  about: {
    title: 'À propos des données',
    lead: 'Tout ce que vous voyez vient d’un jeu de données fictif, fourni pour le hackathon.',
    show: 'Lire la note sur les données',
    hide: 'Masquer la note',
    source: 'Source : onglet « LISEZMOI » du classeur Excel du Défi 2.',
    counts: {
      children: 'jeunes',
      incidents: 'épisodes notés',
      events: 'événements de vie',
      staff: 'professionnels',
    },
  },

  app: {
    title: 'L’application',
    install: 'Installer l’application',
    installText: 'Relais s’ouvre alors depuis l’écran d’accueil, comme une application.',
    installButton: 'Installer',
    installed: 'Relais est installé. Retrouvez-le sur votre écran d’accueil.',
    frame: {
      icon: 'monitor-smartphone',
      title: 'Présentation : cadre téléphone',
      text: 'Sur un ordinateur ou un projecteur, Relais s’affiche dans un téléphone, au centre de l’écran.',
    },
  },

  demo: {
    title: 'Démonstration',
    reset: 'Réinitialiser la démo',
    resetText: 'Remet toutes les données comme au départ.',
    confirmTitle: 'Réinitialiser la démo ?',
    confirmText:
      'Les épisodes, retours du soir, lieux et messages ajoutés pendant la démonstration seront effacés. Vous reviendrez au choix du profil.',
    confirm: 'Réinitialiser',
    cancel: 'Annuler',
    done: 'La démo est comme neuve.',
    unavailable: 'La réinitialisation n’est pas disponible sur ce serveur.',
    failed: 'La réinitialisation n’a pas abouti. Réessayez.',
  },

  saved: 'Réglage enregistré.',
} as const;
