// French copy of a forum thread (SPEC §4.8). The feature worker owns and extends it.
export const POST_COPY = {
  pageTitle: 'Échange',
  title: 'Échange',
  lead: (id: string) => `Échange n° ${id}`,
  note: 'La question, les réponses et le bouton « Ça m’a aidé » arrivent ici.',
  back: 'Retour à l’entraide',
} as const;
