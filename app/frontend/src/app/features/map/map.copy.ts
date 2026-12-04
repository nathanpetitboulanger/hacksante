// French copy of the Carte screen (SPEC §4.3, §7.6, §7.7). Typography: «\u202f», "12 h 13".
import { SlotId } from '../../core/api/models';

const one = (word: string) => word.replace(/s$/, '');
const plural = (n: number, word: string) => (n > 1 ? word : one(word));
/** "de Nadia" / "d’Axel" (elision before a vowel or a mute h). */
export const deName = (name: string) => (/^[aeiouyhàâéèêëîïôöûüAEIOUYHÀÂÉÈÊËÎÏÔÖÛÜ]/.test(name) ? `d’${name}` : `de ${name}`);

export const MAP_COPY = {
  pageTitle: 'Carte',
  eyebrow: 'Comprendre',
  title: 'Carte',
  tabsLabel: 'Vue de la carte',
  tabSite: 'Au DITEP',
  tabGeo: 'Nos lieux',

  // ------------------------------------------------------------ Au DITEP
  siteLead: (name: string) => `Où les moments difficiles ${deName(name)} ont eu lieu au DITEP, cette année.`,
  planLabel: (name: string) => `Plan du DITEP «\u202fLes Crêtes\u202f», coloré selon les moments difficiles ${deName(name)}`,
  siteSourceNote: 'D’après le journal du DITEP · données fictives',
  allDay: 'Toute la journée',
  allDayHint: 'Toute l’année scolaire',
  play: 'Voir la journée défiler',
  pause: 'Arrêter',
  sliderLabel: 'Moment de la journée',

  legendTitle: 'Comment lire le plan',
  legend: {
    calm: 'Calme',
    watch: 'Parfois difficile',
    tension: 'Souvent difficile',
  },
  outdoorHint: 'Dehors',

  /** Caption under the controls (aria-live). */
  captionAllDay: (name: string, places: string[]) =>
    places.length === 0
      ? `Aucun moment difficile noté au DITEP pour ${name}.`
      : places.length === 1
        ? `Pour ${name}, c’est surtout ${places[0]}.`
        : `Pour ${name}, c’est surtout ${places[0]} et ${places[1]}.`,
  captionSlot: (at: string, places: string[]) =>
    places.length === 0
      ? `${at}, rien de difficile noté au DITEP.`
      : places.length === 1
        ? `${at}, c’est surtout ${places[0]}.`
        : `${at}, c’est surtout ${places[0]} et ${places[1]}.`,

  roomAria: (label: string, count: number, word: string, level: string) =>
    count === 0 ? `${label}\u202f: aucun ${one(word)}. ${level}.` : `${label}\u202f: ${count} ${plural(count, word)}. ${level}.`,

  // ------------------------------------------------------------ room sheet
  sheetHeadline: (where: string, count: number, word: string, when?: string) =>
    count === 0
      ? `${where}\u202f: aucun ${one(word)} noté.`
      : `${where}\u202f: ${count} ${plural(count, word)}${when ? `, surtout ${when}` : ''}.`,
  calmedTitle: 'Apaisé à temps',
  calmedTitleExpert: 'Désescalade réussie',
  calmedSentence: (calmed: number, total: number) =>
    calmed === 0 ? 'Ici, ça n’a pas encore pu s’apaiser avant que ça éclate.' : `${calmed} fois sur ${total}, ça s’est apaisé avant que ça éclate.`,
  calmedSentenceExpert: (calmed: number, total: number, brokeOut: number) =>
    `${calmed}/${total} désescalades réussies · ${brokeOut} passage${brokeOut > 1 ? 's' : ''} à l’acte`,
  triggerTitle: 'Ce qui déclenche le plus ici',
  triggerTitleExpert: 'Déclencheur principal',
  placeTitle: 'Le lieu',
  placeTitleExpert: 'Caractéristiques (fiche lieu)',
  helpTitle: 'Ce qui a le mieux aidé ici',
  whenTitle: 'À quels moments',
  noEpisodeHere: (name: string) => `Rien de difficile noté ici pour ${name}.`,
  pickRoomTitle: 'Touchez une pièce',
  pickRoomText: 'Pour savoir ce qui s’y passe, ce qui déclenche, et ce qui a aidé.',

  // ------------------------------------------------------------ Nos lieux
  geoLead: 'Les endroits qui apaisent et ceux qui sont plus difficiles, autour de la maison.',
  geoMapLabel: 'Carte des lieux du quotidien',
  osmCredit: 'Données',
  geoNotice: 'Positions fictives',
  zoneKinds: { calm: 'Lieu qui apaise', stress: 'Lieu difficile' },
  zoneKindHints: {
    calm: 'On s’y pose, on s’y calme.',
    stress: 'Ça y monte plus souvent.',
  },
  zoneGroups: { calm: 'Les lieux qui apaisent', stress: 'Les lieux difficiles' },
  zoneEpisodes: (n: number) =>
    n === 0 ? 'Aucun moment difficile noté ici' : n === 1 ? '1 moment difficile noté ici' : `${n} moments difficiles notés ici`,
  zoneByYou: 'Ajouté par vous',
  zoneByRelais: 'Repéré par Relais',

  // ------------------------------------------------- automatic proposal (P1-3)
  proposalEyebrow: 'Relais a remarqué',
  proposalQuestion: (n: number) => `${n} épisodes ici. En faire un lieu difficile\u202f?`,
  proposalWhy: 'Vous pourrez le retirer à tout moment.',
  proposalYes: 'Oui',
  proposalLater: 'Plus tard',
  proposalAria: (n: number, label: string) => `${n} épisodes notés près de «\u202f${label}\u202f»`,
  proposalDone: (label: string) => `«\u202f${label}\u202f» est sur votre carte, en lieu difficile.`,
  proposalDoneSub: (child: string) => `Ceux qui s’occupent ${deName(child)} le verront aussi sur la carte.`,
  proposalSee: 'Voir sur la carte',
  proposalError: 'Le lieu n’a pas pu être ajouté. On réessaie\u202f?',
  ditepChip: (n: number) => `Au DITEP · ${n} épisode${n > 1 ? 's' : ''}`,
  ditepAria: (n: number) => `DITEP «\u202fLes Crêtes\u202f»\u202f: ${n} épisode${n > 1 ? 's' : ''}. Voir le plan du DITEP`,
  homeLabel: 'Maison',
  pointsLegend: (n: number) => (n > 1 ? `${n} moments notés à la maison ou en sortie` : '1 moment noté à la maison ou en sortie'),
  pointAria: (label: string, date: string) => `${label}, ${date}`,
  flyTo: (label: string) => `Voir «\u202f${label}\u202f» sur la carte`,

  addPlace: 'Ajouter un lieu',
  addTapHint: 'Touchez la carte à l’endroit du lieu.',
  myPosition: 'Ma position',
  cancel: 'Annuler',
  addSheetTitle: 'Nouveau lieu',
  kindQuestion: 'Ce lieu…',
  nameLabel: 'Son nom',
  namePlaceholder: { calm: 'Par exemple\u202f: l’aire de jeux', stress: 'Par exemple\u202f: la boulangerie' },
  noteLabel: 'Une note (facultatif)',
  notePlaceholder: 'Ce qui aide, ce qu’il faut savoir.',
  nameError: 'Donnez un nom au lieu.',
  save: 'Enregistrer le lieu',
  saved: (label: string) => `«\u202f${label}\u202f» est sur la carte. Elle s’en souviendra.`,
  deleteZone: (label: string) => `Retirer «\u202f${label}\u202f»`,
  deleted: (label: string) => `«\u202f${label}\u202f» a été retiré.`,
  deleteError: 'Ce lieu n’a pas pu être retiré. On réessaie plus tard.',
  saveError: 'Connexion difficile. Le lieu n’est pas encore enregistré.',
  positionDenied: 'Position indisponible. Touchez plutôt la carte.',

  emptyTitle: 'Ajoutez un lieu qui apaise ou un lieu difficile. La carte se souviendra.',
  fallbackTitle: 'La carte du quartier ne s’affiche pas pour l’instant.',
  fallbackText: 'Vos lieux restent là, du plus proche au plus loin de la maison.',
  fallbackAddHint: 'Pour ajouter un lieu, il faudra la carte. Elle reviendra avec le réseau.',
  distance: (m: number) =>
    m < 1000 ? `à ${Math.max(10, Math.round(m / 10) * 10)} m` : `à ${(m / 1000).toFixed(1).replace('.', ',')} km`,
  retry: 'Réessayer',
  loadErrorTitle: 'La carte n’a pas pu se charger.',
  loadErrorText: 'Connexion difficile. On réessaie dans un instant.',
} as const;

/** Slider stops (short), "surtout …" phrasing and sentence starts, by slot. */
export const SLOT_COPY: Record<SlotId, { short: string; when: string; at: string }> = {
  S1: { short: 'Lever', when: 'au lever', at: 'Au lever' },
  S2: { short: 'Arrivée', when: 'à l’arrivée le matin', at: 'À l’arrivée le matin' },
  S3: { short: 'Matin', when: 'le matin', at: 'Le matin' },
  S4: { short: 'Midi', when: 'à midi', at: 'À midi' },
  S5: { short: 'Après-midi', when: 'l’après-midi', at: 'L’après-midi' },
  S6: { short: 'Goûter', when: 'au goûter', at: 'Au goûter' },
  S7: { short: 'Soirée', when: 'en soirée', at: 'En soirée' },
  S8: { short: 'Coucher', when: 'au coucher', at: 'Au coucher' },
  S9: { short: 'Nuit', when: 'la nuit', at: 'La nuit' },
};

/** "Where" phrase per place, for sentences ("c’est surtout dans la cour"). */
export const PLACE_WHERE: Record<string, string> = {
  L01: 'en classe',
  L02: 'à l’atelier',
  L03: 'au gymnase',
  L04: 'dans la cour',
  L05: 'à la cantine',
  L06: 'dans le hall et les couloirs',
  L07: 'dans la salle de vie du soir',
  L08: 'dans les chambres',
  L09: 'dans le couloir du soir',
  L10: 'dans le taxi ou le minibus',
  L11: 'dans la salle calme',
  L12: 'à l’infirmerie',
  L13: 'en sortie',
};

/**
 * Plain reading (novice) of each Excel `lieux.caracteristiques` line; the expert view shows
 * the Excel text as is.
 */
export const PLACE_PLAIN: Record<string, string> = {
  L01: 'Plutôt calme, avec des adultes toujours présents.',
  L02: 'Des outils et du matériel, avec un adulte tout près.',
  L03: 'Grand et bruyant ; les jeux peuvent tourner à la rivalité.',
  L04: 'Les adultes ne voient pas tous les coins de la cour.',
  L05: 'Beaucoup de bruit, beaucoup de monde, et de l’attente.',
  L06: 'On s’y croise entre groupes, ça bouge beaucoup.',
  L07: 'Le soir, la fatigue de la journée se fait sentir.',
  L08: 'Un espace à soi, souvent avec un seul adulte.',
  L09: 'On y voit mal, et on y passe aussi la nuit.',
  L10: 'De 20 à 70 minutes de trajet, avec un seul adulte ou le chauffeur.',
  L11: 'Un lieu pour se poser, porte ouverte. Ce n’est pas une punition.',
  L12: 'Pour parler au calme ou recevoir des soins.',
  L13: 'Une activité en dehors du DITEP.',
};

/** Shorter room names where the plan is narrow (the API label is used everywhere else). */
export const PLACE_SHORT: Record<string, string> = {
  L06: 'Hall et couloirs',
  L07: 'Salle de vie du soir',
  L09: 'Couloir du soir',
  L10: 'Taxi et minibus',
  L11: 'Salle calme',
  L12: 'Soins',
};
