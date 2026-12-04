// French copy of Veille, the mocked on-device crisis detector (SPEC §4.4, §7.7).
import { de } from '../../core/fr';

export const WATCH_COPY = {
  pageTitle: 'Veille',
  demo: 'Démonstration',

  // off
  eyebrow: 'Veille · démonstration',
  title: 'Veille',
  lead: 'Relais peut écouter pour vous et prévenir vos proches si une crise commence. Tout reste sur votre téléphone.',
  promises: [
    { icon: 'smartphone', text: 'L’écoute reste sur ce téléphone. Rien n’est envoyé.' },
    { icon: 'users-round', text: 'Si ça monte, votre cercle est prévenu.' },
    { icon: 'shield-check', text: 'Relais n’appelle jamais les secours à votre place.' },
  ],
  activate: 'Activer la veille',
  demoNote: 'Simulation pour la démonstration : aucun micro n’est utilisé, aucun son n’est enregistré.',

  // consent
  consentTitle: 'Vos données restent les vôtres',
  consentLead: 'Pour veiller, Relais écoute sur cet appareil uniquement. Rien n’est envoyé. Vous pouvez arrêter à tout moment.',
  consentPoints: [
    { icon: 'mic', text: 'Enregistrement pendant une crise, gardé sur ce téléphone.' },
    { icon: 'users-round', text: 'Votre cercle est prévenu si ça monte.' },
    { icon: 'eye-off', text: 'Aucune écoute en dehors de la veille.' },
  ],
  consentDemo: 'Démonstration : aucun micro n’est demandé, rien n’est enregistré.',
  accept: 'Accepter et activer',
  decline: 'Pas maintenant',

  // listening
  listeningTitle: 'Relais veille.',
  listeningLead: 'Rien n’est envoyé. Sur cet appareil uniquement.',
  listeningFor: (t: string) => `À l’écoute depuis ${t}`,
  circleReady: 'Prévenus si ça monte',
  stop: 'Arrêter la veille',
  simulate: 'Simuler',
  simulateHint: 'Pour la démonstration',
  simulateBenign: 'Montée de tension',
  simulateSevere: 'Situation grave',

  // detected / recording
  recording: 'Enregistrement',
  detected: 'Une montée de tension semble commencer.',
  topAction: 'À essayer maintenant',
  circleNotified: 'Votre cercle est prévenu.',
  notifiedAria: (name: string) => `${name} est prévenu·e`,
  iManage: 'Je gère',
  iManageHint: (name: string, s: number) => `Sans réponse dans ${s} secondes, Relais appelle ${name}.`,
  managing: 'Vous gérez. Relais reste à l’écoute.',
  calledDone: (name: string) => `${name} a été appelé·e.`,
  calmedDown: 'C’est redescendu',

  // severe
  severeTitle: 'Situation sérieuse détectée',
  severeQuestion: 'La situation semble sérieuse. Voulez-vous appeler les secours ?',
  severeNotified: (name: string) => `${name} est prévenue.`,
  severeStay: 'Je reste sur place',
  never: 'Relais n’appelle jamais les secours à votre place.',

  // mock call
  callSim: 'Simulation · aucun appel réel',
  calling: 'Appel en cours…',
  online: (t: string) => `En ligne · ${t}`,
  speaker: 'Haut-parleur',
  speakerHint: 'Mettez le haut-parleur : une voix familière peut l’aider.',
  hangUp: 'Raccrocher',

  // analysing / review
  preparing: 'Relais prépare votre journal…',
  preparingSub: 'Transcription et résumé, sur cet appareil.',
  reviewEyebrow: 'Journal préparé par Relais',
  reviewTitle: 'C’est redescendu. Voici ce que Relais a compris.',
  heard: 'Ce qui a été entendu',
  listenWhat: 'ce qui a été entendu',
  adult: 'Vous',
  summary: 'En bref',
  duration: (min: number) => `Durée : ${min} min`,
  journalTitle: 'Le journal, prérempli',
  journalLead: 'Vérifiez. Corrigez si besoin. Rien n’est enregistré sans vous.',
  save: 'Enregistrer dans le journal',
  correct: 'Corriger',
  doneCorrecting: 'Terminer la correction',
  saved: 'C’est noté. Merci, ça aidera la prochaine personne.',
  saveError: 'L’enregistrement n’a pas marché. On réessaie ?',

  // saved
  savedTitle: 'C’est noté.',
  savedLead: 'Merci. Ce que vous venez de noter aidera la prochaine personne.',
  savedIn: (child: string) => `Ajouté à l’histoire ${de(child)}`,
  seeHistory: 'Voir son histoire',
  resume: 'Reprendre la veille',
  noChild: 'Choisissez un enfant pour utiliser la veille.',
  error: 'Connexion difficile. On réessaie.',
} as const;
