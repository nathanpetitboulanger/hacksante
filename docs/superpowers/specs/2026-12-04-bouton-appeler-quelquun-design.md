# Bouton « Appeler quelqu'un » sur Aujourd'hui (téléphone) — design court

**Date :** 2026-12-04 · **Taille :** petit changement · **Approuvé par :** Gabriel (conversation)

## Intention
Dès l'ouverture de l'app sur un téléphone, pouvoir appeler quelqu'un sans chercher : un gros bouton centré
« Appeler quelqu'un » en haut d'Aujourd'hui.

## Objectifs / non-objectifs
- **Objectif :** bouton centré, sous la salutation, visible seulement sur la version téléphone ; un tap ouvre la
  feuille « Qui appeler ? » existante (cercle de l'enfant avec liens `tel:`, puis 15 · 17 · 112).
- **Non-objectifs :** pas d'appel direct à une personne fixe, pas de changement de la barre du bas, pas de nouvelle API.
- **Anti-objectif :** que le bouton apparaisse sur ordinateur, ou qu'un numéro soit composé sans action de l'utilisateur.

## Approches
1. **Bouton → feuille « Qui appeler ? » existante (retenue).** Réutilise `CallSheetComponent` et `brief.whoToCall`,
   déjà chargés par la page ; zéro backend.
2. Bouton qui appelle directement une personne : plus rapide, mais il faut choisir qui, et le cercle varie par enfant.
3. Bouton dans la barre du bas : le centre est déjà « Ça monte », et la barre a déjà 6 entrées.

## Décisions
- Libellé en français : « Appeler quelqu'un » (icône téléphone), dans `today.copy.ts`.
- Visible en dessous de `md` (768 px, `md:hidden`), donc aussi dans le cadre téléphone sur ordinateur.
- Les trois profils (Nadia, Karim, Valérie) le voient ; chacun voit son propre « Qui appeler » (déjà autorisé pour les
  trois dans `privacy.copy.ts`).
- Numéros d'urgence : `DEFAULT_EMERGENCY` (comme les autres usages hors « Ça monte »).

## Laissé au builder
Style exact du bouton (réutiliser `ui-button` en taille large et pleine largeur raisonnable), comportement pendant
le chargement du brief (bouton affiché, feuille avec cercle vide → message `copy.empty` existant).

## Vérification
`ng build` sans erreur ; à 390 px : bouton centré, feuille qui s'ouvre avec le cercle et les urgences, 0 erreur
console ; à 1440 px : bouton absent.

**Gel des fonctionnalités :** STATUS.md fixe un gel à 13:00 ce jour ; ce changement reste local sur la branche,
le déploiement est une décision de l'équipe.

## Révision 1 (2026-12-04) — « Je veux de l’aide », appel direct
Retour de Gabriel : la feuille listait tout le cercle ; il veut **un seul bouton qui appelle directement**, avec
deux versions selon qui utilise l’app (le parent appelle l’expert, les professionnels appellent la personne de contact).

- **Libellé :** « Je veux de l’aide » (demandé). Sous-ligne « Appeler un accompagnateur » : on ne dit pas qui est
  appelé (demandé par Gabriel), ni à l’écran ni dans le libellé lecteur d’écran.
- **Qui :** `brief.whoToCall[0]`, déjà ordonné par le backend et déjà affiché dans la carte « Qui appeler » :
  Nadia → Valérie (référente), Karim → Nadia, Valérie → Nadia.
- **Action :** lien `tel:` direct (le téléphone ouvre le composeur avec le numéro), plus de feuille dans le cas normal.
- **Chargement :** bouton grisé « Je veux de l’aide », non cliquable.
- **Aucun contact ou erreur de chargement :** le bouton ouvre la feuille existante (message vide + 15 · 17 · 112).
- Toujours téléphone seulement (`md:hidden`), centré sous la salutation.
