import { NNBSP, de, percentFr, plural } from '../../core/fr';

/**
 * French strings of "L'équipe" (/equipe, referent only). Words before numbers: every block opens
 * with the sentence to remember, then the number. `pro` = vocabulary "Professionnel".
 */
const pct = (rate: number) => percentFr(rate);
const of = (count: number, total: number, pro: boolean) => (pro ? `${count}/${total}` : `${count} sur ${total}`);
const minutes = (n: number) => `${n.toLocaleString('fr-FR')}${NNBSP}min`;

export const TEAM_COPY = {
  navLabel: 'L’équipe',
  navHint: 'Ce que l’année nous apprend',
  eyebrow: 'L’équipe · DITEP « Les Crêtes »',
  title: 'Ce que l’année nous apprend',
  lead: (episodes: number, children: number, from: string, to: string, pro: boolean) =>
    pro
      ? `${episodes} incidents consignés au journal, de ${from} à ${to}, pour ${children} jeunes accompagnés.`
      : `${episodes} moments difficiles notés par l’équipe, de ${from} à ${to}. Voici ce qui revient le plus souvent.`,
  loading: 'Relais rassemble les chiffres de l’année…',
  errorTitle: 'Les chiffres n’ont pas pu être chargés.',
  errorText: 'Connexion difficile. On réessaie ?',
  retry: 'Réessayer',
  forbiddenTitle: 'Cette page est réservée à l’équipe éducative.',
  forbiddenText: 'Elle rassemble ce que l’établissement apprend de tous les épisodes.',
  forbiddenAction: 'Revenir à Aujourd’hui',

  // --- 1. Hero: the first adult knows the child, or not
  heroEyebrow: 'La découverte de l’année',
  heroTitle: (pro: boolean) =>
    pro
      ? 'Quand le premier intervenant ne connaît pas le jeune, le passage à l’acte est bien plus fréquent.'
      : 'Quand le premier adulte ne connaît pas l’enfant, la crise éclate plus souvent.',
  heroRisk: (pro: boolean) => (pro ? 'Premier intervenant inconnu du jeune' : 'L’adulte ne le connaît pas'),
  heroBaseline: (pro: boolean) => (pro ? 'Premier intervenant connu du jeune' : 'L’adulte le connaît'),
  heroOutcome: (pro: boolean) => (pro ? 'passage à l’acte' : 'la crise éclate'),
  heroRatio: (count: number, total: number, pro: boolean) =>
    pro ? `${count}/${total} · n${NNBSP}=${NNBSP}${total}` : `${count} fois sur ${total}`,
  heroTakeaway: (times: string) =>
    `C’est ${times} plus souvent. Transmettre l’essentiel à l’adulte qui ne connaît pas l’enfant, c’est exactement ce que fait Relais.`,

  // --- 2. The file does not say everything
  fileTitle: (pro: boolean) =>
    pro ? 'Plus de la moitié des déclencheurs observés ne figurent pas au dossier.' : 'Le dossier ne dit pas tout.',
  fileStat: (pro: boolean) =>
    pro
      ? 'déclencheurs identifiés en incident sont absents du dossier du jeune.'
      : 'fois, ce qui a déclenché la crise n’était pas écrit dans le dossier de l’enfant.',
  fileTakeaway: 'Relais repère ces déclencheurs et les signale avec l’étiquette « Nouveau », pour que le dossier suive.',
  fileBarKnown: 'Déjà dans le dossier',
  fileBarNew: 'Pas encore dans le dossier',

  // --- 3. Four key facts
  factsTitle: 'Quatre choses à garder en tête',
  signsTitle: (pro: boolean) => (pro ? 'Des signes précurseurs observés' : 'Presque toujours, des signes avant'),
  signsText: (count: number, total: number, pro: boolean) =>
    pro
      ? `${of(count, total, true)} incidents précédés de signes précurseurs repérés.`
      : `${count} moments difficiles sur ${total} ont été précédés de signes. Les repérer, c’est gagner du temps.`,
  durationTitle: (pro: boolean) => (pro ? 'Durée médiane des épisodes' : 'Apaiser tôt, c’est plus court'),
  durationText: (calmed: number, broke: number, pro: boolean) =>
    pro
      ? `Médiane ${minutes(calmed)} en désescalade réussie, ${minutes(broke)} en passage à l’acte.`
      : `Un moment apaisé dure ${minutes(calmed)}. Quand la crise éclate : ${minutes(broke)}.`,
  durationCalmed: (pro: boolean) => (pro ? 'désescalade' : 'apaisé'),
  durationBroke: (pro: boolean) => (pro ? 'passage à l’acte' : 'la crise éclate'),
  familyTitle: (pro: boolean) => (pro ? 'Famille informée' : 'La famille est rarement prévenue'),
  familyText: (count: number, total: number, pro: boolean) =>
    pro
      ? `${of(count, total, true)} incidents avec information de la famille.`
      : `Seulement ${count} fois sur ${total}. Relais montre chaque soir à la famille ce qui s’est passé.`,
  staffTitle: (pro: boolean) => (pro ? 'Effectif réduit' : 'Quand il manque un adulte'),
  staffText: (risk: number, base: number, pro: boolean) =>
    pro
      ? `Passage à l’acte : ${pct(risk)} en sous-effectif contre ${pct(base)} à effectif complet.`
      : `La crise éclate ${pct(risk)} du temps, contre ${pct(base)} quand l’équipe est au complet.`,
  staffRisk: 'en effectif réduit',
  staffBase: 'au complet',

  // --- 4. Strategies
  bestTitle: (pro: boolean) => (pro ? 'Stratégies de désescalade les plus efficaces' : 'Ce qui apaise le plus'),
  bestSentence: (label: string, helped: number, tried: number, pro: boolean) =>
    pro
      ? `En tête : ${lower(label)}, ${helped}/${tried} (${pct(helped / Math.max(1, tried))}).`
      : `${label} : ça a apaisé ${helped} fois sur ${tried}. C’est ce qui marche le mieux.`,
  avoidTitle: (pro: boolean) => (pro ? 'Stratégies contre-productives' : 'Ce qui fait plutôt monter'),
  avoidSentence: (label: string, helped: number, tried: number, pro: boolean) =>
    pro
      ? `${label} : ${helped}/${tried} seulement (${pct(helped / Math.max(1, tried))}). À proscrire.`
      : `${label} n’a apaisé que ${helped} fois sur ${tried}. Mieux vaut l’éviter.`,
  strategyNote: (min: number) => `Seules les façons de faire essayées au moins ${min} fois sont comparées.`,

  // --- 5. Where and when
  whereTitle: 'Où et quand',
  whenTitle: (pro: boolean) => (pro ? 'Incidents par jour et créneau' : 'Les moments chargés de la semaine'),
  whenSentence: (slot: string, slotCount: number, day: string) =>
    `Le moment le plus chargé : ${lower(slot)} (${plural(slotCount, 'épisode')} dans l’année). Le jour le plus difficile : le ${day}.`,
  cellSentence: (day: string, slot: string, count: number, broke: number, pro: boolean) =>
    count === 0
      ? `${day}, ${lower(slot)} : aucun épisode.`
      : `${day}, ${lower(slot)} : ${plural(count, pro ? 'incident' : 'épisode')}, dont ${broke} où ${pro ? 'il y a eu passage à l’acte' : 'la crise a éclaté'}.`,
  cellHint: 'Touchez une case pour lire le détail.',
  placesTitle: (pro: boolean) => (pro ? 'Lieux des incidents' : 'Les lieux où ça arrive'),
  placesSentence: (first: string, firstCount: number, second: string, secondCount: number, pro: boolean) =>
    pro
      ? `En tête : ${lower(first)} (${firstCount}), puis ${lower(second)} (${secondCount}).`
      : `Le plus souvent ${lower(first)} (${firstCount} fois), puis ${lower(second)} (${secondCount}).`,
  placeValue: (count: number, pro: boolean) => plural(count, pro ? 'incident' : 'épisode'),
  triggersTitle: (pro: boolean) => (pro ? 'Déclencheurs les plus fréquents' : 'Ce qui déclenche le plus souvent'),
  triggersSentence: (first: string, firstCount: number) => `« ${first} » arrive en tête : ${firstCount} fois dans l’année.`,
  triggersAdultLink: (rank: number, count: number) =>
    `L’absence de l’adulte habituel arrive ${rank === 1 ? 'en premier' : `en ${rank}${rank === 1 ? 'er' : 'e'} position`} (${count} fois) : le même constat que plus haut.`,

  // --- 6. Her children
  childrenTitle: (n: number) => `Vos ${n} enfants`,
  childrenLead: (pro: boolean) =>
    pro
      ? 'Les jeunes dont vous êtes référente, avec leur niveau du jour et ce que les incidents révèlent.'
      : 'Leur journée d’aujourd’hui, et ce que les épisodes ont appris qui n’est pas encore dans leur dossier.',
  childEpisodes: (n: number, pro: boolean) => plural(n, pro ? 'incident' : 'épisode') + ' cette année, en tout',
  childNew: (n: number) => (n === 1 ? '1 découverte' : `${n} découvertes`),
  childNewTag: 'Nouveau',
  childNothingNew: 'Rien de nouveau : son dossier est à jour.',
  childOpen: (name: string) => `Ouvrir le suivi ${de(name)}`,

  // --- Method
  methodSummary: 'Comment c’est calculé ?',
  methodLines: (pro: boolean): string[] => [
    pro
      ? '« Passage à l’acte » = évolution PASSAGE_A_LACTE au journal des incidents.'
      : '« La crise éclate » = l’épisode s’est terminé par un passage à l’acte.',
    '« Effectif réduit » = moins d’adultes présents que prévu sur le créneau.',
    'Durées : valeur médiane des épisodes dont la durée est notée.',
    'Déclencheurs : seuls ceux que l’équipe a identifiés sont comptés.',
  ],
  methodSource: (episodes: number) => `journal des incidents du DITEP, ${episodes} épisodes 2025-2026 (données fictives)`,
};

function lower(text: string): string {
  return text ? text[0].toLowerCase() + text.slice(1) : text;
}
