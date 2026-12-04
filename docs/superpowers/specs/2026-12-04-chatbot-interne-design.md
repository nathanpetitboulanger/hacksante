# Chatbot interne (bouton 💬 sur tous les écrans) — design court

**Date :** 2026-12-04 · **Taille :** petite fonctionnalité · **Approuvé par :** Gabriel (« implement your proposals »)
**Dépend de :** `2026-12-04-aide-vocale-ia-design.md` (modèle local, garde-fous, saisie vocale).

## Intention
Pouvoir parler librement à un assistant depuis n’importe quel écran, à l’écrit ou à la voix, pour poser des questions
sur l’enfant ou sur l’app, sans passer par une demande d’aide.

## Objectifs / non-objectifs
- **Bouton** rond 💬 (icône `message-circle`) en bas à droite de tous les écrans de l’app ; sur téléphone, au-dessus
  de la barre du bas. **Masqué** sur `/bienvenue` et `/aide` (qui a son propre assistant).
- **Panneau** : feuille du bas sur téléphone, panneau latéral sur ordinateur (`ui-sheet` existant). Conversation en
  bulles, champ « Écrire un message… », bouton 🎤 (parole → texte dans le champ, envoi à la fin de la phrase),
  bouton ➤ envoyer, 🔊 sur chaque réponse pour l’écouter. Étiquette « Assistant IA · peut se tromper ».
- **Non-objectifs :** pas de notification, pas de demande d’aide, pas d’historique conservé, pas de lecture à voix
  haute automatique.

## Approches
1. **Réutiliser l’assistant de l’aide (retenue)** : même modèle local `qwen2.5:3b` via Ollama, même client
   `IChatModel`, mêmes garde-fous (`HelpGuards`), un prompt système différent (conversation libre). Rien de nouveau à
   installer.
2. Un second modèle dédié : inutile, plus lourd en mémoire.
3. Chatbot entièrement scripté : ne permet pas la conversation libre demandée.

## Décisions
- **Ce qu’il sait :** le résumé de l’enfant **sélectionné tel que la persona courante le voit** (`IBriefService`) ;
  Karim n’a que sa vue réduite. Il peut aussi expliquer les écrans de l’app (liste courte des onglets dans le prompt).
- **Route :** `POST /api/children/{id}/chat` body `{ messages: [{ role, text }] }` (≤ 30 tours, ≤ 1000 caractères
  chacun, dernier = `user`) → `{ reply, mode: 'ai' | 'scripted' | 'safety' }` ; 403 si l’enfant n’est pas visible.
- **Garde-fous :** mot de danger → réponse fixe sans appeler le modèle :
  « Si quelqu’un est en danger, appuyez sur « Je veux de l’aide » ou appelez le 15, le 17 ou le 112. » ;
  réponse contenant un mot « À éviter » de l’enfant → réponse scriptée ; réponses coupées à 4 phrases ; délai 20 s
  puis réponse scriptée « Je ne peux pas répondre pour l’instant. Réessayez dans un moment. » ; `Assistant:Enabled`
  faux → réponse scriptée.
- **Confidentialité :** conversation en mémoire dans le panneau seulement, effacée à la fermeture et au changement de
  profil ou d’enfant ; rien en base ni dans les logs.
- **Voix :** `VoiceInputService` (tâche 5 du plan d’aide) ; bouton 🎤 masqué si non pris en charge ; 🔊 via
  `SpeechService.speak(text, id)`.

## Vérification
Tests back-end (danger, « À éviter », repli, 403, vue réduite de Karim dans le prompt) ; `ng build` ; navigateur à
390 px et 1440 px : bouton visible partout sauf `/bienvenue` et `/aide`, question écrite → réponse, 🎤 (si dispo),
🔊, fermeture efface la conversation, 0 erreur console.
