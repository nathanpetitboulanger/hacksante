// French copy of the Retour du soir (SPEC §4.4, §7.6, §7.7). Typography: ’ « » and narrow spaces.
import { Pronouns } from '../../core/vocab.service';
import { de } from '../../core/fr';

export const FEEDBACK_COPY = {
  pageTitle: 'Retour du soir',
  eyebrow: 'Retour du soir',
  step: (n: number, total: number) => `Question ${n} sur ${total}`,
  back: 'Retour',
  next: 'Suivant',
  send: 'Envoyer',
  sending: 'Envoi…',
  close: 'Revenir à Aujourd’hui',

  // 1. Mood
  moodQuestion: (child: string) => `Comment s’est passée la journée ${de(child)} ?`,
  moodHint: 'Une seule réponse. Il n’y a pas de bonne ou de mauvaise réponse.',
  moods: ['Très bien', 'Bien', 'Moyenne', 'Difficile', 'Très difficile'] as const,

  // 2. Tired
  tiredQuestion: (p: Pronouns) => `À quels moments était-\u2060${p.il} fatigué${p.e} ?`,
  tiredHint: 'Plusieurs réponses possibles.',
  tiredNone: 'Pas de fatigue',

  // 3. Low moment / tension
  lowQuestion: 'Y a-\u2060t-\u2060il eu un coup de mou ou une montée de tension ?',
  lowOptions: [
    { value: 'none', label: 'Non', sub: 'Tout s’est bien passé', icon: 'leaf' },
    { value: 'small', label: 'Un petit', sub: 'Un moment un peu difficile', icon: 'cloud-sun' },
    { value: 'big', label: 'Un gros', sub: 'Un moment vraiment difficile', icon: 'cloud-lightning' },
  ] as const,
  lowWhen: 'À quel moment ?',
  lowWhat: 'Qu’est-ce qui a semblé le déclencher ?',
  lowWhatFile: 'Noté dans son dossier',
  lowHelped: 'Qu’est-ce qui a aidé ?',
  lowHelpedNone: 'Rien de particulier',
  lowReassure: 'Merci de le dire. Ça aide l’équipe à mieux le comprendre.',

  // 4. Anything else + sleep
  noteQuestion: 'Autre chose à nous dire ?',
  noteLabel: 'Votre message (facultatif)',
  notePlaceholderHint: 'Écrivez ou dictez quelques mots.',
  dictate: 'Dicter',
  dictating: 'Je vous écoute…',
  dictated: 'Dicté · vous pouvez corriger',
  dictation: (child: string, p: Pronouns) =>
    `${child} était content${p.e} de rentrer. ${cap(p.il)} a parlé de la cour à midi mais n’a pas voulu en dire plus. ${cap(p.il)} s’est calmé${p.e} avec son dessin avant le dîner.`,
  sleepQuestion: 'Et la nuit dernière ?',
  sleep: [
    { value: 'good', label: 'Bonne', icon: 'moon-star' },
    { value: 'medium', label: 'Moyenne', icon: 'moon' },
    { value: 'bad', label: 'Mauvaise', icon: 'cloud-rain' },
  ] as const,

  // Result
  resultTitle: 'C’est noté.',
  resultRibbon: 'Sa journée, avec votre retour',
  resultRibbonSub: 'Ce que vous avez noté rejoint ce que le DITEP sait.',
  tomorrowTitle: 'Pour demain',
  memoryTitle: 'Relais a remarqué',
  memoryAsk: 'Le retenir ?',
  memoryYes: 'Oui',
  memoryNo: 'Non',
  memorySaved: 'C’est retenu. Vous le retrouverez dans Suivi, onglet Mémoire.',
  memorySkipped: 'D’accord, Relais ne le retient pas.',
  sendError: 'Connexion difficile. Votre retour n’est pas perdu : réessayez.',

  // Already done
  doneTitle: (persona: string) => `C’est noté pour aujourd’hui. Merci, ${persona}.`,
  doneText: (child: string) => `Demain soir, vous pourrez raconter la nouvelle journée ${de(child)}.`,
  doneEdit: 'Modifier mon retour',
} as const;

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
