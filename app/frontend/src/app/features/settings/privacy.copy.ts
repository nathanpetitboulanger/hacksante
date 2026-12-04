import { Audience } from '../../core/api/models';

// French copy of /reglages/confidentialite (SPEC §4.11). Trust marks are text only:
// never the Marianne, CNIL or HDS logos (protected marks).
export const PRIVACY_COPY = {
  pageTitle: 'Confidentialité',
  back: 'Réglages',
  eyebrow: 'Confidentialité',
  title: 'Vos données restent les vôtres',
  lead: 'Chacun ne voit que ce dont il a besoin pour aider l’enfant. Vous savez qui a regardé quoi, et quand.',
  trust: [
    { icon: 'badge-check', label: 'Conforme RGPD (démo)' },
    { icon: 'shield-plus', label: 'Hébergement HDS prévu' },
    { icon: 'lock', label: 'Secret professionnel respecté' },
  ],

  table: {
    title: 'Qui voit quoi ?',
    lead: 'Trois adultes, trois besoins. Le chauffeur reçoit l’essentiel, jamais le diagnostic.',
    caption: 'Ce que chaque adulte peut voir sur l’enfant',
    info: 'Information',
    you: 'Vous',
    visible: 'Visible',
    hidden: 'Masqué',
    audiences: [
      { key: 'parent', label: 'Parent', icon: 'house-heart' },
      { key: 'transport', label: 'Chauffeur', icon: 'bus' },
      { key: 'referent', label: 'Référente', icon: 'graduation-cap' },
    ] satisfies { key: Audience; label: string; icon: string }[],
    rows: [
      { label: 'Prénom, âge, unité', sees: { parent: true, transport: true, referent: true } },
      { label: 'Les 5 choses à savoir', sees: { parent: true, transport: true, referent: true } },
      { label: 'Ce qui aide, ce qu’il faut éviter', sees: { parent: true, transport: true, referent: true } },
      { label: 'Qui appeler', sees: { parent: true, transport: true, referent: true } },
      { label: 'Récit des moments difficiles', sees: { parent: true, transport: false, referent: true } },
      { label: 'Diagnostic et traitement', sees: { parent: true, transport: false, referent: true } },
      { label: 'Contexte familial', sees: { parent: true, transport: false, referent: true } },
      { label: 'Retours du soir', sees: { parent: true, transport: false, referent: true } },
      { label: 'Effectifs, fiches d’incident', sees: { parent: false, transport: false, referent: true } },
    ] satisfies { label: string; sees: Record<Audience, boolean> }[],
  },

  journal: {
    title: 'Journal des accès',
    lead: 'Chaque consultation est notée. Personne ne regarde en cachette.',
    now: 'à l’instant',
    youOpened: 'Vous avez ouvert le centre de confidentialité.',
    empty: 'Aucun accès noté cette semaine.',
    emptyText: 'Quand quelqu’un consultera le dossier, ce sera écrit ici.',
    at: (day: string, time: string) => `${day}, ${time}`,
  },

  never: {
    title: 'Ce que Relais ne fait jamais',
    items: [
      { icon: 'stethoscope', text: 'Poser un diagnostic. Relais éclaire, l’adulte décide.' },
      { icon: 'phone-off', text: 'Appeler les secours à votre place.' },
      { icon: 'eye-off', text: 'Écouter ou localiser sans votre accord.' },
      { icon: 'ban', text: 'Vendre ou partager vos données hors de votre cercle.' },
    ],
  },

  consents: {
    title: 'Vos autorisations',
    on: 'Autorisé',
    off: 'Refusé',
    imageRights: 'Droit à l’image',
    edit: 'Modifier dans les réglages',
  },

  rights: {
    title: 'Vos droits',
    download: 'Télécharger mes données',
    downloadText: 'Une copie lisible de tout ce que Relais garde sur vous.',
    delete: 'Supprimer mon compte',
    deleteText: 'Effacer votre profil, vos réglages et vos notes.',
    downloadTitle: 'Préparer une copie de vos données ?',
    downloadBody:
      'Relais rassemble votre profil, vos réglages, vos retours du soir et vos notes dans un fichier lisible, à télécharger.',
    downloadConfirm: 'Préparer ma copie',
    downloadDone: 'Démonstration : votre copie serait prête dans quelques minutes. Aucun fichier n’est créé.',
    deleteTitle: 'Supprimer votre compte ?',
    deleteBody:
      'Vos réglages, vos retours du soir et vos notes seraient effacés sous 30 jours. Le dossier de l’enfant reste au DITEP, qui en est responsable.',
    deleteConfirm: 'Supprimer',
    deleteDone: 'Démonstration : rien n’a été supprimé.',
    cancel: 'Annuler',
    demo: 'Démonstration : aucune action réelle.',
  },
} as const;
