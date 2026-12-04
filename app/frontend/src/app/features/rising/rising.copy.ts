// French copy of Ça monte, Plan B and Après (SPEC §4.6, §4.10, §7.7).
import { AgeBand } from '../../core/api/models';

export const RISING_COPY = {
  pageTitle: 'Ça monte',
  title: 'Ça monte',
  with: (child: string) => `Avec ${child}`,
  reassurance: 'Vous faites bien. Une chose à la fois.',
  gaugeLabel: 'Où en est la tension ?',

  signsTitle: 'Que voyez-vous ?',
  signsHint: '(facultatif)',
  otherSign: 'Autre signe',
  fewerSigns: 'Moins de signes',

  firstTry: 'Essayez d’abord',
  nextTry: 'Essayez plutôt',
  ideaOf: (n: number, total: number) => `Idée ${n} sur ${total}`,
  helps: 'Ça aide',
  noEffect: 'Pas d’effet',
  seeAll: 'Tout voir',
  oneAtATime: 'Une idée à la fois',
  tryThis: 'Essayer celle-ci',
  source: {
    child: (child: string) => `A déjà aidé ${child}`,
    file: 'Dans son plan de crise',
    general: 'Conseil général',
  },
  evidenceSource: 'dossier et épisodes du DITEP (données fictives)',
  listenWhat: 'cette idée',
  listenSay: 'Vous pouvez dire',

  helpedTitle: 'Ça marche. Continuez doucement.',
  helpedLead: 'Gardez le même calme. Laissez-lui le temps de redescendre.',
  calmedDown: 'C’est redescendu',
  risingAgain: 'Ça remonte',

  exhaustedTitle: 'Vous avez essayé plusieurs idées.',
  exhaustedLead: 'Ce n’est pas un échec. Appelez quelqu’un, ou passez au plan B.',
  startOver: 'Reprendre au début',

  avoidTitle: (child: string) => `À éviter avec ${child}`,
  avoidTitleGeneric: 'À éviter',

  unknownChild: 'Un enfant que je ne connais pas',
  unknownChildHint: 'Des conseils généraux, selon son âge.',
  ageTitle: 'Quel âge a-\u2060t-\u2060il, à peu près ?',
  ageLead: 'Relais propose ce qui marche le plus souvent à cet âge.',
  ageBands: [
    { id: '6-10', label: '6 à 10 ans' },
    { id: '11-14', label: '11 à 14 ans' },
    { id: '15-18', label: '15 à 18 ans' },
  ] as { id: AgeBand; label: string }[],
  genericBanner: (band: string) => `Conseils généraux · ${band}`,
  genericSub: 'Ce qui marche le plus souvent à cet âge, d’après les épisodes du DITEP.',
  backToChild: (child: string) => `Revenir à ${child}`,
  changeAge: 'Changer l’âge',

  call: 'Appeler',
  breath: 'Souffle',
  planB: 'Plan B',
  after: 'Après',

  breathTitle: 'Souffle',
  breathLead: 'Vous faites bien.',
  breathHint: 'Respirez avec le cercle. Puis revenez à lui.',

  loadingLabel: 'Relais cherche ce qui l’apaise…',
  errorTitle: 'Connexion difficile',
  errorText: 'Restez calme et présent·e. Vous pouvez appeler quelqu’un.',
  retry: 'Réessayer',
} as const;

export const CALL_COPY = {
  title: 'Qui appeler ?',
  circle: 'Ses proches',
  emergency: 'Urgences',
  emergencyLine: 'Urgences : 15 · 17 · 112',
  never: 'Relais n’appelle jamais les secours à votre place.',
  callAria: (name: string, phone: string) => `Appeler ${name}, ${phone}`,
  emergencyAria: (n: string, label: string) => `Appeler le ${n}, ${label}`,
  empty: 'Aucun proche enregistré. Les numéros d’urgence restent là.',
} as const;

export const PLAN_B_COPY = {
  pageTitle: 'Plan B',
  eyebrow: 'Plan B',
  title: 'Si ça éclate : la sécurité d’abord',
  lead: 'Une étape après l’autre. Touchez une étape quand c’est fait.',
  stepsLabel: 'Les étapes, dans l’ordre',
  done: 'Fait',
  emergencyTitle: 'Appeler les secours',
  emergencyLead: 'En cas de blessure ou de danger, n’attendez pas.',
  vigilance: 'Vigilance',
  backToPlanA: 'Revenir au plan A',
  never: 'Relais n’appelle jamais les secours à votre place.',
  loading: 'Relais prépare les étapes…',
  listenWhat: 'les étapes du plan B',
  listenStep: (n: number) => `Étape ${n}`,
} as const;

export const AFTER_COPY = {
  pageTitle: 'Après',
  eyebrow: 'Après',
  title: 'C’est passé. On note ce qui s’est passé ?',
  lead: 'Relais a prérempli à partir de vos gestes. Corrigez si besoin.',
  noTaps: 'Choisissez ce qui correspond. Ça prend 30 secondes.',
  save: 'Enregistrer dans le journal',
  saving: 'Enregistrement…',
  skip: 'Plus tard',
  correct: 'Corriger',
  doneCorrecting: 'Terminer la correction',
  saved: 'C’est noté. Merci, ça aidera la prochaine personne.',
  saveError: 'L’enregistrement n’a pas marché. On réessaie ?',
  noChild: 'Sans enfant choisi, rien n’est noté. Prenez soin de vous.',

  howAreYou: 'Et vous, comment ça va ?',
  howAreYouHint: 'Juste pour vous. Rien n’est partagé.',
  moods: [
    { value: 1, label: 'Bien', icon: 'laugh' },
    { value: 2, label: 'Plutôt bien', icon: 'smile' },
    { value: 3, label: 'Moyen', icon: 'meh' },
    { value: 4, label: 'Pas très bien', icon: 'frown' },
    { value: 5, label: 'Épuisé·e', icon: 'cloud-rain' },
  ],
  goodTitle: 'Tant mieux. Vous avez fait ce qu’il fallait.',
  goodText: 'Prenez un moment pour vous, même court.',
  lowTitle: 'C’est normal d’être secoué·e.',
  lowText: 'Vous n’êtes pas seul·e. Parler à quelqu’un aide.',
  callSomeone: (name: string) => `Appeler ${name}`,
  forumThread: 'Lire « Prendre soin de soi » dans Entraide',
  backHome: 'Revenir à Aujourd’hui',
} as const;

export const JOURNAL_COPY = {
  trigger: 'Ce qui a déclenché',
  signs: 'Les signes',
  tried: 'Ce que vous avez fait',
  helped: 'Ce qui a aidé',
  outcome: 'Comment ça s’est terminé',
  minutes: 'Durée',
  place: 'Lieu',
  unknown: 'Je ne sais pas',
  nothing: 'Rien de noté',
  more: 'Autres choix',
  fewer: 'Moins de choix',
  helpedHint: 'Parmi ce que vous avez fait.',
  helpedEmpty: 'Choisissez d’abord ce que vous avez fait.',
  minutesValue: (n: number) => `${n} min`,
  less: 'Une minute de moins',
  moreMin: 'Une minute de plus',
  prefilled: 'Prérempli par Relais',
  // Stored values; 'Maison' is the backend's home place (house icon, « à la maison » in the episode sentence).
  places: ['Maison', 'Dehors', 'Dans la voiture'],
  placeText: (value: string) => (value.trim().toLowerCase() === 'maison' ? 'À la maison' : value),
} as const;
