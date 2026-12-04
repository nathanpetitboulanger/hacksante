// DEV FIXTURE (SPEC §8.1 rule 3): used by withFixture() only when the API is missing.
// Remove at integration (I1). Children come from the Excel `jeunes` sheet (ids, first
// names, sex, age at 01/09/2025, unit, last episode); personas mirror Seed/generated/personas.json (G1).
import { ChildSummaryDto, PersonaDto, SessionDto, SettingsDto } from '../../core/api/models';

export const PERSONAS_FIXTURE: PersonaDto[] = [
  {
    id: 'nadia',
    firstName: 'Nadia',
    roleLabel: 'Maman d’Axel',
    tagline: 'Je veux comprendre ses journées et savoir quoi faire quand ça monte.',
    audience: 'parent',
    trainingLevel: 'novice',
    avatarSeed: 'nadia',
    childCount: 1,
  },
  {
    id: 'karim',
    firstName: 'Karim',
    roleLabel: 'Chauffeur du taxi collectif',
    tagline: 'Chaque matin, je conduis quatre enfants. L’essentiel me suffit.',
    audience: 'transport',
    trainingLevel: 'novice',
    avatarSeed: 'karim',
    childCount: 4,
  },
  {
    id: 'valerie',
    firstName: 'Valérie',
    roleLabel: 'Éducatrice spécialisée, référente',
    tagline: 'Je suis référente de sept enfants. Je partage ce que je sais avec ceux qui prennent le relais.',
    audience: 'referent',
    trainingLevel: 'expert',
    avatarSeed: 'valerie',
    childCount: 7,
  },
];

const child = (
  id: string,
  firstName: string,
  sex: 'G' | 'F',
  age: number,
  episodes30d: number,
  lastEpisodeOn?: string,
): ChildSummaryDto => ({
  id,
  firstName,
  sex,
  age,
  unitName: 'Les Sources',
  avatarSeed: id,
  todayLevel: 'calm',
  episodes30d,
  lastEpisodeOn,
});

const AXEL: ChildSummaryDto = {
  ...child('J067', 'Axel', 'G', 7, 12, '2026-06-30'),
  todayLevel: 'tension',
  todayReason: 'Un moment de tension ce midi, apaisé en 3 minutes.',
};

const settings = (trainingLevel: 'novice' | 'expert', imageRights = false): SettingsDto => ({
  trainingLevel,
  largeText: false,
  reducedMotion: false,
  legibleFont: false,
  consents: { audio: false, location: false, shareCircle: false, imageRights },
});

export const SESSIONS_FIXTURE: Record<string, SessionDto> = {
  nadia: { persona: PERSONAS_FIXTURE[0], settings: settings('novice', true), children: [AXEL], defaultChildId: 'J067' },
  karim: {
    persona: PERSONAS_FIXTURE[1],
    settings: settings('novice'),
    children: [
      AXEL,
      child('J043', 'Marius', 'G', 6, 0, '2025-11-21'),
      child('J060', 'Mamadou', 'G', 10, 0, '2026-05-05'),
      child('J059', 'Zoé', 'F', 7, 1, '2026-06-04'),
    ],
    defaultChildId: 'J067',
  },
  valerie: {
    persona: PERSONAS_FIXTURE[2],
    settings: settings('expert'),
    children: [
      AXEL,
      child('J004', 'Jessica', 'F', 11, 0, '2026-03-10'),
      child('J005', 'Camille', 'F', 7, 0, '2026-04-10'),
      child('J015', 'Samuel', 'G', 7, 1, '2026-06-05'),
      child('J016', 'Maïwenn', 'F', 10, 2, '2026-06-09'),
      child('J037', 'Jason', 'G', 7, 0, '2026-04-17'),
      child('J064', 'Soan', 'G', 11, 1, '2026-06-10'),
    ],
    defaultChildId: 'J067',
  },
};
