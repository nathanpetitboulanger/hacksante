// French copy of Aujourd'hui (SPEC §4.2, §4.5, §7.7). Typography: ’ « » and narrow spaces via core/fr.ts.
import { NNBSP, de, plural } from '../../core/fr';

export const TODAY_COPY = {
  pageTitle: 'Aujourd’hui',
  greeting: (hello: string, persona: string) => `${hello} ${persona}.`,
  lead: (child: string) => `Voici la journée ${de(child)}.`,
  leadNoChild: 'Choisissez un enfant pour voir sa journée.',

  // "Aujourd'hui au DITEP"
  ditepTitle: 'Aujourd’hui au DITEP',
  ditepInformed: 'Le DITEP vous en informe ici.',
  ditepQuiet: (child: string) => `Rien de particulier signalé aujourd’hui pour ${child}.`,
  ditepQuietSub: 'L’équipe n’a noté aucun moment difficile.',
  ditepClosed: (reason: string) => `Pas de DITEP aujourd’hui : ${reason}.`,
  atHomeTitle: 'Aujourd’hui à la maison',
  // Episodes noted outside the DITEP journal today (Veille, Après, family): "Ce soir à la maison"
  elsewhereTitle: (when: string, place: string) => `${when} ${place}`,
  elsewhereFallback: 'Aujourd’hui, hors du DITEP',
  elsewhereSource: { APP: 'Noté avec Relais', FAMILLE: 'Noté par la famille', EXCEL: 'Noté par le DITEP' } as const,

  // Sa journée
  dayTitle: 'Sa journée',
  dayHint: 'Touchez un moment pour comprendre.',
  dayHintShort: 'Touchez un moment',
  daySensitive: (slot: string) => `${slot}${NNBSP}: moment sensible`,
  dayClosedChip: (reason: string) => reason,
  legend: ['Plutôt serein', 'À surveiller', 'Moment sensible'] as const,
  legendTired: 'Fatigue notée',
  tiredNote: (slots: string) => `Fatigue notée ce soir${NNBSP}: ${slots}.`,
  where: { ditep: 'Au DITEP', home: 'À la maison', transport: 'En trajet' } as const,
  slotReasonsTitle: 'Pourquoi ce moment',
  slotNoReason: 'Rien de particulier n’a été noté à ce moment-là.',
  slotEpisodesTitle: 'Aujourd’hui à ce moment',
  slotTired: 'Vous avez noté de la fatigue à ce moment.',
  slotLow: 'Vous avez noté un coup de mou à ce moment.',
  slotTipTitle: 'Un conseil',
  slotTipCalm: 'Un moment plutôt serein. Gardez les repères habituels.',
  slotTipBefore: (action: string) => `Avant ce moment${NNBSP}: ${action}`,

  // Les 5 choses à savoir
  briefTitle: (n: number, child: string) => `Les ${n} choses à savoir sur ${child}`,
  briefRead: (minutes: number) => `Lecture${NNBSP}: ${minutes}${NNBSP}min`,
  briefListenWhat: 'les choses à savoir',
  briefNew: 'Nouveau · pas encore dans son dossier',
  briefSay: 'À lui dire',
  briefWords: 'En ses mots',
  briefVigilance: 'Vigilance',
  briefWhoToCall: 'Qui appeler',
  briefEvidenceSource: (episodes: number, feedbacks: number) =>
    feedbacks > 0
      ? `son dossier, ${plural(episodes, 'épisode')} et ${plural(feedbacks, 'retour')} du soir`
      : `son dossier et ${plural(episodes, 'épisode')}`,
  briefAiNote: (episodes: number, feedbacks: number) =>
    `Résumé généré par IA à partir du dossier${feedbacks > 0 ? ',' : ' et'} de ${plural(episodes, 'épisode')}${
      feedbacks > 0 ? ` et de ${plural(feedbacks, 'retour')} du soir` : ''
    } · mis à jour ce matin · à vérifier avec l’équipe`,
  briefTransportNote: 'L’essentiel pour le trajet. Le reste du dossier reste confidentiel.',
  briefError: 'Le résumé n’a pas pu se charger.',

  // Tip
  tipTitle: 'Le conseil du jour',

  // Evening CTA
  eveningEyebrow: 'Retour du soir',
  eveningCta: 'Comment s’est passée sa journée ?',
  eveningCtaTime: '30 secondes',
  eveningDone: (persona: string) => `C’est noté pour aujourd’hui. Merci, ${persona}.`,
  eveningDoneSub: 'Vous pouvez encore modifier votre retour.',

  // Shortcuts
  shortcutsTitle: 'Raccourcis',
  shortcuts: [
    { link: '/veille', icon: 'audio-waveform', title: 'Veille', text: 'Relais veille et prévient vos proches.' },
    { link: '/carte', icon: 'map', title: 'Carte', text: 'Où et quand c’est plus difficile.' },
  ],

  // « Je veux de l’aide » (phone only): calls the first contact of « Qui appeler » directly
  helpCta: 'Je veux de l’aide',
  helpCall: 'Un assistant vous répond tout de suite',
  helpAria: 'Je veux de l’aide : un assistant vous répond et prévient un accompagnateur',

  // Partager le résumé (P2-2): a short, minimised summary for a summer or stand-in caregiver
  shareCta: 'Partager le résumé',
  shareCtaSub: (child: string) => `Pour la personne qui garde ${child} quelques jours`,
  shareTitle: 'Partager le résumé',
  shareLead: (child: string) =>
    `Pour la personne qui garde ${child} quelques jours${NNBSP}: l’essentiel, en mots simples.`,
  sharePreview: 'Ce que la personne verra',
  shareHeading: (child: string) => `${child}, l’essentiel`,
  shareSay: 'À lui dire',
  shareCall: 'Qui appeler',
  shareLinkLabel: 'Le lien à envoyer',
  shareCopy: 'Copier le lien',
  shareCopied: 'Lien copié. Vous pouvez le coller dans un message.',
  shareCopyFailed: 'La copie n’a pas marché. Le lien est sélectionné : copiez-le à la main.',
  shareQr: 'Ou faites scanner ce code',
  shareQrAria: (link: string) => `Code QR du lien ${link}`,
  shareValid: (until: string) => `Valable 7 jours, jusqu’au ${until}`,
  sharePrivacy: 'Ce lien ne montre ni diagnostic ni histoire familiale.',
  shareDemo: 'Démonstration : le lien n’ouvre rien pour l’instant.',
  shareEmpty: 'Le résumé n’est pas encore prêt. Réessayez dans un instant.',

  retry: 'Réessayer',
  loadError: 'Connexion difficile. On réessaie.',
} as const;
