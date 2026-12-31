# Guide d'utilisation — Dahira-Bi

Bienvenue sur **Dahira-Bi**, la plateforme de gestion des dahiras mourides.
Ce guide explique simplement, **sans jargon technique**, comment utiliser chaque fonctionnalité disponible aujourd'hui (gestion des membres, import de liste, rôles, Sass mensuel, caisse transparente et espace personnel).

---

## Vue rapide : qui fait quoi ?

Chaque personne connectée ne voit dans son menu que les rubriques correspondant à son rôle dans la dahira.

| Profil | Accès aux écrans | Ce qu'il peut faire | Ce qu'il ne peut pas faire |
|---|---|---|---|
| **Dieuwrigne** | Membres, Sass mensuel, Caisse, Rôles, Mon espace | **Tout gérer dans sa dahira** : membres (ajout, import CSV, désactivation, réinitialisation de mot de passe), rôles et délégations, Sass mensuel et caisse. | Ne peut pas être désactivé lui-même. N'accède jamais aux autres dahiras. |
| **Adjoint** | Membres, Sass mensuel, Caisse, Mon espace | Gérer les membres (ajout, modification, import CSV, désactivation/réactivation), gérer le Sass mensuel et la caisse. | Ne peut pas gérer les rôles, ni réinitialiser un mot de passe, ni modifier la fiche du Dieuwrigne. |
| **Trésorier** | Sass mensuel, Caisse, Mon espace | Configurer le Sass, encaisser les paiements, accorder/lever des exonérations, enregistrer les entrées/dépenses et annuler une écriture avec motif. | Ne peut pas gérer les membres ni importer de fichier CSV, ni gérer les rôles. |
| **Secrétaire** | Membres, Mon espace | Ajouter, modifier, importer par CSV, désactiver ou réactiver les membres de la dahira. | Ne peut pas gérer le Sass ni la caisse, ni gérer les rôles, ni réinitialiser un mot de passe, ni modifier la fiche du Dieuwrigne. |
| **Responsable culturel** | Mon espace *(+ futurs modules Événements / Leçons)* | Consulter son espace personnel (fiche, son propre Sass, synthèse globale de la caisse). Ses droits dédiés s'activeront avec les prochains modules. | N'a pas accès à la gestion des membres, ni au Sass collectif, ni au détail de la caisse. |
| **Membre simple** | Mon espace | Consulter sa fiche, changer son mot de passe, suivre **son propre** Sass mensuel et voir la **synthèse globale** de la caisse (totaux uniquement). | Ne voit jamais la fiche ni les cotisations d'un autre membre, ni le détail des écritures de caisse. |
| **Super admin** *(plateforme)* | Espace Super admin dédié | Voir la liste synthétique des dahiras (nom, ville, statut, Dieuwrigne, nombre de membres), suspendre ou réactiver une dahira. | **Ne voit jamais** la liste des membres, leurs coordonnées, le Sass ni la caisse d'aucune dahira. |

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

#### Modifier, désactiver, réactiver ou réinitialiser un mot de passe
- **Modifier** : ouvrez la fiche d'un membre pour corriger son nom ou ses informations.
- **Désactiver / Réactiver** : aucun membre n'est jamais supprimé définitivement afin de préserver l'historique financier. Si un membre quitte la dahira, désactivez son compte : il ne pourra plus se connecter ni recevoir de paiement Sass. Vous pourrez toujours le réactiver plus tard.
- **Réinitialiser un mot de passe** *(réservé au Dieuwrigne)* : si un membre a oublié son mot de passe ou perdu son mot de passe temporaire, cliquez sur **Réinitialiser le mot de passe**. Un nouveau mot de passe temporaire unique est généré (et ses anciennes sessions sont immédiatement fermées).

### 3. Créer et déléguer les rôles (`/roles` ou depuis une fiche membre)

Pour partager la gestion au quotidien avec votre bureau :

1. Ouvrez la rubrique **Rôles** (`/roles`) ou attribuez un rôle directement depuis la **fiche d'un membre**.
2. Utilisez les rôles déjà prêts (**Adjoint**, **Trésorier**, **Secrétaire**, **Responsable culturel**, **Membre**) ou créez vos propres **rôles personnalisés** en cochant librement parmi les **4 permissions** :
   - **Membres** : gérer les fiches membres et l'import CSV ;
   - **Finances** : gérer le Sass mensuel et la caisse ;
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

- **Solde et totaux** : le solde global, le total des entrées Sass, les autres entrées manuelles et les dépenses sont toujours calculés automatiquement.
- **Ajouter une entrée manuelle** : pour enregistrer une recette hors Sass mensuel (don libre, contribution ponctuelle…), indiquez le montant entier en FCFA, un libellé clair, une référence de reçu unique et la date.
- **Enregistrer une dépense** : choisissez une **catégorie** (*Eau / Électricité*, *Loyer / Local*, *Organisation & logistique*, *Aide sociale*, *Fournitures & matériel*, *Transport*, *Autre*), un libellé/motif, le montant en FCFA et la référence de pièce. **Par sécurité, il est impossible d'enregistrer une dépense supérieure au solde disponible.**
- **Filtrer l'historique** : filtrez le journal par type d'opération (*Sass mensuel*, *Entrée manuelle*, *Dépense*, *Contre-écriture*) et par plage de dates.
- **Corriger une erreur (Annuler par contre-écriture)** : une écriture de caisse ne peut jamais être modifiée ni effacée. En cas d'erreur :
  1. Cliquez sur **Annuler** en face de l'écriture active concernée.
  2. Indiquez obligatoirement le **motif d'annulation**.
  3. La plateforme enregistre une **contre-écriture** datée portant votre nom, qui remet le solde à niveau.
  4. **Effet couplé** : si l'écriture annulée correspondait à un paiement de Sass mensuel, le paiement Sass du membre est automatiquement annulé et son statut de cotisation est recalculé immédiatement.
  5. Une écriture ne peut être annulée qu'**une seule fois** (et on ne peut pas annuler une contre-écriture). Si besoin, ressaisissez ensuite l'opération avec les bonnes informations.

---

## Parcours 2 — Délégués (Trésorier, Adjoint, Secrétaire, rôle personnalisé)

Les délégués aident le Dieuwrigne au quotidien. Leur menu s'adapte automatiquement aux permissions qui leur ont été confiées :

| Permission déléguée | Rôles concernés par défaut | Ce que le délégué voit et peut faire |
|---|---|---|
| **Membres** | Adjoint, Secrétaire, ou rôle personnalisé | Accède à `/members` : consulter la liste, ajouter un membre (et récupérer son mot de passe temporaire), modifier une fiche, **importer par CSV en 3 étapes**, désactiver ou réactiver un membre. |
| **Finances** | Adjoint, Trésorier, ou rôle personnalisé | Accède à `/sass` et `/cash` : configurer le Sass, encaisser les paiements, gérer les exonérations, suivre les cotisations, enregistrer entrées manuelles et dépenses, annuler une écriture avec motif. |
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

Votre espace personnel est organisé en **3 onglets** :

1. **Ma fiche & Sécurité**
   - Consultez vos informations personnelles : nom complet, téléphone, numéro de membre, date d'adhésion et rôles éventuels.
   - Changez volontairement votre mot de passe à tout moment depuis le formulaire dédié.
2. **Mon Sass mensuel**
   - Consultez d'un coup d'œil votre statut actuel de cotisation (**À jour**, **Partiel**, **En retard**, **Exonéré** ou **En attente**).
   - Parcourez le détail mois par mois (montant attendu, montant payé, reste à régler, exonération éventuelle) ainsi que l'historique complet de vos paiements et reçus.
   - **Confidentialité garantie** : vous ne voyez que votre propre situation, jamais celle des autres membres.
3. **Synthèse caisse**
   - Pour la transparence de la dahira, vous pouvez consulter les **totaux agrégés** du mois sélectionné : total des entrées du mois, total des dépenses du mois et solde global de la dahira.
   - Aucun nom de membre ni détail nominatif d'écriture n'y apparaît.

---

## Parcours 4 — Super admin (plateforme)

Le Super admin gère le bon fonctionnement global de la plateforme Dahira-Bi, dans un espace entièrement séparé des dahiras.

- **Accès discret** : la connexion se fait uniquement en saisissant directement l'adresse **`/super-admin/login`**. Par mesure de sécurité, aucun lien vers cet écran ne figure sur les pages publiques de connexion ou d'inscription.
- **Première connexion et profil** : comme tout compte initialisé, le Super admin doit changer son mot de passe initial dès sa première connexion. Il peut consulter et sécuriser son compte sur `/super-admin/profile`.
- **Gestion des dahiras (`/super-admin`)** :
  - Consulte uniquement la vue synthétique de chaque dahira : nom, ville, statut (*Active* ou *Suspendue*), date de création, nom/téléphone du Dieuwrigne et **compteurs agrégés** de membres actifs et désactivés.
  - Peut **suspendre** une dahira (en cas de besoin administratif : tous ses comptes sont immédiatement bloqués sur un écran d'information) puis la **réactiver** ensuite. Chaque changement de statut est historisé.
- **Étanchéité stricte** : le Super admin n'a **jamais accès** aux fiches des membres, ni au Sass mensuel, ni à la caisse d'aucune dahira.

---

## FAQ — Règles importantes expliquées simplement

### Quelle est la différence entre « En retard de cotisation » et « Compte désactivé » ?
- **En retard de cotisation** est uniquement un **indicateur financier** du Sass mensuel (le membre a atteint le nombre de mois impayés configuré par la dahira). Son compte reste **actif** : il peut toujours se connecter à *Mon espace*, consulter sa situation et venir régler ses cotisations.
- **Compte désactivé** est une **décision administrative** prise manuellement sur la fiche du membre (par exemple s'il quitte la dahira). Un membre désactivé ne peut plus se connecter et ne peut plus recevoir de paiement Sass tant que son compte n'est pas réactivé.

### Pourquoi ne peut-on jamais modifier ou supprimer une écriture de caisse ?
Pour garantir la **confiance** et la **transparence** au sein de la dahira. Dans une comptabilité saine, aucune trace financière ne doit pouvoir disparaître silencieusement. Si une erreur de montant, de membre ou de libellé survient, il suffit d'**annuler l'écriture avec un motif clair** : une contre-écriture annule son effet sur le solde (et sur le Sass lié), tout en laissant une trace honnête et vérifiable, puis vous pouvez enregistrer la bonne opération.

### Pourquoi les mots de passe temporaires ne s'affichent-ils qu'une seule fois ?
Pour protéger la vie privée de chaque membre. Dès qu'un compte est créé (individuellement ou par import CSV), le mot de passe temporaire n'est jamais conservé en clair sur le serveur ni dans l'application. Une fois la fenêtre fermée, personne ne peut le relire. Si un membre perd son mot de passe temporaire avant sa première connexion, le **Dieuwrigne** peut simplement cliquer sur **Réinitialiser le mot de passe** sur sa fiche pour lui en générer un nouveau.

### Peut-on réutiliser le même numéro de reçu pour deux paiements ?
**Non au sein d'une même dahira.** Chaque paiement Sass, entrée manuelle ou dépense doit avoir une référence de reçu unique dans votre dahira afin d'éviter les doubles saisies accidentelles. En revanche, chaque dahira gère librement sa propre numérotation sans jamais interférer avec les autres dahiras.

### Peut-on enregistrer une dépense s'il n'y a pas assez d'argent en caisse ?
**Non.** La plateforme empêche toute dépense supérieure au solde disponible : la caisse ne peut jamais passer en négatif. Il faut d'abord enregistrer les entrées correspondantes avant de saisir la dépense.

### Que se passe-t-il si je perds ma connexion Internet ?
L'application vous affiche un écran dédié indiquant que vous êtes hors ligne. Par mesure de confidentialité, **aucune donnée personnelle, aucun montant de caisse et aucun mot de passe temporaire** ne sont stockés sur votre téléphone ou votre ordinateur lorsque vous êtes hors ligne ou déconnecté. Dès que le réseau revient, vos données à jour réapparaissent automatiquement.
