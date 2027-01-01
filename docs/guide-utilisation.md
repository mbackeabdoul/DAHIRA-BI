# Guide d'utilisation — Dahira-Bi

Bienvenue sur **Dahira-Bi**, la plateforme de gestion des dahiras mourides.
Ce guide explique simplement, **sans jargon technique**, comment utiliser chaque fonctionnalité disponible aujourd'hui : gestion des membres, import de liste, rôles, Sass mensuel, **collectes ponctuelles**, **dons volontaires (Diayante)**, caisse transparente, **rapports financiers mensuels**, **cartes de membre avec QR code** et espace personnel.

---

## Vue rapide : qui fait quoi ?

Chaque personne connectée ne voit dans son menu que les rubriques correspondant à son rôle dans la dahira.

| Profil | Accès aux écrans | Ce qu'il peut faire | Ce qu'il ne peut pas faire |
|---|---|---|---|
| **Dieuwrigne** | Membres, Sass mensuel, Collectes, Diayante, Caisse, Rapports, Rôles, Mon espace | **Tout gérer dans sa dahira** : membres (ajout, import CSV, cartes de membre, désactivation, réinitialisation de mot de passe), rôles et délégations, Sass mensuel, collectes, Diayante, caisse et rapports financiers mensuels. | Ne peut pas être désactivé lui-même. N'accède jamais aux autres dahiras. |
| **Adjoint** | Membres, Sass mensuel, Collectes, Diayante, Caisse, Rapports, Mon espace | Gérer les membres (ajout, modification, import CSV, cartes de membre, désactivation/réactivation) et toutes les finances (Sass mensuel, collectes, Diayante, caisse, rapports mensuels). | Ne peut pas gérer les rôles, ni réinitialiser un mot de passe, ni modifier la fiche du Dieuwrigne. |
| **Trésorier** | Sass mensuel, Collectes, Diayante, Caisse, Rapports, Mon espace | Gérer le Sass mensuel, créer/clôturer des collectes et encaisser leurs paiements, gérer les campagnes Diayante, confirmer les promesses ou saisir les dons directs, tenir la caisse (entrées, dépenses, annulations avec motif) et imprimer/exporter les rapports mensuels. | Ne peut pas gérer les membres ni importer de fichier CSV, ni afficher la carte d'un autre membre, ni gérer les rôles. |
| **Secrétaire** | Membres, Mon espace | Ajouter, modifier, importer par CSV, désactiver ou réactiver les membres, et afficher/imprimer la **carte de membre** de chaque membre actif de la dahira. | Ne peut pas gérer le Sass, les collectes, les Diayante, la caisse ni les rapports mensuels ; ne peut pas gérer les rôles, ni réinitialiser un mot de passe, ni modifier la fiche du Dieuwrigne. |
| **Responsable culturel** | Mon espace *(+ futurs modules Événements / Leçons)* | Consulter son espace personnel complet (fiche, Sass, ses collectes, déclarer et suivre ses Diayante, sa propre carte de membre, synthèse globale de la caisse). Ses droits dédiés s'activeront avec les prochains modules. | N'a pas accès à la gestion des membres, ni aux cartes d'autrui, ni aux écrans financiers collectifs ni aux rapports mensuels. |
| **Membre simple** | Mon espace | Consulter sa fiche, changer son mot de passe, suivre **son propre** Sass et **ses propres** collectes, **déclarer une promesse de Diayante** et suivre ses dons, afficher/imprimer **sa propre carte de membre** et voir la **synthèse globale** de la caisse (totaux uniquement). | Ne voit jamais la fiche, la carte, les cotisations ni les dons d'un autre membre, ni le détail des écritures de caisse ni les rapports mensuels détaillés. |
| **Super admin** *(plateforme)* | Espace Super admin dédié | Voir la liste synthétique des dahiras (nom, ville, statut, Dieuwrigne, nombre de membres), suspendre ou réactiver une dahira. | **Ne voit jamais** la liste des membres, leurs cartes, le Sass, les collectes, les Diayante, la caisse ni les rapports d'aucune dahira. |

---

## Parcours 1 — Dieuwrigne

Le Dieuwrigne est le responsable principal de sa dahira. Il dispose de tous les droits de gestion sur sa dahira.

### 1. Créer sa dahira (`/register`)

1. Rendez-vous sur la page d'inscription (`/register`).
2. Renseignez le **nom de la dahira**, la **ville**, votre **nom complet**, votre **numéro de téléphone** et choisissez un **mot de passe** (8 caractères minimum).
3. Validez : votre dahira est **activée immédiatement** et vous êtes connecté directement.
4. Votre propre fiche membre est créée automatiquement (vous êtes compté parmi les membres actifs et votre compte ne peut pas être désactivé par erreur).

### 2. Gérer les membres (`/members`)

Depuis la rubrique **Membres**, vous pouvez rechercher un membre par nom ou téléphone et filtrer entre les membres **Actifs** et **Désactivés**.

#### Ajouter un membre un par un
1. Cliquez sur **Ajouter un membre** et renseignez son nom complet, son numéro de téléphone (unique sur toute la plateforme) et éventuellement sa date d'adhésion.
2. À la validation, une fenêtre affiche son **mot de passe temporaire**.
3. **Copiez-le et transmettez-le immédiatement** au membre (par exemple par WhatsApp ou SMS) : pour sa sécurité, **il ne s'affiche qu'une seule fois**. À sa première connexion, le membre devra choisir son propre mot de passe.

#### Importer plusieurs membres en une fois (Import CSV en 3 étapes)
Idéal pour démarrer rapidement avec une liste déjà préparée sur Excel ou Google Sheets :

1. **Étape 1 — Préparer et charger le fichier** : cliquez sur **Importer CSV**, téléchargez le **modèle CSV** si besoin (colonnes : `nom_complet`, `telephone`, et `date_adhesion` facultative), puis sélectionnez votre fichier (ou collez son contenu).
2. **Étape 2 — Vérifier l'aperçu** : la plateforme analyse votre fichier **sans encore créer aucun compte**. Elle indique ligne par ligne ce qui est prêt à être importé et ce qui pose problème (nom manquant, téléphone invalide, date incorrecte, doublon dans le fichier ou numéro déjà utilisé sur la plateforme).
3. **Étape 3 — Confirmer et remettre les mots de passe** : cliquez sur **Confirmer l'import**. Seules les lignes valides sont créées (les lignes en erreur sont simplement ignorées et listées à part). La liste des **mots de passe temporaires** s'affiche **une seule fois** avec des boutons de copie rapides : pensez à les transmettre ou les noter avant de fermer la fenêtre.

#### Modifier, afficher la carte, désactiver, réactiver ou réinitialiser un mot de passe
- **Modifier** : ouvrez la fiche d'un membre pour corriger son nom ou ses informations.
- **Afficher la carte de membre** : sur la fiche de tout membre **actif**, cliquez sur **Afficher la carte de membre** pour voir et imprimer sa carte numérique avec QR code (voir section 9 ci-dessous).
- **Désactiver / Réactiver** : aucun membre n'est jamais supprimé définitivement afin de préserver l'historique financier. Si un membre quitte la dahira, désactivez son compte : il ne pourra plus se connecter, n'aura plus de carte active et ne pourra plus recevoir de paiement (Sass, collecte ou Diayante). Vous pourrez toujours le réactiver plus tard.
- **Réinitialiser un mot de passe** *(réservé au Dieuwrigne)* : si un membre a oublié son mot de passe ou perdu son mot de passe temporaire, cliquez sur **Réinitialiser le mot de passe**. Un nouveau mot de passe temporaire unique est généré (et ses anciennes sessions sont immédiatement fermées).

### 3. Créer et déléguer les rôles (`/roles` ou depuis une fiche membre)

Pour partager la gestion au quotidien avec votre bureau :

1. Ouvrez la rubrique **Rôles** (`/roles`) ou attribuez un rôle directement depuis la **fiche d'un membre**.
2. Utilisez les rôles déjà prêts (**Adjoint**, **Trésorier**, **Secrétaire**, **Responsable culturel**, **Membre**) ou créez vos propres **rôles personnalisés** en cochant librement parmi les **4 permissions** :
   - **Membres** : gérer les fiches membres, l'import CSV et les cartes de membre ;
   - **Finances** : gérer le Sass mensuel, les collectes, les Diayante, la caisse et les rapports financiers mensuels ;
   - **Événements** : prêt pour le futur module Événements ;
   - **Leçons** : prêt pour le futur module Apprentissage.
3. Un même membre peut cumuler plusieurs rôles.
4. **Effet immédiat** : dès que vous attribuez ou retirez un rôle, les accès du membre sont mis à jour instantanément.

### 4. Gérer le Sass mensuel (`/sass`)

La rubrique **Sass mensuel** permet de suivre les cotisations régulières de tous les membres de la dahira.

#### Configurer les règles du Sass
Avant le premier encaissement, cliquez sur **Configurer le Sass** et définissez :
- le **montant mensuel** (en FCFA, nombre entier positif) ;
- le **jour limite de paiement** dans le mois (du 1 au 28) ;
- le **seuil de retard** (nombre de mois impayés au-delà duquel un membre passe au statut « En retard »).

> **Bon à savoir :** si vous changez le montant mensuel plus tard, le nouveau tarif s'applique **uniquement à partir du mois suivant**. Les mois passés et les mois déjà payés ne sont jamais modifiés rétroactivement.

#### Encaisser un paiement (complet, partiel ou anticipé)
1. Cliquez sur **Enregistrer un paiement** (ou sur le bouton de paiement en face d'un membre).
2. Choisissez le membre actif, saisissez le **montant en FCFA**, une **référence de reçu unique** (ex. `REC-2026-001`) et la date.
3. La répartition est calculée automatiquement :
   - **Paiement partiel** : si le membre verse moins que le montant du mois, son mois passe au statut **Partiel** jusqu'au complément.
   - **Paiement complet** : le mois passe au statut **À jour**.
   - **Paiement anticipé ou excédentaire** : si le membre verse plus que le reste dû du mois, la somme règle d'abord ses **arriérés les plus anciens**, puis le **mois courant**, puis les **mois suivants par anticipation**.
4. **Lien automatique avec la caisse** : chaque paiement Sass validé crée automatiquement une écriture d'entrée correspondante dans la caisse.

#### Exonérer un membre sur un ou plusieurs mois
Pour un motif social ou une décision du bureau :
1. Sur la ligne d'un membre actif, cliquez sur **Exonérer**.
2. Sélectionnez un ou plusieurs mois et ajoutez un motif facultatif.
3. Le membre apparaît au statut **Exonéré** sur ces mois et n'est pas compté dans les impayés ni dans le retard. Vous pouvez **lever une exonération** à tout moment tant que le mois n'a pas été payé.

#### Suivre l'état des cotisations
En haut de l'écran, vous consultez le **taux de cotisation** du mois choisi et pouvez filtrer les membres par statut (**Tous**, **À jour**, **Partiel**, **En retard**, **Exonérés**, **En attente**). Les membres dont le compte est **Désactivé** restent bien séparés pour éviter toute confusion.

### 5. Gérer la Caisse immuable (`/cash`)

La rubrique **Caisse** est le livre de comptes transparent et fiable de la dahira.

- **Solde et totaux** : le solde global, les entrées ventilées par nature (**Sass mensuel**, **Collectes**, **Diayante**, **Autres entrées manuelles**) et les dépenses sont toujours calculés automatiquement.
- **Ajouter une entrée manuelle** : pour enregistrer une recette hors Sass, Collectes et Diayante (subvention, recette ponctuelle…), indiquez le montant entier en FCFA, un libellé clair, une référence de reçu unique et la date.
- **Enregistrer une dépense** : choisissez une **catégorie** (*Eau / Électricité*, *Loyer / Local*, *Organisation & logistique*, *Aide sociale*, *Fournitures & matériel*, *Transport*, *Autre*), un libellé/motif, le montant en FCFA et la référence de pièce. **Par sécurité, il est impossible d'enregistrer une dépense supérieure au solde disponible.**
- **Filtrer l'historique** : filtrez le journal par type d'opération (*Sass mensuel*, *Collecte*, *Diayante*, *Entrée manuelle*, *Dépense*, *Contre-écriture*) et par plage de dates.
- **Corriger une erreur (Annulation couplée par contre-écriture)** : une écriture de caisse ne peut jamais être modifiée ni effacée. En cas d'erreur :
  1. Cliquez sur **Annuler** en face de l'écriture active concernée.
  2. Indiquez obligatoirement le **motif d'annulation**.
  3. La plateforme enregistre une **contre-écriture** datée portant votre nom, qui remet le solde à niveau.
  4. **Effet couplé automatique** : si l'écriture annulée provenait d'un **Sass mensuel**, d'une **Collecte** ou d'un **Diayante**, l'opération liée est automatiquement annulée elle aussi. Le statut de cotisation, la barre d'avancement de la collecte, l'historique personnel du membre et le rapport financier mensuel sont recalculés aussitôt.
  5. Une écriture ne peut être annulée qu'**une seule fois** (et on ne peut pas annuler une contre-écriture). Si besoin, ressaisissez ensuite l'opération avec les bonnes informations.

### 6. Organiser des Collectes — Sass événementiels ou personnalisés (`/collections`)

La rubrique **Collectes** sert à organiser les cotisations ponctuelles de la dahira (ex. Magal, Gamou, achat de sonorisation, projet social…).

#### Créer une collecte
1. Ouvrez **Collectes** (`/collections`) et cliquez sur **Nouvelle collecte**.
2. Renseignez :
   - le **nom** de la collecte et une **description** facultative ;
   - le **montant demandé** : vous pouvez définir un **montant cible par participant** (identique pour tous les participants concernés) et/ou un **objectif global** libre en FCFA (nombre entier positif) ;
   - une **date limite** facultative et si la participation est **obligatoire** ou **facultative** ;
   - les **participants concernés** : choisissez **Tous les membres actifs** de la dahira, ou une **sélection ciblée** de membres actifs précis.
3. Validez : la collecte est immédiatement ouverte et visible par les membres concernés dans leur espace personnel.

#### Encaisser un paiement (partiel ou complet)
1. Ouvrez le détail d'une collecte ouverte et cliquez sur **Enregistrer un paiement**.
2. Sélectionnez un membre actif participant à la collecte, saisissez le **montant en FCFA** (partiel ou total), un **numéro de reçu unique** dans votre dahira et la date.
3. Validez :
   - si le membre verse une partie seulement de sa part, son statut passe à **Partiel** et il pourra compléter plus tard ;
   - s'il règle toute sa part, son statut passe à **Payé** ;
   - une écriture d'entrée de type **Collecte** est créée **automatiquement dans la Caisse** (distincte du Sass mensuel et des Diayante).
   - Un membre **désactivé** ne peut jamais recevoir de paiement.

#### Suivre l'avancement
Sur la liste des collectes et dans le détail d'une collecte, une **barre d'avancement** indique automatiquement le **total collecté**, l'**objectif**, le **reste à collecter**, le **pourcentage atteint** et le nombre de participants ayant soldé leur part. Vous pouvez filtrer les participants par statut (**Tous**, **Payé**, **Partiel**, **Non payé**).

#### Clôturer définitivement une collecte
Lorsque la collecte est terminée, cliquez sur **Clôturer la collecte** et confirmez :
- la clôture est **définitive** : il n'est pas possible de rouvrir la collecte ensuite ;
- **aucun nouveau paiement** ne peut plus être enregistré sur cette collecte ;
- la liste des participants et le pourcentage d'avancement restent **figés** pour l'historique (l'arrivée ultérieure de nouveaux membres dans la dahira ne fausse pas les chiffres passés) ;
- si une erreur de saisie est découverte après la clôture, il reste toujours possible d'**annuler l'écriture erronée depuis la Caisse** avec un motif clair.

### 7. Gérer les Diayante — dons volontaires (`/diayante`)

Le **Diayante** est un don volontaire et libre (jamais obligatoire) pour soutenir une cause de la dahira (Ziar, entraide, équipement, travaux…). Les Diayante sont suivis séparément du Sass mensuel et des Collectes.

#### Créer et gérer des campagnes Diayante
- Depuis **Diayante** (`/diayante`), cliquez sur **Nouvelle campagne** pour proposer une cause structurée (nom, description et objectif indicatif facultatif).
- Quand la campagne est achevée, cliquez sur **Clôturer** : elle n'accepte alors plus de nouveau don rattaché. Un don peut aussi être effectué à tout moment sur une **cause libre** sans campagne.

#### Deux façons d'enregistrer un Diayante
1. **Confirmer une promesse déclarée par un membre** :
   - Un membre peut déclarer une intention de don depuis **Mon espace → Diayante**. Sa promesse apparaît alors sur `/diayante` au statut **En attente** (elle n'augmente pas encore le solde de la caisse).
   - Dès que le membre remet réellement l'argent, le Trésorier ou le Dieuwrigne clique sur **Confirmer**, saisit le **numéro de reçu unique** et valide. Le don passe au statut **Confirmé** et crée automatiquement une entrée **Diayante** dans la Caisse.
2. **Saisir directement un don remis sur place** :
   - Si un membre remet directement son don en main propre sans avoir fait de promesse préalable, cliquez sur **Enregistrer un don**, choisissez le membre actif, la campagne ou la cause libre, le montant en FCFA et le **numéro de reçu unique**. Le don est aussitôt enregistré comme **Confirmé** et inscrit en Caisse.

#### Corriger une erreur sur un Diayante encaissé (annulation couplée)
Si un don confirmé comporte une erreur (montant, membre ou cause), rendez-vous dans **Caisse** (`/cash`), retrouvez l'écriture de type **Diayante** correspondante et cliquez sur **Annuler** avec un motif obligatoire. La contre-écriture remet le solde de la caisse à jour **et** passe automatiquement le Diayante au statut **Annulé** dans `/diayante` et dans l'historique du membre.

### 8. Consulter, imprimer et exporter les Rapports financiers mensuels (`/reports`)

La rubrique **Rapports** (`/reports`) permet au Dieuwrigne et aux gestionnaires financiers de présenter un bilan clair et vérifiable lors des réunions mensuelles de la dahira.

1. **Choisir le mois** : sélectionnez le mois souhaité dans le sélecteur **Mois du rapport** (par défaut, le mois en cours).
2. **Lire le bilan en un coup d'œil** : tous les chiffres sont calculés directement à partir du journal de caisse immuable, avec un écart garanti de **0 FCFA** :
   - **Solde d'ouverture** (l'argent en caisse au tout début du mois) ;
   - **Total des entrées** détaillé par nature (*Sass mensuel*, *Collectes*, *Diayante*, *Autres entrées manuelles*) ;
   - **Total des dépenses** détaillé par catégorie ;
   - **Suivi des annulations et contre-écritures** du mois (nombre, motifs et montants neutralisés) ;
   - **Variation nette du mois** et **Solde de clôture**, respectant toujours l'égalité : **`Solde d'ouverture + Variation nette = Solde de clôture`**.
3. **Imprimer ou enregistrer en PDF (format A4)** : cliquez sur **Imprimer / PDF**. La mise en page s'adapte automatiquement au format A4 en masquant les menus de l'application ; vous pouvez imprimer sur papier ou choisir *Enregistrer au format PDF* dans votre navigateur.
4. **Télécharger le fichier CSV** : cliquez sur **Exporter CSV** pour récupérer un fichier tableur prêt à ouvrir dans Excel ou LibreOffice avec la synthèse et le détail des opérations du mois.

### 9. Cartes de membre numériques & QR code (`/members` et Mon espace)

Chaque membre **actif** de la dahira dispose d'une carte numérique au format carte bancaire, consultable sur téléphone et prête à imprimer.

- **Pour imprimer sa propre carte** : tout membre actif ouvre **Mon espace → Ma carte** et clique sur **Imprimer ma carte**.
- **Pour imprimer la carte d'un autre membre** : le Dieuwrigne, l'Adjoint, le Secrétaire (ou un délégué ayant la permission *Membres*) ouvre **Membres** (`/members`), sélectionne la fiche du membre actif puis clique sur **Afficher la carte de membre** et **Imprimer**.
- **Pourquoi un membre désactivé n'a-t-il pas de carte ?** Par mesure de clarté et de sécurité, aucune carte active n'est émise pour un compte **Désactivé**. Si le membre est réactivé ultérieurement, sa carte redevient immédiatement disponible.
- **Que contient le QR code ?** Uniquement les informations d'identification imprimées sur la carte : le **nom de la dahira**, le **nom complet** du membre, son **numéro de membre** (`DH-xxx`) et sa **date d'adhésion**. Le QR code ne contient **jamais le numéro de téléphone, aucun mot de passe, ni aucune information financière ou de cotisation**. Il est fabriqué directement sur votre appareil sans rien transmettre à un service extérieur.

---

## Parcours 2 — Délégués (Trésorier, Adjoint, Secrétaire, rôle personnalisé)

Les délégués aident le Dieuwrigne au quotidien. Leur menu s'adapte automatiquement aux permissions qui leur ont été confiées :

| Permission déléguée | Rôles concernés par défaut | Ce que le délégué voit et peut faire |
|---|---|---|
| **Membres** | Adjoint, Secrétaire, ou rôle personnalisé | Accède à `/members` : consulter la liste, ajouter un membre (et récupérer son mot de passe temporaire), modifier une fiche, **importer par CSV en 3 étapes**, afficher/imprimer la **carte de membre** d'un membre actif, désactiver ou réactiver un membre. |
| **Finances** | Adjoint, Trésorier, ou rôle personnalisé | Accède à `/sass`, `/collections`, `/diayante`, `/cash` et `/reports` : gérer le Sass mensuel, créer/clôturer des collectes et encaisser leurs paiements, gérer les campagnes Diayante, confirmer les promesses ou saisir les dons directs, tenir la caisse (entrées, dépenses, annulations couplées avec motif) et imprimer/exporter les rapports financiers mensuels. |
| **Événements** | Responsable culturel, Adjoint, ou rôle personnalisé | Permission déjà prête : donnera accès à la gestion des événements dans un prochain lot. |
| **Leçons** | Responsable culturel, ou rôle personnalisé | Permission déjà prête : donnera accès au module d'apprentissage dans un prochain lot. |

### Ce qui reste toujours réservé au Dieuwrigne

Même avec des permissions déléguées (y compris pour un Adjoint ou un rôle personnalisé), certaines actions sensibles restent exclusivement réservées au Dieuwrigne :
- accéder à `/roles` pour créer, attribuer ou retirer des rôles ;
- **réinitialiser le mot de passe** d'un membre ;
- **modifier la fiche du Dieuwrigne**.

> Si le Dieuwrigne retire un rôle à un délégué, l'accès correspondant est immédiatement coupé dès l'action suivante.

---

## Parcours 3 — Membre simple

Un membre sans rôle de gestion dispose d'un espace personnel clair, simple et privé.

### 1. Se connecter (`/login`) et changer son mot de passe temporaire

1. Rendez-vous sur `/login`, saisissez votre **numéro de téléphone** et le **mot de passe temporaire** remis par le Dieuwrigne ou le Secrétaire.
2. **Première connexion obligatoire** : un écran vous demande immédiatement de choisir votre **mot de passe personnel** (8 caractères minimum, différent du mot de passe temporaire). Tant que cette étape n'est pas validée, les autres écrans restent protégés.

### 2. Naviguer dans « Mon espace » (`/my-space`)

Votre espace personnel est organisé en **6 onglets** :

1. **Ma fiche & Sécurité**
   - Consultez vos informations personnelles : nom complet, téléphone, numéro de membre, date d'adhésion et rôles éventuels.
   - Changez volontairement votre mot de passe à tout moment depuis le formulaire dédié.
2. **Mon Sass mensuel**
   - Consultez d'un coup d'œil votre statut actuel de cotisation (**À jour**, **Partiel**, **En retard**, **Exonéré** ou **En attente**).
   - Parcourez le détail mois par mois (montant attendu, montant payé, reste à régler, exonération éventuelle) ainsi que l'historique complet de vos paiements et reçus.
   - **Confidentialité garantie** : vous ne voyez que votre propre situation, jamais celle des autres membres.
3. **Collectes**
   - Retrouvez toutes les collectes de la dahira qui vous concernent (ouvertes et clôturées), votre statut personnel (**Payé**, **Partiel**, **Non payé**), ce que vous avez déjà versé, ce qu'il reste éventuellement à verser et l'historique de vos reçus.
   - Vous ne voyez jamais les versements des autres membres.
4. **Diayante**
   - Consultez le cumul et l'historique de **vos propres dons volontaires** (en attente, confirmés ou annulés).
   - **Déclarer une promesse de Diayante** : cliquez sur le bouton de déclaration, choisissez une campagne ouverte (ou indiquez une cause libre), saisissez le montant souhaité en FCFA et validez. Votre promesse passe au statut **En attente** jusqu'à ce que le Trésorier ou le Dieuwrigne confirme la réception de votre don avec un numéro de reçu.
5. **Ma carte**
   - Affichez votre **carte de membre numérique** au format carte bancaire (nom de la dahira, votre nom complet, votre numéro de membre, votre date d'adhésion et votre QR code personnel).
   - Cliquez sur **Imprimer ma carte** pour l'imprimer ou l'enregistrer en PDF.
6. **Synthèse caisse**
   - Pour la transparence de la dahira, vous pouvez consulter les **totaux agrégés** du mois sélectionné : total des entrées du mois (Sass mensuel, Collectes, Diayante et autres entrées réunis), total des dépenses du mois et solde global de la dahira.
   - Aucun nom de membre ni détail nominatif d'écriture n'y apparaît.

---

## Parcours 4 — Super admin (plateforme)

Le Super admin gère le bon fonctionnement global de la plateforme Dahira-Bi, dans un espace entièrement séparé des dahiras.

- **Accès discret** : la connexion se fait uniquement en saisissant directement l'adresse **`/super-admin/login`**. Par mesure de sécurité, aucun lien vers cet écran ne figure sur les pages publiques de connexion ou d'inscription.
- **Première connexion et profil** : comme tout compte initialisé, le Super admin doit changer son mot de passe initial dès sa première connexion. Il peut consulter et sécuriser son compte sur `/super-admin/profile`.
- **Gestion des dahiras (`/super-admin`)** :
  - Consulte uniquement la vue synthétique de chaque dahira : nom, ville, statut (*Active* ou *Suspendue*), date de création, nom/téléphone du Dieuwrigne et **compteurs agrégés** de membres actifs et désactivés.
  - Peut **suspendre** une dahira (en cas de besoin administratif : tous ses comptes sont immédiatement bloqués sur un écran d'information) puis la **réactiver** ensuite. Chaque changement de statut est historisé.
- **Étanchéité stricte** : le Super admin n'a **jamais accès** aux fiches des membres, ni à leurs cartes, ni au Sass mensuel, ni aux collectes, ni aux Diayante, ni à la caisse, ni aux rapports financiers d'aucune dahira.

---

## FAQ — Règles importantes expliquées simplement

### Quelle est la différence entre « En retard de cotisation » et « Compte désactivé » ?
- **En retard de cotisation** est uniquement un **indicateur financier** du Sass mensuel (le membre a atteint le nombre de mois impayés configuré par la dahira). Son compte reste **actif** : il peut toujours se connecter à *Mon espace*, consulter sa carte et venir régler ses cotisations.
- **Compte désactivé** est une **décision administrative** prise manuellement sur la fiche du membre (par exemple s'il quitte la dahira). Un membre désactivé ne peut plus se connecter, n'a plus de carte de membre active et ne peut plus recevoir de paiement (Sass, collecte ou Diayante) tant que son compte n'est pas réactivé.

### Pourquoi ne peut-on jamais modifier ou supprimer une écriture de caisse ?
Pour garantir la **confiance** et la **transparence** au sein de la dahira. Dans une comptabilité saine, aucune trace financière ne doit pouvoir disparaître silencieusement. Si une erreur de montant, de membre ou de libellé survient, il suffit d'**annuler l'écriture avec un motif clair** : une contre-écriture annule son effet sur le solde (ainsi que sur le Sass mensuel, la collecte ou le Diayante lié), tout en laissant une trace honnête et vérifiable, puis vous pouvez enregistrer la bonne opération.

### Peut-on rouvrir une collecte après l'avoir clôturée ?
**Non.** La clôture d'une collecte est **définitive** : plus aucun nouveau paiement ne peut y être enregistré et les résultats restent figés pour les archives de la dahira. Si une erreur comptable est repérée après la clôture, il reste toutefois possible d'annuler l'écriture concernée depuis la **Caisse** en indiquant un motif.

### Pourquoi une promesse de Diayante n'augmente-t-elle pas tout de suite le solde de la caisse ?
Parce qu'une promesse déclarée par un membre depuis **Mon espace → Diayante** indique seulement une intention de donner. Pour que la caisse reflète toujours l'argent **réellement encaissé**, le montant n'entre en caisse qu'au moment où le Trésorier ou le Dieuwrigne **confirme** la réception avec un numéro de reçu unique.

### Quelles informations contient le QR code de la carte de membre ? Est-ce sécurisé ?
**Oui.** Le QR code ne contient que des informations simples d'identification : le nom de la dahira, le nom complet du membre, son numéro de membre (`DH-xxx`) et sa date d'adhésion. Il ne contient **jamais** de numéro de téléphone, de mot de passe, ni aucune donnée financière ou de cotisation, et il est généré localement sur votre appareil sans envoyer vos informations à un site externe.

### Pourquoi les mots de passe temporaires ne s'affichent-ils qu'une seule fois ?
Pour protéger la vie privée de chaque membre. Dès qu'un compte est créé (individuellement ou par import CSV), le mot de passe temporaire n'est jamais conservé en clair sur le serveur ni dans l'application. Une fois la fenêtre fermée, personne ne peut le relire. Si un membre perd son mot de passe temporaire avant sa première connexion, le **Dieuwrigne** peut simplement cliquer sur **Réinitialiser le mot de passe** sur sa fiche pour lui en générer un nouveau.

### Peut-on réutiliser le même numéro de reçu pour deux paiements ?
**Non au sein d'une même dahira.** Chaque paiement (Sass mensuel, collecte, Diayante confirmé, entrée manuelle ou dépense) doit avoir une référence de reçu unique dans votre dahira afin d'éviter les doubles saisies accidentelles. En revanche, chaque dahira gère librement sa propre numérotation sans jamais interférer avec les autres dahiras.

### Peut-on enregistrer une dépense s'il n'y a pas assez d'argent en caisse ?
**Non.** La plateforme empêche toute dépense supérieure au solde disponible : la caisse ne peut jamais passer en négatif. Il faut d'abord enregistrer les entrées correspondantes avant de saisir la dépense.

### Que se passe-t-il si je perds ma connexion Internet ?
L'application vous affiche un écran dédié indiquant que vous êtes hors ligne. Par mesure de confidentialité, **aucune donnée personnelle, aucun montant de caisse, aucun rapport financier, aucune carte de membre et aucun mot de passe temporaire** ne sont stockés sur votre téléphone ou votre ordinateur lorsque vous êtes hors ligne ou déconnecté. Dès que le réseau revient, vos données à jour réapparaissent automatiquement.
