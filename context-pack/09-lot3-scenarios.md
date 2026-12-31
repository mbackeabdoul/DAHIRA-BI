# Scénarios Gherkin — Lot 3 : Collectes, Diayante, rapports financiers mensuels et cartes de membre

## Périmètre et conventions

Ces scénarios couvrent l'intégralité du périmètre fonctionnel du **Lot 3** (`L3-01` à `L3-14`, backlog `G1-Lot3` validé le 2026-12-31) ainsi que toutes les règles métier applicables :
- **Nouvelle règle cœur Lot 3 :** `RM-12` (clôture définitive des collectes).
- **Règles financières et métier étendues au Lot 3 :** `RM-07`, `RM-08`, `RM-09`, `RM-10`, `RM-11`, `RM-13`.
- **Règles transverses vérifiées sur le Lot 3 :** `RM-03`, `RM-04`, `RM-05`, `RM-15`, `RM-16`, `RM-18`, plus la politique de cache hors ligne du Lot 3.

### Décisions arbitrées (G1-Lot3) reflétées dans les scénarios

- **Q1 (`L3-07`) :** un membre actif peut déclarer une promesse de Diayante (statut `pending`, sans écriture en caisse), confirmée ensuite par `finances:manage` avec référence de reçu unique (`200`, statut `confirmed`, entrée en caisse de type `diayante`) ; `finances:manage` peut aussi enregistrer directement un don remis en main propre (`201`, statut `confirmed` + entrée en caisse).
- **Q2 (`L3-01`, `L3-02`) :** une collecte cible tous les membres actifs ou une sélection de membres actifs, avec soit un montant cible identique par participant, soit une collecte libre avec objectif global seul ; les paiements partiels sont autorisés.
- **Q3 (`L3-04`, `RM-12`) :** la clôture d'une collecte est définitive (aucune réouverture ; tout paiement ultérieur est refusé en `409 COLLECTION_CLOSED`).
- **Q4 (`L3-09`, `RM-10`) :** l'annulation motivée d'une écriture de caisse de type `collection` ou `diayante` annule automatiquement le paiement de collecte ou le Diayante lié et recalcule immédiatement la progression, l'historique membre, le solde et le rapport mensuel.
- **Q5 (`L3-10`, `L3-11`) :** rapport financier mensuel calculé côté serveur avec vue imprimable A4/PDF propre et export CSV serveur (`text/csv`, `Cache-Control: no-store`, protection anti-CSV injection).
- **Q6 (`L3-12`, `L3-13`) :** le QR code de la carte de membre contient uniquement des données publiques non sensibles (nom de la dahira, nom complet, numéro `DH-xxx`, date d'adhésion — jamais téléphone, secret ni donnée financière) ; la carte d'un membre `disabled` est bloquée (`400 MEMBER_DISABLED`), y compris côté gestionnaire.

### Conventions HTTP et codes d'erreur applicatifs

- **Succès :** `201` pour une création (collecte, paiement de collecte, campagne Diayante, promesse ou saisie directe Diayante, contre-écriture d'annulation), `200` pour une lecture, clôture, confirmation de promesse ou export CSV, `204` pour changement de mot de passe ou déconnexion.
- **Ordre de priorité strict des contrôles :** `429` → `401` → `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`, `FORBIDDEN`) → `405` → `404` / `400` / `409`.
- **Codes applicatifs JSON (`{ "code": "...", "message": "..." }`) :**
  - `400` : `VALIDATION_ERROR` (`RM-07`, `RM-10` sans motif, mois invalide), `MEMBER_DISABLED` (`RM-13`, Q6) ;
  - `403` : `DAHIRA_SUSPENDED` (`RM-16`), `PASSWORD_CHANGE_REQUIRED` (`RM-03`), `FORBIDDEN` (`RM-04`, `RM-05`, `RM-18`) ;
  - `404` : `NOT_FOUND` (ressource absente ou appartenant à une autre dahira, `RM-15`) ;
  - `405` : `METHOD_NOT_ALLOWED` (`RM-09`, tentative `PUT`/`PATCH`/`DELETE` sur écriture de caisse) ;
  - `409` : `RECEIPT_REFERENCE_ALREADY_EXISTS` (`RM-08`), `COLLECTION_CLOSED` (`RM-12`), `COLLECTION_ALREADY_CLOSED`, `CAMPAIGN_CLOSED`, `CAMPAIGN_ALREADY_CLOSED`, `ALREADY_CONFIRMED`, `ALREADY_CANCELLED` (`RM-10`), `CANNOT_CANCEL_REVERSAL` (`RM-10`), `INSUFFICIENT_BALANCE` (`RM-11`).

```gherkin
# language: fr

Fonctionnalité: Collectes — création, paiements, suivi, clôture et espace membre (L3-01 à L3-05)

  @L3-01 @RM-07 @RM-04 @valide @collecte-creation-montant-fixe
  Scénario: Un utilisateur autorisé crée une collecte à montant cible identique pour tous les membres actifs
    Étant donné une dahira active comptant trois membres actifs et un membre désactivé
    Et un utilisateur authentifié disposant de la permission finances:manage dans cette dahira
    Quand il crée la collecte "Collecte Magal 2026" obligatoire avec un montant cible de 5000 FCFA par participant, une date limite valide et la portée "tous les membres actifs"
    Alors la collecte est créée à l'état ouverte avec les trois membres actifs ciblés
    Et le code HTTP est 201
    Et l'objectif global calculé côté serveur est de 15000 FCFA et le membre désactivé n'est pas inclus dans les participants ciblés

  @L3-01 @RM-07 @RM-04 @valide @collecte-creation-libre-selection
  Scénario: Un utilisateur autorisé crée une collecte libre avec objectif global sur une sélection de membres actifs
    Étant donné une dahira active et deux membres actifs sélectionnés de cette dahira
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il crée la collecte facultative "Achat matériel sono" en mode libre avec un objectif global de 50000 FCFA, sans montant fixe par participant, ciblant ces deux membres actifs
    Alors la collecte est créée à l'état ouverte avec un objectif global de 50000 FCFA et les deux participants sélectionnés
    Et le code HTTP est 201

  @L3-01 @RM-07 @invalide @collecte-creation-invalide
  Plan du scénario: Une collecte avec un nom vide ou un montant nul, négatif, décimal ou textuel est refusée
    Étant donné un utilisateur authentifié disposant de la permission finances:manage dans une dahira active
    Quand il tente de créer une collecte avec le nom <nom>, le montant cible <montant_cible> et l'objectif global <objectif>
    Alors la création est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR

    Exemples:
      | nom                | montant_cible | objectif |
      | ""                 | 5000          | 15000    |
      | "Collecte test"    | 0             | null     |
      | "Collecte test"    | -2000         | null     |
      | "Collecte test"    | 1500.5        | null     |
      | "Collecte test"    | "cinq mille"  | null     |
      | "Collecte libre"   | null          | 0        |
      | "Collecte libre"   | null          | -10000   |
      | "Collecte libre"   | null          | 2500.25  |
      | "Collecte vide"    | null          | null     |

  @L3-01 @RM-15 @invalide @collecte-creation-membre-autre-dahira
  Scénario: La création d'une collecte sélectionnant un membre d'une autre dahira est refusée
    Étant donné un utilisateur authentifié de la dahira A disposant de la permission finances:manage
    Et un membre actif appartenant à la dahira B
    Quand il tente de créer une collecte en incluant ce membre de la dahira B dans la sélection
    Alors la création est refusée
    Et le code HTTP est 404
    Et aucune collecte n'est créée et aucune donnée de la dahira B n'est révélée

  @L3-01 @RM-04 @invalide @collecte-creation-sans-permission
  Scénario: Un utilisateur sans permission finances:manage ne peut pas créer de collecte
    Étant donné un secrétaire ou un membre simple authentifié sans permission finances:manage
    Quand il tente de créer une collecte
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L3-02 @RM-07 @RM-08 @RM-13 @RM-04 @valide @collecte-paiement-complet-et-partiel
  Scénario: Un utilisateur autorisé enregistre des paiements partiel puis complet sur une collecte ouverte reliée à la caisse
    Étant donné une dahira active possédant une collecte ouverte à 5000 FCFA par participant incluant un membre actif
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il enregistre un premier paiement de collecte de 3000 FCFA pour ce membre avec la référence de reçu "REC-COL-001" et une date valide
    Alors le paiement est enregistré avec le code HTTP 201
    Et le statut du participant est calculé côté serveur à "partiel" avec 3000 FCFA versés et 2000 FCFA restants
    Et une écriture d'entrée en caisse immuable de type "collection" de 3000 FCFA est automatiquement créée avec la référence "REC-COL-001", l'auteur et la date
    Quand il enregistre un second paiement de collecte de 2000 FCFA pour ce membre avec la référence "REC-COL-002"
    Alors le paiement est enregistré avec le code HTTP 201
    Et le statut du participant passe à "payé" avec 5000 FCFA versés et 0 FCFA restant
    Et une seconde écriture de caisse de type "collection" de 2000 FCFA augmente le solde de caisse de 5000 FCFA au total

  @L3-02 @RM-07 @invalide @collecte-paiement-montant-invalide
  Plan du scénario: Un paiement de collecte avec un montant nul, négatif, décimal ou textuel est refusé
    Étant donné une collecte ouverte et un membre actif de la dahira
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'enregistrer un paiement de collecte avec le montant <montant> et la référence "REC-COL-INV"
    Alors le paiement est refusé
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR
    Et aucune écriture de caisse n'est créée

    Exemples:
      | montant  |
      | 0        |
      | -1000    |
      | 1250.5   |
      | "mille"  |

  @L3-02 @RM-08 @invalide @collecte-paiement-recu-doublon
  Scénario: Un paiement de collecte avec une référence de reçu déjà utilisée dans la même dahira est refusé
    Étant donné une dahira active possédant déjà une écriture de caisse avec la référence "REC-2026-100"
    Et une collecte ouverte et un membre actif de cette dahira
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'enregistrer un paiement de collecte de 5000 FCFA avec la référence "REC-2026-100"
    Alors le paiement est refusé
    Et le code HTTP est 409
    Et le code d'erreur applicatif est RECEIPT_REFERENCE_ALREADY_EXISTS
    Et aucun paiement ni aucune écriture de caisse n'est créé

  @L3-02 @RM-08 @RM-15 @valide @collecte-paiement-recu-autre-dahira
  Scénario: Une référence de reçu déjà utilisée dans une dahira A est autorisée pour un paiement de collecte dans une dahira B
    Étant donné une dahira A possédant déjà une écriture de caisse avec la référence "REC-2026-100"
    Et une dahira B active possédant une collecte ouverte, un membre actif et un utilisateur finances:manage
    Quand l'utilisateur de la dahira B enregistre un paiement de collecte de 5000 FCFA avec la référence "REC-2026-100"
    Alors le paiement est accepté dans la dahira B avec le code HTTP 201

  @L3-02 @RM-13 @invalide @collecte-paiement-membre-desactive
  Scénario: Un paiement de collecte pour un membre désactivé est refusé
    Étant donné une collecte ouverte et un membre de la dahira au statut de compte "disabled"
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'enregistrer un paiement de collecte de 5000 FCFA avec la référence "REC-COL-DIS" pour ce membre désactivé
    Alors le paiement est refusé
    Et le code HTTP est 400
    Et le code d'erreur applicatif est MEMBER_DISABLED
    Et aucun paiement ni aucune écriture de caisse n'est créé

  @L3-02 @RM-04 @invalide @collecte-paiement-sans-permission
  Scénario: Un utilisateur sans permission finances:manage ne peut pas enregistrer un paiement de collecte
    Étant donné un membre simple ou un secrétaire authentifié sans permission finances:manage
    Et une collecte ouverte de sa dahira
    Quand il tente d'enregistrer un paiement de collecte
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L3-03 @RM-04 @valide @collecte-suivi-progression
  Scénario: Un utilisateur autorisé consulte la progression et les participants d'une collecte calculés côté serveur
    Étant donné une dahira active possédant une collecte ouverte avec des participants aux statuts "payé", "partiel" et "non payé" ainsi qu'un membre devenu "disabled"
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il consulte la liste des collectes filtrée par état puis le détail de cette collecte et filtre les participants non payés
    Alors le code HTTP est 200
    Et le montant total collecté, l'objectif, le reste à collecter, le pourcentage de progression et les statuts individuels sont calculés côté serveur
    Et le membre au statut de compte "disabled" est clairement distingué de tout retard financier

  @L3-03 @RM-04 @invalide @collecte-suivi-sans-permission
  Scénario: Un utilisateur sans permission finances:manage ne peut pas consulter le suivi collectif des collectes
    Étant donné un membre simple, un secrétaire ou un responsable culturel sans permission finances:manage
    Quand il tente de consulter le suivi collectif ou la liste nominative des participants d'une collecte
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L3-04 @RM-12 @RM-04 @valide @collecte-cloture-definitive
  Scénario: Un utilisateur autorisé clôture définitivement une collecte ouverte
    Étant donné une dahira active possédant une collecte ouverte
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il clôture cette collecte
    Alors la collecte passe définitivement à l'état "clôturée" avec sa date et son auteur de clôture enregistrés côté serveur
    Et le code HTTP est 200
    Et aucune opération de réouverture n'est permise

  @L3-04 @RM-12 @invalide @collecte-double-cloture
  Scénario: Une collecte déjà clôturée ne peut pas être clôturée une seconde fois
    Étant donné une dahira active possédant une collecte déjà clôturée
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente de clôturer à nouveau cette collecte
    Alors l'opération est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est COLLECTION_ALREADY_CLOSED

  @L3-02 @L3-04 @RM-12 @invalide @collecte-paiement-apres-cloture
  Scénario: Tout paiement sur une collecte clôturée est refusé côté serveur
    Étant donné une dahira active possédant une collecte clôturée et un membre actif
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'enregistrer un paiement de 5000 FCFA avec la référence "REC-COL-CLOSED" sur cette collecte clôturée
    Alors le paiement est refusé
    Et le code HTTP est 409
    Et le code d'erreur applicatif est COLLECTION_CLOSED
    Et aucun paiement ni aucune écriture de caisse n'est créé

  @L3-04 @RM-04 @invalide @collecte-cloture-sans-permission
  Scénario: Un utilisateur sans permission finances:manage ne peut pas clôturer une collecte
    Étant donné un utilisateur authentifié sans permission finances:manage
    Et une collecte ouverte de sa dahira
    Quand il tente de clôturer cette collecte
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L3-05 @RM-05 @valide @collecte-espace-membre-propre
  Scénario: Un membre actif consulte ses propres collectes et l'historique de ses versements
    Étant donné un membre simple actif authentifié ciblé par une collecte ouverte et une collecte clôturée avec des versements enregistrés
    Quand il consulte ses collectes et ses versements dans son espace personnel
    Alors le code HTTP est 200
    Et la réponse contient uniquement les collectes qui le concernent, son statut personnel, son montant attendu et versé et ses propres versements calculés côté serveur
    Et aucune donnée nominative de paiement d'un autre membre n'apparaît dans la réponse

  @L3-05 @RM-05 @invalide @collecte-versements-autrui-refuse
  Scénario: Un membre simple ne peut pas consulter les versements de collecte d'un autre membre
    Étant donné un membre simple authentifié sans permission finances:manage
    Et un autre membre de la même dahira
    Quand le premier membre tente de consulter les collectes ou versements de l'autre membre
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN
    Et aucune donnée financière de l'autre membre n'est divulguée


Fonctionnalité: Diayante — campagnes, promesses, confirmations, saisies directes et espace membre (L3-06 à L3-08)

  @L3-06 @RM-07 @RM-04 @valide @diayante-campagne-creation
  Scénario: Un utilisateur autorisé crée une campagne Diayante ouverte
    Étant donné un utilisateur authentifié disposant de la permission finances:manage dans une dahira active
    Quand il crée la campagne Diayante "Ziar Touba 2026" avec la cause "Frais de déplacement" et un objectif indicatif de 100000 FCFA
    Alors la campagne est créée à l'état ouverte
    Et le code HTTP est 201

  @L3-06 @RM-07 @invalide @diayante-campagne-invalide
  Plan du scénario: Une campagne Diayante avec un nom vide ou un objectif indicatif invalide est refusée
    Étant donné un utilisateur authentifié disposant de la permission finances:manage dans une dahira active
    Quand il tente de créer une campagne Diayante avec le nom <nom> et l'objectif indicatif <objectif>
    Alors la création est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR

    Exemples:
      | nom            | objectif  |
      | ""             | 50000     |
      | "Ziar 2026"    | 0         |
      | "Ziar 2026"    | -5000     |
      | "Ziar 2026"    | 1250.5    |
      | "Ziar 2026"    | "dix"     |

  @L3-06 @RM-04 @valide @diayante-campagne-cloture
  Scénario: Un utilisateur autorisé clôture une campagne Diayante ouverte
    Étant donné une dahira active possédant une campagne Diayante ouverte
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il clôture cette campagne Diayante
    Alors son état passe à "clôturée"
    Et le code HTTP est 200

  @L3-06 @invalide @diayante-campagne-double-cloture
  Scénario: Une campagne Diayante déjà clôturée ne peut pas être clôturée une seconde fois
    Étant donné une dahira active possédant une campagne Diayante déjà clôturée
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente de clôturer à nouveau cette campagne
    Alors l'opération est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est CAMPAIGN_ALREADY_CLOSED

  @L3-06 @L3-07 @invalide @diayante-don-campagne-cloturee
  Scénario: Aucun don Diayante ne peut être rattaché à une campagne clôturée
    Étant donné une dahira active possédant une campagne Diayante clôturée et un membre actif
    Quand le membre tente de déclarer une promesse ou qu'un utilisateur finances:manage tente d'enregistrer un don direct sur cette campagne clôturée
    Alors l'opération est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est CAMPAIGN_CLOSED
    Et aucun don ni aucune écriture de caisse n'est créé

  @L3-06 @RM-04 @invalide @diayante-campagne-sans-permission
  Scénario: Un utilisateur sans permission finances:manage ne peut ni créer ni clôturer une campagne Diayante
    Étant donné un membre simple ou un secrétaire authentifié sans permission finances:manage
    Quand il tente de créer ou de clôturer une campagne Diayante
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L3-07 @RM-07 @RM-05 @valide @diayante-promesse-membre
  Scénario: Un membre actif déclare une promesse de Diayante qui n'entre pas en caisse avant confirmation
    Étant donné une dahira active dont le solde de caisse est de 20000 FCFA
    Et un membre actif authentifié de cette dahira
    Quand il déclare une promesse de Diayante de 10000 FCFA sur une campagne ouverte ou une cause libre "Entraide"
    Alors la promesse est enregistrée au statut "pending"
    Et le code HTTP est 201
    Et aucune écriture de caisse n'est créée et le solde de la caisse reste inchangé à 20000 FCFA

  @L3-07 @RM-08 @RM-04 @valide @diayante-confirmation-promesse
  Scénario: Un utilisateur autorisé confirme une promesse de Diayante et crée l'écriture en caisse
    Étant donné une dahira active possédant une promesse de Diayante au statut "pending" de 10000 FCFA pour un membre actif et un solde de caisse de 20000 FCFA
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il confirme la réception de ce Diayante avec la référence de reçu "REC-DIA-001" et une date de réception valide
    Alors le code HTTP est 200
    Et le Diayante passe au statut "confirmed" avec la référence "REC-DIA-001"
    Et une écriture d'entrée en caisse immuable de type "diayante" de 10000 FCFA est automatiquement créée avec auteur et date
    Et le solde de la caisse passe à 30000 FCFA

  @L3-07 @invalide @diayante-double-confirmation
  Scénario: Une promesse de Diayante déjà confirmée ne peut pas être confirmée une seconde fois
    Étant donné une dahira active possédant un Diayante déjà au statut "confirmed"
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente de confirmer à nouveau ce Diayante avec une référence de reçu valide
    Alors l'opération est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est ALREADY_CONFIRMED
    Et aucune nouvelle écriture de caisse n'est créée

  @L3-07 @RM-04 @invalide @diayante-confirmation-sans-permission
  Scénario: Un membre simple ou un utilisateur sans finances:manage ne peut ni confirmer une promesse ni saisir directement un encaissement Diayante
    Étant donné un membre simple ou un secrétaire authentifié sans permission finances:manage
    Et une promesse de Diayante au statut "pending" dans sa dahira
    Quand il tente de confirmer cette promesse ou d'enregistrer un Diayante directement encaissé
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L3-07 @RM-07 @RM-08 @RM-13 @RM-04 @valide @diayante-saisie-directe
  Scénario: Un utilisateur autorisé saisit directement un don Diayante remis en main propre
    Étant donné une dahira active dont le solde de caisse est de 15000 FCFA et un membre actif
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il enregistre directement un Diayante de 5000 FCFA pour ce membre sur une campagne ouverte ou une cause libre avec la référence de reçu "REC-DIA-002"
    Alors le Diayante est créé au statut "confirmed" avec le code HTTP 201
    Et une écriture d'entrée en caisse immuable de type "diayante" de 5000 FCFA est automatiquement créée
    Et le solde de la caisse passe à 20000 FCFA

  @L3-07 @RM-07 @invalide @diayante-montant-invalide
  Plan du scénario: Un don Diayante avec un montant nul, négatif, décimal ou textuel est refusé
    Étant donné une dahira active et un membre actif
    Quand une promesse ou une saisie directe Diayante est soumise avec le montant <montant>
    Alors l'opération est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR
    Et aucune écriture de caisse n'est créée

    Exemples:
      | montant       |
      | 0             |
      | -2500         |
      | 750.5         |
      | "cinq mille"  |

  @L3-07 @RM-08 @invalide @diayante-recu-doublon
  Scénario: Une confirmation ou saisie directe Diayante avec une référence de reçu déjà utilisée dans la même dahira est refusée
    Étant donné une dahira active possédant déjà une écriture de caisse avec la référence "REC-DIA-001"
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente de confirmer une promesse ou de saisir directement un Diayante avec la référence "REC-DIA-001"
    Alors l'opération est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est RECEIPT_REFERENCE_ALREADY_EXISTS

  @L3-07 @RM-08 @RM-15 @valide @diayante-recu-autre-dahira
  Scénario: Une référence de reçu déjà utilisée dans une dahira A est autorisée pour un Diayante dans une dahira B
    Étant donné une dahira A possédant déjà une écriture avec la référence "REC-DIA-001"
    Et une dahira B active avec un membre actif et un utilisateur finances:manage
    Quand l'utilisateur de la dahira B saisit directement un Diayante de 5000 FCFA avec la référence "REC-DIA-001"
    Alors le Diayante est enregistré dans la dahira B avec le code HTTP 201

  @L3-07 @RM-13 @invalide @diayante-membre-desactive
  Scénario: Aucun encaissement Diayante ne peut être enregistré ou confirmé pour un membre désactivé
    Étant donné une dahira active et un membre au statut de compte "disabled"
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente de saisir directement un Diayante ou de confirmer une promesse pour ce membre désactivé
    Alors l'opération est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est MEMBER_DISABLED
    Et aucune écriture de caisse n'est créée

  @L3-08 @RM-05 @valide @diayante-espace-membre-propre
  Scénario: Un membre actif consulte l'historique de ses propres Diayante
    Étant donné un membre simple actif authentifié ayant un Diayante "pending" et un Diayante "confirmed"
    Quand il consulte l'historique de ses Diayante dans son espace personnel
    Alors le code HTTP est 200
    Et la réponse contient uniquement ses propres Diayante (date, campagne ou cause, montant, statut et référence de reçu si confirmé) et son cumul personnel
    Et aucun Diayante d'un autre membre n'est présent dans la réponse

  @L3-08 @RM-05 @invalide @diayante-historique-autrui-refuse
  Scénario: Un membre simple ne peut pas consulter les Diayante d'un autre membre ni la vue globale
    Étant donné un membre simple authentifié sans permission finances:manage
    Et un autre membre de la même dahira
    Quand il tente de consulter l'historique Diayante de l'autre membre ou la liste globale des Diayante de la dahira
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN


Fonctionnalité: Caisse immuable — écritures Collecte et Diayante, annulation couplée et filtres (L3-09)

  @L3-09 @RM-09 @invalide @caisse-lot3-immuabilite
  Plan du scénario: Toute modification ou suppression d'une écriture de caisse de type collection ou diayante est refusée
    Étant donné une dahira active possédant une écriture de caisse active de type <type_ecriture>
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand une requête HTTP <methode> est envoyée sur cette écriture de caisse
    Alors l'opération est refusée
    Et le code HTTP est 405
    Et le code d'erreur applicatif est METHOD_NOT_ALLOWED
    Et l'écriture initiale reste strictement inchangée en base

    Exemples:
      | type_ecriture | methode |
      | collection    | PUT     |
      | collection    | PATCH   |
      | collection    | DELETE  |
      | diayante      | PUT     |
      | diayante      | PATCH   |
      | diayante      | DELETE  |

  @L3-09 @RM-09 @RM-10 @RM-04 @valide @caisse-lot3-annulation-collecte-couplee
  Scénario: L'annulation motivée d'une écriture de caisse de type collection annule le paiement de collecte lié et recalcule tous les indicateurs
    Étant donné une dahira active possédant un paiement de collecte de 5000 FCFA lié à l'écriture de caisse C1 et un solde de caisse de 15000 FCFA
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il annule l'écriture C1 avec le motif "Doublon de saisie sur reçu papier"
    Alors le code HTTP est 201
    Et une contre-écriture immuable neutralisant C1 est créée avec auteur, date et motif
    Et le paiement de collecte lié est automatiquement annulé côté serveur
    Et la progression de la collecte, le statut du participant, son historique membre, le solde de caisse à 10000 FCFA et le rapport financier mensuel sont immédiatement recalculés

  @L3-09 @RM-09 @RM-10 @RM-04 @valide @caisse-lot3-annulation-diayante-couplee
  Scénario: L'annulation motivée d'une écriture de caisse de type diayante annule le Diayante lié et recalcule les indicateurs
    Étant donné une dahira active possédant un Diayante confirmé de 10000 FCFA lié à l'écriture de caisse D1 et un solde de caisse de 25000 FCFA
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il annule l'écriture D1 avec le motif "Erreur de montant déclaré"
    Alors le code HTTP est 201
    Et une contre-écriture immuable neutralisant D1 est créée avec auteur, date et motif
    Et le Diayante associé est automatiquement annulé côté serveur
    Et l'historique Diayante du membre, le solde de caisse à 15000 FCFA et le rapport financier mensuel sont immédiatement recalculés

  @L3-09 @RM-10 @invalide @caisse-lot3-annulation-sans-motif
  Scénario: L'annulation d'une écriture collection ou diayante sans motif est refusée
    Étant donné une dahira active possédant une écriture de caisse active de type "collection" ou "diayante"
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'annuler cette écriture sans motif ou avec un motif vide
    Alors l'annulation est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR

  @L3-09 @RM-10 @invalide @caisse-lot3-double-annulation
  Scénario: Une écriture collection ou diayante déjà annulée ne peut pas être annulée une seconde fois
    Étant donné une dahira active possédant une écriture de caisse de type "collection" ou "diayante" déjà annulée
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'annuler à nouveau cette écriture initiale avec un motif valide
    Alors l'annulation est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est ALREADY_CANCELLED

  @L3-09 @RM-10 @invalide @caisse-lot3-annulation-contre-ecriture
  Scénario: Une contre-écriture issue de l'annulation d'une collecte ou d'un Diayante ne peut pas être annulée
    Étant donné une dahira active possédant une contre-écriture annulant une écriture de type "collection" ou "diayante"
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'annuler cette contre-écriture avec un motif valide
    Alors l'annulation est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est CANNOT_CANCEL_REVERSAL

  @L3-09 @RM-11 @invalide @caisse-lot3-annulation-solde-insuffisant
  Scénario: L'annulation d'une entrée collection ou diayante déjà dépensée est refusée pour empêcher un solde négatif
    Étant donné une dahira active ayant encaissé une entrée "collection" ou "diayante" de 10000 FCFA puis enregistré une dépense de 8000 FCFA laissant un solde de 2000 FCFA
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente d'annuler cette entrée de 10000 FCFA avec un motif valide
    Alors l'annulation est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est INSUFFICIENT_BALANCE
    Et aucune contre-écriture n'est créée et le solde reste à 2000 FCFA

  @L3-09 @RM-04 @invalide @caisse-lot3-annulation-sans-permission
  Scénario: Un utilisateur sans permission finances:manage ne peut pas annuler une écriture collection ou diayante
    Étant donné un utilisateur authentifié sans permission finances:manage
    Et une écriture de caisse active de type "collection" ou "diayante" de sa dahira
    Quand il tente d'annuler cette écriture avec un motif valide
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L3-09 @RM-04 @valide @caisse-lot3-filtre-journal-types
  Scénario: Un utilisateur autorisé filtre le journal de caisse séparément par type collection et diayante
    Étant donné une dahira active possédant des écritures de caisse de types "sass_monthly", "collection", "diayante" et "manual_in"
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il filtre le journal de caisse par type "collection", puis par type "diayante"
    Alors le code HTTP est 200 pour chaque requête
    Et le premier résultat contient exclusivement les écritures de type "collection" et le second exclusivement les écritures de type "diayante"


Fonctionnalité: Rapports financiers mensuels, export CSV et synthèse membre (L3-10, L3-11)

  @L3-10 @RM-04 @RM-11 @valide @rapport-mensuel-generation
  Scénario: Un utilisateur autorisé génère le rapport financier mensuel complet calculé côté serveur
    Étant donné une dahira active ayant un solde d'ouverture antérieur au mois "2026-06" de 10000 FCFA
    Et sur le mois "2026-06" des entrées "sass_monthly" (4000 FCFA), "collection" (5000 FCFA), "diayante" (6000 FCFA), "manual_in" (2000 FCFA), une dépense catégorisée "event_logistics" (3000 FCFA) et une écriture annulée par contre-écriture avec motif
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il demande le rapport financier mensuel pour "2026-06"
    Alors le code HTTP est 200
    Et le rapport retourné par le serveur expose le solde d'ouverture de 10000 FCFA, les entrées ventilées par nature totalisant 17000 FCFA, les dépenses ventilées par catégorie totalisant 3000 FCFA et le récapitulatif des annulations avec leur motif
    Et la variation nette calculée est de 14000 FCFA et le solde de clôture est de 24000 FCFA avec l'égalité stricte solde d'ouverture + variation nette = solde de clôture

  @L3-10 @invalide @rapport-mensuel-mois-invalide
  Plan du scénario: Un rapport financier mensuel demandé avec un mois invalide est refusé
    Étant donné un utilisateur authentifié disposant de la permission finances:manage dans une dahira active
    Quand il demande le rapport financier mensuel ou son export CSV pour le mois <mois>
    Alors la requête est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR

    Exemples:
      | mois       |
      | "2026-00"  |
      | "2026-13"  |
      | "juin2026" |
      | ""         |

  @L3-10 @RM-04 @RM-05 @invalide @rapport-mensuel-sans-permission
  Scénario: Un utilisateur sans permission finances:manage ne peut pas consulter le rapport financier mensuel détaillé
    Étant donné un membre simple, un secrétaire ou un responsable culturel authentifié sans permission finances:manage
    Quand il tente d'accéder au rapport financier mensuel de sa dahira
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L3-11 @RM-04 @valide @rapport-mensuel-export-csv
  Scénario: Un utilisateur autorisé exporte le rapport financier mensuel au format CSV protégé contre l'injection CSV
    Étant donné une dahira active possédant sur "2026-06" des écritures dont un libellé commence par "=SUM(A1:A2)" ou "+CMD"
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il télécharge l'export CSV du rapport financier mensuel pour "2026-06"
    Alors le code HTTP est 200
    Et le Content-Type est "text/csv" et l'en-tête Cache-Control vaut "no-store"
    Et les totaux exportés correspondent exactement aux calculs serveur du rapport mensuel
    Et toute cellule textuelle commençant par "=", "+", "-" ou "@" est neutralisée contre l'injection de formules CSV

  @L3-11 @RM-04 @invalide @rapport-mensuel-export-sans-permission
  Scénario: Un utilisateur sans permission finances:manage ne peut pas exporter le CSV du rapport mensuel
    Étant donné un membre simple ou un secrétaire authentifié sans permission finances:manage
    Quand il tente de télécharger l'export CSV du rapport financier mensuel
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L3-10 @RM-05 @valide @caisse-synthese-membre-inclut-lot3
  Scénario: La synthèse mensuelle agrégée de caisse d'un membre simple inclut les entrées Collecte et Diayante sans fuite nominative
    Étant donné une dahira active ayant enregistré des entrées "sass_monthly", "collection" et "diayante" ainsi qu'une dépense sur le mois courant
    Et un membre simple actif authentifié de cette dahira
    Quand il consulte la synthèse mensuelle agrégée via GET /cash/summary
    Alors le code HTTP est 200
    Et le total mensuel des entrées et le solde global incluent les entrées "collection" et "diayante" actives calculées côté serveur
    Et aucune donnée nominative, aucune référence de reçu et aucun détail de rapport mensuel n'est exposé


Fonctionnalité: Cartes de membre numériques avec QR code non sensible (L3-12, L3-13)

  @L3-12 @RM-04 @valide @carte-membre-gestionnaire-valide
  Scénario: Un gestionnaire members:manage consulte la carte d'un membre actif avec QR code non sensible
    Étant donné une dahira active et un membre actif possédant le numéro "DH-007", un numéro de téléphone et des paiements financiers enregistrés
    Et un utilisateur authentifié disposant de la permission members:manage
    Quand il consulte la carte de membre de ce membre actif
    Alors le code HTTP est 200
    Et la réponse contient le nom de la dahira, le nom complet du membre, le numéro "DH-007", la date d'adhésion et le payload du QR code
    Et le payload du QR code contient exclusivement ces informations d'identification publiques sans téléphone, sans mot de passe, sans jeton ni aucune donnée financière

  @L3-12 @RM-04 @invalide @carte-membre-gestionnaire-sans-permission
  Scénario: Un utilisateur sans permission members:manage ne peut pas consulter la carte d'un autre membre
    Étant donné un trésorier ou un responsable culturel authentifié sans permission members:manage
    Et un autre membre actif de la même dahira
    Quand il tente de consulter la carte de membre de cet autre membre
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L3-13 @RM-05 @valide @carte-membre-propre-valide
  Scénario: Un membre actif consulte sa propre carte de membre avec QR code non sensible
    Étant donné un membre simple actif authentifié dans sa dahira
    Quand il consulte sa propre carte de membre depuis son espace personnel
    Alors le code HTTP est 200
    Et la réponse contient le nom de sa dahira, son nom complet, son numéro de membre, sa date d'adhésion et un payload QR strictement non sensible

  @L3-13 @RM-05 @invalide @carte-membre-autrui-refuse
  Scénario: Un membre simple ne peut pas consulter la carte de membre d'un autre membre
    Étant donné un membre simple actif authentifié sans permission members:manage
    Et un autre membre actif de la même dahira
    Quand le premier membre tente de consulter la carte de l'autre membre
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L3-12 @L3-13 @RM-13 @invalide @carte-membre-desactive-bloquee
  Scénario: La carte de membre d'un membre désactivé est bloquée y compris pour un gestionnaire members:manage
    Étant donné une dahira active et un membre dont le statut de compte est "disabled"
    Et un utilisateur authentifié disposant de la permission members:manage
    Quand il tente de consulter ou d'émettre la carte de membre de ce membre désactivé
    Alors l'émission de la carte est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est MEMBER_DISABLED
    Et aucun payload QR n'est retourné


Fonctionnalité: Sécurité transverse, isolation multi-dahiras et cache hors ligne du Lot 3 (L3-14)

  @L3-14 @RM-04 @invalide @lot3-non-authentifie
  Scénario: Une requête non authentifiée sur une route Lot 3 reçoit 401 avant 403
    Étant donné une personne qui n'est pas connectée
    Quand elle appelle une route Collectes, Diayante, Rapport mensuel ou Carte de membre
    Alors l'accès est refusé
    Et le code HTTP est 401
    Et le code HTTP n'est pas 403

  @L3-14 @RM-03 @invalide @lot3-changement-mdp-obligatoire
  Plan du scénario: Un compte devant changer son mot de passe temporaire est bloqué sur toutes les routes Lot 3
    Étant donné un utilisateur authentifié dont le changement de mot de passe initial est encore requis
    Quand il appelle la route Lot 3 "<route>"
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est PASSWORD_CHANGE_REQUIRED

    Exemples:
      | route                       |
      | mes collectes               |
      | promesse Diayante           |
      | mes Diayante                |
      | ma carte de membre          |
      | rapport financier mensuel   |

  @L3-14 @RM-03 @valide @lot3-acces-apres-changement-mdp
  Scénario: Un membre accède aux fonctionnalités Lot 3 de son espace après changement de son mot de passe temporaire
    Étant donné un membre connecté avec un mot de passe temporaire
    Quand il change son mot de passe via POST /auth/password/change
    Alors le code HTTP est 204
    Quand il consulte ensuite ses collectes, ses Diayante et sa propre carte de membre
    Alors chaque consultation est autorisée avec le code HTTP 200

  @L3-14 @RM-04 @invalide @lot3-revocation-role-immediate
  Scénario: Le retrait d'un rôle finances:manage ou members:manage révoque immédiatement les accès Lot 3
    Étant donné un utilisateur connecté disposant d'un rôle personnalisé avec finances:manage ou members:manage
    Et que le Dieuwrigne retire ce rôle
    Quand cet utilisateur appelle avec sa session existante une action Collectes, Diayante, Rapport mensuel ou Carte d'un autre membre
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L3-14 @RM-15 @valide @lot3-isolation-propre-dahira
  Scénario: Un utilisateur autorisé agit normalement sur les ressources Lot 3 de sa propre dahira
    Étant donné un utilisateur authentifié de la dahira A disposant des permissions finances:manage et members:manage
    Et une collecte, une campagne Diayante et un membre actif appartenant à la dahira A
    Quand il consulte le détail de cette collecte, le rapport financier mensuel et la carte de ce membre
    Alors chaque opération réussit avec le code HTTP 200

  @L3-14 @RM-15 @invalide @lot3-isolation-autre-dahira
  Plan du scénario: Une dahira ne peut accéder ni agir sur aucune ressource Lot 3 d'une autre dahira
    Étant donné un utilisateur authentifié de la dahira A disposant des permissions finances:manage et members:manage
    Et une ressource cible appartenant à la dahira B
    Quand l'utilisateur de la dahira A tente l'action "<action>" sur cette ressource de la dahira B
    Alors la ressource est refusée
    Et le code HTTP est 404
    Et aucune donnée de la dahira B n'est révélée

    Exemples:
      | action                                  |
      | détail d'une collecte                   |
      | paiement sur une collecte               |
      | clôture d'une collecte                  |
      | clôture d'une campagne Diayante         |
      | saisie directe Diayante pour un membre  |
      | confirmation d'une promesse Diayante    |
      | annulation écriture Collecte/Diayante   |
      | consultation de la carte d'un membre    |

  @L3-14 @RM-16 @valide @lot3-dahira-active
  Scénario: Une dahira active n'est pas bloquée sur les routes Lot 3 au titre de la suspension
    Étant donné une dahira active et un utilisateur authentifié disposant des permissions requises
    Quand il consulte les collectes, les Diayante, le rapport mensuel ou la carte d'un membre actif
    Alors chaque requête réussit avec le code HTTP 200

  @L3-14 @RM-16 @invalide @lot3-dahira-suspendue
  Plan du scénario: Un compte d'une dahira suspendue ne peut effectuer aucune action Lot 3
    Étant donné une dahira suspendue
    Et un compte authentifié de cette dahira possédant une session encore ouverte et les permissions métier correspondantes
    Quand ce compte appelle l'action Lot 3 "<action>"
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est DAHIRA_SUSPENDED

    Exemples:
      | action                            |
      | création ou paiement collecte     |
      | clôture collecte                  |
      | mes collectes                     |
      | gestion campagne Diayante         |
      | promesse ou confirmation Diayante |
      | mes Diayante                      |
      | rapport mensuel ou export CSV     |
      | consultation carte de membre      |

  @L3-14 @RM-18 @valide @lot3-super-admin-espace-separe
  Scénario: Le super admin accède uniquement à son espace séparé sans aucune donnée Lot 3
    Étant donné un super admin authentifié dont le mot de passe initial a été changé
    Et une dahira possédant des collectes, des Diayante, des rapports mensuels et des cartes de membre
    Quand le super admin consulte la liste des dahiras dans son espace séparé
    Alors le code HTTP est 200
    Et aucune collecte, aucun Diayante, aucun chiffre de rapport financier ni aucune carte de membre n'est exposé

  @L3-14 @RM-18 @invalide @lot3-super-admin-interdit
  Plan du scénario: Le super admin ne peut accéder à aucune route du Lot 3
    Étant donné un super admin authentifié dont le mot de passe initial a été changé
    Quand il appelle la route Lot 3 "<route>"
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN
    Et aucune donnée métier, financière ou de membre n'est révélée

    Exemples:
      | route                           |
      | liste ou détail collecte        |
      | création ou paiement collecte   |
      | clôture collecte                |
      | espace collectes membre         |
      | campagnes ou dons Diayante      |
      | espace Diayante membre          |
      | rapport financier mensuel       |
      | export CSV rapport mensuel      |
      | carte de membre ou propre carte |

  @L3-14 @L3-cache @valide @lot3-cache-hors-ligne
  Scénario: Hors ligne, aucune donnée de collecte, de Diayante, de rapport financier ni de carte de membre n'est mise en cache
    Étant donné un utilisateur ayant consulté des collectes, des Diayante, un rapport financier mensuel (et son export CSV) ainsi qu'une carte de membre avec QR code
    Quand l'appareil perd sa connexion réseau
    Alors seule la coquille statique de l'application reste disponible en cache
    Et aucune donnée financière, aucun rapport CSV et aucune carte de membre ni payload QR n'est conservé dans Cache API, localStorage ou IndexedDB

  @L3-14 @L3-cache @valide @lot3-cache-vide-deconnexion
  Scénario: La déconnexion vide le cache applicatif et ne laisse aucune donnée Lot 3 accessible
    Étant donné un utilisateur authentifié ayant consulté des écrans Lot 3
    Quand l'utilisateur se déconnecte via DELETE /auth/sessions/current
    Alors la session est révoquée avec le code HTTP 204
    Et le cache de l'application est vidé
    Et aucune donnée de collecte, de Diayante, de rapport mensuel ni de carte de membre ne reste accessible
```

## Tableau récapitulatif de traçabilité — Lot 3

| Règle / Exigence | ID Backlog | Tags Gherkin — cas valides | Tags Gherkin — cas invalides | Codes attendus (valide / invalide) |
|---|---|---|---|---|
| **RM-12** (clôture définitive collecte Q3) | `L3-02`, `L3-04` | `@collecte-cloture-definitive` | `@collecte-double-cloture`, `@collecte-paiement-apres-cloture` | `200` / `409` (`COLLECTION_ALREADY_CLOSED`, `COLLECTION_CLOSED`) |
| **RM-07** (montant entier > 0 FCFA) | `L3-01`, `L3-02`, `L3-06`, `L3-07` | `@collecte-creation-montant-fixe`, `@collecte-creation-libre-selection`, `@collecte-paiement-complet-et-partiel`, `@diayante-campagne-creation`, `@diayante-promesse-membre`, `@diayante-saisie-directe` | `@collecte-creation-invalide`, `@collecte-paiement-montant-invalide`, `@diayante-campagne-invalide`, `@diayante-montant-invalide` | `201` / `400` (`VALIDATION_ERROR`) |
| **RM-08** (référence reçu unique par dahira) | `L3-02`, `L3-07` | `@collecte-paiement-complet-et-partiel`, `@collecte-paiement-recu-autre-dahira`, `@diayante-confirmation-promesse`, `@diayante-saisie-directe`, `@diayante-recu-autre-dahira` | `@collecte-paiement-recu-doublon`, `@diayante-recu-doublon` | `200` ou `201` / `409` (`RECEIPT_REFERENCE_ALREADY_EXISTS`) |
| **RM-09** (immuabilité de la caisse) | `L3-09` | `@caisse-lot3-annulation-collecte-couplee`, `@caisse-lot3-annulation-diayante-couplee` | `@caisse-lot3-immuabilite` (`PUT`, `PATCH`, `DELETE`) | `201` / `405` (`METHOD_NOT_ALLOWED`) |
| **RM-10** (annulation unique motivée + couplage Q4) | `L3-09` | `@caisse-lot3-annulation-collecte-couplee`, `@caisse-lot3-annulation-diayante-couplee` | `@caisse-lot3-annulation-sans-motif`, `@caisse-lot3-double-annulation`, `@caisse-lot3-annulation-contre-ecriture` | `201` / `400` (`VALIDATION_ERROR`), `409` (`ALREADY_CANCELLED`, `CANNOT_CANCEL_REVERSAL`) |
| **RM-11** (solde jamais négatif) | `L3-09`, `L3-10` | `@rapport-mensuel-generation` | `@caisse-lot3-annulation-solde-insuffisant` | `200` / `409` (`INSUFFICIENT_BALANCE`) |
| **RM-13** (membre désactivé bloqué, Q6) | `L3-02`, `L3-07`, `L3-12`, `L3-13` | `@collecte-paiement-complet-et-partiel`, `@diayante-saisie-directe`, `@carte-membre-gestionnaire-valide`, `@carte-membre-propre-valide` | `@collecte-paiement-membre-desactive`, `@diayante-membre-desactive`, `@carte-membre-desactive-bloquee` | `200` ou `201` / `400` (`MEMBER_DISABLED`) |
| **RM-03** (changement obligatoire MDP) | `L3-14` | `@lot3-acces-apres-changement-mdp` | `@lot3-changement-mdp-obligatoire` | `204` puis `200` / `403` (`PASSWORD_CHANGE_REQUIRED`) |
| **RM-04** (permissions serveur) | `L3-01`..`L3-14` | `@collecte-creation-montant-fixe`, `@diayante-confirmation-promesse`, `@rapport-mensuel-generation`, `@rapport-mensuel-export-csv`, `@carte-membre-gestionnaire-valide` | `@collecte-creation-sans-permission`, `@collecte-paiement-sans-permission`, `@collecte-suivi-sans-permission`, `@collecte-cloture-sans-permission`, `@diayante-campagne-sans-permission`, `@diayante-confirmation-sans-permission`, `@caisse-lot3-annulation-sans-permission`, `@rapport-mensuel-sans-permission`, `@rapport-mensuel-export-sans-permission`, `@carte-membre-gestionnaire-sans-permission`, `@lot3-non-authentifie`, `@lot3-revocation-role-immediate` | `200`/`201` / `401`, `403` (`FORBIDDEN`) |
| **RM-05** (données personnelles membre) | `L3-05`, `L3-08`, `L3-10`, `L3-13` | `@collecte-espace-membre-propre`, `@diayante-espace-membre-propre`, `@caisse-synthese-membre-inclut-lot3`, `@carte-membre-propre-valide` | `@collecte-versements-autrui-refuse`, `@diayante-historique-autrui-refuse`, `@carte-membre-autrui-refuse` | `200` / `403` (`FORBIDDEN`) |
| **RM-15** (isolation multi-dahiras) | `L3-01`..`L3-14` | `@lot3-isolation-propre-dahira`, `@collecte-paiement-recu-autre-dahira`, `@diayante-recu-autre-dahira` | `@collecte-creation-membre-autre-dahira`, `@lot3-isolation-autre-dahira` | `200`/`201` / `404` (`NOT_FOUND`) |
| **RM-16** (dahira suspendue) | `L3-14` | `@lot3-dahira-active` | `@lot3-dahira-suspendue` | `200` / `403` (`DAHIRA_SUSPENDED`) |
| **RM-18** (étanchéité super admin) | `L3-14` | `@lot3-super-admin-espace-separe` | `@lot3-super-admin-interdit` | `200` / `403` (`FORBIDDEN`) |
| **Cache hors ligne Lot 3** | `L3-14` | `@lot3-cache-hors-ligne`, `@lot3-cache-vide-deconnexion` | Absence données financières, CSV & carte QR dans Cache API / storage | `204` (déconnexion) |
