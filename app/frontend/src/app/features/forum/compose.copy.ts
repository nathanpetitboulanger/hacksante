// French copy of the composer (SPEC §4.8, §7.7).
import { NNBSP } from '../../core/fr';

export const COMPOSE_COPY = {
  pageTitle: 'Nouvelle question',
  back: 'Retour à l’entraide',
  title: 'Poser une question',
  lead: 'D’autres parents et des professionnel·les vous répondent.',
  topicLabel: 'Le thème',
  titleLabel: 'Votre question en une phrase',
  titleHint: `Par exemple${NNBSP}: «${NNBSP}Le coucher, chaque soir une bataille${NNBSP}»`,
  bodyLabel: 'Racontez la situation',
  bodyHint: 'Quand ça arrive, ce que vous avez déjà essayé, ce qui vous inquiète.',
  bodyPlaceholder: 'Le soir, au moment de…',
  postedAs: (name: string) => `Publié en tant que ${name}.`,
  publish: 'Publier ma question',
  publishing: 'Publication…',
  cancel: 'Annuler',
  published: 'C’est publié. Vous serez prévenu·e des réponses.',
  errors: {
    topic: 'Choisissez un thème.',
    title: 'Donnez un titre à votre question.',
    body: 'Écrivez quelques mots sur la situation.',
    generic: 'La question n’est pas partie. Réessayez dans un instant.',
  },
  counter: (n: number, max: number) => `${n} / ${max}`,
} as const;
