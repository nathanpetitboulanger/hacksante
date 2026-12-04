# « Je veux de l’aide » : assistant vocal IA + accompagnateur prévenu — design

**Date :** 2026-12-04 · **Taille :** projet · **Demandé par :** Gabriel · **Branche :** `feat/final-app`
**Remplace le comportement de :** `2026-12-04-bouton-appeler-quelquun-design.md` (Révision 1 : appel `tel:` direct).

## Intention
Quand un adulte seul avec l’enfant appuie sur « Je veux de l’aide », il ne doit pas attendre dans le vide :
une voix lui répond tout de suite (un assistant IA qui connaît l’enfant), pendant qu’un accompagnateur humain est
prévenu et le rappelle. L’IA fait patienter et guide ; l’humain reste celui qui aide et décide.

## Objectifs
- Un appui sur « Je veux de l’aide » (Aujourd’hui, téléphone) ouvre un écran d’aide qui, **en même temps** :
  1. crée une demande d’aide et **prévient tous les proches de l’enfant qui utilisent l’app** (le cercle de l’enfant,
     sauf la personne qui demande), par une **notification push** sur leur appareil ;
  2. démarre une **conversation vocale** avec l’assistant : il parle en premier, écoute, répond à voix haute.
- **Tout le monde** peut utiliser le bouton (Nadia, Karim, Valérie ; décision de Gabriel).
- Chaque proche prévenu reçoit une notification push ; en l’ouvrant (ou depuis un bandeau sur son Aujourd’hui) il
  voit la demande, peut rappeler et signaler « Je rappelle » ; l’écran de la personne affiche alors
  « Un accompagnateur a vu votre demande ». Le premier qui répond suffit.
- L’assistant s’appuie sur ce que l’app sait déjà de l’enfant (le résumé « Les choses à savoir » visible par la
  personne qui appelle), en phrases courtes et calmes.

## Non-objectifs
- Pas de vrai appel téléphonique ni SMS. (Les notifications push sont en Web Push standard, sans service tiers
  payant.)
- Pas d’enregistrement ni de stockage de la conversation (voir Contraintes).
- Pas de changement de la barre du bas, de « Ça monte », de la Veille.

## Anti-objectifs (échec même si ça « marche »)
- L’IA pose un diagnostic, décide à la place de l’adulte, ou se présente comme un humain.
- L’IA dit qu’elle appelle les secours (Relais « n’appelle jamais les secours à votre place »).
- Le nom de la personne prévenue apparaît à l’écran de celui qui demande de l’aide (demande de Gabriel :
  « on dit pas qui on appelle » ; on dit « un accompagnateur »).
- La démo casse sans réseau ou sans modèle local lancé.
- L’IA voit plus que ce que la personne a le droit de voir (Karim, chauffeur, a un résumé réduit à 3 points).

## Contraintes
- Garde-fous du projet (`docs/SPEC.md`) : pas de diagnostic automatisé, pas de décision substituée, toute sortie IA
  étiquetée ; « Une IA utile doit éclairer la décision humaine, jamais la remplacer ». Données fictives.
- Le SPEC dit l’IA « simulée, jamais requise pour la démo », un vrai LLM étant un extra derrière un drapeau : la
  version IA est donc **derrière une configuration**, avec un **repli scripté automatique**.
- **Pas de clé API** (Gabriel n’en a pas) : le modèle est **local**, servi par **Ollama** sur la machine du serveur
  (`http://localhost:11434`), appelé par le back-end C# .NET 8 en HTTP (`HttpClient`, API `/api/chat` d’Ollama, sans
  nouvelle bibliothèque). Le front ne parle jamais au modèle.
- Machine de dev : 16 Go de RAM, 8 cœurs, pas de carte graphique dédiée → petit modèle sur processeur. Le serveur
  déployé ne fera probablement pas tourner de modèle : en production, mode scripté.
- Gel des fonctionnalités à 13:00 (STATUS.md) : travail local sur la branche, déploiement = décision de l’équipe.
- Pas de test runner front ; back-end : xUnit (`CareBridgeApi.Tests`, 65 tests).
- **Web Push** : il faut un service worker (le `sw.js` existant, enregistré **seulement en build de production** :
  `core/pwa.ts`), l’autorisation de notifier, et des clés VAPID côté serveur. Sur iPhone, le push web ne marche que
  si l’app est **ajoutée à l’écran d’accueil** (iOS 16.4+). Une souscription est liée à un navigateur : pour la démo il
  faut **deux appareils ou deux navigateurs** (Nadia ici, Valérie là). Envoi côté serveur via une bibliothèque NuGet
  Web Push (chiffrement + VAPID), clés dans la configuration (jamais dans le dépôt).

## Approches considérées
1. **IA réelle à la voix (retenue).** Voix du navigateur (reconnaissance + synthèse vocale) ; le back-end appelle
   un petit modèle local (Ollama) avec le résumé de l’enfant ; proches prévenus par push ; repli scripté sans
   modèle/réseau. Coût : Ollama à installer sur la machine ; réponses moins fiables qu’un grand modèle ; reconnaissance vocale fiable sur Chrome Android, moins sur iPhone (d’où le champ
   texte).
2. Assistant scripté sans IA : sûr et hors ligne, mais ne comprend pas ce qu’on lui dit. Gardé comme **repli** de (1).
3. Vrais appels téléphoniques via un service de téléphonie : le plus réaliste, mais service payant, numéros, trop
   lourd et contraire au gel.

## Décisions
### Parcours
- Aujourd’hui (téléphone) : « Je veux de l’aide / Appeler un accompagnateur » devient un lien vers **`/aide`**
  (plus de `tel:` direct ; état grisé pendant le chargement inchangé).
- `/aide` : écran plein, calme. En haut : statut de la demande (« Un accompagnateur est prévenu » →
  « Un accompagnateur a vu votre demande, il vous rappelle »). Au centre : la conversation (bulles). En bas :
  gros bouton micro (« Parler »), champ texte « Écrire » (toujours présent), **15 · 17 · 112** toujours visibles
  (composant `EmergencyButtonsComponent` existant), « Terminer ».
  *Choix du builder :* un petit lien « Appeler un accompagnateur maintenant » (`tel:` du premier contact, sans nom)
  reste disponible sur `/aide`, pour ne jamais bloquer l’accès direct à un humain.
- Personne à prévenir (aucun proche n’utilise l’app) : `/aide` fonctionne quand même ; statut honnête
  « Aucun accompagnateur n’a pu être prévenu », le lien d’appel direct mis en avant, urgences visibles (choix du
  builder). Le statut dit « Un accompagnateur est prévenu » dès qu’au moins un proche utilise l’app (il recevra le
  push s’il est abonné, sinon le bandeau à sa prochaine ouverture).
- **Téléphone hors ligne** (serveur injoignable) : `/aide` s’ouvre quand même, avec un message « L’assistant n’est pas
  joignable », 15 · 17 · 112 et le lien d’appel direct ; pas de fausse conversation (choix du builder).

### Voix
- Écoute : `SpeechRecognition` / `webkitSpeechRecognition`, `lang = 'fr-FR'`, un énoncé par appui (appui = parler,
  fin de phrase = envoi). Non disponible ou micro refusé → le bouton micro est masqué, le champ texte suffit.
- Parole : `speechSynthesis` via le `SpeechService` existant (`core/speech.service.ts`), voix fr-FR. L’assistant
  parle en premier dès l’ouverture (un message d’accueil), puis lit chaque réponse. Couper la parole quand la
  personne appuie sur « Parler ».

### Back-end
- Entité **`HelpRequest`** : `Id`, `ChildId`, `PersonaId` (qui demande), `Status` (`open` | `seen` | `closed`),
  `SeenByPersonaId?`, `CreatedAt`, `SeenAt?`, `ClosedAt?`. Aucune conversation stockée.
- Entité **`PushSubscription`** : `Id`, `PersonaId`, `Endpoint` (unique), `P256dh`, `Auth`, `CreatedAt`.
- **Destinataires** : toutes les personas qui **peuvent voir l’enfant** (`PersonaContext.ResolveChildIdsAsync`), sauf
  le demandeur — « tous les proches qui utilisent l’app » (Gabriel) ; pour Axel : Nadia, Karim, Valérie. (Précisé au
  plan : le cercle seul aurait exclu Karim.) Chacun reçoit un push sur toutes ses souscriptions. Un envoi qui échoue (souscription expirée, 404/410) supprime la souscription,
  sans faire échouer la demande. Les contacts sans persona (Mamie Jo, standard) ne sont pas prévenus par l’app.
- **Numéro de rappel** : chaque persona a un numéro fictif (nouveau champ `Phone` sur `Persona`, seed :
  Karim `06 00 00 00 06` ; Nadia et Valérie reprennent leur numéro du cercle) pour que « Rappeler » marche toujours.
- Routes (préfixe `/api`, persona via l’en-tête existant) :
  - `POST /children/{id}/help-requests` → crée, envoie les push, renvoie `{ id, status, notifiedCount, greeting }`.
  - `GET /push/public-key` → clé VAPID publique ; `POST /push/subscriptions` body `{ endpoint, keys: { p256dh, auth } }`
    (persona courante) ; `POST /push/subscriptions/remove` body `{ endpoint }`.
  - `GET /help-requests/{id}` → statut (sondé toutes les 5 s par `/aide`).
  - `POST /help-requests/{id}/messages` body `{ messages: [{ role: 'user'|'assistant', text }] }` (historique
    complet envoyé par le client) → `{ reply, mode: 'ai'|'scripted' }`.
  - `POST /help-requests/{id}/seen` (accompagnateur) et `POST /help-requests/{id}/close` (demandeur).
  - `GET /help-requests/incoming` → demandes `open`/`seen` des enfants que la persona courante peut voir,
    sauf les siennes, avec prénom, rôle et numéro du demandeur.
- Assistant : service `HelpAssistant`, modèle local **`qwen2.5:3b`** via Ollama (Gabriel a écarté `gemma3:1b` après
  essai : ~8 s, réponses répétitives, conseil contraire au résumé ; `qwen2.5:3b` : ~2,4 s à chaud, court, en
  « vous » ; le modèle est un réglage, changeable sans code), réponses courtes (≤ 3 phrases, consigne dans le prompt,
  `num_predict` ≈ 200), délai max 20 s puis repli scripté pour ce tour. Prompt système en français :
  rôle (assistant de Relais qui fait patienter et guide en attendant un accompagnateur humain), le résumé de l’enfant
  **tel que la persona demandeuse le voit** (`BriefService`), règles : pas de diagnostic, pas de décision à la place
  de l’adulte, dire qu’il est une IA si on demande, en cas de danger (blessure, mise en danger) dire d’appeler le
  15 / 17 / 112 et rappeler que les numéros sont à l’écran, ne jamais dire qu’il appelle les secours.
- **Garde-fous dans le code (obligatoires : l’essai de `qwen2.5:3b` a proposé « isoler Axel » alors que le résumé
  dit de ne pas l’isoler, et n’a pas cité 15/17/112 pour un enfant qui saigne)** — choix du builder :
  1. *Danger* : si le dernier message de l’adulte contient un mot de danger (liste en français, insensible à la casse
     et aux accents : sang, saigne, blessé, frappe, coup, respire, étouffe, tombé, couteau, se fait mal, inconscient,
     convulse, brûlé…), la réponse est un **texte fixe** sans appeler le modèle : appeler le 15, le 17 ou le 112
     (numéros à l’écran), rester près de l’enfant, l’accompagnateur est prévenu. `mode: 'safety'`.
  2. *« À éviter »* : si la réponse du modèle contient un mot-clé tiré des consignes « À éviter » de l’enfant
     (ex. « isol- » pour « Ne l’obligez pas à s’isoler »), elle est remplacée par la réponse scriptée.
  3. *Longueur* : réponse coupée à 3 phrases ; *tutoiement* : pas de filtre, consigne dans le prompt.
  4. *Préchauffage* : au démarrage du back-end (si activé), une requête courte charge le modèle en mémoire
     (`keep_alive` long), pour éviter ~18 s au premier message.
  5. Écran : « L’assistant réfléchit… » pendant l’attente.
- Configuration : `Assistant:Enabled` (bool ; **vrai en Development, faux par défaut ailleurs** — choix du builder),
  `Assistant:BaseUrl` (`http://localhost:11434`), `Assistant:Model` (`qwen2.5:3b`). Désactivé, Ollama absent, modèle
  non téléchargé, délai dépassé ou réponse vide →
  **réponse scriptée** construite depuis le résumé (« À lui dire », « Ce qui l’apaise », « À éviter ») ; la réponse
  porte `mode: 'scripted'`.
- Étiquetage : sous la conversation, « Assistant IA · ne remplace pas un professionnel » (ou « Assistant Relais ·
  réponses préparées » en mode scripté).

### Côté accompagnateur
- **Notification push** (titre « Nadia demande de l’aide », texte « Pour Axel · touchez pour la rappeler ») ;
  un tap ouvre l’app sur `/aujourdhui?aide=<id>`. Le service worker gère `push` et `notificationclick`.
- **Activation** : l’autorisation de notifier se demande **sur un geste**, dans Réglages (« Recevoir les demandes
  d’aide ») et par une invite sur Aujourd’hui tant qu’elle n’est pas accordée ; jamais au chargement. La souscription
  est envoyée au serveur pour la persona courante (et retirée si on change de profil).
- **Dans l’app** (aussi sans push : autorisation refusée, iPhone non installé) : bandeau en haut d’Aujourd’hui
  « Nadia demande de l’aide pour Axel · il y a 2 min » + « Rappeler » (`tel:` du demandeur) + « Je rappelle »
  (→ `seen`, le premier gagne). Sondage toutes les 15 s tant que la page est ouverte. (Le nom du demandeur est
  visible ici : l’accompagnateur doit savoir qui rappeler.)
- Le service worker doit aussi tourner en développement pour tester le push (enregistrement en dev, ou test sur le
  build de production servi par le back-end) — choix du builder.

### Données et confidentialité
- La conversation vit dans la page (`/aide`) et dans les requêtes ; rien n’est écrit en base ni dans les logs
  applicatifs (ne pas journaliser les messages).
- Ce qui est envoyé au modèle (local, rien ne quitte la machine) : le résumé déjà visible par la persona + les messages de la conversation. Données
  fictives de la démo.

## Laissé au builder
- Mise en page exacte de `/aide` (réutiliser les composants `ui/` et le ton visuel calme de « Ça monte »).
- Formulation du message d’accueil et des réponses scriptées (courtes, en « vous », typographie française de
  l’app : apostrophes `’`, espaces insécables).
- Nom des fichiers et découpage interne (suivre les patterns `features/*` et `Services/*` existants).

## Vérification attendue
- Back-end : tests xUnit pour la création/notification/statuts, `incoming` par persona, le repli scripté (Ollama injoignable), les garde-fous (mot de danger → texte fixe sans appel au modèle ;
  réponse contenant un mot « À éviter » → remplacée),
  et le contenu du prompt (résumé réduit pour Karim). Suite complète verte.
- Push : deux navigateurs (profil Valérie abonné dans l’un, Nadia demande dans l’autre) → notification système reçue,
  tap → bandeau ; souscription expirée nettoyée (test back-end).
- Front : `ng build` ; parcours navigateur à 390 px : Nadia → `/aide`, accueil parlé, message texte → réponse,
  15/17/112 visibles ; Valérie (autre onglet) voit le bandeau, « Je rappelle » → l’écran de Nadia change de statut.
  Ollama arrêté : mode scripté, aucune erreur console. Ollama lancé : réponses du modèle, temps de réponse noté.
