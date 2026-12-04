// French copy of the Entraide feed (SPEC §4.8, §7.6, §7.7). Shared bits used by the
// post page and the composer live here too (badges, moderation notice).
import { AuthorBadge, ForumSort } from '../../core/api/models';

import { NNBSP } from '../../core/fr';

export const FORUM_COPY = {
  pageTitle: 'Entraide',
  title: 'Entraide',
  lead: 'Vous n’êtes pas seul·e.',
  ask: 'Poser une question',
  askShort: 'Question',
  searchLabel: 'Chercher dans l’entraide',
  searchPlaceholder: 'Coucher, cantine, remplaçant…',
  searchClear: 'Effacer la recherche',
  sortLabel: 'Trier les échanges',
  topicsLabel: 'Thèmes',
  allTopics: 'Tout',
  sorts: {
    foryou: 'Pour vous',
    top: 'Les plus utiles',
    recent: 'Récents',
  } satisfies Record<ForumSort, string>,
  sortHint: {
    foryou: (name: string) => `Choisis pour ${name}, d’après ses moments difficiles.`,
    top: () => 'Les réponses qui ont le plus aidé d’autres familles.',
    recent: () => 'Les derniers échanges, du plus récent au plus ancien.',
  } satisfies Record<ForumSort, (name: string) => string>,
  forYou: 'Pour vous',
  bestReply: 'Réponse la plus utile',
  validated: 'Validé par un·e professionnel·le',
  fromDataset: 'Issu du jeu de données',
  fromDatasetHint: 'Construit à partir des situations réelles (anonymisées) du jeu de données.',
  replies: (n: number) => (n === 0 ? 'Pas encore de réponse' : n === 1 ? '1 réponse' : `${n} réponses`),
  likeAria: 'Ça m’a aidé',
  count: (n: number) => (n === 0 ? 'Aucun échange' : n === 1 ? '1 échange' : `${n} échanges`),
  emptyTitle: 'Aucun échange sur ce sujet.',
  emptyText: 'Posez la question, quelqu’un a sûrement vécu la même chose.',
  emptyAction: 'Poser la question',
  emptySearchFor: (q: string) => `Rien pour «${NNBSP}${q}${NNBSP}».`,
  aside: {
    askTitle: `Une question vous trotte dans la tête${NNBSP}?`,
    askText: 'D’autres parents et des professionnel·les vous répondent. Souvent dans la soirée.',
    sourceTitle: 'D’où viennent ces réponses',
    sourceText: `Les conseils des professionnel·les s’appuient sur les situations réelles du jeu de données${NNBSP}: ce qui a apaisé, et combien de fois.`,
  },
  likeError: `Votre «${NNBSP}Ça m’a aidé${NNBSP}» n’est pas passé. Réessayez dans un instant.`,
} as const;

/** Moderation notice shown on the composer and the reply box (SPEC §4.8). */
export const MODERATION_NOTICE = 'Pas de nom, pas de détail qui permette de reconnaître un enfant.';

/** Author badges (SPEC §4.8): word + icon + tone, never colour alone. */
export const BADGES: Record<AuthorBadge, { label: string; icon: string; tone: 'accent' | 'neutral' | 'calm' | 'watch' }> = {
  parent: { label: 'Parent', icon: 'heart', tone: 'accent' },
  pro: { label: 'Professionnel·le', icon: 'badge-check', tone: 'neutral' },
  ancien: { label: 'Ancien jeune', icon: 'sprout', tone: 'calm' },
  'equipe-relais': { label: 'Équipe Relais', icon: 'sparkles', tone: 'neutral' },
};

/** "6-10" → "6 à 10 ans". */
export const ageBandLabel = (band: string): string => {
  const [a, b] = band.split('-');
  return b ? `${a} à ${b} ans` : `${band} ans`;
};
