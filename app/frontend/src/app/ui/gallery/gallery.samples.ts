// Sample data for the /ui gallery only, taken from Axel's Excel pattern (SPEC §1.4).
import { DaySlotDto, EpisodeDto, HeatmapCellDto, Level, SlotId } from '../../core/api/models';
import { BarItem } from '../bar-list.component';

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

export const SAMPLE_DAY: DaySlotDto[] = [
  slot('S1', 'Au lever', '07:00', '08:30', 'calm', 'home'),
  slot('S2', 'À l’arrivée, le matin', '08:30', '09:15', 'calm', 'transport'),
  slot('S3', 'Le matin, en classe', '09:15', '12:00', 'watch', 'ditep'),
  slot('S4', 'À midi', '12:00', '13:30', 'tension', 'ditep', [EPISODE_1213]),
  slot('S5', 'L’après-midi', '13:30', '16:00', 'watch', 'ditep'),
  slot('S6', 'Au goûter, au retour', '16:00', '17:00', 'calm', 'transport'),
  slot('S7', 'En soirée', '17:00', '20:30', 'calm', 'home'),
  slot('S8', 'Au coucher', '20:30', '22:30', 'watch', 'home'),
  slot('S9', 'La nuit', '22:30', '07:00', 'calm', 'home'),
];

export const SAMPLE_HEATMAP: HeatmapCellDto[] = [
  { weekday: 5, slot: 'S3', count: 4, brokeOut: 2 },
  { weekday: 5, slot: 'S4', count: 3, brokeOut: 1 },
  { weekday: 2, slot: 'S4', count: 2, brokeOut: 0 },
  { weekday: 1, slot: 'S4', count: 1, brokeOut: 0 },
  { weekday: 4, slot: 'S4', count: 2, brokeOut: 1 },
  { weekday: 3, slot: 'S3', count: 1, brokeOut: 1 },
  { weekday: 1, slot: 'S5', count: 1, brokeOut: 0 },
];

export const SAMPLE_BARS: BarItem[] = [
  { label: 'Lui montrer la suite du programme', value: 3, of: 3, tone: 'calm', icon: 'list-checks', tag: 'Dans son dossier', tagTone: 'calm' },
  { label: 'Prendre de la distance', value: 2, of: 2, tone: 'calm', icon: 'move-horizontal' },
  { label: 'Écouter et reformuler', value: 4, of: 6, tone: 'calm', icon: 'ear' },
  { label: 'Passer le relais à un adulte qu’il connaît', value: 2, of: 4, tone: 'watch', icon: 'users' },
];

export const SAMPLE_TRIGGERS: BarItem[] = [
  { label: 'Son adulte habituel est absent ou remplacé', value: 7, valueLabel: '7 épisodes', tone: 'tension', tag: 'Nouveau', tagTone: 'accent' },
  { label: 'Une séparation, un départ', value: 4, valueLabel: '4 épisodes', tone: 'watch' },
  { label: 'Le retour du week-end', value: 3, valueLabel: '3 épisodes', tone: 'watch' },
];
