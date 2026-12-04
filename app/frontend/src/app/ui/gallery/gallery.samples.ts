// Sample data for the /ui gallery only. Every value is Axel's (Excel J067) real pattern,
// computed from Seed/excel/incidents.json and labelled with docs/data/vocab-fr.json:
// 22 episodes, 12 apaisés avant la crise, 7 crises qui ont éclaté; median 10 min when it
// calms down vs 36 min when it breaks out; cour (L04) 7 and classe (L01) 7; vendredi S3 = 4.
import { DaySlotDto, EpisodeDto, HeatmapCellDto, Level, SlotId } from '../../core/api/models';
import { BarItem } from '../bar-list.component';

/** INC of 30 June 2026, 12:13, in the cour, calmed in 3 minutes (the demo's opening card). */
const EPISODE_1213: EpisodeDto = {
  id: 414,
  code: 'INC0414',
  date: '2026-06-30',
  time: '12:13',
  weekdayLabel: 'mardi',
  slot: 'S4',
  place: { code: 'L04', label: 'Dans la cour', icon: 'trees' },
  source: 'EXCEL',
  signs: [],
  tried: [],
  outcome: { code: 'DESESCALADE_REUSSIE', label: 'Apaisé avant la crise', icon: 'check-circle-2', tone: 'calm' },
  type: { code: 'VIO_VERBALE', label: 'Insultes ou menaces', icon: 'message-square-warning' },
  minutes: 3,
  gravity: 0,
  summary: 'Ce midi, un moment de tension dans la cour. Apaisé en 3 minutes avec Olivier.',
  familyInformed: false,
};

const slot = (id: SlotId, label: string, start: string, end: string, level: Level, where: DaySlotDto['where'], episodes: EpisodeDto[] = []): DaySlotDto => ({
  slot: id,
  label,
  start,
  end,
  where,
  level,
  score: level === 'tension' ? 5 : level === 'watch' ? 3 : 1,
  reasons: [],
  episodes,
});

/** Tuesday 30 June: midi is the sensitive moment (3 of his 22 episodes were on a Tuesday noon). */
export const SAMPLE_DAY: DaySlotDto[] = [
  slot('S1', 'Au lever', '07:00', '08:30', 'calm', 'home'),
  slot('S2', 'À l’arrivée, le matin', '08:30', '09:15', 'calm', 'transport'),
  slot('S3', 'Le matin, en classe', '09:15', '12:00', 'watch', 'ditep'),
  slot('S4', 'À midi (repas, récré)', '12:00', '13:30', 'tension', 'ditep', [EPISODE_1213]),
  slot('S5', 'L’après-midi', '13:30', '16:00', 'watch', 'ditep'),
  slot('S6', 'Au goûter, au retour', '16:00', '17:00', 'calm', 'transport'),
  slot('S7', 'En soirée', '17:00', '20:30', 'calm', 'home'),
  slot('S8', 'Au coucher', '20:30', '22:30', 'calm', 'home'),
  slot('S9', 'La nuit', '22:30', '07:00', 'calm', 'home'),
];

/** Axel's 22 episodes by weekday × slot (brokeOut = PASSAGE_A_LACTE). */
export const SAMPLE_HEATMAP: HeatmapCellDto[] = [
  { weekday: 1, slot: 'S2', count: 1, brokeOut: 0 },
  { weekday: 1, slot: 'S4', count: 1, brokeOut: 0 },
  { weekday: 1, slot: 'S5', count: 3, brokeOut: 1 },
  { weekday: 2, slot: 'S4', count: 3, brokeOut: 1 },
  { weekday: 2, slot: 'S6', count: 1, brokeOut: 0 },
  { weekday: 3, slot: 'S3', count: 1, brokeOut: 0 },
  { weekday: 3, slot: 'S4', count: 3, brokeOut: 1 },
  { weekday: 4, slot: 'S3', count: 1, brokeOut: 0 },
  { weekday: 5, slot: 'S3', count: 4, brokeOut: 2 },
  { weekday: 5, slot: 'S4', count: 1, brokeOut: 0 },
  { weekday: 5, slot: 'S5', count: 3, brokeOut: 1 },
];

/** "Ce qui aide": tried / calmed down, from his episodes. */
export const SAMPLE_BARS: BarItem[] = [
  { label: 'Montrer la suite du programme', value: 3, of: 3, tone: 'calm', icon: 'list-checks', tag: 'Dans son dossier', tagTone: 'calm' },
  { label: 'Prendre de la distance, lui laisser de l’espace', value: 2, of: 2, tone: 'calm', icon: 'move-horizontal' },
  { label: 'L’écouter et redire ce qu’il ressent', value: 5, of: 6, tone: 'calm', icon: 'ear' },
  { label: 'Passer le relais à un adulte qu’il connaît bien', value: 3, of: 4, tone: 'watch', icon: 'users' },
];

/** "Ce qui déclenche": DEC_CHANGEMENT_REFERENT is not in his file (the "Nouveau" discovery). */
export const SAMPLE_TRIGGERS: BarItem[] = [
  { label: 'L’adulte habituel est absent ou remplacé', value: 7, valueLabel: '7 fois', tone: 'tension', icon: 'user-x', tag: 'Nouveau', tagTone: 'accent' },
  { label: 'Une séparation avec la famille', value: 3, valueLabel: '3 fois', tone: 'watch', icon: 'heart-crack' },
  { label: 'Une moquerie d’un autre enfant', value: 2, valueLabel: '2 fois', tone: 'watch', icon: 'message-circle-warning' },
];

/** "Où ?": his episodes by place. */
export const SAMPLE_PLACES: BarItem[] = [
  { label: 'Dans la cour', value: 7, valueLabel: '7 fois', tone: 'tension', icon: 'trees' },
  { label: 'En classe', value: 7, valueLabel: '7 fois', tone: 'tension', icon: 'graduation-cap' },
  { label: 'À l’atelier', value: 4, valueLabel: '4 fois', tone: 'watch', icon: 'hammer' },
  { label: 'À la cantine', value: 3, valueLabel: '3 fois', tone: 'watch', icon: 'utensils' },
];

/** His two most frequent early signs (PRE_MUTISME_REPLI 10, PRE_RIRE_NERVEUX 9), then others. */
export const SAMPLE_SIGNS = [
  { code: 'PRE_MUTISME_REPLI', label: 'Il se tait et se referme', icon: 'volume-x' },
  { code: 'PRE_RIRE_NERVEUX', label: 'Un rire nerveux, pas à sa place', icon: 'laugh' },
  { code: 'PRE_VOIX_MONTE', label: 'Sa voix monte', icon: 'volume-2' },
  { code: 'PRE_AGITATION_MOTRICE', label: 'Il bouge de plus en plus', icon: 'activity' },
];

/** The designed empty states of SPEC §7.6. */
export const SAMPLE_EMPTIES = [
  { icon: 'notebook-pen', title: 'Aucun épisode noté pour l’instant. Tant mieux.', text: null, action: 'Noter un moment difficile' },
  { icon: 'calendar-days', title: 'Pas encore assez de recul pour voir un rythme.', text: 'Les retours du soir aideront.', action: null },
  { icon: 'map-pinned', title: 'Ajoutez un lieu qui apaise ou un lieu difficile.', text: 'La carte se souviendra.', action: 'Ajouter un lieu' },
  { icon: 'brain', title: 'Relais n’a encore rien retenu.', text: 'Ajoutez ce qu’il faut savoir sur Axel.', action: 'Ajouter' },
  { icon: 'messages-square', title: 'Aucun échange sur ce sujet.', text: 'Posez la question, quelqu’un a sûrement vécu la même chose.', action: 'Poser une question' },
  { icon: 'circle-check', title: 'C’est noté pour aujourd’hui.', text: 'Merci, Nadia.', action: null },
];
