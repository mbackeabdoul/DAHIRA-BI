# Scénarios Gherkin — Lot 2 : Sass mensuel, caisse immuable et import CSV

## Périmètre et conventions

Ces scénarios couvrent l'intégralité du périmètre fonctionnel du **Lot 2** (`L2-01` à `L2-13`, backlog `G1-Lot2` validé le 2026-12-31) ainsi que toutes les règles métier applicables :
- **Règles cœur Lot 2 :** `RM-07`, `RM-08`, `RM-09`, `RM-10`, `RM-11`, `RM-13`.
- **Règles transverses vérifiées sur le Lot 2 :** `RM-03`, `RM-04`, `RM-05`, `RM-06`, `RM-15`, `RM-16`, `RM-18`, plus la règle de cache hors ligne du Lot 2.
- **Hors périmètre :** `RM-12` (collectes clôturées) reste reportée au Lot 3.

### Décisions arbitrées (G1-Lot2) reflétées dans les scénarios

- **Q1 (`RM-11`) :** blocage strict côté serveur d'une dépense dépassant le solde actuel de caisse (`409` `INSUFFICIENT_BALANCE`).
- **Q2 (`L2-10` / `RM-05`) :** un membre simple consulte en lecture seule uniquement la synthèse mensuelle agrégée de sa dahira (`200`), sans aucune écriture nominative ni fiche d'autrui (`403` `FORBIDDEN`).
- **Q3 (`L2-09` / `RM-10`) :** l'annulation d'une écriture de caisse liée à un paiement Sass annule automatiquement le paiement Sass lié et recalcule immédiatement les échéances et le statut mensuel du membre.
- **Q4 (`L2-11` / `L2-12`) :** l'import CSV importe uniquement les lignes valides, ignore les lignes en erreur avec un rapport explicite, revalide côté serveur à la confirmation et remet les mots de passe temporaires une seule fois (`Cache-Control: no-store`).
- **Q5 (`L2-01` / `L2-02` / `L2-04` / `RM-13`) :** le statut Sass « en retard de cotisation » ne désactive jamais automatiquement le compte utilisateur ; un membre en retard reste `active` et peut payer ; seul un membre `disabled` est refusé au paiement (`400` `MEMBER_DISABLED`).
- **Q6 (`L2-01` / `L2-03`) :** montant mensuel unique par dahira, complété par des exonérations individuelles par mois.

### Conventions HTTP et codes d'erreur applicatifs

- **Succès :** `201` pour une création (paiement Sass, exonération, entrée manuelle, dépense, contre-écriture d'annulation, confirmation d'import CSV créant au moins un membre), `200` pour une lecture, mise à jour, téléchargement de modèle ou prévisualisation, `204` pour une opération sans contenu (levée d'exonération, changement de mot de passe, déconnexion).
- **Ordre de priorité strict des contrôles :** `429` → `401` → `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`, `FORBIDDEN`) → autres erreurs (`400`, `404`, `405`, `409`).
- **Codes applicatifs JSON (`{ "code": "...", "message": "..." }`) :**
  - `400` : `VALIDATION_ERROR` (`RM-07`, `RM-10` sans motif, entrées invalides), `MEMBER_DISABLED` (`RM-13`), `SASS_NOT_CONFIGURED`, `INVALID_CSV`, `NO_VALID_ROWS` ;
  - `403` : `DAHIRA_SUSPENDED` (`RM-16`), `PASSWORD_CHANGE_REQUIRED` (`RM-03`), `FORBIDDEN` (`RM-04`, `RM-05`, `RM-18`) ;
  - `404` : ressource absente ou appartenant à une autre dahira (`RM-15`) ;
  - `405` : `METHOD_NOT_ALLOWED` (`RM-09`, tentative `PUT`/`PATCH`/`DELETE` sur une écriture de caisse) ;
  - `409` : `RECEIPT_REFERENCE_ALREADY_EXISTS` (`RM-08`), `ALREADY_CANCELLED` (`RM-10`), `CANNOT_CANCEL_REVERSAL` (`RM-10`), `INSUFFICIENT_BALANCE` (`RM-11`).

```gherkin
# language: fr

Fonctionnalité: Configuration du Sass mensuel (L2-01)

  @L2-01 @RM-07 @RM-04 @valide @sass-config-valide
  Scénario: Un utilisateur autorisé configure le Sass mensuel de sa dahira
    Étant donné une dahira active
    Et un utilisateur authentifié disposant de la permission finances:manage dans cette dahira
    Quand il configure le Sass mensuel avec un montant unique de 2000 FCFA, un jour limite au 10 du mois et un délai de retard de 2 mois impayés
    Alors la configuration du Sass mensuel est enregistrée côté serveur
    Et le code HTTP est 200
    Et la réponse retourne le montant de 2000 FCFA, le jour limite 10 et le délai de retard 2

  @L2-01 @RM-07 @valide @sass-config-non-retroactive
  Scénario: Une modification du montant mensuel ne modifie pas rétroactivement les mois passés ou déjà réglés
    Étant donné une dahira active dont le Sass mensuel est configuré à 2000 FCFA
    Et des échéances passées et réglées déjà établies à 2000 FCFA pour les membres actifs
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il modifie le montant mensuel du Sass à 3000 FCFA
    Alors le code HTTP est 200
    Et le nouveau montant de 3000 FCFA s'applique uniquement aux mois futurs
    Et les montants dus et statuts des mois passés ou déjà réglés restent inchangés à 2000 FCFA

  @L2-01 @RM-07 @invalide @sass-config-montant-invalide
  Plan du scénario: Un montant de Sass mensuel nul, négatif, décimal ou textuel est refusé
    Étant donné un utilisateur authentifié disposant de la permission finances:manage dans une dahira active
    Quand il tente de configurer le Sass mensuel avec le montant <montant>
    Alors la configuration est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR
    Et la configuration existante reste inchangée

    Exemples:
      | montant       |
      | 0             |
      | -2000         |
      | 1500.5        |
      | "deux mille"  |

  @L2-01 @invalide @sass-config-parametres-invalides
  Plan du scénario: Un jour limite hors de 1 à 28 ou un délai de retard non strictement positif est refusé
    Étant donné un utilisateur authentifié disposant de la permission finances:manage dans une dahira active
    Quand il tente de configurer le Sass mensuel avec un montant de 2000 FCFA, le jour limite <jour_limite> et le délai de retard <delai_retard>
    Alors la configuration est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR

    Exemples:
      | jour_limite | delai_retard |
      | 0           | 2            |
      | 29          | 2            |
      | 31          | 2            |
      | 10          | 0            |
      | 10          | -1           |

  @L2-01 @RM-04 @invalide @sass-config-sans-permission
  Scénario: Un utilisateur sans permission finances:manage ne peut pas configurer le Sass mensuel
    Étant donné un membre authentifié de la dahira sans permission finances:manage
    Quand il tente de configurer ou modifier les paramètres du Sass mensuel
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN


Fonctionnalité: Paiements du Sass mensuel (L2-02)

  @L2-02 @RM-07 @RM-08 @RM-13 @RM-04 @valide @sass-paiement-complet
  Scénario: Un utilisateur autorisé enregistre un paiement complet de Sass mensuel pour un membre actif
    Étant donné une dahira active dont le Sass mensuel est configuré à 2000 FCFA
    Et un membre actif de cette dahira ayant le mois courant impayé
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il enregistre un paiement Sass de 2000 FCFA pour ce membre avec la référence de reçu "REC-SASS-001" et une date de paiement valide
    Alors le paiement Sass est enregistré
    Et le code HTTP est 201
    Et le statut du membre pour le mois courant est calculé côté serveur à "à jour"
    Et une écriture d'entrée en caisse immuable de type Sass mensuel de 2000 FCFA est automatiquement créée avec la référence "REC-SASS-001", l'auteur et la date
    Et le solde de la caisse augmente de 2000 FCFA

  @L2-02 @RM-07 @RM-08 @valide @sass-paiement-partiel
  Scénario: Un paiement partiel place l'échéance au statut partiel jusqu'au règlement complet
    Étant donné une dahira active dont le Sass mensuel est configuré à 2000 FCFA
    Et un membre actif de cette dahira ayant le mois courant impayé
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il enregistre un premier paiement Sass de 1200 FCFA avec la référence "REC-SASS-002"
    Alors le code HTTP est 201
    Et le statut calculé pour le mois courant est "partiel" avec 1200 FCFA payés et 800 FCFA restants
    Et une écriture de caisse de 1200 FCFA est créée
    Quand il enregistre un second paiement Sass de 800 FCFA avec la référence "REC-SASS-003"
    Alors le code HTTP est 201
    Et le statut calculé pour le mois courant devient "à jour" avec 2000 FCFA payés et 0 FCFA restant
    Et une seconde écriture de caisse de 800 FCFA est créée

  @L2-02 @RM-07 @RM-08 @valide @sass-paiement-anticipe-imputation
  Scénario: Un paiement excédentaire impute d'abord les retards les plus anciens, puis le mois courant, puis les mois suivants
    Étant donné une dahira active dont le Sass mensuel est configuré à 2000 FCFA
    Et un membre actif ayant un mois de retard M-1 impayé, le mois courant M impayé et le mois suivant M+1 impayé
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il enregistre un paiement Sass de 5000 FCFA avec la référence "REC-SASS-004"
    Alors le code HTTP est 201
    Et le serveur impute 2000 FCFA sur M-1 qui passe au statut "à jour"
    Et le serveur impute 2000 FCFA sur M qui passe au statut "à jour"
    Et le serveur impute 1000 FCFA par anticipation sur M+1 qui passe au statut "partiel" avec 1000 FCFA restants
    Et une écriture de caisse de type Sass mensuel de 5000 FCFA est automatiquement créée

  @L2-02 @RM-13 @valide @sass-paiement-membre-en-retard-actif
  Scénario: Un membre en retard de cotisation reste actif et peut recevoir un paiement Sass
    Étant donné une dahira active dont le seuil de retard Sass est de 2 mois impayés
    Et un membre actif ayant 3 mois de Sass impayés
    Alors son statut Sass calculé côté serveur est "en retard"
    Et son statut de compte membre reste "active" sans désactivation automatique
    Et ce membre peut toujours se connecter à son compte avec le code HTTP 200
    Quand un utilisateur autorisé disposant de la permission finances:manage enregistre un paiement Sass de 2000 FCFA avec la référence "REC-SASS-005" pour ce membre
    Alors le paiement est accepté
    Et le code HTTP est 201
    Et l'écriture de caisse correspondante est créée

  @L2-02 @RM-13 @invalide @sass-paiement-membre-desactive
  Scénario: Un paiement Sass pour un membre désactivé est refusé
    Étant donné une dahira active et un membre dont le statut de compte est "disabled"
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'enregistrer un paiement Sass de 2000 FCFA avec la référence "REC-SASS-006" pour ce membre désactivé
    Alors le paiement est refusé
    Et le code HTTP est 400
    Et le code d'erreur applicatif est MEMBER_DISABLED
    Et aucun paiement ni aucune écriture de caisse n'est créé

  @L2-02 @RM-07 @invalide @sass-paiement-montant-invalide
  Plan du scénario: Un paiement Sass avec un montant nul, négatif, décimal ou textuel est refusé
    Étant donné une dahira active et un membre actif
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'enregistrer un paiement Sass avec le montant <montant> et la référence "REC-SASS-INV"
    Alors le paiement est refusé
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR
    Et aucun paiement ni aucune écriture de caisse n'est créé

    Exemples:
      | montant  |
      | 0        |
      | -500     |
      | 1250.75  |
      | "mille"  |

  @L2-02 @RM-08 @invalide @sass-paiement-recu-doublon
  Scénario: Une référence de reçu déjà utilisée dans la même dahira est refusée pour un paiement Sass
    Étant donné une dahira active possédant déjà une écriture de caisse avec la référence de reçu "REC-2026-001"
    Et un membre actif de cette dahira
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'enregistrer un paiement Sass de 2000 FCFA avec la même référence de reçu "REC-2026-001"
    Alors le paiement est refusé
    Et le code HTTP est 409
    Et le code d'erreur applicatif est RECEIPT_REFERENCE_ALREADY_EXISTS
    Et aucun paiement ni aucune écriture de caisse n'est créé

  @L2-02 @RM-08 @RM-15 @valide @sass-paiement-recu-autre-dahira
  Scénario: Une référence de reçu déjà utilisée dans une dahira A est autorisée dans une dahira B
    Étant donné une dahira A possédant déjà une écriture de caisse avec la référence de reçu "REC-2026-001"
    Et une dahira B active avec un membre actif et un utilisateur disposant de la permission finances:manage
    Quand l'utilisateur de la dahira B enregistre un paiement Sass de 2000 FCFA avec la référence de reçu "REC-2026-001"
    Alors le paiement est accepté dans la dahira B
    Et le code HTTP est 201
    Et l'écriture de caisse est créée dans la dahira B sans collision avec la dahira A

  @L2-02 @RM-04 @invalide @sass-paiement-sans-permission
  Scénario: Un utilisateur sans permission finances:manage ne peut pas enregistrer un paiement Sass
    Étant donné un secrétaire ou un membre simple authentifié sans permission finances:manage
    Et un membre actif de sa dahira
    Quand il tente d'enregistrer un paiement Sass pour ce membre
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN


Fonctionnalité: Exonérations du Sass mensuel (L2-03)

  @L2-03 @RM-04 @valide @sass-exoneration-creation
  Scénario: Un utilisateur autorisé exonère un membre actif sur un ou plusieurs mois
    Étant donné une dahira active et un membre actif
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il enregistre une exonération pour ce membre sur les mois "2026-05" et "2026-06" avec le motif "Situation sociale"
    Alors les exonérations sont enregistrées avec l'auteur, la date et le motif
    Et le code HTTP est 201
    Et le statut Sass calculé du membre pour "2026-05" et "2026-06" est "exonéré"
    Et ces mois ne comptent ni dans les impayés ni dans le calcul du retard de cotisation

  @L2-03 @RM-04 @valide @sass-exoneration-levee
  Scénario: Un utilisateur autorisé lève une exonération sur un mois non réglé
    Étant donné un membre actif exonéré pour le mois "2026-07" non réglé
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il lève cette exonération
    Alors l'exonération est supprimée
    Et le code HTTP est 204
    Et le serveur recalcule immédiatement le statut normal du membre pour le mois "2026-07"

  @L2-03 @invalide @sass-exoneration-periode-invalide
  Scénario: Une exonération avec un mois invalide ou une liste vide est refusée
    Étant donné un utilisateur authentifié disposant de la permission finances:manage
    Et un membre actif de sa dahira
    Quand il soumet une demande d'exonération avec un mois mal formé tel que "2026-13" ou sans aucun mois
    Alors la demande est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR

  @L2-03 @RM-04 @invalide @sass-exoneration-sans-permission
  Scénario: Un utilisateur sans permission finances:manage ne peut pas créer ou lever une exonération
    Étant donné un utilisateur authentifié sans permission finances:manage
    Quand il tente de créer ou lever une exonération pour un membre de sa dahira
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN


Fonctionnalité: Suivi collectif et consultation personnelle du Sass mensuel (L2-04, L2-05)

  @L2-04 @RM-04 @valide @sass-suivi-collectif
  Scénario: Un utilisateur autorisé consulte la situation mensuelle des membres et filtre par mois et statut
    Étant donné une dahira active comprenant des membres actifs aux statuts "à jour", "partiel", "en retard" et "exonéré" ainsi qu'un membre au statut de compte "disabled"
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il consulte le suivi collectif du Sass pour le mois sélectionné, puis filtre par statut "en retard"
    Alors le code HTTP est 200
    Et les statuts, montants payés, montants restants et le taux de cotisation du mois sont calculés côté serveur
    Et les mois exonérés sont exclus du décompte des impayés
    Et le membre au statut de compte "disabled" reste distinct des membres actifs "en retard"

  @L2-04 @RM-04 @invalide @sass-suivi-collectif-sans-permission
  Scénario: Un utilisateur sans permission finances:manage ne peut pas consulter le suivi collectif du Sass
    Étant donné un membre simple, un secrétaire ou un responsable culturel authentifié sans permission finances:manage
    Quand il tente de consulter le suivi collectif du Sass mensuel de la dahira
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L2-05 @RM-05 @valide @sass-espace-membre-propre
  Scénario: Un membre actif consulte son propre statut et son historique de Sass mensuel
    Étant donné un membre simple actif authentifié possédant des paiements et des exonérations Sass
    Quand il consulte son propre statut et son historique de Sass dans son espace personnel
    Alors le code HTTP est 200
    Et la réponse contient son statut calculé côté serveur, le détail de ses échéances, ses paiements et ses exonérations
    Et aucune donnée financière d'un autre membre n'est présente dans la réponse

  @L2-05 @RM-05 @invalide @sass-historique-autrui-refuse
  Scénario: Un membre simple ne peut pas consulter le statut ou l'historique Sass d'un autre membre de sa dahira
    Étant donné un membre simple authentifié sans permission finances:manage
    Et un autre membre appartenant à la même dahira
    Quand le premier membre tente de consulter le statut ou l'historique Sass de l'autre membre
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN
    Et aucune donnée financière de l'autre membre n'est révélée


Fonctionnalité: Caisse — consultation, visibilité membre, entrées manuelles et dépenses (L2-06, L2-07, L2-08, L2-10)

  @L2-06 @RM-04 @valide @caisse-consultation-journal
  Scénario: Un utilisateur autorisé consulte le solde, les totaux agrégés et l'historique filtré de la caisse
    Étant donné une dahira active possédant des entrées Sass, des entrées manuelles, des dépenses et une contre-écriture d'annulation
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il consulte le solde, les totaux agrégés et le journal complet filtré par type et par plage de dates
    Alors le code HTTP est 200
    Et le solde actuel et les totaux par type sont calculés exclusivement côté serveur à partir des écritures et contre-écritures
    Et chaque écriture expose sa date, son type, sa catégorie éventuelle, son libellé, son montant en FCFA, sa référence de reçu, son auteur, son statut actif ou annulé et son lien éventuel vers sa contre-écriture

  @L2-06 @RM-04 @RM-05 @invalide @caisse-journal-sans-permission
  Scénario: Un membre simple ou un utilisateur sans finances:manage ne peut pas consulter le journal nominatif de la caisse
    Étant donné un membre simple ou un secrétaire authentifié sans permission finances:manage
    Quand il tente d'accéder au journal complet ou nominatif des écritures de caisse
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN
    Et aucune écriture de caisse n'est divulguée

  @L2-10 @RM-05 @valide @caisse-synthese-membre-simple
  Scénario: Un membre simple consulte la synthèse mensuelle agrégée de la caisse de sa dahira en lecture seule
    Étant donné une dahira active possédant des entrées et des dépenses sur le mois courant
    Et un membre simple actif authentifié de cette dahira
    Quand il consulte la synthèse mensuelle agrégée de la caisse
    Alors le code HTTP est 200
    Et la réponse contient uniquement les montants agrégés calculés côté serveur : total des entrées du mois, total des dépenses du mois et solde global actuel
    Et la réponse ne contient aucune écriture nominative, aucune référence de reçu, aucune identité de payeur ni aucune fiche d'autrui

  @L2-07 @RM-07 @RM-08 @RM-04 @valide @caisse-entree-manuelle-valide
  Scénario: Un utilisateur autorisé enregistre une entrée manuelle en caisse
    Étant donné une dahira active dont le solde actuel de caisse est de 10000 FCFA
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il enregistre une entrée manuelle de 15000 FCFA avec le libellé "Don ponctuel", la référence de reçu "REC-MAN-001" et une date valide
    Alors l'écriture d'entrée manuelle est créée de manière immuable avec son auteur et sa date côté serveur
    Et le code HTTP est 201
    Et le solde actuel de la caisse recalculé côté serveur passe à 25000 FCFA

  @L2-07 @RM-07 @invalide @caisse-entree-manuelle-invalide
  Plan du scénario: Une entrée manuelle avec un montant invalide ou un libellé vide est refusée
    Étant donné un utilisateur authentifié disposant de la permission finances:manage dans une dahira active
    Quand il tente d'enregistrer une entrée manuelle avec le montant <montant>, le libellé <libelle> et la référence "REC-MAN-INV"
    Alors l'enregistrement est refusé
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR
    Et le solde de la caisse reste inchangé

    Exemples:
      | montant  | libelle        |
      | 0        | "Don ponctuel" |
      | -1000    | "Don ponctuel" |
      | 500.25   | "Don ponctuel" |
      | "mille"  | "Don ponctuel" |
      | 5000     | ""             |

  @L2-07 @RM-08 @invalide @caisse-entree-manuelle-recu-doublon
  Scénario: Une entrée manuelle avec une référence de reçu déjà utilisée dans la même dahira est refusée
    Étant donné une dahira active possédant déjà une écriture avec la référence "REC-MAN-001"
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'enregistrer une entrée manuelle avec la référence "REC-MAN-001"
    Alors l'enregistrement est refusé
    Et le code HTTP est 409
    Et le code d'erreur applicatif est RECEIPT_REFERENCE_ALREADY_EXISTS

  @L2-08 @RM-07 @RM-08 @RM-11 @RM-04 @valide @caisse-depense-valide
  Scénario: Un utilisateur autorisé enregistre une dépense catégorisée inférieure ou égale au solde disponible
    Étant donné une dahira active dont le solde actuel de caisse est de 20000 FCFA
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il enregistre une dépense de 20000 FCFA dans la catégorie "Logistique" avec le libellé "Location sonorisation", la référence "DEP-2026-001" et une date valide
    Alors l'écriture de dépense immuable est créée avec son auteur et sa date côté serveur
    Et le code HTTP est 201
    Et le solde actuel de la caisse recalculé côté serveur passe à 0 FCFA

  @L2-08 @RM-11 @invalide @caisse-depense-solde-insuffisant
  Scénario: Une dépense supérieure au solde actuel de la caisse est bloquée côté serveur
    Étant donné une dahira active dont le solde actuel de caisse est de 10000 FCFA
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'enregistrer une dépense de 10001 FCFA dans la catégorie "Logistique" avec le libellé "Achat matériel" et la référence "DEP-2026-002"
    Alors la dépense est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est INSUFFICIENT_BALANCE
    Et aucune écriture n'est créée et le solde de la caisse reste à 10000 FCFA

  @L2-08 @RM-07 @invalide @caisse-depense-invalide
  Plan du scénario: Une dépense avec un montant invalide, une catégorie manquante ou un libellé vide est refusée
    Étant donné une dahira active dont le solde actuel de caisse est de 50000 FCFA
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'enregistrer une dépense avec le montant <montant>, la catégorie <categorie>, le libellé <libelle> et la référence "DEP-INV"
    Alors la dépense est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR
    Et le solde de la caisse reste inchangé

    Exemples:
      | montant  | categorie    | libelle          |
      | 0        | "Logistique" | "Achat nattes"   |
      | -500     | "Logistique" | "Achat nattes"   |
      | 99.9     | "Logistique" | "Achat nattes"   |
      | "cent"   | "Logistique" | "Achat nattes"   |
      | 2000     | ""           | "Achat nattes"   |
      | 2000     | "Logistique" | ""               |

  @L2-08 @RM-08 @invalide @caisse-depense-recu-doublon
  Scénario: Une dépense avec une référence de pièce déjà utilisée dans la même dahira est refusée
    Étant donné une dahira active possédant déjà une écriture avec la référence "DEP-2026-001"
    Et un solde de caisse suffisant
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'enregistrer une dépense avec la référence "DEP-2026-001"
    Alors la dépense est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est RECEIPT_REFERENCE_ALREADY_EXISTS

  @L2-08 @RM-08 @RM-15 @valide @caisse-depense-recu-autre-dahira
  Scénario: Une dépense peut utiliser une référence de pièce déjà utilisée dans une autre dahira
    Étant donné une dahira A possédant déjà une écriture avec la référence "DEP-2026-001"
    Et une dahira B active disposant d'un solde de 30000 FCFA et d'un utilisateur autorisé finances:manage
    Quand l'utilisateur de la dahira B enregistre une dépense de 5000 FCFA avec la référence "DEP-2026-001"
    Alors la dépense est créée dans la dahira B
    Et le code HTTP est 201

  @L2-07 @L2-08 @RM-04 @invalide @caisse-ecriture-sans-permission
  Scénario: Un utilisateur sans permission finances:manage ne peut enregistrer ni entrée manuelle ni dépense
    Étant donné un utilisateur authentifié sans permission finances:manage
    Quand il tente d'enregistrer une entrée manuelle ou une dépense en caisse
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN


Fonctionnalité: Immuabilité de la caisse et annulation par contre-écriture (L2-09)

  @L2-09 @RM-09 @invalide @caisse-immuabilite-modification-suppression
  Plan du scénario: Toute tentative de modification ou de suppression d'une écriture de caisse est refusée
    Étant donné une dahira active possédant une écriture de caisse existante
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand une requête HTTP <methode> est envoyée sur cette écriture de caisse
    Alors l'opération est refusée
    Et le code HTTP est 405
    Et le code d'erreur applicatif est METHOD_NOT_ALLOWED
    Et l'écriture de caisse initiale reste strictement inchangée en base

    Exemples:
      | methode |
      | PUT     |
      | PATCH   |
      | DELETE  |

  @L2-09 @RM-09 @RM-10 @RM-04 @valide @caisse-annulation-entree-manuelle
  Scénario: Un utilisateur autorisé annule une écriture de caisse active avec un motif obligatoire
    Étant donné une dahira active possédant une entrée manuelle active de 15000 FCFA et un solde de 25000 FCFA
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il annule cette écriture en fournissant le motif "Erreur de montant saisi"
    Alors une contre-écriture immuable datée portant son auteur et le motif est créée
    Et le code HTTP est 201
    Et l'écriture initiale reste intacte en base avec le statut annulé et un lien vers la contre-écriture
    Et le solde actuel de la caisse recalculé côté serveur passe à 10000 FCFA

  @L2-09 @RM-09 @RM-10 @valide @caisse-annulation-entree-sass-couplee
  Scénario: L'annulation d'une écriture de caisse issue d'un paiement Sass annule automatiquement le paiement Sass lié et recalcule le statut mensuel
    Étant donné une dahira active dont le Sass mensuel est configuré à 2000 FCFA
    Et un membre actif dont le mois courant est au statut "à jour" suite à un paiement Sass de 2000 FCFA lié à l'écriture de caisse E1
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il annule l'écriture de caisse E1 avec le motif "Erreur de membre sélectionné"
    Alors le code HTTP est 201
    Et une contre-écriture de caisse neutralisant E1 est créée
    Et le paiement Sass lié est automatiquement annulé côté serveur
    Et les échéances et le statut mensuel du membre sont immédiatement recalculés côté serveur et le mois courant n'est plus "à jour"

  @L2-09 @RM-10 @invalide @caisse-annulation-sans-motif
  Scénario: L'annulation d'une écriture de caisse sans motif est refusée
    Étant donné une dahira active possédant une écriture de caisse active
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'annuler cette écriture sans motif ou avec un motif vide
    Alors l'annulation est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR
    Et aucune contre-écriture n'est créée et le solde reste inchangé

  @L2-09 @RM-10 @invalide @caisse-double-annulation
  Scénario: Une écriture de caisse déjà annulée ne peut pas être annulée une seconde fois
    Étant donné une dahira active possédant une écriture de caisse déjà annulée par une contre-écriture
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'annuler une seconde fois cette écriture initiale avec un motif valide
    Alors l'annulation est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est ALREADY_CANCELLED
    Et aucune seconde contre-écriture n'est créée

  @L2-09 @RM-10 @invalide @caisse-annulation-contre-ecriture
  Scénario: Une contre-écriture d'annulation ne peut pas elle-même être annulée
    Étant donné une dahira active possédant une contre-écriture d'annulation
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'annuler cette contre-écriture avec un motif valide
    Alors l'annulation est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est CANNOT_CANCEL_REVERSAL
    Et aucune contre-écriture supplémentaire n'est créée

  @L2-09 @RM-04 @invalide @caisse-annulation-sans-permission
  Scénario: Un utilisateur sans permission finances:manage ne peut pas annuler une écriture de caisse
    Étant donné un utilisateur authentifié sans permission finances:manage
    Et une écriture de caisse active de sa dahira
    Quand il tente d'annuler cette écriture avec un motif valide
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN


Fonctionnalité: Import CSV des membres — modèle, prévisualisation et confirmation (L2-11, L2-12)

  @L2-11 @RM-04 @valide @csv-modele-telechargement
  Scénario: Un utilisateur autorisé télécharge le modèle CSV des membres
    Étant donné un utilisateur authentifié disposant de la permission members:manage dans une dahira active
    Quand il télécharge le modèle CSV d'import des membres
    Alors le code HTTP est 200
    Et le fichier CSV retourné contient les colonnes obligatoires nom_complet et telephone ainsi que la colonne facultative date_adhesion

  @L2-11 @RM-06 @RM-04 @valide @csv-previsualisation-valide-et-erreurs
  Scénario: La prévisualisation CSV analyse les lignes valides, les erreurs de format et les doublons sans écrire en base
    Étant donné une dahira active et un utilisateur authentifié disposant de la permission members:manage
    Et un numéro de téléphone déjà associé à un compte existant sur la plateforme dans la même dahira ou dans une autre dahira
    Quand il soumet à la prévisualisation un fichier CSV contenant des lignes valides, un nom vide, un téléphone invalide, une date d'adhésion invalide, un doublon interne au fichier et le téléphone déjà utilisé sur la plateforme
    Alors le code HTTP est 200
    Et la réponse restitue ligne par ligne le statut valide ou erreur avec le motif précis ainsi que les compteurs de synthèse
    Et aucun compte ni aucune fiche membre n'est créé en base de données

  @L2-11 @invalide @csv-fichier-invalide-ou-colonnes-manquantes
  Plan du scénario: Un fichier non CSV, vide ou dépourvu d'une colonne obligatoire est refusé
    Étant donné un utilisateur authentifié disposant de la permission members:manage dans une dahira active
    Quand il soumet à la prévisualisation un fichier <cas_fichier>
    Alors l'analyse est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est INVALID_CSV
    Et aucun compte ni aucune fiche membre n'est créé en base

    Exemples:
      | cas_fichier                      |
      | non CSV ou illisible             |
      | vide sans en-tête                |
      | sans colonne nom_complet         |
      | sans colonne telephone           |

  @L2-11 @RM-04 @invalide @csv-previsualisation-sans-permission
  Scénario: Un utilisateur sans permission members:manage ne peut ni télécharger le modèle ni prévisualiser un import CSV
    Étant donné un trésorier, un responsable culturel ou un membre simple authentifié sans permission members:manage
    Quand il tente de télécharger le modèle CSV ou de prévisualiser un fichier CSV
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L2-12 @RM-06 @RM-04 @valide @csv-confirmation-partielle-et-secrets
  Scénario: La confirmation d'import CSV crée uniquement les lignes valides, retourne le rapport d'erreurs et remet les mots de passe temporaires une seule fois
    Étant donné un utilisateur authentifié disposant de la permission members:manage dans une dahira active
    Et un fichier CSV contenant deux lignes valides (dont une sans date_adhesion) et deux lignes en erreur (un format invalide et un téléphone déjà utilisé dans une autre dahira)
    Quand il confirme l'import CSV
    Alors le code HTTP est 201
    Et seules les deux lignes valides sont créées en base avec numéro de membre généré côté serveur et date du jour par défaut lorsque date_adhesion est omise
    Et les deux lignes en erreur sont ignorées et listées avec leur motif dans le rapport d'erreurs retourné
    Et le serveur génère un mot de passe temporaire aléatoire cryptographiquement sûr pour chaque membre créé
    Et seul le hash du mot de passe est conservé en base et aucun password_hash n'apparaît dans la réponse
    Et la réponse porte l'en-tête Cache-Control: no-store
    Et les mots de passe temporaires sont remis une seule fois dans cette réponse, ne sont jamais journalisés et ne peuvent être relus par aucune requête ultérieure

  @L2-12 @RM-06 @invalide @csv-confirmation-revalidation-doublon-telephone
  Scénario: La confirmation revalide l'unicité globale du téléphone si un numéro devient utilisé entre l'aperçu et la confirmation
    Étant donné un utilisateur authentifié disposant de la permission members:manage ayant prévisualisé un fichier CSV avec deux lignes valides
    Et qu'entre l'aperçu et la confirmation, le numéro de téléphone de la première ligne est enregistré dans une autre dahira
    Quand il confirme l'import CSV
    Alors le code HTTP est 201
    Et la première ligne est rejetée pour doublon de téléphone dans le rapport d'erreurs sans création en doublon
    Et seule la seconde ligne encore valide est créée avec son mot de passe temporaire unique en Cache-Control: no-store

  @L2-12 @RM-06 @invalide @csv-confirmation-aucune-ligne-valide
  Scénario: Une confirmation d'import CSV dont toutes les lignes sont invalides ou en doublon ne crée aucun compte
    Étant donné un utilisateur authentifié disposant de la permission members:manage dans une dahira active
    Et un jeu de données CSV dont toutes les lignes sont en erreur ou en doublon de téléphone
    Quand il confirme l'import CSV
    Alors aucun compte ni aucune fiche membre n'est créé en base
    Et le code HTTP est 400
    Et le code d'erreur applicatif est NO_VALID_ROWS
    Et le rapport d'erreurs détaille les lignes rejetées

  @L2-12 @RM-03 @invalide @csv-membre-importe-bloque-avant-changement-mdp
  Scénario: Un membre importé par CSV ne peut pas accéder aux fonctions métier avant d'avoir changé son mot de passe temporaire
    Étant donné un membre créé par import CSV avec son mot de passe temporaire unique
    Quand il se connecte avec son téléphone et ce mot de passe temporaire
    Alors le code HTTP est 200 et la réponse indique que le changement de mot de passe est obligatoire
    Quand il tente de consulter son statut Sass ou la synthèse caisse avant de changer ce mot de passe
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est PASSWORD_CHANGE_REQUIRED

  @L2-12 @RM-03 @valide @csv-membre-importe-acces-apres-changement-mdp
  Scénario: Un membre importé par CSV accède à son espace après avoir changé son mot de passe temporaire
    Étant donné un membre créé par import CSV connecté avec son mot de passe temporaire
    Quand il change son mot de passe temporaire via POST /auth/password/change
    Alors le code HTTP est 204
    Quand il consulte ensuite son statut Sass personnel et la synthèse mensuelle agrégée de la caisse
    Alors l'accès est accordé
    Et le code HTTP est 200

  @L2-12 @RM-04 @invalide @csv-confirmation-sans-permission
  Scénario: Un utilisateur sans permission members:manage ne peut pas confirmer un import CSV
    Étant donné un trésorier ou un membre simple authentifié sans permission members:manage
    Quand il tente de confirmer un import CSV
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN
    Et aucun compte n'est créé


Fonctionnalité: Sécurité transverse, isolation multi-dahiras et cache hors ligne du Lot 2 (L2-13)

  @L2-13 @RM-04 @invalide @lot2-revocation-role-immediate
  Scénario: Le retrait d'un rôle finances:manage ou members:manage révoque immédiatement les accès Lot 2
    Étant donné un utilisateur connecté disposant d'un rôle personnalisé avec finances:manage ou members:manage
    Et que le Dieuwrigne retire ce rôle
    Quand cet utilisateur appelle avec sa session existante une action Sass, caisse ou import CSV qui dépendait de ce rôle
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L2-13 @RM-04 @invalide @lot2-non-authentifie
  Scénario: Une requête non authentifiée sur une route Lot 2 reçoit 401 avant 403
    Étant donné une personne qui n'est pas connectée
    Quand elle appelle une route Sass, caisse ou import CSV
    Alors l'accès est refusé
    Et le code HTTP est 401
    Et le code HTTP n'est pas 403

  @L2-13 @RM-15 @valide @lot2-isolation-propre-dahira
  Scénario: Un utilisateur autorisé agit sur les ressources Sass et caisse de sa propre dahira
    Étant donné un utilisateur authentifié de la dahira A disposant de la permission finances:manage
    Et un membre et une écriture de caisse appartenant à la dahira A
    Quand il consulte l'historique Sass de ce membre puis annule cette écriture avec un motif valide
    Alors la consultation reçoit le code HTTP 200 et l'annulation reçoit le code HTTP 201

  @L2-13 @RM-15 @invalide @lot2-isolation-paiement-sass-autre-dahira
  Scénario: Une dahira ne peut pas enregistrer un paiement Sass pour un membre d'une autre dahira
    Étant donné un utilisateur authentifié de la dahira A disposant de la permission finances:manage
    Et un membre actif appartenant à la dahira B
    Quand l'utilisateur de la dahira A tente d'enregistrer un paiement Sass pour ce membre de la dahira B
    Alors la ressource est refusée
    Et le code HTTP est 404
    Et aucun paiement ni aucune écriture de caisse n'est créé
    Et aucune donnée de la dahira B n'est révélée

  @L2-13 @RM-15 @invalide @lot2-isolation-historique-sass-autre-dahira
  Scénario: Une dahira ne peut pas consulter le statut ou l'historique Sass d'un membre d'une autre dahira
    Étant donné un utilisateur authentifié de la dahira A disposant de la permission finances:manage
    Et un membre appartenant à la dahira B
    Quand l'utilisateur de la dahira A tente de consulter le statut ou l'historique Sass de ce membre de la dahira B
    Alors la ressource est refusée
    Et le code HTTP est 404
    Et aucune donnée de la dahira B n'est révélée

  @L2-13 @RM-15 @invalide @lot2-isolation-exoneration-autre-dahira
  Scénario: Une dahira ne peut ni créer ni lever une exonération Sass d'une autre dahira
    Étant donné un utilisateur authentifié de la dahira A disposant de la permission finances:manage
    Et un membre et une exonération appartenant à la dahira B
    Quand l'utilisateur de la dahira A tente de créer une exonération pour ce membre ou de lever l'exonération de la dahira B
    Alors l'opération est refusée
    Et le code HTTP est 404
    Et aucune donnée de la dahira B n'est révélée

  @L2-13 @RM-15 @invalide @lot2-isolation-annulation-caisse-autre-dahira
  Scénario: Une dahira ne peut ni consulter ni annuler une écriture de caisse d'une autre dahira
    Étant donné un utilisateur authentifié de la dahira A disposant de la permission finances:manage
    Et une écriture de caisse active appartenant à la dahira B
    Quand l'utilisateur de la dahira A tente de consulter ou d'annuler cette écriture de la dahira B avec un motif valide
    Alors l'opération est refusée
    Et le code HTTP est 404
    Et aucune contre-écriture n'est créée
    Et aucune donnée de la dahira B n'est révélée

  @L2-13 @RM-16 @valide @lot2-dahira-active
  Scénario: Une dahira active n'est pas bloquée sur les routes du Lot 2 au titre de la suspension
    Étant donné une dahira active et un utilisateur authentifié disposant des permissions requises
    Quand il consulte la synthèse de caisse ou le suivi Sass de sa dahira
    Alors l'action est autorisée
    Et le code HTTP est 200

  @L2-13 @RM-16 @invalide @lot2-dahira-suspendue
  Plan du scénario: Un compte d'une dahira suspendue ne peut effectuer aucune action Sass, caisse ou import CSV
    Étant donné une dahira suspendue
    Et un compte authentifié de cette dahira possédant une session encore ouverte et les permissions métier correspondantes
    Quand ce compte appelle l'action Lot 2 "<action>"
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est DAHIRA_SUSPENDED

    Exemples:
      | action                     |
      | configuration Sass         |
      | paiement Sass              |
      | création d'exonération     |
      | suivi collectif Sass       |
      | historique Sass personnel  |
      | journal de caisse          |
      | synthèse caisse membre     |
      | entrée manuelle en caisse  |
      | dépense en caisse          |
      | annulation de caisse       |
      | prévisualisation CSV       |
      | confirmation CSV           |

  @L2-13 @RM-18 @valide @lot2-super-admin-espace-separe
  Scénario: Le super admin accède uniquement à son espace séparé sans aucune donnée financière du Lot 2
    Étant donné un super admin authentifié dont le mot de passe initial a été changé
    Et une dahira disposant de paiements Sass et d'écritures de caisse
    Quand le super admin consulte la liste des dahiras dans son espace séparé
    Alors le code HTTP est 200
    Et seuls les champs de gestion autorisés et les compteurs de membres actifs et désactivés sont retournés
    Et aucun solde de caisse, aucun montant Sass et aucune identité de membre n'est accessible

  @L2-13 @RM-18 @invalide @lot2-super-admin-interdit
  Plan du scénario: Le super admin ne peut accéder à aucune route Sass, caisse ou import CSV
    Étant donné un super admin authentifié dont le mot de passe initial a été changé
    Quand il appelle la route Lot 2 "<route>"
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN
    Et aucune donnée financière ou de membre n'est révélée

    Exemples:
      | route                      |
      | configuration Sass         |
      | paiement Sass              |
      | gestion d'exonération      |
      | suivi collectif Sass       |
      | espace Sass membre         |
      | journal de caisse          |
      | synthèse caisse membre     |
      | entrée manuelle en caisse  |
      | dépense en caisse          |
      | annulation d'écriture      |
      | modèle CSV                 |
      | prévisualisation CSV       |
      | confirmation CSV           |

  @L2-13 @L2-cache @valide @lot2-cache-hors-ligne-aucune-donnee-financiere
  Scénario: Hors ligne, aucune donnée financière ni aucun mot de passe temporaire CSV n'est mis en cache
    Étant donné un utilisateur ayant consulté le suivi Sass, le journal ou la synthèse de caisse et confirmé un import CSV
    Quand l'appareil perd sa connexion réseau
    Alors seule la coquille statique de l'application reste disponible en cache
    Et aucune donnée Sass, aucune écriture ou solde de caisse et aucun mot de passe temporaire CSV n'est conservé dans Cache API, localStorage ou IndexedDB

  @L2-13 @L2-cache @valide @lot2-cache-vide-deconnexion
  Scénario: La déconnexion vide le cache de l'application et ne laisse aucune donnée Lot 2 accessible
    Étant donné un utilisateur authentifié ayant consulté des écrans Lot 2 ou confirmé un import CSV
    Quand l'utilisateur se déconnecte via DELETE /auth/sessions/current
    Alors la session est révoquée avec le code HTTP 204
    Et le cache de l'application est vidé
    Et aucune donnée financière ni aucun mot de passe temporaire issu de l'import CSV ne reste accessible
```

## Tableau récapitulatif de traçabilité — Lot 2

| Règle / Exigence | ID Backlog | Tags Gherkin — cas valides | Tags Gherkin — cas invalides | Codes attendus (valide / invalide) |
|---|---|---|---|---|
| **RM-07** (montant entier > 0 FCFA) | `L2-01`, `L2-02`, `L2-07`, `L2-08` | `@sass-config-valide`, `@sass-config-non-retroactive`, `@sass-paiement-complet`, `@sass-paiement-partiel`, `@sass-paiement-anticipe-imputation`, `@caisse-entree-manuelle-valide`, `@caisse-depense-valide` | `@sass-config-montant-invalide`, `@sass-paiement-montant-invalide`, `@caisse-entree-manuelle-invalide`, `@caisse-depense-invalide` | `200` ou `201` / `400` (`VALIDATION_ERROR`) |
| **RM-08** (référence reçu unique par dahira) | `L2-02`, `L2-07`, `L2-08` | `@sass-paiement-complet`, `@sass-paiement-recu-autre-dahira`, `@caisse-entree-manuelle-valide`, `@caisse-depense-valide`, `@caisse-depense-recu-autre-dahira` | `@sass-paiement-recu-doublon`, `@caisse-entree-manuelle-recu-doublon`, `@caisse-depense-recu-doublon` | `201` / `409` (`RECEIPT_REFERENCE_ALREADY_EXISTS`) |
| **RM-09** (immuabilité de la caisse) | `L2-09` | `@caisse-annulation-entree-manuelle`, `@caisse-annulation-entree-sass-couplee` | `@caisse-immuabilite-modification-suppression` (`PUT`, `PATCH`, `DELETE`) | `201` (contre-écriture) / `405` (`METHOD_NOT_ALLOWED`) |
| **RM-10** (annulation unique avec motif + couplage Sass Q3) | `L2-09` | `@caisse-annulation-entree-manuelle`, `@caisse-annulation-entree-sass-couplee` | `@caisse-annulation-sans-motif`, `@caisse-double-annulation`, `@caisse-annulation-contre-ecriture` | `201` / `400` (`VALIDATION_ERROR`), `409` (`ALREADY_CANCELLED`, `CANNOT_CANCEL_REVERSAL`) |
| **RM-11** (dépense ≤ solde, Q1) | `L2-08` | `@caisse-depense-valide` | `@caisse-depense-solde-insuffisant` | `201` / `409` (`INSUFFICIENT_BALANCE`) |
| **RM-13** (membre désactivé vs retard Q5) | `L2-02`, `L2-04` | `@sass-paiement-complet`, `@sass-paiement-membre-en-retard-actif` | `@sass-paiement-membre-desactive` | `201` / `400` (`MEMBER_DISABLED`) |
| **RM-03** (changement obligatoire mot de passe CSV) | `L2-12` | `@csv-membre-importe-acces-apres-changement-mdp` | `@csv-membre-importe-bloque-avant-changement-mdp` | `204` puis `200` / `403` (`PASSWORD_CHANGE_REQUIRED`) |
| **RM-04** (permissions serveur `finances:manage` / `members:manage`) | `L2-01` à `L2-04`, `L2-06` à `L2-09`, `L2-11` à `L2-13` | `@sass-config-valide`, `@sass-paiement-complet`, `@sass-exoneration-creation`, `@sass-suivi-collectif`, `@caisse-consultation-journal`, `@csv-modele-telechargement`, `@csv-confirmation-partielle-et-secrets` | `@sass-config-sans-permission`, `@sass-paiement-sans-permission`, `@sass-exoneration-sans-permission`, `@sass-suivi-collectif-sans-permission`, `@caisse-journal-sans-permission`, `@caisse-ecriture-sans-permission`, `@caisse-annulation-sans-permission`, `@csv-previsualisation-sans-permission`, `@csv-confirmation-sans-permission`, `@lot2-revocation-role-immediate`, `@lot2-non-authentifie` | `200` / `201` / `204` / `401` puis `403` (`FORBIDDEN`) |
| **RM-05** (données personnelles + synthèse caisse Q2) | `L2-05`, `L2-10` | `@sass-espace-membre-propre`, `@caisse-synthese-membre-simple` | `@sass-historique-autrui-refuse`, `@caisse-journal-sans-permission` | `200` / `403` (`FORBIDDEN`) |
| **RM-06** (unicité globale téléphone en import CSV Q4) | `L2-11`, `L2-12` | `@csv-previsualisation-valide-et-erreurs`, `@csv-confirmation-partielle-et-secrets` | `@csv-confirmation-revalidation-doublon-telephone`, `@csv-confirmation-aucune-ligne-valide` | `200` / `201` (lignes valides) ou `400` (aucune ligne valide) |
| **RM-15** (isolation multi-dahiras) | `L2-02`, `L2-03`, `L2-06`, `L2-09`, `L2-13` | `@lot2-isolation-propre-dahira`, `@sass-paiement-recu-autre-dahira`, `@caisse-depense-recu-autre-dahira` | `@lot2-isolation-paiement-sass-autre-dahira`, `@lot2-isolation-historique-sass-autre-dahira`, `@lot2-isolation-exoneration-autre-dahira`, `@lot2-isolation-annulation-caisse-autre-dahira` | `200` / `201` / `404` |
| **RM-16** (dahira suspendue) | `L2-13` | `@lot2-dahira-active` | `@lot2-dahira-suspendue` | `200` / `403` (`DAHIRA_SUSPENDED`) |
| **RM-18** (étanchéité super admin) | `L2-13` | `@lot2-super-admin-espace-separe` | `@lot2-super-admin-interdit` | `200` / `403` (`FORBIDDEN`) |
| **Cache hors ligne Lot 2** | `L2-13` | `@lot2-cache-hors-ligne-aucune-donnee-financiere`, `@lot2-cache-vide-deconnexion` | Vérification absence de données financières & secrets CSV dans Cache API / storage | `204` (déconnexion) |
