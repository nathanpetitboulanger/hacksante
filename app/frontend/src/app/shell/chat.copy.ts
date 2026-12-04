/** Chatbot interne (bouton 💬) — French copy. */
export const CHAT_COPY = {
  open: 'Ouvrir l’assistant',
  title: 'Assistant',
  label: 'Assistant IA · peut se tromper',
  intro: (name: string) => `Posez une question sur ${name} ou sur l’app, à l’écrit ou à la voix.`,
  placeholder: 'Écrire un message…',
  field: 'Votre message',
  send: 'Envoyer',
  speak: 'Parler',
  stopListening: 'Arrêter l’écoute',
  listening: 'Je vous écoute…',
  thinking: 'L’assistant réfléchit…',
  listen: 'Écouter la réponse',
  you: 'Vous',
  assistant: 'Assistant',
  tooLong: 'Message trop long : 1000 caractères au plus.',
  failed: 'L’assistant ne répond pas. Vérifiez la connexion et réessayez.',
} as const;
