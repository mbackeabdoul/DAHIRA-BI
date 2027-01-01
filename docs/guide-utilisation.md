# Guide d'utilisation — Dahira-Bi

Bienvenue sur **Dahira-Bi**, la plateforme de gestion des dahiras mourides.
Ce guide explique simplement, **sans jargon technique**, comment utiliser chaque fonctionnalité disponible aujourd'hui : **tableau de bord et alertes**, gestion des membres (avec photo et import de liste), rôles, Sass mensuel, collectes ponctuelles, dons volontaires (Diayante), caisse transparente, rapports financiers mensuels, cartes de membre avec QR code, **événements mourides avec présences et RSVP**, **paramètres de la dahira, logo, sauvegarde JSON, journal d'activité** et espace personnel.

---

## Vue rapide : qui fait quoi ?

Chaque personne connectée ne voit dans son menu que les rubriques correspondant à son rôle dans la dahira. À la connexion, le Dieuwrigne et tous les délégués arrivent directement sur le **Tableau de bord**, tandis qu'un Membre simple arrive sur **Mon espace**.

| Profil | Accès aux écrans | Ce qu'il peut faire | Ce qu'il ne peut pas faire |
|---|---|---|---|
| **Dieuwrigne** | Tableau de bord, Membres, Sass mensuel, Collectes, Diayante, Caisse, Rapports, Événements, Rôles, Paramètres, Mon espace | **Tout gérer dans sa dahira** : tableau de bord complet et alertes, membres (ajout, photo, import CSV, cartes de membre, désactivation, réinitialisation de mot de passe), rôles et délégations, Sass mensuel, collectes, Diayante, caisse, rapports mensuels, événements et présences, **paramètres de la dahira, logo, sauvegarde JSON et journal d'activité**. | Ne peut pas être désactivé lui-même. N'accède jamais aux autres dahiras. |
| **Adjoint** | Tableau de bord, Membres, Sass mensuel, Collectes, Diayante, Caisse, Rapports, Événements, Mon espace | Voir le tableau de bord complet (membres, finances, événements) et les alertes, gérer les membres (ajout, modification, photo, import CSV, cartes de membre, désactivation/réactivation), toutes les finances (Sass, collectes, Diayante, caisse, rapports) et les événements/présences. | Ne peut pas gérer les rôles, ni les paramètres/logo/sauvegarde JSON/journal d'activité, ni réinitialiser un mot de passe, ni modifier la fiche ou la photo du Dieuwrigne. |
| **Trésorier** | Tableau de bord *(finances + agenda)*, Sass mensuel, Collectes, Diayante, Caisse, Rapports, Événements *(lecture)*, Mon espace | Voir les indicateurs et alertes finances/agenda du tableau de bord, gérer le Sass mensuel, créer/clôturer des collectes, **rattacher une collecte à un événement** et encaisser les paiements, gérer les Diayante, tenir la caisse, imprimer/exporter les rapports mensuels et consulter l'agenda des événements. | Ne voit pas les compteurs Membres du tableau de bord ; ne peut pas gérer les membres, photos ou cartes d'autrui, ni créer/modifier/pointer les événements, ni gérer les rôles ou paramètres. |
| **Secrétaire** | Tableau de bord *(membres + agenda)*, Membres, Événements *(gestion)*, Mon espace | Voir les compteurs Membres et l'agenda sur le tableau de bord, gérer les membres (ajout, modification, photo, import CSV, cartes de membre, désactivation/réactivation) et **gérer les événements mourides** (création, modification, annulation, participants et pointage officiel des présences). | Ne voit aucun chiffre ni alerte financière sur le tableau de bord ; ne peut pas gérer le Sass, les collectes, les Diayante, la caisse ni les rapports ; ne peut pas gérer les rôles, paramètres, sauvegarde JSON, journal d'activité, ni réinitialiser un mot de passe ou modifier la fiche/photo du Dieuwrigne. |
| **Responsable culturel** | Tableau de bord *(agenda)*, Événements *(lecture)*, Mon espace *(+ futur module Leçons)* | Voir le prochain événement et les alertes d'agenda sur le tableau de bord, consulter les événements de la dahira et utiliser son espace personnel complet (7 onglets). Ses droits dédiés aux leçons s'activeront au prochain lot. | Ne voit aucun chiffre Membres ni Finances ; ne peut pas gérer les membres, les finances, le pointage des événements (sauf si un rôle avec la permission *Événements* lui est aussi attribué), les rôles ni les paramètres. |
| **Membre simple** | Événements *(lecture)*, Mon espace *(7 onglets)* | Consulter sa fiche, changer son mot de passe, suivre **son propre** Sass et **ses propres** collectes, déclarer une promesse de Diayante et suivre ses dons, consulter les **événements**, indiquer son **RSVP** et voir sa **présence officielle**, afficher/imprimer **sa propre carte de membre** et voir la synthèse globale de la caisse (totaux uniquement). | N'accède pas au tableau de bord ; ne voit jamais la fiche, la photo, la carte, les cotisations, les dons ni les présences d'un autre membre, ni le détail de la caisse, ni les rapports, ni les paramètres. |
| **Super admin** *(plateforme)* | Espace Super admin dédié | Voir la liste synthétique des dahiras (nom, ville, statut, Dieuwrigne, nombre de membres), suspendre ou réactiver une dahira. | **Ne voit jamais** les membres, photos, cartes, le Sass, les collectes, les Diayante, la caisse, les rapports, les événements, le tableau de bord, les paramètres, les sauvegardes JSON ni le journal d'activité d'aucune dahira. |

---

## Parcours 1 — Dieuwrigne

Le Dieuwrigne est le responsable principal de sa dahira. Il dispose de tous les droits de gestion sur sa dahira.

### 1. Créer sa dahira (`/register`)

1. Rendez-vous sur la page d'inscription (`/register`).
2. Renseignez le **nom de la dahira**, la **ville**, votre **nom complet**, votre **numéro de téléphone** et choisissez un **mot de passe** (8 caractères minimum).
3. Validez : votre dahira est **activée immédiatement** et vous êtes connecté directement sur votre **Tableau de bord** (`/dashboard`).
4. Votre propre fiche membre est créée automatiquement (vous êtes compté parmi les membres actifs et votre compte ne peut pas être désactivé par erreur).

### 2. Tableau de bord et alertes (`/dashboard`)

Dès la connexion, le Dieuwrigne et tous les délégués ayant au moins une responsabilité arrivent sur le **Tableau de bord** (`/dashboard`). Cet écran donne une vue d'ensemble claire et **n'affiche que les informations autorisées par le rôle de la personne connectée** :

- **Bloc Membres** *(visible par le Dieuwrigne, l'Adjoint, le Secrétaire ou un délégué ayant la permission Membres)* : nombre de membres actifs et de membres désactivés.
- **Bloc Finances** *(visible par le Dieuwrigne, l'Adjoint, le Trésorier ou un délégué ayant la permission Finances)* : solde réel de la caisse en FCFA, taux de cotisation du Sass du mois en cours et nombre de collectes ouvertes.
- **Bloc Événements** *(visible par tous les responsables accédant au tableau de bord)* : prochain événement programmé dans la dahira et nombre d'événements prévus ce mois-ci et dans les 7 prochains jours.

#### Utiliser la cloche d'alertes et le bouton « Rappel WhatsApp »
- En haut à droite de l'écran, une **cloche d'alertes** affiche une pastille lorsqu'il y a des points à surveiller dans les 7 prochains jours. Cliquez dessus pour ouvrir un résumé rapide, ou consultez la section **Alertes & rappels prioritaires** sur `/dashboard`.
- Les alertes sont elles aussi **filtrées selon vos permissions** :
  - **Cotisations Sass en retard** *(uniquement avec la permission Finances)* ;
  - **Collectes ouvertes dont la date limite arrive dans les 7 prochains jours** *(uniquement avec la permission Finances)* ;
  - **Événements programmés dans les 7 prochains jours** *(visible par tous les responsables)*.
- En face de chaque alerte, deux boutons vous aident à agir immédiatement :
  - **Consulter** : ouvre directement l'écran concerné (*Sass*, *Collectes* ou *Événements*) ;
  - **Rappel WhatsApp** : ouvre WhatsApp sur votre téléphone ou ordinateur avec un **message de rappel déjà pré-rédigé** (nom de la dahira, date ou échéance). Vous pouvez relire, modifier le texte et choisir librement à qui ou dans quel groupe WhatsApp l'envoyer : **rien n'est envoyé automatiquement** à votre place.

### 3. Gérer les membres (`/members`)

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

#### Modifier, ajouter une photo, afficher la carte, désactiver, réactiver ou réinitialiser un mot de passe
- **Modifier** : ouvrez la fiche d'un membre pour corriger son nom ou ses informations.
- **Photo du membre** : sur la fiche d'un membre, cliquez sur **Photo du membre** (ou **Changer la photo**) pour ajouter une photo au format **PNG, JPEG ou WebP (512 Ko maximum)**. Elle s'affiche sur la fiche et sur sa **carte de membre** (voir section 12 ci-dessous).
- **Afficher la carte de membre** : sur la fiche de tout membre **actif**, cliquez sur **Afficher la carte de membre** pour voir et imprimer sa carte numérique avec QR code (voir section 10 ci-dessous).
- **Désactiver / Réactiver** : aucun membre n'est jamais supprimé définitivement afin de préserver l'historique financier. Si un membre quitte la dahira, désactivez son compte : il ne pourra plus se connecter, n'aura plus de carte active et ne pourra plus recevoir de paiement (Sass, collecte ou Diayante) ni être pointé sur un événement. Vous pourrez toujours le réactiver plus tard.
- **Réinitialiser un mot de passe** *(réservé au Dieuwrigne)* : si un membre a oublié son mot de passe ou perdu son mot de passe temporaire, cliquez sur **Réinitialiser le mot de passe**. Un nouveau mot de passe temporaire unique est généré (et ses anciennes sessions sont immédiatement fermées).

### 4. Créer et déléguer les rôles (`/roles` ou depuis une fiche membre)

Pour partager la gestion au quotidien avec votre bureau :

1. Ouvrez la rubrique **Rôles** (`/roles`) ou attribuez un rôle directement depuis la **fiche d'un membre**.
2. Utilisez les rôles déjà prêts (**Adjoint**, **Trésorier**, **Secrétaire**, **Responsable culturel**, **Membre**) ou créez vos propres **rôles personnalisés** en cochant librement parmi les **4 permissions** :
   - **Membres** : gérer les fiches membres, leurs photos, l'import CSV et les cartes de membre ;
   - **Finances** : gérer le Sass mensuel, les collectes (y compris le lien avec un événement), les Diayante, la caisse et les rapports financiers mensuels ;
   - **Événements** : créer, modifier et annuler les événements mourides, gérer les participants et effectuer le pointage officiel des présences ;
   - **Leçons** : prêt pour le futur module Apprentissage.
3. Un même membre peut cumuler plusieurs rôles.
4. **Effet immédiat** : dès que vous attribuez ou retirez un rôle, les accès du membre (y compris son tableau de bord) sont mis à jour instantanément.

### 5. Gérer le Sass mensuel (`/sass`)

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

### 6. Gérer la Caisse immuable (`/cash`)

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

### 7. Organiser des Collectes — Sass événementiels ou personnalisés (`/collections`)

La rubrique **Collectes** sert à organiser les cotisations ponctuelles de la dahira (ex. Magal, Gamou, achat de sonorisation, projet social…).

#### Créer une collecte (et la rattacher éventuellement à un événement)
1. Ouvrez **Collectes** (`/collections`) et cliquez sur **Nouvelle collecte**.
2. Renseignez :
   - le **nom** de la collecte et une **description** facultative ;
   - le **montant demandé** : vous pouvez définir un **montant cible par participant** (identique pour tous les participants concernés) et/ou un **objectif global** libre en FCFA (nombre entier positif) ;
   - une **date limite** facultative, le caractère **obligatoire** ou **facultatif**, et éventuellement l'**événement actif** de la dahira auquel vous souhaitez rattacher cette collecte ;
   - les **participants concernés** : choisissez **Tous les membres actifs** de la dahira, ou une **sélection ciblée** de membres actifs précis.
3. Validez : la collecte est immédiatement ouverte et visible par les membres concernés dans leur espace personnel. Tant qu'une collecte est ouverte, un responsable Finances peut aussi la rattacher à un événement actif (ou la détacher) depuis le détail de la collecte.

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

### 8. Gérer les Diayante — dons volontaires (`/diayante`)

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

### 9. Consulter, imprimer et exporter les Rapports financiers mensuels (`/reports`)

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

### 10. Cartes de membre numériques & QR code (`/members` et Mon espace)

Chaque membre **actif** de la dahira dispose d'une carte numérique au format carte bancaire, consultable sur téléphone et prête à imprimer. Si le Dieuwrigne a ajouté un **logo de dahira** et si une **photo du membre** a été enregistrée, tous deux s'affichent automatiquement sur la carte (sinon, les initiales du membre et le logo par défaut sont affichés).

- **Pour imprimer sa propre carte** : tout membre actif ouvre **Mon espace → Ma carte** et clique sur **Imprimer ma carte**.
- **Pour imprimer la carte d'un autre membre** : le Dieuwrigne, l'Adjoint, le Secrétaire (ou un délégué ayant la permission *Membres*) ouvre **Membres** (`/members`), sélectionne la fiche du membre actif puis clique sur **Afficher la carte de membre** et **Imprimer**.
- **Pourquoi un membre désactivé n'a-t-il pas de carte ?** Par mesure de clarté et de sécurité, aucune carte active n'est émise pour un compte **Désactivé**. Si le membre est réactivé ultérieurement, sa carte redevient immédiatement disponible.
- **Que contient le QR code ?** Uniquement les informations d'identification imprimées sur la carte : le **nom de la dahira**, le **nom complet** du membre, son **numéro de membre** (`DH-xxx`) et sa **date d'adhésion**. Le QR code ne contient **jamais le numéro de téléphone, aucune photo, aucun mot de passe, ni aucune information financière ou de cotisation**. Il est fabriqué directement sur votre appareil sans rien transmettre à un service extérieur.

### 11. Gérer les Événements, présences et RSVP (`/events` et Mon espace → Événements)

La rubrique **Événements** (`/events`) permet de planifier la vie religieuse et associative de la dahira et de suivre les présences en toute clarté.

#### Créer un événement mouride et alterner Liste / Calendrier
1. Ouvrez **Événements** (`/events`) et cliquez sur **Nouvel événement** *(accessible au Dieuwrigne, à l'Adjoint, au Secrétaire ou à un délégué disposant de la permission Événements)*.
2. Renseignez :
   - un **titre** clair ;
   - le **type d'événement** parmi les 6 catégories mourides : **Réunion**, **Gamou**, **Magal**, **Ziar**, **Xassida** ou **Autre** ;
   - la **date et l'heure de début** (et une date/heure de fin facultative) ;
   - le **lieu** et une **description** facultative.
3. Pour parcourir vos événements au quotidien, utilisez les deux boutons en haut de l'écran :
   - **Vue Liste** : filtrable par période (*À venir*, *Passés*, *Tous*), par statut (*Planifié*, *Annulé*) et par type d'événement ;
   - **Vue Calendrier** : affiche tous les événements de la dahira sur un calendrier mensuel interactif (cliquez sur un événement pour ouvrir sa fiche détaillée).

#### Pointer les présences officielles (et gérer les participants)
1. Cliquez sur un événement planifié pour ouvrir sa fiche détaillée.
2. Dans l'onglet **Participants & présences** *(visible uniquement avec la permission Événements)*, vous pouvez associer **tous les membres actifs** de la dahira ou une **sélection de membres actifs**. *(Un membre désactivé ne peut jamais être ajouté ni pointé sur un événement, mais ses présences historiques passées restent visibles.)*
3. Pointez la présence officielle de chaque membre parmi trois statuts : **Présent**, **Absent** ou **Excusé**. Les totaux (présents, absents, excusés, taux de présence) sont calculés automatiquement.

#### Bien distinguer le RSVP du membre et le pointage officiel
- **Le RSVP (intention de participation)** : avant l'événement, chaque membre actif peut ouvrir **Mon espace → Événements** et indiquer librement s'il compte venir : **Participe**, **Peut-être** ou **Absent**. Cela aide le bureau à estimer le nombre de personnes attendues et à organiser la logistique.
- **Le pointage officiel** : c'est la feuille de présence réelle (**Présent**, **Absent** ou **Excusé**), validée **uniquement** par un responsable disposant de la permission *Événements* (Dieuwrigne, Adjoint, Secrétaire ou délégué autorisé).
- Les deux sont toujours séparés : changer son RSVP ne modifie jamais le pointage officiel, et un membre simple ne voit jamais les réponses ni les présences des autres membres.

#### Rattacher une collecte à un événement
- Un responsable **Finances** (Dieuwrigne, Adjoint ou Trésorier) peut relier une collecte ouverte à un événement planifié depuis **Collectes** (`/collections`), lors de la création ou sur le détail de la collecte.
- La fiche de l'événement affiche alors les collectes qui lui sont rattachées : tout membre voit le nom et le statut de la collecte, tandis que les **montants collectés** ne sont affichés qu'aux responsables ayant la permission *Finances*.

#### Que se passe-t-il si un événement est annulé ?
Un événement n'est jamais supprimé définitivement : il est **annulé avec un motif obligatoire** :
1. Sur la fiche d'un événement planifié, cliquez sur **Annuler l'événement**, saisissez la raison (ex. *Report lié à la météo*) et confirmez.
2. L'événement passe au statut **Annulé** : son motif apparaît clairement à tous les membres, et il n'est plus possible de le modifier, d'y pointer de nouvelles présences, d'y répondre par RSVP ni d'y rattacher une nouvelle collecte.
3. **Vos finances restent totalement protégées** : si une collecte était rattachée à cet événement, **la collecte, ses paiements et les écritures en caisse restent strictement intacts**. La collecte affiche simplement une mention **« Événement annulé »** pour garder un historique fidèle.

### 12. Paramètres de la dahira, logo, photo de membre, sauvegarde JSON et journal d'activité (`/settings` et `/members`)

La rubrique **Paramètres** (`/settings`) est **exclusivement réservée au Dieuwrigne** (aucun délégué, pas même l'Adjoint, n'y a accès). Elle est organisée en **3 onglets** :

#### 1. Onglet « Informations & Logo » (`/settings`)
- **Informations générales** : modifiez à tout moment le **nom de la dahira**, la **ville**, l'**adresse** et la **description**, puis enregistrez.
- **Logo de la dahira** : importez l'emblème de votre dahira au format **PNG, JPEG ou WebP (512 Ko maximum)**. Les fichiers SVG ou trop lourds sont refusés automatiquement par sécurité. Une fois enregistré, votre logo remplace l'icône par défaut dans le menu de l'application et apparaît sur toutes les **cartes de membre** de la dahira. Vous pouvez le remplacer ou le supprimer à tout moment.

#### Ajouter ou changer la photo d'un membre (`/members`)
- Depuis **Membres** (`/members`), ouvrez la fiche d'un membre et utilisez le bouton **Photo du membre** (ou **Changer la photo**) pour envoyer un portrait au format **PNG, JPEG ou WebP (512 Ko maximum)**.
- Cette action est accessible au Dieuwrigne ainsi qu'aux délégués ayant la permission *Membres* (Adjoint, Secrétaire), **sauf pour la photo du Dieuwrigne** que seul le Dieuwrigne peut modifier ou supprimer.
- La photo est affichée sur la fiche du membre et automatiquement sur sa **carte de membre** (elle reste privée au sein de votre dahira et n'est jamais incluse dans le QR code).

#### 2. Onglet « Sauvegarde JSON » (`/settings`)
- Cliquez sur **Télécharger la sauvegarde JSON** pour récupérer sur votre appareil un fichier complet contenant toutes les données de votre dahira (informations, membres, rôles, Sass, collectes, Diayante, caisse, événements, présences et journal).
- **Confidentialité garantie** : ce fichier de sauvegarde ne contient **jamais aucun mot de passe, aucun mot de passe temporaire ni aucune donnée secrète de connexion**. Conservez-le en lieu sûr pour les archives de la dahira.

#### 3. Onglet « Journal d'activité » (`/settings`)
- Retrace automatiquement, par ordre chronologique, les **actions importantes** effectuées dans la dahira : création/modification/désactivation de membres, réinitialisations de mot de passe, gestion des rôles, paiements et annulations en caisse, collectes, Diayante, événements, modifications des paramètres, ajouts de logo/photos et téléchargements de sauvegardes JSON.
- Vous pouvez filtrer le journal par **catégorie** (*Membres*, *Rôles*, *Finances*, *Événements*, *Paramètres*), par **auteur** et par **période**. Par sécurité, aucun mot de passe ni secret n'est jamais inscrit dans ce journal.

---

## Parcours 2 — Délégués (Trésorier, Adjoint, Secrétaire, Responsable culturel, rôle personnalisé)

Les délégués aident le Dieuwrigne au quotidien. Dès leur connexion, ils arrivent sur le **Tableau de bord** (`/dashboard`) dont les blocs et les alertes s'adaptent automatiquement à leurs permissions :

| Permission déléguée | Rôles concernés par défaut | Ce que le délégué voit et peut faire |
|---|---|---|
| **Membres** | Adjoint, Secrétaire, ou rôle personnalisé | Voit le bloc *Membres* sur `/dashboard` et accède à `/members` : consulter la liste, ajouter un membre (et récupérer son mot de passe temporaire), modifier une fiche, **ajouter ou supprimer la photo d'un membre**, **importer par CSV en 3 étapes**, afficher/imprimer la **carte de membre** d'un membre actif, désactiver ou réactiver un membre. |
| **Finances** | Adjoint, Trésorier, ou rôle personnalisé | Voit le bloc *Finances* et les alertes financières sur `/dashboard`, et accède à `/sass`, `/collections`, `/diayante`, `/cash` et `/reports` : gérer le Sass mensuel, créer/clôturer des collectes, **rattacher une collecte à un événement**, encaisser leurs paiements, gérer les campagnes Diayante, confirmer les promesses ou saisir les dons directs, tenir la caisse et imprimer/exporter les rapports financiers mensuels. |
| **Événements** | Adjoint, Secrétaire, ou rôle personnalisé | Accède à la gestion complète sur `/events` : créer, modifier et annuler (avec motif) les événements mourides, gérer les participants et effectuer le **pointage officiel des présences**. |
| **Leçons** | Adjoint, Responsable culturel, ou rôle personnalisé | Accède au bloc *Événements / Agenda* sur `/dashboard` ; la permission *Leçons* donnera accès au module d'apprentissage dans le prochain lot. |

### Ce qui reste toujours réservé au Dieuwrigne

Même avec des permissions déléguées (y compris pour un Adjoint ou un rôle personnalisé), certaines actions sensibles restent exclusivement réservées au Dieuwrigne :
- accéder à `/roles` pour créer, attribuer ou retirer des rôles ;
- accéder à `/settings` pour modifier les **paramètres de la dahira**, changer le **logo**, télécharger la **sauvegarde JSON** ou consulter le **journal d'activité** ;
- **réinitialiser le mot de passe** d'un membre ;
- **modifier la fiche ou la photo du Dieuwrigne**.

> Si le Dieuwrigne retire un rôle à un délégué, l'accès correspondant (y compris les blocs du tableau de bord) est immédiatement coupé dès l'action suivante.

---

## Parcours 3 — Membre simple

Un membre sans rôle de gestion dispose d'un espace personnel clair, simple et privé. À la connexion, il arrive directement sur **Mon espace** (`/my-space`) et peut aussi consulter le calendrier complet sur **Événements** (`/events`) en lecture seule.

### 1. Se connecter (`/login`) et changer son mot de passe temporaire

1. Rendez-vous sur `/login`, saisissez votre **numéro de téléphone** et le **mot de passe temporaire** remis par le Dieuwrigne ou le Secrétaire.
2. **Première connexion obligatoire** : un écran vous demande immédiatement de choisir votre **mot de passe personnel** (8 caractères minimum, différent du mot de passe temporaire). Tant que cette étape n'est pas validée, les autres écrans restent protégés.

### 2. Naviguer dans « Mon espace » (`/my-space`)

Votre espace personnel est organisé en **7 onglets** :

1. **Ma fiche & Sécurité**
   - Consultez vos informations personnelles : nom complet, téléphone, numéro de membre, date d'adhésion et rôles éventuels.
   - Changez volontairement votre mot de passe à tout moment depuis le formulaire dédié.
2. **Mon Sass mensuel**
   - Consultez d'un coup d'œil votre statut actuel de cotisation (**À jour**, **Partiel**, **En retard**, **Exonéré** ou **En attente**).
   - Parcourez le détail mois par mois (montant attendu, montant payé, reste à régler, exonération éventuelle) ainsi que l'historique complet de vos paiements et reçus.
   - **Confidentialité garantie** : vous ne voyez que votre propre situation, jamais celle des autres membres.
3. **Collectes**
   - Retrouvez toutes les collectes de la dahira qui vous concernent (ouvertes et clôturées), leur éventuel événement associé, votre statut personnel (**Payé**, **Partiel**, **Non payé**), ce que vous avez déjà versé, ce qu'il reste éventuellement à verser et l'historique de vos reçus.
   - Vous ne voyez jamais les versements des autres membres.
4. **Diayante**
   - Consultez le cumul et l'historique de **vos propres dons volontaires** (en attente, confirmés ou annulés).
   - **Déclarer une promesse de Diayante** : cliquez sur le bouton de déclaration, choisissez une campagne ouverte (ou indiquez une cause libre), saisissez le montant souhaité en FCFA et validez. Votre promesse passe au statut **En attente** jusqu'à ce que le Trésorier ou le Dieuwrigne confirme la réception de votre don avec un numéro de reçu.
5. **Événements**
   - Consultez tous les événements de la dahira (*À venir*, *Passés* ou *Tous*), leur date, leur lieu et leur motif éventuel d'annulation.
   - **Indiquer votre intention (RSVP)** : pour chaque événement planifié, cliquez sur **Participe**, **Peut-être** ou **Absent** afin d'aider le bureau à préparer l'organisation.
   - **Suivre votre présence officielle** : consultez le badge **Présence officielle** (*Présent*, *Absent*, *Excusé* ou *Non pointé*) validé par les responsables le jour de l'événement. Vous ne voyez jamais les présences des autres membres.
6. **Ma carte**
   - Affichez votre **carte de membre numérique** au format carte bancaire (logo et nom de la dahira, votre photo si elle a été ajoutée, votre nom complet, votre numéro de membre, votre date d'adhésion et votre QR code personnel).
   - Cliquez sur **Imprimer ma carte** pour l'imprimer ou l'enregistrer en PDF.
7. **Synthèse caisse**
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
- **Étanchéité stricte** : le Super admin n'a **jamais accès** aux fiches des membres, à leurs photos, à leurs cartes, au Sass mensuel, aux collectes, aux Diayante, à la caisse, aux rapports financiers, aux événements, au tableau de bord, aux paramètres, aux sauvegardes JSON ni au journal d'activité d'aucune dahira.

---

## FAQ — Règles importantes expliquées simplement

### Quelle est la différence entre mon « RSVP » et le « pointage officiel » d'un événement ?
- Le **RSVP** (*Participe*, *Peut-être*, *Absent*) est votre **intention annoncée à l'avance** depuis **Mon espace → Événements**, pour aider le bureau à s'organiser.
- Le **pointage officiel** (*Présent*, *Absent*, *Excusé*) est la présence réellement constatée et validée **uniquement par un responsable ayant la permission Événements** (Dieuwrigne, Adjoint, Secrétaire ou délégué autorisé). Modifier votre RSVP ne change jamais votre pointage officiel.

### Que devient une collecte si l'événement auquel elle était rattachée est annulé ?
**Elle reste totalement intacte**, tout comme l'argent déjà encaissé en caisse. Aucune écriture comptable n'est modifiée ni supprimée : la collecte affiche simplement la mention **« Événement annulé »**, et il devient seulement impossible de rattacher une nouvelle collecte à cet événement annulé.

### Pourquoi certains responsables ne voient-ils pas les mêmes chiffres sur le Tableau de bord ?
Pour respecter strictement le rôle de chacun. Par exemple, un **Secrétaire** voit les compteurs *Membres* et l'agenda des *Événements*, mais aucun solde de caisse ni alerte financière ; un **Trésorier** voit les chiffres et alertes *Finances* ainsi que l'agenda, mais pas les compteurs *Membres*. Le **Dieuwrigne** et l'**Adjoint** voient l'ensemble des blocs.

### Quels formats d'image sont acceptés pour le logo de la dahira et la photo d'un membre ?
Uniquement les formats **PNG, JPEG ou WebP**, avec une taille maximale de **512 Ko**. Les fichiers **SVG**, les documents ou les fichiers plus lourds sont refusés automatiquement par sécurité. Les images enregistrées ne sont visibles que par les personnes autorisées de votre propre dahira.

### La sauvegarde JSON contient-elle les mots de passe des membres ? Qui peut la télécharger ?
**Non, jamais.** La sauvegarde JSON exporte toutes les données utiles de votre dahira (membres, rôles, finances, événements, journal), mais exclut strictement tous les mots de passe, mots de passe temporaires et informations secrètes de connexion. Seul le **Dieuwrigne** peut télécharger cette sauvegarde et consulter le **journal d'activité**.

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
**Oui.** Le QR code ne contient que des informations simples d'identification : le nom de la dahira, le nom complet du membre, son numéro de membre (`DH-xxx`) et sa date d'adhésion. Il ne contient **jamais** de numéro de téléphone, de photo, de mot de passe, ni aucune donnée financière ou de cotisation, et il est généré localement sur votre appareil sans envoyer vos informations à un site externe.

### Pourquoi les mots de passe temporaires ne s'affichent-ils qu'une seule fois ?
Pour protéger la vie privée de chaque membre. Dès qu'un compte est créé (individuellement ou par import CSV), le mot de passe temporaire n'est jamais conservé en clair sur le serveur ni dans l'application. Une fois la fenêtre fermée, personne ne peut le relire. Si un membre perd son mot de passe temporaire avant sa première connexion, le **Dieuwrigne** peut simplement cliquer sur **Réinitialiser le mot de passe** sur sa fiche pour lui en générer un nouveau.

### Peut-on réutiliser le même numéro de reçu pour deux paiements ?
**Non au sein d'une même dahira.** Chaque paiement (Sass mensuel, collecte, Diayante confirmé, entrée manuelle ou dépense) doit avoir une référence de reçu unique dans votre dahira afin d'éviter les doubles saisies accidentelles. En revanche, chaque dahira gère librement sa propre numérotation sans jamais interférer avec les autres dahiras.

### Peut-on enregistrer une dépense s'il n'y a pas assez d'argent en caisse ?
**Non.** La plateforme empêche toute dépense supérieure au solde disponible : la caisse ne peut jamais passer en négatif. Il faut d'abord enregistrer les entrées correspondantes avant de saisir la dépense.

### Que se passe-t-il si je perds ma connexion Internet ?
L'application vous affiche un écran dédié indiquant que vous êtes hors ligne. Par mesure de confidentialité, **aucune donnée personnelle, aucun montant de caisse, aucun rapport financier, aucune carte de membre, aucun événement, aucune photo, aucune sauvegarde JSON, aucun journal d'activité et aucun mot de passe temporaire** ne sont stockés sur votre téléphone ou votre ordinateur lorsque vous êtes hors ligne ou déconnecté. Dès que le réseau revient, vos données à jour réapparaissent automatiquement.
