// French copy of Suivi (SPEC §4.7). The feature worker owns and extends it.
export type FollowTab = 'resume' | 'histoire' | 'rythme' | 'memoire' | 'dossier';

export const FOLLOW_COPY = {
  pageTitle: 'Suivi',
  title: 'Suivi',
  lead: (child: string) => `Le profil de ${child}, son histoire et son rythme.`,
  tabsLabel: 'Sections du suivi',
  tabs: [
    { value: 'resume', label: 'Résumé' },
    { value: 'histoire', label: 'Histoire' },
    { value: 'rythme', label: 'Rythme' },
    { value: 'memoire', label: 'Mémoire' },
    { value: 'dossier', label: 'Dossier' },
  ] as { value: FollowTab; label: string }[],
  note: (tab: string) => `La section « ${tab} » arrive ici.`,
} as const;
