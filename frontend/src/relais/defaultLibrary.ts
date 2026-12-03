// Last-resort guidance library (docs/01-product.md §6) used only when neither the API nor the
// offline cache can provide one (first launch offline). "Contenu à valider".
const all = ['4-6', '7-10', '11-14', '15-18'];
const c = (
  key: string,
  text: string,
  icon: string,
  levels: string[],
  extra: Partial<{ lien: string; age_bands: string[]; settings: string[]; tags: string[]; conflicts_with: string[]; weight: number; subline: string }> = {},
) => ({
  key,
  text,
  icon,
  levels,
  lien: 'any',
  age_bands: all,
  settings: ['any'],
  tags: [] as string[],
  conflicts_with: [] as string[],
  source: 'terrain',
  status: 'validated',
  weight: 1,
  ...extra,
});

export const DEFAULT_LIBRARY = [
  c('pull_over', 'Annoncez calmement que vous allez vous arrêter, puis garez-vous.', '🚐', ['yellow', 'orange', 'red'], { settings: ['transport'], tags: ['safety'] }),
  c('lower_voice', 'Baissez la voix. Parlez lentement.', '🔉', ['yellow', 'orange'], { weight: 3 }),
  c('offer_choice', 'Proposez un choix simple : casque ou fenêtre ?', '🤲', ['yellow']),
  c('reduce_noise', 'Réduisez le bruit et la lumière si possible.', '🔅', ['yellow', 'orange']),
  c('short_sentence', 'Une phrase courte. Puis silence. Attendez.', '🤫', ['orange'], { lien: 'yes', weight: 2 }),
  c('no_anger', 'Ne répondez pas à la colère par la colère.', '🧊', ['orange']),
  c('hands_visible', 'Gardez vos mains visibles, pas de geste brusque.', '✋', ['orange'], { tags: ['safety'] }),
  c('stop_talking', 'Arrêtez de parler. Restez présent, à distance.', '🧍', ['orange', 'red'], { lien: 'no', tags: ['safety'], weight: 2 }),
  c('protect', 'Protégez-vous et les autres. Laissez une sortie.', '🛡', ['red'], { tags: ['safety'], weight: 3 }),
  c('call_emergency', 'Appelez le 15 (ou 17 / 112) si danger immédiat.', '🚨', ['red'], { tags: ['safety'], weight: 2 }),
  c('no_restraint', 'Pas de contention physique. Distance et sécurité.', '↔️', ['red', 'orange'], { age_bands: ['11-14', '15-18'], tags: ['safety'] }),
  c('call_referent', "Appelez le référent d'astreinte.", '📞', ['yellow', 'orange', 'red'], { tags: ['safety'], weight: 0.5 }),
  c('adult_breathe', 'Vous faites bien. Respirez avec le téléphone.', '🌬', ['yellow', 'orange', 'red'], { tags: ['adult_care'] }),
];
