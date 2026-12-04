// French copy of Réglages (SPEC §4.9, §7.7). The feature worker owns and extends it.
export const SETTINGS_COPY = {
  pageTitle: 'Réglages',
  eyebrow: 'Réglages',
  title: 'Réglages',
  lead: 'Adaptez Relais à vous.',
  vocabTitle: 'Vocabulaire',
  vocabLabel: 'Je suis formé·e à l’accompagnement',
  vocabOptions: [
    { value: 'novice', label: 'Simple', icon: 'sprout' },
    { value: 'expert', label: 'Professionnel', icon: 'graduation-cap' },
  ],
  privacy: 'Confidentialité',
  changeProfile: 'Changer de profil',
  note: 'Taille du texte, police très lisible, animations réduites et « À propos des données » arrivent ici.',
} as const;
