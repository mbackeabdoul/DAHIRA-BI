# Backlog produit — Lot 1 : authentification, dahiras, membres et rôles

## 1. Objet et cadrage

Ce document transforme le cahier des charges en backlog produit pour le Lot 1. Les jalons **G1** et **G2** ont été validés par le demandeur le 2026-12-31 ; **G2b** reste en attente de validation. Aucun code ni détail de réalisation des lots suivants n'est inclus.

**Objectif du lot :** permettre au Dieuwrigne de créer une dahira, d'y accéder immédiatement, de gérer ses membres et leurs rôles, et garantir l'isolation des dahiras. Le super admin gère la suspension et la réactivation depuis un espace séparé, sans accéder aux données métier des dahiras.

Le demandeur est le validateur et accepte les changements apportés au cahier initial. Les choix techniques du cahier sont hors de ce backlog produit.

### Décisions et points restant à préciser

- Une inscription crée une dahira active immédiatement, sans validation à l'inscription, ainsi que le compte et la fiche membre du Dieuwrigne (compté parmi les membres actifs et non désactivable). Le logo de la dahira et la photo de membre sont reportés à un lot ultérieur. Le super admin peut suspendre et réactiver une dahira ; l'historique est enregistré en base et vérifié par tests, sans écran de consultation au Lot 1.
- Le téléphone est unique sur toute la plateforme ; un doublon est refusé avec 409.
- L'inscription ouvre automatiquement une session au Dieuwrigne.
- Les mots de passe temporaires sont générés côté serveur par un générateur aléatoire sécurisé, seuls leurs hashs sont conservés ; ils sont renvoyés une seule fois dans la réponse de création ou de réinitialisation, avec `Cache-Control: no-store`, jamais journalisés et jamais relisibles. Ils doivent être changés avant tout autre accès. Le changement volontaire du mot de passe est également disponible depuis l'espace personnel (scénarios et écran dédiés).
- La terminologie distingue « désactivé » (statut d'un compte/membre) de « en retard de cotisation » (statut Sass, Lot 2). Les membres peuvent être désactivés et réactivés, jamais supprimés en v1 ; le compte du Dieuwrigne ne peut pas être désactivé. Le refus d'un paiement à un membre désactivé sera couvert avec le lot qui introduira les paiements (RM-13).
- La limite d'inscription est de 5 dahiras dans une fenêtre glissante de 60 minutes par adresse IP ; la 6e inscription dans cette fenêtre répond 429 avec `Retry-After` (délai restant en secondes).
- RM-02 : 5 échecs en 15 minutes pour un même numéro déclenchent un blocage de 15 minutes ; une nouvelle tentative pendant le blocage répond 429 avec le délai restant (`Retry-After`).
- L'ordre de priorité des contrôles est : `429`, puis `401`, puis `403`. Une dahira suspendue est bloquée en `403` aussi bien à la connexion que sur les sessions ouvertes. Chaque `403` bloquant renvoie un code d'erreur applicatif distinct (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`, `FORBIDDEN`).
- Le Lot 1 définit quatre permissions fonctionnelles fixes (`membres`, `finances`, `événements`, `leçons`), même sans les écrans des lots ultérieurs. Seul le Dieuwrigne réinitialise le mot de passe d'un membre.
- Au Lot 1, seule la coquille de l'application est disponible hors ligne ; aucune donnée personnelle ou financière n'est mise en cache et le cache est vidé à la déconnexion. La consultation hors ligne des données est reportée à un lot ultérieur ; une règle de confidentialité devra être écrite avant ce lot.
- La fiche membre comporte : nom complet, téléphone, numéro de membre et date d'adhésion.
- L'espace super admin inclut connexion, consultation de son profil, changement obligatoire de mot de passe, déconnexion et liste de gestion des dahiras (nom, ville, statut, date de création, nom et téléphone du Dieuwrigne, compteurs agrégés de membres actifs — Dieuwrigne inclus — et désactivés). Aucune identité de membre ni donnée de caisse n'est exposée ; toute route métier appelée par le super admin renvoie `403`.

## 2. Backlog priorisé et critères d'acceptation

Les critères sont formulés pour être vérifiables. Chaque règle RM en périmètre devra avoir au moins un cas valide et un cas invalide, conformément à `AGENTS.md`.

| ID | Besoin | Priorité | Critères d'acceptation | Traçabilité |
|---|---|---:|---|---|
| **L1-01** | Inscrire une dahira et son Dieuwrigne | P1 | Le formulaire public permet au Dieuwrigne de fournir le nom de la dahira, la ville, son nom complet, son téléphone et son mot de passe (logo et photo reportés à un lot ultérieur). Une inscription crée immédiatement une dahira active, le compte Dieuwrigne et sa fiche membre (numéro de membre généré, date d'adhésion, compté parmi les membres actifs et non désactivable), puis ouvre automatiquement une session au Dieuwrigne. Le téléphone est unique sur toute la plateforme ; un doublon est refusé avec 409. Une adresse IP peut inscrire au maximum 5 dahiras dans une fenêtre glissante de 60 minutes ; la 6e inscription dans cette fenêtre est refusée avec 429 et `Retry-After`. Le compte super admin n'est jamais créé par ce formulaire. | US-01 ; §17–18 ; RM-06, RM-19 |
| **L1-02** | Suspendre et réactiver une dahira | P1 | Le super admin accède à un espace séparé (connexion, consultation de son profil, changement obligatoire de mot de passe, déconnexion) et peut suspendre ou réactiver une dahira. Chaque suspension et réactivation est historisée en base avec son auteur et sa date et vérifiée par tests, sans écran de consultation de l'historique au Lot 1. Une dahira suspendue est bloquée en 403 (`DAHIRA_SUSPENDED`) à la connexion comme sur les sessions ouvertes. Un Dieuwrigne ne peut pas modifier l'état de sa dahira. Aucune validation ni aucun refus d'inscription ne sont proposés en v1. | US-71, US-73 ; §17–18 ; RM-16–18 |
| **L1-03** | Se connecter par téléphone et mot de passe | P1 | Le Dieuwrigne et le membre peuvent se connecter avec leur téléphone et leur mot de passe. Un mot de passe incorrect ou un compte désactivé ne donne pas accès (401). Les tentatives sont limitées (RM-02). L'ordre de priorité des contrôles est : 429, puis 401, puis 403. Une dahira suspendue reçoit 403 (`DAHIRA_SUSPENDED`) après vérification du débit et des identifiants. | US-02–03 ; critères §6.1 ; RM-01–02, RM-16 |
| **L1-04** | Changer ou réinitialiser un mot de passe | P1 | Le serveur génère le mot de passe temporaire par générateur aléatoire sécurisé et ne conserve que son hash. Il est renvoyé une seule fois dans la réponse de création ou de réinitialisation, avec `Cache-Control: no-store`, jamais journalisé et jamais relisible ensuite ; il doit être changé avant tout autre accès (403 `PASSWORD_CHANGE_REQUIRED`). Seul le Dieuwrigne peut réinitialiser le mot de passe d'un membre ; toute réinitialisation ferme les anciennes sessions du compte concerné. Tout compte authentifié peut également changer volontairement son mot de passe depuis son espace personnel (avec écran dédié et contrôle du mot de passe actuel). Seul le super admin peut réinitialiser celui du Dieuwrigne ; cette opération correspond à US-74 (P2) et reste hors Lot 1. | US-03–04, US-14 ; §6.1, §15, §18 ; RM-01, RM-03 |
| **L1-05** | Ajouter et consulter les membres | P1 | Un utilisateur disposant de la permission `membres` peut ajouter un membre et consulter sa fiche complète (nom complet, téléphone, numéro de membre, date d'adhésion ; photo reportée). Le Dieuwrigne est lui-même un membre de sa dahira. Le téléphone déjà attribué à un compte, dans n'importe quelle dahira, est refusé avec 409. Un membre ne peut consulter que sa propre fiche. | US-05, US-10, US-13 ; §4 ; RM-04–06 |
| **L1-06** | Modifier, rechercher, désactiver et réactiver les membres | P1 | Un utilisateur autorisé peut modifier une fiche, rechercher et filtrer les membres, désactiver un membre et réactiver un membre désactivé. Le compte du Dieuwrigne ne peut pas être désactivé (409). La suppression d'un membre n'est pas permise en v1, qu'il ait ou non des paiements. Un membre désactivé reste identifiable comme tel pour les fonctions métier ultérieures. | US-08–09, US-12 ; §6.2 ; RM-04, RM-13 |
| **L1-07** | Accéder à son espace personnel | P1 | Un membre peut consulter sa propre fiche (nom complet, téléphone, numéro de membre, date d'adhésion) et changer volontairement son mot de passe (avec écran dédié et scénarios de test). Toute tentative d'accéder à la fiche d'un autre membre est refusée (403 `FORBIDDEN`). Une action de gestion sans permission est refusée côté serveur. | US-13–14 ; §4 ; RM-04–05 |
| **L1-08** | Créer, attribuer et retirer des rôles | P1 | Seul le Dieuwrigne peut gérer les rôles. Dès le Lot 1, il peut créer un rôle personnalisé dont les permissions sont choisies dans la liste fixe des quatre permissions fonctionnelles (`membres`, `finances`, `événements`, `leçons`), même sans les écrans des lots ultérieurs, puis attribuer et retirer un ou plusieurs rôles ; un membre peut en cumuler plusieurs. Un rôle personnalisé ne peut jamais gérer les rôles, les paramètres ou les sauvegardes, ni réinitialiser un mot de passe. Le retrait d'un rôle prend effet immédiatement. | US-67 ; §4 ; RM-04, RM-14 |
| **L1-09** | Appliquer les permissions des rôles | P1 | Le Dieuwrigne a accès aux fonctions de sa dahira. Les permissions des rôles Adjoint, Trésorier, Secrétaire et Responsable culturel respectent la matrice du cahier (avec les quatre permissions définies dès le Lot 1) ; le rôle Membre ne donne accès qu'à l'espace personnel. Seul le Dieuwrigne peut réinitialiser le mot de passe d'un membre. Toute action sans permission est refusée côté serveur, même si elle est demandée directement. | §4 ; US-05, US-08–10, US-12–14, US-67 ; RM-04 |
| **L1-10** | Isoler les données et le contrôle des dahiras | P1 | Toute lecture ou action d'un compte de dahira est limitée à cette dahira. Une demande de ressource appartenant à une autre dahira ne révèle pas ses données et reçoit la réponse prévue par RM-15 (404). Le super admin peut gérer les statuts, consulter son profil, se déconnecter et voir la liste avec les seuls champs autorisés, dont les compteurs agrégés de membres actifs (Dieuwrigne inclus) et désactivés ; il n'accède à aucune identité de membre ni à la caisse et reçoit 403 (`FORBIDDEN`) sur toute route métier. Seul le super admin gère le statut des dahiras. | §17 ; RM-15–18 |

### Matrice de permissions à reprendre du cahier

| Action | Dieuwrigne | Adjoint | Trésorier | Secrétaire | Resp. culturel | Membre |
|---|---:|---:|---:|---:|---:|---:|
| Gérer les membres (`membres`) | Oui | Oui | Non | Oui | Non | Non |
| Réinitialiser le mot de passe d'un membre | Oui | Non | Non | Non | Non | Non |
| Gérer Sass et caisse (`finances`) | Oui | Oui | Oui | Non | Non | Non |
| Gérer événements et présences (`événements`) | Oui | Oui | Non | Oui | Non | Non |
| Gérer les leçons (`leçons`) | Oui | Oui | Non | Non | Oui | Non |
| Gérer rôles et paramètres | Oui | Non | Non | Non | Non | Non |
| Voir son espace personnel | Oui | Oui | Oui | Oui | Oui | Oui |

Un rôle personnalisé choisit uniquement parmi la liste fixe des quatre permissions fonctionnelles (`membres`, `finances`, `événements`, `leçons`), définies dès le Lot 1 même sans les écrans des lots ultérieurs. Il ne peut pas gérer les rôles, les paramètres ou les sauvegardes, ni réinitialiser le mot de passe d'un membre.

## 3. Vue des lots

- **Lot 0** — Maquettes, modèle de données et mise en place.
- **Lot 1** — Authentification, gestion des dahiras, membres et rôles ; espace super admin sans validation des inscriptions. Détail ci-dessus.
- **Lot 2** — Sass mensuel, caisse et import CSV des membres.
- **Lot 3** — Collectes, Diayante, rapports et cartes.
- **Lot 4** — Événements et paramètres.
- **Lot 5** — Apprentissage.
- **Lot 6** — Tests, PWA et pilote avec une dahira.

## 4. Contradictions du cahier et résolutions

| Éléments du cahier qui se contredisaient ou laissaient deux interprétations | Décision retenue |
|---|---|
| US-01 crée une dahira active immédiatement, tandis que US-72 prévoyait une validation ou un refus d'inscription. | Aucune validation à l'inscription ; US-72 est reportée hors v1. Le super admin peut suspendre et réactiver une dahira. |
| RM-16 bloquait auparavant les dahiras « en attente ou suspendues », alors que l'inscription est désormais active immédiatement. | RM-16 ne vise que les dahiras suspendues. |
| US-72 était marquée P1 tout en étant reportée hors v1. | US-72 est identifiée « hors v1 », sans priorité P1 en v1. |
| US-09 disait « désactiver ou supprimer », avec une interdiction de suppression explicitement limitée aux membres ayant des paiements. | En v1, désactivation et réactivation seulement ; aucune suppression de membre. Le compte du Dieuwrigne n'est pas désactivable. |
| Le cahier autorisait un rôle personnalisé sans préciser ses limites, tandis que les rôles sensibles sont réservés au Dieuwrigne. | Les rôles personnalisés n'utilisent qu'une liste fixe de 4 permissions (`membres`, `finances`, `événements`, `leçons`), définies dès le Lot 1, et ne peuvent gérer les rôles, paramètres ou sauvegardes ni réinitialiser un mot de passe. |
| La conformité CDP était décrite comme « à vérifier », sans jalon défini. | Elle est obligatoire avant la production, mais ne bloque pas G1. |
| Le cahier initial exigeait les derniers écrans de données visibles hors ligne sans préciser la confidentialité du cache. | Au Lot 1, seule la coquille est disponible hors ligne ; la consultation des données est reportée à un lot ultérieur, précédée d'une règle de confidentialité. |

## 5. Traçabilité des règles métier (RM)

| Règle | Couverture dans le backlog | État à G1 |
|---|---|---|
| **RM-01** — Compte actif et mot de passe correct requis pour se connecter | L1-03 | En périmètre ; cas valide et invalide à vérifier |
| **RM-02** — Limitation des tentatives de connexion | L1-03 | En périmètre ; 5 échecs par numéro en 15 minutes, blocage de 15 minutes ; tentative pendant le blocage à refuser avec 429 et délai restant |
| **RM-03** — Changement du mot de passe initial obligatoire | L1-04 | En périmètre ; accès anticipé à refuser (403) |
| **RM-04** — Permission requise pour chaque action | L1-05, L1-07–09 | En périmètre ; tester les actions autorisées et interdites (403) |
| **RM-05** — Le membre ne voit que ses données personnelles | L1-05, L1-07 | En périmètre ; accès à la fiche d'un autre membre à refuser (403) |
| **RM-06** — Téléphone unique sur toute la plateforme | L1-01, L1-05 | Décision confirmée ; doublon à refuser (409) |
| **RM-07** — Montant entier strictement positif | Aucun besoin Lot 1 | Hors périmètre ; à couvrir avec les paiements et écritures financières |
| **RM-08** — Référence de reçu unique | Aucun besoin Lot 1 | Hors périmètre ; à couvrir avec les paiements |
| **RM-09** — Écriture de caisse non modifiable et non supprimable | Aucun besoin Lot 1 | Hors périmètre ; à couvrir avec la caisse |
| **RM-10** — Annulation motivée, une seule fois | Aucun besoin Lot 1 | Hors périmètre ; à couvrir avec la caisse |
| **RM-11** — Dépense ne dépassant pas le solde (à confirmer) | Aucun besoin Lot 1 | Hors périmètre ; décision encore ouverte pour le lot caisse |
| **RM-12** — Collecte clôturée sans paiement possible | Aucun besoin Lot 1 | Hors périmètre ; à couvrir avec les collectes |
| **RM-13** — Membre désactivé ne recevant plus de paiement | L1-06 établit l'état désactivé | Règle métier à préserver ; contrôle du paiement et son test relèvent du lot paiements |
| **RM-14** — Seul le Dieuwrigne gère les rôles | L1-08 | En périmètre ; action par un autre rôle à refuser (403) |
| **RM-15** — Une dahira n'accède qu'à ses propres données | L1-10 | En périmètre ; accès inter-dahiras à refuser sans divulgation (404 selon la règle) |
| **RM-16** — Dahira suspendue bloquée | L1-02, L1-03 | En périmètre ; connexion et sessions ouvertes bloquées en 403 (`DAHIRA_SUSPENDED`), ordre de priorité 429 → 401 → 403 |
| **RM-17** — Seul le super admin gère les dahiras | L1-02, L1-10 | En périmètre ; action par un Dieuwrigne à refuser (403) |
| **RM-18** — Super admin sans accès aux identités de membres ni à la caisse | L1-02, L1-10 | En périmètre ; seules les informations de liste et compteurs autorisés sont exposés, demandes de fiches/caisse/routes métier refusées (403) |
| **RM-19** — Au maximum 5 inscriptions par adresse IP dans une fenêtre glissante de 60 minutes | L1-01 | En périmètre ; 6e inscription dans la fenêtre à refuser (429 avec `Retry-After`) |

## 6. Hors périmètre du Lot 1 et de G1

- Sass mensuel, échéances, paiements, paiements partiels ou anticipés, exonérations et statuts de cotisation.
- Caisse, dépenses, dons/Diayante, collectes, rapports et annulations d'écritures.
- Événements, calendrier, participants, présences et apprentissage.
- Import CSV et aperçu des lignes (US-06–07, prévus au Lot 2), cartes de membre (US-11, US-15) et export/import JSON (US-65–66).
- Réinitialisation de l'accès du Dieuwrigne (US-74, P2 ; seul le super admin est autorisé) et statistiques globales (US-75, P3) : hors Lot 1.
- Journal d'activité, écran de consultation de l'historique des statuts de dahira (historique enregistré en base et testé au Lot 1, sans écran), tableau de bord, paramètres de dahira autres que ceux nécessaires à l'inscription, logo de la dahira et photo de membre.
- Paiement en ligne, notifications, consultation hors ligne des données (lot ultérieur, règle de confidentialité à définir avant), saisie hors ligne avec synchronisation et version wolof.
- Conformité CDP : obligatoire avant la production, mais pas un prérequis de G1.
- Choix et réalisation de l'architecture, déploiement, pilote complet, sauvegardes et restauration : ils ne constituent pas des critères de G1.

Le contrôle de RM-13 dans le parcours de paiement est différé avec le paiement lui-même. L'état de désactivation d'un membre doit être disponible pour les fonctions métier ultérieures.

## 7. Questions restantes

1. Quelle règle de confidentialité définir avant le lot qui permettra la consultation hors ligne des données ?
2. Que voient les membres de la caisse : rien, le solde ou le rapport mensuel ?
3. Le montant du Sass est-il le même pour tous ?
4. L'hébergement frontend retenu est-il Vercel ou Netlify ?
5. Quelle preuve de conformité CDP devra être obtenue avant la mise en production ?

## 8. Critères de sortie G1 — validés

Le demandeur a validé G1 le 2026-12-31 selon le périmètre de sortie ci-dessous :

- le parcours d'inscription crée immédiatement une dahira active, le compte et la fiche membre du Dieuwrigne (compté et non désactivable) et ouvre une session Dieuwrigne ; chaque adresse IP est limitée à 5 inscriptions dans une fenêtre glissante de 60 minutes, la suivante étant refusée avec 429 et `Retry-After` ;
- les parcours de connexion appliquent RM-02 (5 échecs par numéro en 15 minutes, blocage de 15 minutes et 429 avec délai restant) et l'ordre de priorité `429` → `401` → `403` ; une dahira suspendue bloque connexion et sessions ouvertes avec un code `403` distinct ; les mots de passe temporaires sont générés côté serveur, renvoyés une seule fois sans cache ni journalisation, puis changés obligatoirement ; le changement volontaire de mot de passe est disponible depuis l'espace personnel ; une réinitialisation (réservée au Dieuwrigne) ferme les anciennes sessions ;
- les fonctions membres permettent ajout, consultation (nom, téléphone, numéro de membre, date d'adhésion), modification, recherche, filtrage, désactivation et réactivation seulement (sans suppression ni désactivation du Dieuwrigne) ;
- l'attribution, le retrait et l'application des rôles respectent la matrice et les 4 permissions fixes définies dès le Lot 1 (`membres`, `finances`, `événements`, `leçons`) ainsi que les limites des rôles personnalisés ;
- le super admin dispose de connexion, profil, changement obligatoire de mot de passe et déconnexion, peut suspendre et réactiver une dahira avec historique enregistré en base et testé (sans écran de consultation au Lot 1) et voir la liste autorisée avec deux compteurs agrégés (membres actifs — Dieuwrigne inclus — et désactivés), sans identité de membre ni donnée de caisse ; une dahira ne voit que ses propres données ;
- hors ligne, seule la coquille de l'application est disponible ; aucune donnée personnelle ou financière n'est mise en cache et la déconnexion vide le cache ;
- les questions qui conditionnent le périmètre du Lot 1 sont décidées ou consignées comme réserves explicites.

La conformité CDP est obligatoire avant la production, mais ne conditionne pas G1. Aucun contenu de réalisation au-delà du Lot 1 n'est détaillé ici.
