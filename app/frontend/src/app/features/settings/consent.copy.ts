// French copy of the three consents (SPEC §4.11), shared by the consent sheet (/bienvenue)
// and Réglages. Keys match ConsentsDto.
export const CONSENT_ITEMS = [
  {
    key: 'audio',
    icon: 'mic',
    title: 'Enregistrement audio pendant une crise',
    text: 'Seulement quand la Veille est allumée. Le son reste sur votre téléphone.',
  },
  {
    key: 'location',
    icon: 'map-pin',
    title: 'Position pendant une crise',
    text: 'Pour retrouver où cela s’est passé, sur votre carte à vous.',
  },
  {
    key: 'shareCircle',
    icon: 'users-round',
    title: 'Prévenir mon cercle',
    text: 'Les proches que vous choisissez sont prévenus si une crise commence.',
  },
] as const;

export type ConsentKey = (typeof CONSENT_ITEMS)[number]['key'];
