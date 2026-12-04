// Access journal lines (SPEC §4.11, generated data G11), copied from
// app/backend/CareBridgeApi/Seed/generated/personas.json → accessJournal (Source = GENERATED).
// The contract has no access-journal route yet; the backend seeds the same lines in its database.
export interface AccessLine {
  id: string;
  childId: string;
  action: 'brief_updated' | 'brief_viewed' | 'file_viewed' | 'episode_added' | 'feedback_viewed';
  actor: string;
  actorRole: string;
  avatarSeed: string;
  text: string;
  /** Local date-time (demo clock). */
  at: string;
}

export const ACCESS_JOURNAL: AccessLine[] = [
  { id: 'A1', childId: 'J067', action: 'brief_updated', actor: "Relais", actorRole: "Résumé automatique", avatarSeed: 'Relais', text: "Relais a mis à jour le résumé d’Axel.", at: '2026-06-30T06:00:00' },
  { id: 'A2', childId: 'J067', action: 'brief_viewed', actor: "Karim", actorRole: "Chauffeur du taxi collectif", avatarSeed: 'karim', text: "Karim a consulté le résumé d’Axel.", at: '2026-06-30T07:42:00' },
  { id: 'A3', childId: 'J067', action: 'file_viewed', actor: "Valérie", actorRole: "Éducatrice spécialisée, référente", avatarSeed: 'valerie', text: "Valérie a consulté le dossier d’Axel.", at: '2026-06-30T09:05:00' },
  { id: 'A4', childId: 'J067', action: 'episode_added', actor: "Olivier", actorRole: "Moniteur-éducateur", avatarSeed: 'P19', text: "Olivier a ajouté un épisode au journal d’Axel.", at: '2026-06-30T12:31:00' },
  { id: 'A5', childId: 'J067', action: 'feedback_viewed', actor: "Valérie", actorRole: "Éducatrice spécialisée, référente", avatarSeed: 'valerie', text: "Valérie a lu votre retour du soir.", at: '2026-06-29T08:50:00' },
  { id: 'A6', childId: 'J067', action: 'brief_viewed', actor: "Karim", actorRole: "Chauffeur du taxi collectif", avatarSeed: 'karim', text: "Karim a consulté le résumé d’Axel.", at: '2026-06-29T07:40:00' },
  { id: 'A7', childId: 'J067', action: 'file_viewed', actor: "Céline", actorRole: "Psychologue", avatarSeed: 'P34', text: "Céline, psychologue, a consulté le dossier d’Axel.", at: '2026-06-26T14:20:00' },
];
