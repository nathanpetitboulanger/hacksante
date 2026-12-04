// French copy of Aujourd'hui (SPEC §7.7). The feature worker owns and extends it.
export const TODAY_COPY = {
  pageTitle: 'Aujourd’hui',
  greeting: (hello: string, persona: string) => `${hello} ${persona}.`,
  lead: (child: string) => `Voici la journée de ${child}.`,
  eveningCta: 'Comment s’est passée sa journée ? (30 secondes)',
  note: 'Les 5 choses à savoir, sa journée moment par moment et le retour du soir arrivent ici.',
} as const;
