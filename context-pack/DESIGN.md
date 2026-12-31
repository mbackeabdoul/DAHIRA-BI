# Maquettes graphiques — Dahira-Bi (Plateforme complète / G2b)

## Périmètre

Ce document couvre **la vision complète de toute la plateforme** dans Stitch, organisée selon les **3 profils d'utilisateurs** (Dieuwrigne / Délégués, Membre, Super admin), tout en maintenant le découpage de développement par lots :

- **Lot 1 (premier développement)** : inscription du Dieuwrigne (sans logo/photo), connexions séparées (Dahira et super admin), changement obligatoire et volontaire de mot de passe, membres (ajout, modification, fiche à 4 champs, désactivation/réactivation, Dieuwrigne inclus et non désactivable), mot de passe temporaire affiché une fois et réinitialisation (Dieuwrigne), rôles (page unique Dieuwrigne + attribution depuis la fiche membre, 4 permissions fixes `membres`, `finances`, `événements`, `leçons`), espace super admin (profil, déconnexion, liste aux champs autorisés, suspendre/réactiver), états bloquants (`429` avec `Retry-After`, `403` distincts, hors ligne coquille uniquement).
- **Lots 2 à 5 (inclus dans les maquettes pour la vision produit complète)** : tableau de bord Dieuwrigne (navbar épurée + actions rapides sous les 4 KPIs), **Cotisations régulières** (hebdomadaire, mensuelle ou annuelle selon la dahira), **Sass** (engagements obligatoires assignés par le Dieuwrigne à tous ou certains membres avec montant identique ou personnalisé, ou auto-fixés par le membre), **Diayante** (dons volontaires et libres sur campagnes, confirmés en caisse par le trésorier), caisse immuable avec annulation motivée et rapport mensuel, import CSV et carte membre, événements & présences, apprentissage (Coran & Mouridiyyah), paramètres (logo, export/import JSON, journal d'activité), et espace personnel complet du membre.

Hors périmètre v1 (absents des maquettes) : paiement en ligne (Wave/Orange Money), notifications, audio du Coran, consultation hors ligne des données, version wolof.

## Identité de marque, logo et principes visuels

- **Nom officiel :** **Dahira-Bi** (`Dahira` en vert émeraude `#14532D`, `-Bi` en doré `#C9A227`).
- **Logo officiel :** [logo-dahira-bi.png](./design/logo-dahira-bi.png) — étoile géométrique à 8 branches (Rub el Hizb) en vert émeraude encadrant un livre ouvert (Coran / apprentissage) et un cercle doré sur fond blanc cassé. Utilisable en logotype complet et en icône PWA carrée.
- **Palette retenue :**
  - Principale : vert émeraude profond (`#14532D`) — sérénité, lisibilité au soleil, confiance ;
  - Secondaire (accent discret) : doré mat (`#C9A227`) ;
  - Fonds : blanc cassé chaud (`#FAF8F3`) + cartes blanc pur (`#FFFFFF`) avec bordure fine sable (`#E5E2D9`) ;
  - États (toujours accompagnés d'un libellé/icône) : succès `#15803D`, alerte/partiel `#B45309`, erreur/suspendu `#B91C1C`.
- **Typographie :** `Manrope` (titres & marque `Dahira-Bi`) + `Inter` (textes et formulaires).
- Référence mobile : largeur de 360 px.
- Style épuré, avec des motifs géométriques islamiques discrets et non intrusifs.
- Messages et actions en français simple.
- **Navigation adaptative** :
  - **Mobile (360 px)** : barre de navigation fixe en bas, dont les entrées dépendent des permissions effectives.
  - **Web ordinateur (`Desktop`)** : mise en page classique **Sidebar à gauche + Navbar en haut + Zone de contenu principale** (sans barre en bas). La sidebar est filtrée selon les permissions effectives et prête à accueillir les modules des lots suivants (Sass, Caisse, Diayante, Événements, Apprentissage) sans les exposer au Lot 1.
- Les adaptations tablette et ordinateur conservent le même périmètre et les mêmes contrôles de permission.

## Écrans et comportements

### Inscription du Dieuwrigne

Saisir les données de dahira prévues au Lot 1 (nom, ville — logo reporté hors Lot 1), puis les données du Dieuwrigne (nom complet, téléphone, mot de passe). Une inscription réussie crée une dahira active, le compte et la fiche membre du Dieuwrigne (numéro de membre généré, date d'adhésion) et ouvre immédiatement une session. Aucun écran d'approbation n'est prévu.

### Connexion

Deux présentations distinctes : connexion Dahira et connexion super admin. Le numéro de téléphone est l'identifiant dans les deux cas. Ordre de priorité des refus : `429` (blocage avec `Retry-After`), puis `401` (identifiants invalides ou compte désactivé), puis `403` (`DAHIRA_SUSPENDED`). Après une connexion réussie qui impose un changement de mot de passe, l'écran de changement s'ouvre avant toute autre fonction.

### Changement obligatoire et changement volontaire du mot de passe

- **Changement obligatoire** (`RM-03`, premier accès super admin) : présenter mot de passe actuel, nouveau mot de passe et confirmation ; bloquer la navigation vers les fonctions protégées (code `403` `PASSWORD_CHANGE_REQUIRED`) jusqu'à la confirmation `204` du serveur.
- **Changement volontaire** (`US-14`) : écran accessible depuis l'espace personnel du membre (et du Dieuwrigne), avec saisie du mot de passe actuel, nouveau mot de passe et confirmation. En cas de mot de passe actuel incorrect (`401`), afficher une erreur explicite sans déconnecter.

### Membres

La liste propose recherche, filtre actif/désactivé et accès aux actions seulement si l'utilisateur possède la permission `membres`. La fiche membre affiche exactement : nom complet, téléphone, numéro de membre, date d'adhésion, statut (actif/désactivé) et rôles attribués (photo reportée hors Lot 1). Le Dieuwrigne apparaît parmi les membres actifs et son action de désactivation est indisponible (refus serveur `409` `CANNOT_DISABLE_DIEUWRIGNE`). Un membre désactivé peut être réactivé ; aucune suppression n'est proposée. La réinitialisation du mot de passe d'un membre est réservée au Dieuwrigne uniquement.

### Mot de passe temporaire

Après création ou réinitialisation, afficher le mot de passe temporaire une seule fois avec un avertissement visible : « Ce mot de passe ne sera plus visible après la fermeture de cet écran. » Ne pas proposer de route, d'historique ou d'action permettant de le relire. Les anciennes sessions du compte réinitialisé sont fermées.

### Rôles

La gestion est réservée au Dieuwrigne. Une **seule page simple « Rôles »** (visible uniquement pour le Dieuwrigne) présente les rôles de la dahira et permet de créer un rôle personnalisé avec les quatre permissions fixes définies dès le Lot 1 (`membres`, `finances`, `événements`, `leçons`), même si les écrans de finances, d'événements et de leçons arrivent dans les lots ultérieurs. L'attribution et le retrait d'un rôle à un membre se font directement depuis la **fiche membre** (ciblant un membre et un rôle de la même dahira). Ne jamais proposer la gestion des rôles, des paramètres, des sauvegardes ou la réinitialisation de mot de passe dans un rôle personnalisé.

### Espace super admin

L'espace séparé propose connexion, consultation du profil, changement obligatoire de mot de passe, déconnexion et liste des dahiras. La liste affiche uniquement : nom de dahira, ville, statut, date de création, nom et téléphone du Dieuwrigne, nombre de membres actifs (Dieuwrigne inclus) et nombre de membres désactivés. Aucune identité de membre, donnée financière ou donnée de caisse n'est affichée (et toute route métier renvoie `403` `FORBIDDEN`). Suspension et réactivation sont confirmées et historisées en base, sans écran de consultation de l'historique au Lot 1.

## États à représenter

- chargement ;
- erreurs `400`, `401`, `403` (avec distinction des codes applicatifs `DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED` et `FORBIDDEN`), `404`, `409` (téléphone déjà utilisé ou `CANNOT_DISABLE_DIEUWRIGNE`) et `429` ;
- pour `429` (connexion `RM-02` et inscription `RM-19`), délai d'attente transmis par le serveur via `Retry-After`, avec compte à rebours lisible ;
- dahira suspendue (à la connexion et sur session ouverte, avec action de déconnexion disponible) ;
- liste sans donnée ;
- hors ligne : coquille de l'application uniquement, sans donnée personnelle ou financière.

Les refus inter-dahiras restent génériques et ne révèlent aucune donnée de la ressource. Toute action sensible ou irréversible comporte une confirmation explicite.

## Planches graphiques

Les images PNG sont des maquettes graphiques mobiles à largeur de référence 360 px, puis une planche d'adaptation tablette/ordinateur. Elles sont accompagnées des wireframes et règles d'état en texte. Ce sont des propositions visuelles, pas une implémentation.

Planches :

- [Accès et inscription — mobile](./design/lot1-mobile-auth.png)
- [Membres et mots de passe — mobile](./design/lot1-mobile-members.png)
- [Fiche et actions membre — mobile](./design/lot1-mobile-member-detail.png)
- [Rôles et espace super admin — mobile](./design/lot1-mobile-roles-admin.png)
- [Confirmations — mobile](./design/lot1-mobile-confirmations.png)
- [États visuels — mobile](./design/lot1-mobile-states.png)
- [Dahira suspendue — mobile](./design/lot1-mobile-suspended.png)
- [Adaptation tablette et ordinateur](./design/lot1-responsive.png)

## Maquettes Stitch — Plateforme complète (29 écrans)

- **Projet Stitch** : [Gestion de Dahira — Lot 1 (G2b)](https://stitch.withgoogle.com/projects/1172118536466538982) (`projects/1172118536466538982`)
- **Design system** : `Keur Dahira` (`assets/95a7df56f68247e7a8abee770aa4ac60` — vert foncé `#14532D`, doré `#C9A227`, blanc cassé `#FAF8F3`)

### 1. Authentification, mots de passe et états système (Lot 1)

1. **Inscription du Dieuwrigne — Mobile** (`af366b02cce144c48e8cc7fdbae413bf`)
2. **Connexion Dahira — Mobile** (`e7aaad265b72468cb4b0e4c392d7eb6d`)
3. **Connexion et inscription Dahira — Desktop** (`a5ba40e61d6146b08db3e94ab3e82675`)
4. **Mot de passe temporaire (affiché une fois) — Mobile** (`63507d0ce10c4bbcbfaab020b199595d`)
5. **Changer le mot de passe (obligatoire) — Mobile** (`1302c298eac4499083391a22b277164c`)
6. **Dahira suspendue — États système (`429` / hors connexion) — Mobile** (`7c9db5e07993455bb7c0b9cb4bef48cc`)

### 2. Espace Dieuwrigne & Délégués (Sidebar + Navbar + Contenu sur Desktop ; barre en bas sur Mobile)

*Lot 1 (membres et rôles) :*
7. **Liste des membres — Mobile** (`ee0d0bab885147feb9546b4a91d497c9`)
8. **Fiche membre — Mobile** (`b5cd585fafc44404899f4743c27c5f69`)
9. **Ajouter / modifier un membre — Mobile** (`bea9b67c4eea4be19b300d49336f5681`)
10. **Gestion des membres : liste + fiche + attribution rapide des rôles — Desktop** (`3ea37b913e5e45ca82eac3c75da34534`)
11. **Rôles (page unique Dieuwrigne, 4 permissions fixes) — Mobile** (`1c398629b1564dbeafc1ef6dd8ff7f6c`)
12. **Rôles de la dahira (page unique Dieuwrigne) — Desktop** (`ca024a53c6d94021a098727ca65843b0`)

*Lots 2 à 5 (vision complète de la plateforme) :*
13. **Tableau de bord Dieuwrigne (navbar épurée + actions rapides sous les 4 KPIs) — Desktop** (`2a6f3ece993a4382831ed310eed05380`)
14. **Cotisations régulières (hebdomadaire, mensuelle ou annuelle) — Desktop** (`a1724463d2a243b3b1e264f486c49ae6`)
15. **Sass (engagements obligatoires) & Diayante (dons volontaires sur campagnes) — Desktop** (`951fe80f46b4492bbb1b5ced8a2893b3`)
16. **Caisse (solde, écritures immuables, annulation motivée, rapport PDF) — Desktop** (`3c99ff1ef7f8474ab3041f4b043f316c`)
17. **Import CSV avec aperçu & Carte membre imprimable — Desktop** (`a14e78978fe3404da898426b30e59482`)
18. **Événements & Présences — Desktop** (`6f3c85c98097405895404b9e77d0975b`)
19. **Apprentissage (gestion des leçons Coran & Mouridiyyah) — Desktop** (`6c3d0cf55e474238a5f6849d408dec06`)
20. **Paramètres de la dahira, sauvegardes JSON & Journal d'activité — Desktop** (`f908cc25c6674466b6c2c0434a843cb4`)

### 3. Espace Personnel du Membre (aucun accès gestion ni caisse)

21. **Mon profil & changement volontaire de mot de passe (Lot 1) — Mobile** (`6bb93dbb40044db58caf8457dd2acda4`)
22. **Accueil Membre : statut Sass, carte membre, événement & progression — Mobile** (`0a4a18a4925540c29d561d9453093435`)
23. **Cotisations, Mes Sass & Déclarer un Diayante — Mobile** (`02a5fbe8aab7406cad8aee741f925d62`)
24. **Événements à venir — Mobile** (`1e3a786ff3fc4a6aa00fe3a505473338`)
25. **Apprentissage (Coran & Mouridiyyah, lecture & progression) — Mobile** (`4bb3fec81ab54609889686ba75a0ce9c`)
26. **Espace Personnel du Membre complet — Desktop** (`995b8d764d9e449a9edc1755bd489f8e`)

### 4. Espace Super Admin (espace séparé plateforme, Lot 1)

27. **Connexion super admin — Mobile** (`79c7230e922d4832a2c2006709ce1610`)
28. **Liste des dahiras — Super admin — Mobile** (`22efe31c4d6c48d7a0c3841ecd48157b`)
29. **Gestion des dahiras — Super admin (Sidebar + Navbar) — Desktop** (`369f7c692df54639b7b9e9c563df44a4`)

### 5. Maquettes dédiées Lot 2 — Sass mensuel, Caisse immuable & Import CSV (G2b-Lot2)

Générées dans le même projet Stitch (`projects/1172118536466538982`, design system `assets/95a7df56f68247e7a8abee770aa4ac60`) et alignées sur les 6 arbitrages G1-Lot2 :

30. **Sass mensuel — Suivi collectif, configuration & encaissement — Desktop** (`b0106b1ffd2645638c23f6c84423b869`) — [lot2-sass.png](./design/lot2-sass.png)
    - 4 KPIs (taux de cotisation, à jour, partiel/en attente, en retard de cotisation + mention exonérés / comptes désactivés), filtres statut, tableau distinguant `En retard de cotisation` (actif, encaissable) vs `Compte désactivé` (non encaissable, RM-13), panneau d'enregistrement de paiement avec aperçu d'imputation automatique (arriérés → mois courant → anticipé).
31. **Caisse de la dahira — Journal immuable & annulation couplée — Desktop** (`a03c7ea611754c98873beae4ccc6c82c`) — [lot2-cash.png](./design/lot2-cash.png)
    - Solde actuel + 3 totaux agrégés (Sass mensuel, Autres entrées, Dépenses), bandeau d'immuabilité, filtres type/période, journal sans aucun bouton Modifier/Supprimer (RM-09), panneau d'annulation par contre-écriture avec motif obligatoire (RM-10) et avertissement de recalcul automatique Sass (Q3).
32. **Espace personnel du membre enrichi (Mon Sass + Synthèse caisse agrégée) — Desktop** (`c1aa256423b34b439e363c72a7e3c6fe`) — [lot2-member-space.png](./design/lot2-member-space.png)
    - Fiche personnelle + carte « Synthèse de la caisse — Transparence agrégée » (solde, entrées/dépenses du mois sans aucune écriture nominative, Q2) + section « Mon Sass mensuel » (frise 6 mois + historique paiements) + changement volontaire de mot de passe.
33. **Import CSV des membres en 3 étapes (Aperçu erreurs + Remise unique mots de passe) — Desktop** (`cdc69288e6214643bd6d1896f7fcd710`) — [lot2-csv-import.png](./design/lot2-csv-import.png)
    - Téléchargement modèle CSV, aperçu ligne par ligne (valides / erreurs / doublons RM-06, import partiel des lignes valides Q4), puis affichage unique des mots de passe temporaires avec bannière `Cache-Control: no-store` et purge mémoire à la fermeture.

*(Les planches PNG locales listées ci-dessus datent d'avant la connexion à Stitch et peuvent être conservées en référence ou supprimées lors de la validation G2b. Aucun code applicatif n'est inclus.)*

Notes complémentaires :

- [Wireframes et comportements](./design/mobile-wireframes.md)
- [Adaptation responsive](./design/responsive-guidance.md)
- [États et composants](./design/shared-states-components.md)
