// DEV FIXTURE (SPEC §8.1 rule 3): used by withFixture() only when the API is missing.
// Remove at integration (I1). Children come from the Excel `jeunes` sheet (ids, first
// names, sex, age at 01/09/2025, unit, last episode); personas follow SPEC §1.4 / G1.
import { ChildSummaryDto, PersonaDto, SessionDto, SettingsDto } from '../../core/api/models';

export const PERSONAS_FIXTURE: PersonaDto[] = [
  {
    id: 'nadia',
    firstName: 'Nadia',
    roleLabel: 'Maman d’Axel',
    tagline: 'Je veux savoir comment s’est passée sa journée, et quoi faire ce soir.',
    audience: 'parent',
    trainingLevel: 'novice',
    avatarSeed: 'nadia',
    childCount: 1,
  },
  {
    id: 'karim',
    firstName: 'Karim',
    roleLabel: 'Chauffeur du taxi collectif',
    tagline: 'Je conduis quatre enfants matin et soir. Je veux savoir l’essentiel.',
    audience: 'transport',
    trainingLevel: 'novice',
    avatarSeed: 'karim',
    childCount: 4,
  },
  {
    id: 'valerie',
    firstName: 'Valérie',
    roleLabel: 'Éducatrice spécialisée, référente',
    tagline: 'Je suis la référente de sept enfants aux Sources.',
    audience: 'referent',
    trainingLevel: 'expert',
    avatarSeed: 'P10',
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
  ...child('J067', 'Axel', 'G', 7, 7, '2026-06-30'),
  todayLevel: 'tension',
  todayReason: 'Un moment de tension ce midi, apaisé en 3 minutes.',
};

const settings = (trainingLevel: 'novice' | 'expert'): SettingsDto => ({
  trainingLevel,
  largeText: false,
  reducedMotion: false,
  legibleFont: false,
  consents: { audio: false, location: false, shareCircle: false, imageRights: false },
});

export const SESSIONS_FIXTURE: Record<string, SessionDto> = {
  nadia: { persona: PERSONAS_FIXTURE[0], settings: settings('novice'), children: [AXEL], defaultChildId: 'J067' },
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
