# Scénarios Gherkin — Lot 4 : Événements, tableau de bord, paramètres et traçabilité

## Périmètre et conventions

Ces scénarios couvrent l'intégralité du périmètre fonctionnel du **Lot 4** (`L4-01` à `L4-11`, backlog `G1-Lot4` validé le 2027-01-01) ainsi que toutes les règles métier applicables :
- **Nouvelles règles cœur Lot 4 :** `RM-20` (validité d'un événement), `RM-21` (immuabilité d'un événement annulé et préservation de la caisse/collecte), `RM-22` (exclusivité Dieuwrigne sur paramètres, export JSON et journal d'activité), `RM-23` (export JSON sans secret + `Cache-Control: no-store`), `RM-24` (filtrage serveur strict du tableau de bord et des alertes selon les permissions).
- **Règles existantes vérifiées sur le Lot 4 :** `RM-03`, `RM-04`, `RM-05`, `RM-09`, `RM-12`, `RM-13`, `RM-15`, `RM-16`, `RM-18`, plus la politique de cache hors ligne et de vidage à la déconnexion.

### Décisions arbitrées (G1-Lot4 — Options A) reflétées dans les scénarios

- **Q1 (`L4-01`, `L4-03`, `L4-05`, `RM-21`) :** un événement est modifiable tant qu'il est actif et s'annule avec un motif obligatoire (aucune suppression physique) ; le pointage officiel des présences relève exclusivement de `events:manage` ; l'annulation d'un événement laisse intacte toute collecte liée (mention « Événement annulé ») ainsi que la caisse (`RM-09`) et bloque tout nouveau rattachement (`409`).
- **Q2 (`L4-04`, `RM-05`) :** un membre actif peut déclarer et modifier son intention de participation (RSVP : `going`, `not_going`, `maybe`) depuis `/my-space` sur un événement actif, sans jamais créer ni modifier le pointage officiel des présences (`present`, `absent`, `excused`) réservé à `events:manage`.
- **Q3 (`L4-07`, `RM-24`) :** les alertes de la cloche du tableau de bord sont calculées côté serveur et strictement filtrées par permissions (retards Sass et collectes à échéance ≤ 7 jours pour `finances:manage` ; événements planifiés dans les 7 prochains jours pour tout profil dashboard), complétées par un lien de partage/rappel WhatsApp pré-rédigé côté client sans appel serveur tiers ni secret.
- **Q4 (`L4-08`, `RM-15`, `RM-22`) :** upload d'image sécurisé pour le logo de la dahira (Dieuwrigne seul) et la photo d'un membre (`members:manage`) — PNG, JPEG ou WebP uniquement, taille ≤ 512 Ko, validation serveur stricte du type MIME et des magic bytes, servi uniquement via route authentifiée isolée par dahira avec `Cache-Control: private, no-store` et `X-Content-Type-Options: nosniff`, affiché dans l'en-tête, la fiche membre et la carte de membre.
- **Q5 (`L4-09`, `L4-10`, `RM-22`, `RM-23`) :** export JSON complet de sauvegarde sans `password_hash`, mot de passe temporaire, secret ni jeton (`Cache-Control: no-store`, tracé dans le journal) et journal d'activité réservés au Dieuwrigne ; import JSON destructif (US-66) exclu du Lot 4.
- **Q6 (`L4-06`) :** après connexion valide, le Dieuwrigne et tout délégué détenant au moins une permission sont redirigés vers `/dashboard`, tandis que le Membre simple reste redirigé vers `/my-space` (et reçoit `403 FORBIDDEN` sur `/dashboard`).

### Conventions HTTP et codes d'erreur applicatifs

- **Succès :** `201` pour une création d'événement, `200` pour une lecture, modification ou annulation d'événement, gestion des participants/présences, déclaration/modification RSVP, rattachement/détachement de collecte, consultation du tableau de bord et des alertes, consultation/modification des paramètres, upload/lecture sécurisée de logo ou photo, export JSON et consultation du journal d'activité, `204` pour changement de mot de passe ou déconnexion.
- **Ordre de priorité strict des contrôles :** `429` → `401` → `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`, `FORBIDDEN`) → `405` → `404` / `400` / `409` / `413`.
- **Codes applicatifs JSON (`{ "code": "...", "message": "..." }`) :**
  - `400` : `VALIDATION_ERROR` (`RM-20`, motif d'annulation vide, statut présence/RSVP invalide, filtre invalide, nom ou ville de dahira vide, type MIME ou magic bytes invalides), `MEMBER_DISABLED` (`RM-13`) ;
  - `413` (ou `400`) : `FILE_TOO_LARGE` / `PAYLOAD_TOO_LARGE` (fichier image > 512 Ko) ;
  - `403` : `DAHIRA_SUSPENDED` (`RM-16`), `PASSWORD_CHANGE_REQUIRED` (`RM-03`), `FORBIDDEN` (`RM-04`, `RM-05`, `RM-18`, `RM-22`) ;
  - `404` : `NOT_FOUND` (ressource absente ou appartenant à une autre dahira, `RM-15`) ;
  - `405` : `METHOD_NOT_ALLOWED` (tentative de suppression physique `DELETE` d'un événement ou de modification/suppression d'écriture de caisse `RM-09`) ;
  - `409` : `EVENT_CANCELLED` (`RM-21`), `EVENT_ALREADY_CANCELLED` (`RM-21`), `COLLECTION_CLOSED` (`RM-12`).

```gherkin
# language: fr

Fonctionnalité: Événements mourides — création, modification, annulation, calendrier et liste (L4-01, L4-02)

  @L4-01 @RM-20 @RM-04 @valide @evenement-creation-types
  Plan du scénario: Un utilisateur disposant de events:manage crée un événement pour chacun des 6 types autorisés
    Étant donné une dahira active
    Et un utilisateur authentifié disposant de la permission events:manage dans cette dahira
    Quand il crée un événement intitulé "<titre>" de type "<type>" débutant le "2027-02-15T18:00:00Z", finissant le "2027-02-15T21:00:00Z", au lieu "Siège de la dahira" avec une description facultative
    Alors l'événement est créé à l'état actif pour cette dahira
    Et le code HTTP est 201
    Et la réponse contient le titre "<titre>", le type "<type>", les dates cohérentes, le lieu et le statut actif

    Exemples:
      | titre                  | type    |
      | Réunion mensuelle      | reunion |
      | Grand Gamou annuel     | gamou   |
      | Préparation Magal      | magal   |
      | Ziar général Touba     | ziar    |
      | Séance Xassida         | xassida |
      | Journée d'entraide     | autre   |

  @L4-01 @RM-20 @RM-04 @valide @evenement-creation-sans-date-fin
  Scénario: Un utilisateur disposant de events:manage crée un événement sans date de fin renseignée
    Étant donné un utilisateur authentifié disposant de la permission events:manage dans une dahira active
    Quand il crée un événement intitulé "Veillée Xassida" de type "xassida" débutant le "2027-02-20T22:00:00Z" sans date de fin
    Alors l'événement est créé à l'état actif avec endAt nul
    Et le code HTTP est 201

  @L4-01 @RM-20 @RM-04 @valide @evenement-modification-actif
  Scénario: Un utilisateur disposant de events:manage modifie un événement tant qu'il est actif
    Étant donné une dahira active possédant un événement actif intitulé "Réunion mensuelle" de type "reunion"
    Et un utilisateur authentifié disposant de la permission events:manage
    Quand il modifie l'événement avec le titre "Réunion extraordinaire", le type "xassida", le lieu "Mosquée centrale" et une date de fin postérieure au début
    Alors l'événement est mis à jour
    Et le code HTTP est 200
    Et la réponse reflète les nouvelles valeurs persistées

  @L4-01 @RM-21 @RM-04 @valide @evenement-annulation-motif
  Scénario: Un utilisateur disposant de events:manage annule un événement actif avec un motif obligatoire
    Étant donné une dahira active possédant un événement actif
    Et un utilisateur authentifié disposant de la permission events:manage
    Quand il annule cet événement avec le motif "Report décidé par le bureau suite aux intempéries"
    Alors le code HTTP est 200
    Et l'événement passe à l'état annulé en conservant son historique, le motif, l'auteur et la date d'annulation
    Et l'événement n'est pas supprimé physiquement

  @L4-01 @RM-20 @invalide @evenement-creation-invalide
  Plan du scénario: La création ou modification d'un événement avec titre vide, type invalide ou dates incohérentes est refusée
    Étant donné un utilisateur authentifié disposant de la permission events:manage dans une dahira active
    Quand il tente de créer un événement avec le titre <titre>, le type <type>, le début <start_at> et la fin <end_at>
    Alors la requête est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR

    Exemples:
      | titre             | type       | start_at               | end_at                 |
      | ""                | "reunion"  | "2027-02-15T18:00:00Z" | "2027-02-15T20:00:00Z" |
      | "   "             | "gamou"    | "2027-02-15T18:00:00Z" | "2027-02-15T20:00:00Z" |
      | "Soirée spéciale" | "concert"  | "2027-02-15T18:00:00Z" | "2027-02-15T20:00:00Z" |
      | "Soirée spéciale" | ""         | "2027-02-15T18:00:00Z" | "2027-02-15T20:00:00Z" |
      | "Réunion"         | "reunion"  | ""                     | null                   |
      | "Réunion"         | "reunion"  | "2027-02-15T20:00:00Z" | "2027-02-15T18:00:00Z" |

  @L4-01 @RM-20 @invalide @evenement-annulation-sans-motif
  Scénario: L'annulation d'un événement sans motif ou avec un motif vide est refusée
    Étant donné une dahira active possédant un événement actif
    Et un utilisateur authentifié disposant de la permission events:manage
    Quand il tente d'annuler cet événement sans motif ou avec un motif composé d'espaces
    Alors l'annulation est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR
    Et l'événement reste à l'état actif

  @L4-01 @RM-21 @invalide @evenement-modification-apres-annulation
  Scénario: La modification d'un événement déjà annulé est refusée
    Étant donné une dahira active possédant un événement déjà annulé
    Et un utilisateur authentifié disposant de la permission events:manage
    Quand il tente de modifier le titre, les dates ou le lieu de cet événement annulé
    Alors la modification est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est EVENT_CANCELLED

  @L4-01 @RM-21 @invalide @evenement-double-annulation
  Scénario: Une seconde annulation sur un événement déjà annulé est refusée
    Étant donné une dahira active possédant un événement déjà annulé
    Et un utilisateur authentifié disposant de la permission events:manage
    Quand il tente d'annuler à nouveau cet événement avec un motif valide
    Alors l'opération est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est EVENT_ALREADY_CANCELLED

  @L4-01 @RM-21 @invalide @evenement-suppression-physique-interdite
  Scénario: La suppression physique d'un événement est refusée
    Étant donné une dahira active possédant un événement
    Et un utilisateur authentifié disposant de la permission events:manage
    Quand il envoie une requête HTTP DELETE sur cet événement
    Alors l'opération est refusée
    Et le code HTTP est 405
    Et l'événement demeure intact en base de données

  @L4-01 @RM-04 @invalide @evenement-gestion-sans-permission
  Plan du scénario: Un utilisateur sans permission events:manage ne peut ni créer, ni modifier, ni annuler un événement
    Étant donné un utilisateur authentifié au rôle "<role>" sans permission events:manage dans une dahira active
    Quand il tente de créer, modifier ou annuler un événement de sa dahira
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

    Exemples:
      | role                 |
      | Trésorier            |
      | Responsable culturel |
      | Membre               |

  @L4-02 @valide @evenement-liste-filtres
  Scénario: Un membre actif consulte les événements de sa dahira en vue Liste avec filtres de période, statut et type
    Étant donné une dahira active possédant un événement à venir de type "gamou" actif, un événement passé de type "reunion" actif et un événement de type "ziar" annulé
    Et un membre actif authentifié de cette dahira
    Quand il consulte la liste des événements filtrée par période "upcoming", puis par période "past", puis par statut "cancelled", puis par type "gamou"
    Alors le code HTTP est 200 pour chaque requête
    Et chaque résultat contient exclusivement les événements de sa dahira correspondant au filtre demandé

  @L4-02 @valide @evenement-calendrier-mensuel-et-detail
  Scénario: Un membre actif consulte la vue Calendrier mensuel et le détail d'un événement de sa dahira
    Étant donné une dahira active possédant deux événements sur le mois "2027-02" et un événement sur le mois "2027-03"
    Et un membre actif authentifié de cette dahira
    Quand il consulte la vue calendrier pour le mois "2027-02" puis le détail d'un de ces événements
    Alors le code HTTP est 200 pour chaque requête
    Et le calendrier ne retourne que les événements couvrant le mois "2027-02"
    Et le détail expose le titre, le type, les dates, le lieu, la description et le statut de l'événement

  @L4-02 @RM-20 @invalide @evenement-filtres-invalides
  Plan du scénario: Des filtres de liste ou de calendrier mensuel invalides sont refusés
    Étant donné un membre actif authentifié d'une dahira active
    Quand il consulte les événements avec le paramètre invalide <parametre> valant <valeur>
    Alors la requête est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR

    Exemples:
      | parametre | valeur      |
      | type      | "inexistant"|
      | status    | "deleted"   |
      | month     | "2027-13"   |
      | month     | "fev2027"   |

  @L4-02 @RM-15 @invalide @evenement-detail-autre-dahira
  Scénario: L'accès au détail, à la modification ou à l'annulation d'un événement d'une autre dahira est refusé en 404
    Étant donné un utilisateur authentifié de la dahira A disposant de la permission events:manage
    Et un événement appartenant à la dahira B
    Quand l'utilisateur de la dahira A tente de consulter, modifier ou annuler cet événement de la dahira B
    Alors la requête est refusée
    Et le code HTTP est 404
    Et aucune information sur l'événement de la dahira B n'est révélée


Fonctionnalité: Participants, pointage des présences et espace membre avec RSVP (L4-03, L4-04)

  @L4-03 @RM-04 @RM-13 @valide @presence-ajout-tous-membres-actifs
  Scénario: Un utilisateur events:manage associe tous les membres actifs à un événement en excluant les membres désactivés
    Étant donné une dahira active comptant trois membres actifs et un membre au statut "disabled"
    Et un événement actif dans cette dahira
    Et un utilisateur authentifié disposant de la permission events:manage
    Quand il ajoute les participants à cet événement avec la portée "all_active"
    Alors le code HTTP est 200
    Et les trois membres actifs sont inscrits comme participants de l'événement
    Et le membre désactivé n'est pas ajouté aux participants

  @L4-03 @RM-04 @RM-13 @valide @presence-ajout-selection-et-pointage
  Scénario: Un utilisateur events:manage ajoute une sélection de membres actifs et pointe les présences avec totaux calculés côté serveur
    Étant donné une dahira active comptant trois membres actifs M1, M2 et M3 et un événement actif
    Et un utilisateur authentifié disposant de la permission events:manage
    Quand il ajoute M1, M2 et M3 en mode "selected"
    Et qu'il pointe M1 à "present", M2 à "absent" et M3 à "excused"
    Alors chaque opération réussit avec le code HTTP 200
    Et les totaux calculés côté serveur sur la feuille de présence sont 1 présent, 1 absent, 1 excusé, 3 participants et un taux de présence cohérent calculé côté serveur

  @L4-03 @RM-13 @valide @presence-historique-membre-desactive-lisible
  Scénario: Les présences historiques d'un membre devenu désactivé restent lisibles sur les événements passés
    Étant donné une dahira active possédant un événement passé sur lequel le membre M1 a été pointé "present" avant d'être passé au statut "disabled"
    Et un utilisateur authentifié disposant de la permission events:manage
    Quand il consulte la feuille de présence de cet événement passé
    Alors le code HTTP est 200
    Et la présence historique "present" de M1 demeure lisible et correctement comptabilisée dans les totaux

  @L4-03 @invalide @presence-statut-invalide
  Plan du scénario: Un pointage de présence avec un statut invalide est refusé
    Étant donné une dahira active, un événement actif et un membre actif participant
    Et un utilisateur authentifié disposant de la permission events:manage
    Quand il tente de pointer ce membre avec le statut <statut>
    Alors le pointage est refusé
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR

    Exemples:
      | statut    |
      | "going"   |
      | "late"    |
      | "pending" |
      | ""        |

  @L4-03 @RM-13 @invalide @presence-membre-desactive
  Scénario: L'ajout ou le pointage d'un membre désactivé sur un événement est refusé
    Étant donné une dahira active, un événement actif et un membre au statut de compte "disabled"
    Et un utilisateur authentifié disposant de la permission events:manage
    Quand il tente d'ajouter ce membre désactivé comme participant ou de pointer sa présence sur cet événement
    Alors l'opération est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est MEMBER_DISABLED

  @L4-03 @RM-21 @invalide @presence-evenement-annule
  Scénario: L'ajout de participants ou le pointage de présence sur un événement annulé est refusé
    Étant donné une dahira active possédant un événement annulé et un membre actif
    Et un utilisateur authentifié disposant de la permission events:manage
    Quand il tente d'ajouter ce membre comme participant ou de pointer sa présence sur cet événement annulé
    Alors l'opération est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est EVENT_CANCELLED

  @L4-03 @RM-15 @invalide @presence-autre-dahira
  Scénario: L'ajout ou le pointage d'un membre d'une autre dahira ou sur un événement d'une autre dahira est refusé en 404
    Étant donné un utilisateur authentifié de la dahira A disposant de la permission events:manage
    Et un événement actif de la dahira A ainsi qu'un membre actif appartenant à la dahira B
    Quand il tente d'ajouter ou de pointer ce membre de la dahira B sur l'événement de la dahira A
    Alors l'opération est refusée
    Et le code HTTP est 404
    Et aucune donnée de la dahira B n'est révélée

  @L4-03 @RM-04 @invalide @presence-sans-permission
  Plan du scénario: Un utilisateur sans permission events:manage ne peut ni gérer les participants ni pointer les présences
    Étant donné un utilisateur authentifié au rôle "<role>" sans permission events:manage dans une dahira active
    Et un événement actif de cette dahira
    Quand il tente d'ajouter des participants, de consulter la feuille nominative des présences ou de pointer un membre
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

    Exemples:
      | role                 |
      | Trésorier            |
      | Responsable culturel |
      | Membre               |

  @L4-04 @RM-05 @valide @espace-membre-evenements-et-propre-presence
  Scénario: Un membre actif consulte les événements de sa dahira et son propre statut de présence dans son espace personnel
    Étant donné une dahira active possédant un événement passé où le membre M1 a été pointé "present" et un autre membre M2 a été pointé "absent", ainsi qu'un événement à venir
    Et le membre simple actif M1 authentifié
    Quand M1 consulte les événements et ses présences depuis /my-space
    Alors le code HTTP est 200
    Et M1 voit les événements à venir et passés de sa dahira, leur détail, son propre statut de présence officiel "present" et son propre choix RSVP
    Et aucune liste nominative, aucun statut de présence et aucun choix RSVP de M2 n'apparaît dans la réponse

  @L4-04 @RM-05 @valide @espace-membre-rsvp-declaration-et-modification
  Scénario: Un membre actif déclare puis modifie son intention RSVP sans altérer le pointage officiel
    Étant donné une dahira active possédant un événement actif à venir
    Et un membre simple actif M1 authentifié dont le pointage officiel n'est pas encore renseigné
    Quand M1 déclare son RSVP à "going", puis le modifie à "maybe", puis à "not_going"
    Alors chaque mise à jour RSVP réussit avec le code HTTP 200
    Et son RSVP enregistré vaut "not_going"
    Et le statut de pointage officiel des présences de M1 reste inchangé et distinct du RSVP

  @L4-04 @invalide @espace-membre-rsvp-statut-invalide
  Plan du scénario: Un statut RSVP en dehors de going, not_going et maybe est refusé
    Étant donné un membre simple actif authentifié et un événement actif de sa dahira
    Quand il tente de soumettre le statut RSVP <rsvp>
    Alors la requête est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR

    Exemples:
      | rsvp      |
      | "present" |
      | "absent"  |
      | "excused" |
      | "oui"     |
      | ""        |

  @L4-04 @RM-21 @invalide @espace-membre-rsvp-evenement-annule
  Scénario: Un membre actif ne peut pas déclarer ni modifier son RSVP sur un événement annulé
    Étant donné un membre simple actif authentifié et un événement annulé de sa dahira
    Quand il tente de déclarer ou modifier son RSVP à "going" sur cet événement annulé
    Alors la requête est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est EVENT_CANCELLED

  @L4-04 @RM-05 @invalide @espace-membre-presences-rsvp-autrui-refuse
  Scénario: Un membre simple ne peut consulter ni les présences ni les RSVP d'autres membres ni s'auto-pointer
    Étant donné un membre simple actif M1 authentifié sans permission events:manage
    Et un événement de sa dahira incluant un autre membre M2
    Quand M1 tente de consulter la feuille de présence nominative, les RSVP des autres membres, les présences de M2 ou de modifier son propre pointage officiel à "present"
    Alors chaque tentative est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN


Fonctionnalité: Lien formel Collecte ↔ Événement (L4-05)

  @L4-05 @RM-04 @valide @collecte-evenement-rattachement-et-detachement
  Scénario: Un utilisateur finances:manage rattache une collecte ouverte à un événement actif puis la détache
    Étant donné une dahira active possédant une collecte ouverte "Collecte Gamou 2027" et un événement actif "Grand Gamou annuel"
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il rattache la collecte ouverte à cet événement actif
    Alors le rattachement réussit avec le code HTTP 200
    Et la collecte est liée à l'événement et visible sur la fiche événement
    Quand il détache ensuite cette collecte de l'événement
    Alors le détachement réussit avec le code HTTP 200
    Et la collecte n'est plus rattachée à l'événement

  @L4-05 @RM-04 @RM-24 @valide @collecte-evenement-visibilite-montants-selon-permission
  Scénario: La fiche événement expose les montants des collectes liées uniquement aux profils finances:manage
    Étant donné une dahira active possédant un événement actif lié à une collecte ouverte ayant un objectif de 50000 FCFA et 20000 FCFA collectés
    Quand le Trésorier disposant de finances:manage consulte le détail de cet événement
    Alors le code HTTP est 200
    Et la collecte liée est exposée avec son nom, son statut et ses montants (objectif 50000 FCFA et collecté 20000 FCFA)
    Quand le Secrétaire (disposant de events:manage sans finances:manage) ou un Membre simple consulte le détail du même événement
    Alors le code HTTP est 200
    Et la collecte liée n'expose que son nom et son statut
    Et aucun montant collecté, aucun objectif financier et aucun détail de paiement n'est présent dans la réponse API

  @L4-05 @RM-09 @RM-21 @valide @collecte-evenement-annulation-preserve-caisse
  Scénario: L'annulation d'un événement laisse intactes la collecte liée et toutes les écritures de caisse
    Étant donné une dahira active possédant un événement actif lié à une collecte ouverte ayant déjà encaissé un paiement de 10000 FCFA et un solde de caisse de 10000 FCFA
    Et le Dieuwrigne authentifié
    Quand il annule cet événement avec le motif "Changement de calendrier"
    Alors l'annulation réussit avec le code HTTP 200
    Et la collecte liée reste ouverte et intacte avec la mention "Événement annulé"
    Et aucune écriture de caisse n'est modifiée, supprimée ni annulée et le solde de caisse demeure à 10000 FCFA

  @L4-05 @RM-21 @invalide @collecte-rattachement-evenement-annule
  Scénario: Le rattachement d'une collecte à un événement déjà annulé est refusé
    Étant donné une dahira active possédant une collecte ouverte et un événement déjà annulé
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente de rattacher la collecte (à sa création ou par mise à jour) à cet événement annulé
    Alors l'opération est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est EVENT_CANCELLED

  @L4-05 @RM-12 @invalide @collecte-cloturee-rattachement-refuse
  Scénario: Le rattachement ou détachement sur une collecte déjà clôturée est refusé
    Étant donné une dahira active possédant une collecte clôturée et un événement actif
    Et un utilisateur authentifié disposant de la permission finances:manage
    Quand il tente de rattacher ou détacher cette collecte clôturée sur l'événement
    Alors l'opération est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est COLLECTION_CLOSED

  @L4-05 @RM-15 @invalide @collecte-rattachement-autre-dahira
  Scénario: Le rattachement d'une collecte à un événement d'une autre dahira est refusé en 404
    Étant donné un utilisateur authentifié de la dahira A disposant de la permission finances:manage
    Et une collecte ouverte de la dahira A et un événement actif appartenant à la dahira B
    Quand il tente de rattacher la collecte de la dahira A à l'événement de la dahira B
    Alors l'opération est refusée
    Et le code HTTP est 404
    Et aucune donnée de la dahira B n'est révélée

  @L4-05 @RM-04 @invalide @collecte-rattachement-sans-permission
  Plan du scénario: Un utilisateur sans permission finances:manage ne peut ni rattacher ni détacher une collecte d'un événement
    Étant donné un utilisateur authentifié au rôle "<role>" sans permission finances:manage dans une dahira active
    Et une collecte ouverte et un événement actif de cette dahira
    Quand il tente de rattacher ou détacher cette collecte sur l'événement
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

    Exemples:
      | role                 |
      | Secrétaire           |
      | Responsable culturel |
      | Membre               |


Fonctionnalité: Tableau de bord synthétique, redirection post-login, alertes et rappel WhatsApp (L4-06, L4-07)

  @L4-06 @RM-24 @valide @dashboard-dieuwrigne-complet
  Scénario: Le Dieuwrigne consulte le tableau de bord complet calculé côté serveur
    Étant donné une dahira active comptant 5 membres actifs et 1 membre désactivé, un solde de caisse de 45000 FCFA, un taux de paiement Sass du mois de 60 %, 2 collectes ouvertes et un événement planifié dans 3 jours
    Et le Dieuwrigne authentifié de cette dahira
    Quand il appelle l'API du tableau de bord /dashboard
    Alors le code HTTP est 200
    Et la réponse contient le bloc Membres (5 actifs, 1 désactivé), le bloc Finances (solde 45000 FCFA, taux Sass 60 %, 2 collectes ouvertes) et le bloc Événements (prochain événement et compteur du mois) calculés côté serveur

  @L4-06 @RM-24 @valide @dashboard-tresorier-finances-et-agenda
  Scénario: Le Trésorier voit uniquement les blocs Finances et Agenda sur le tableau de bord
    Étant donné une dahira active disposant de membres, d'écritures de caisse et d'événements
    Et le Trésorier authentifié disposant uniquement de finances:manage
    Quand il appelle l'API du tableau de bord /dashboard
    Alors le code HTTP est 200
    Et la réponse contient le bloc Finances et le bloc Événements
    Et le bloc Membres ainsi que tout compteur de membres actifs ou désactivés sont absents de la réponse

  @L4-06 @RM-24 @valide @dashboard-secretaire-membres-et-agenda
  Scénario: Le Secrétaire voit uniquement les blocs Membres et Agenda sans aucune donnée financière
    Étant donné une dahira active disposant de membres, d'un solde de caisse non nul, de retards Sass et d'événements
    Et le Secrétaire authentifié disposant de members:manage et events:manage mais sans finances:manage
    Quand il appelle l'API du tableau de bord /dashboard
    Alors le code HTTP est 200
    Et la réponse contient le bloc Membres et le bloc Événements
    Et aucun bloc Finances, aucun solde de caisse, aucun taux Sass, aucune collecte ouverte et aucune alerte financière ne figure dans la réponse

  @L4-06 @RM-24 @valide @dashboard-delegue-agenda-seul
  Scénario: Un délégué sans members:manage ni finances:manage ne voit que le bloc Agenda sur le tableau de bord
    Étant donné un Responsable culturel (learning:manage) ou un rôle personnalisé détenant uniquement events:manage authentifié dans une dahira active
    Quand il appelle l'API du tableau de bord /dashboard
    Alors le code HTTP est 200
    Et la réponse contient uniquement le bloc Événements
    Et aucun bloc Membres ni aucun bloc Finances n'est présent dans la réponse

  @L4-06 @RM-04 @RM-24 @invalide @dashboard-membre-simple-refuse
  Scénario: Un Membre simple sans permission est bloqué sur le tableau de bord et redirigé vers /my-space
    Étant donné un Membre simple authentifié ne détenant aucune permission
    Quand il appelle l'API du tableau de bord /dashboard
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN
    Et dans l'interface web toute navigation vers /dashboard le redirige vers /my-space

  @L4-06 @valide @redirection-post-login-selon-role
  Plan du scénario: La redirection après connexion oriente les responsables vers /dashboard et le Membre simple vers /my-space
    Étant donné un compte actif de rôle "<role>" ayant déjà changé son mot de passe initial dans une dahira active
    Quand cet utilisateur se connecte avec ses identifiants valides
    Alors la connexion réussit avec le code HTTP 200
    Et la page d'accueil de redirection est "<destination>"

    Exemples:
      | role                 | destination |
      | Dieuwrigne           | /dashboard  |
      | Adjoint              | /dashboard  |
      | Trésorier            | /dashboard  |
      | Secrétaire           | /dashboard  |
      | Responsable culturel | /dashboard  |
      | Membre               | /my-space   |

  @L4-07 @RM-24 @valide @alertes-calcul-serveur-et-filtrage-permissions
  Scénario: Les alertes de la cloche sont calculées côté serveur et strictement filtrées par permissions
    Étant donné une dahira active ayant 2 membres en retard de Sass sur le mois courant, 1 collecte ouverte expirant dans 4 jours, 1 collecte expirant dans 20 jours, 1 événement actif prévu dans 5 jours et 1 événement prévu dans 15 jours
    Quand le Dieuwrigne ou le Trésorier (finances:manage) consulte les alertes du tableau de bord
    Alors le code HTTP est 200
    Et les alertes retournées incluent les retards Sass, la collecte expirant dans 4 jours (≤ 7 jours) et l'événement prévu dans 5 jours (≤ 7 jours)
    Et la collecte expirant dans 20 jours et l'événement prévu dans 15 jours n'apparaissent pas dans les alertes urgentes
    Quand le Secrétaire (sans finances:manage) consulte les alertes du tableau de bord
    Alors le code HTTP est 200
    Et les alertes retournées contiennent uniquement l'événement prévu dans 5 jours
    Et aucune alerte de retard Sass ni d'échéance de collecte n'est retournée

  @L4-07 @RM-04 @RM-24 @invalide @alertes-membre-simple-refuse
  Scénario: Un Membre simple sans permission ne peut pas consulter les alertes du tableau de bord
    Étant donné un Membre simple authentifié sans aucune permission
    Quand il appelle l'API des alertes du tableau de bord
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L4-07 @valide @alertes-rappel-whatsapp-client
  Scénario: Le bouton de rappel WhatsApp génère côté client un lien pré-rédigé sans appel serveur tiers ni secret
    Étant donné un responsable authentifié consultant une alerte d'événement proche ou de collecte sur /dashboard
    Quand il déclenche l'action de partage ou de rappel WhatsApp
    Alors un lien WhatsApp pré-rédigé est construit côté client avec le texte de rappel adapté à l'alerte autorisée
    Et aucun appel réseau vers un serveur tiers n'est émis par le backend
    Et aucun secret, jeton de session ni donnée hors permission n'est inclus dans le texte du lien


Fonctionnalité: Paramètres de la dahira et upload sécurisé de logo et photo de membre (L4-08)

  @L4-08 @RM-22 @valide @parametres-dahira-modification-dieuwrigne
  Scénario: Le Dieuwrigne consulte et met à jour les paramètres généraux de sa dahira
    Étant donné le Dieuwrigne authentifié d'une dahira active
    Quand il consulte les paramètres de sa dahira puis modifie le nom à "Dahira Touba Plateau", la ville à "Dakar", l'adresse à "Avenue Cheikh Anta Diop" et la description à "Dahira des étudiants"
    Alors le code HTTP est 200
    Et les nouvelles informations sont persistées pour sa dahira
    Et une entrée correspondante est enregistrée dans le journal d'activité

  @L4-08 @invalide @parametres-dahira-champs-vides
  Plan du scénario: La modification des paramètres avec un nom ou une ville vide est refusée
    Étant donné le Dieuwrigne authentifié d'une dahira active
    Quand il tente de modifier les paramètres de sa dahira avec le nom <nom> et la ville <ville>
    Alors la modification est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR

    Exemples:
      | nom            | ville   |
      | ""             | "Dakar" |
      | "   "          | "Dakar" |
      | "Dahira Touba" | ""      |
      | "Dahira Touba" | "   "   |

  @L4-08 @RM-22 @invalide @parametres-dahira-non-dieuwrigne
  Plan du scénario: Seul le Dieuwrigne peut modifier les paramètres généraux ou le logo de la dahira
    Étant donné un utilisateur authentifié au rôle "<role>" dans une dahira active
    Quand il tente de modifier les paramètres généraux ou de téléverser le logo de sa dahira
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

    Exemples:
      | role                              |
      | Adjoint                           |
      | Trésorier                         |
      | Secrétaire                        |
      | Responsable culturel              |
      | Rôle personnalisé (events:manage) |
      | Membre                            |

  @L4-08 @RM-22 @valide @media-upload-logo-et-photo-valides
  Plan du scénario: L'upload d'un logo de dahira ou d'une photo de membre en PNG, JPEG ou WebP ≤ 512 Ko est validé et servi de façon sécurisée
    Étant donné une dahira active avec un membre actif M1
    Et un fichier image authentique de format "<format>" dont les magic bytes correspondent au type MIME "<mime>" et dont la taille est de 120 Ko
    Quand le Dieuwrigne téléverse ce fichier comme logo de la dahira et qu'un utilisateur members:manage téléverse ce fichier comme photo du membre M1
    Alors chaque upload réussit avec le code HTTP 200
    Et la récupération du logo ou de la photo via la route authentifiée dédiée répond 200 avec les en-têtes "Cache-Control: private, no-store" et "X-Content-Type-Options: nosniff"
    Et la carte de membre de M1 expose les références sécurisées du logo de la dahira et de la photo de M1

    Exemples:
      | format | mime       |
      | PNG    | image/png  |
      | JPEG   | image/jpeg |
      | WebP   | image/webp |

  @L4-08 @invalide @media-upload-type-ou-magic-bytes-invalides
  Plan du scénario: Tout fichier non image ou déguisé avec des magic bytes invalides est refusé côté serveur
    Étant donné le Dieuwrigne authentifié d'une dahira active et un membre actif M1
    Quand il tente de téléverser comme logo ou photo de membre le fichier "<fichier>" au contenu "<contenu>" annoncé avec le MIME "<mime>"
    Alors l'upload est refusé
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR
    Et aucun fichier n'est stocké côté serveur

    Exemples:
      | fichier       | contenu                  | mime            |
      | logo.svg      | XML SVG avec script      | image/svg+xml   |
      | doc.pdf       | En-tête %PDF-1.7         | application/pdf |
      | faux.png      | Texte brut déguisé       | image/png       |
      | script.jpg    | Code HTML/JavaScript     | image/jpeg      |

  @L4-08 @invalide @media-upload-taille-depassee
  Scénario: Tout fichier image dépassant 512 Ko est refusé côté serveur
    Étant donné le Dieuwrigne authentifié d'une dahira active
    Et une image PNG valide dont la taille est de 513 Ko
    Quand il tente de téléverser cette image comme logo de la dahira ou photo d'un membre actif
    Alors l'upload est refusé avec le code HTTP 413 ou 400
    Et aucun fichier n'est stocké côté serveur

  @L4-08 @RM-04 @invalide @media-photo-membre-sans-permission
  Scénario: Un utilisateur sans permission members:manage ne peut pas téléverser la photo d'un membre
    Étant donné un Trésorier ou un Membre simple authentifié sans permission members:manage
    Et une image PNG valide de 100 Ko
    Quand il tente de téléverser cette image comme photo d'un membre de la dahira
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L4-08 @RM-15 @invalide @media-et-parametres-autre-dahira
  Scénario: L'accès au logo, à la photo d'un membre ou aux paramètres d'une autre dahira est refusé en 404
    Étant donné le Dieuwrigne authentifié de la dahira A
    Et la dahira B disposant d'un logo et d'un membre M2 avec photo
    Quand le Dieuwrigne de la dahira A tente de lire le logo de la dahira B, de lire la photo de M2 ou de modifier les paramètres de la dahira B
    Alors chaque requête est refusée
    Et le code HTTP est 404
    Et aucun média ni aucune métadonnée de la dahira B n'est divulgué


Fonctionnalité: Export JSON de sauvegarde sans secret et Journal d'activité (L4-09, L4-10)

  @L4-09 @RM-22 @RM-23 @valide @export-json-dieuwrigne-sans-secret
  Scénario: Le Dieuwrigne télécharge l'export JSON complet de sa dahira sans aucun secret et avec Cache-Control no-store
    Étant donné une dahira A active contenant des membres (avec password_hash en base et un membre récemment créé avec mot de passe temporaire), des rôles, des paiements Sass, des collectes, des Diayante, des écritures de caisse, des événements et des présences
    Et une dahira B active distincte contenant ses propres données
    Et le Dieuwrigne authentifié de la dahira A
    Quand il télécharge l'export JSON de sauvegarde de sa dahira
    Alors le code HTTP est 200
    Et le Content-Type est "application/json" et l'en-tête Cache-Control contient "no-store"
    Et le JSON contient la version du format, un horodatage d'export et l'ensemble des données métier de la dahira A uniquement
    Et aucune clé ni valeur de type "password_hash", "passwordHash", "temporaryPassword", mot de passe en clair, secret ou jeton de session n'apparaît dans la réponse
    Et aucune donnée appartenant à la dahira B n'apparaît dans l'export
    Et une entrée d'export JSON est automatiquement enregistrée dans le journal d'activité de la dahira A

  @L4-09 @RM-22 @invalide @export-json-non-dieuwrigne
  Plan du scénario: Tout utilisateur autre que le Dieuwrigne ne peut pas déclencher l'export JSON
    Étant donné un utilisateur authentifié au rôle "<role>" dans une dahira active
    Quand il tente de télécharger l'export JSON de sauvegarde de la dahira
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

    Exemples:
      | role                              |
      | Adjoint                           |
      | Trésorier                         |
      | Secrétaire                        |
      | Responsable culturel              |
      | Rôle personnalisé (finances:manage) |
      | Membre                            |

  @L4-10 @RM-22 @RM-23 @valide @journal-activite-enregistrement-sans-secret
  Scénario: Les actions sensibles sont tracées dans le journal d'activité sans jamais enregistrer aucun secret
    Étant donné une dahira active et son Dieuwrigne authentifié
    Quand des actions sensibles sont exécutées dans la dahira : création d'un membre, réinitialisation du mot de passe d'un membre, attribution d'un rôle, enregistrement et annulation d'une écriture de caisse, création d'une collecte, création et annulation d'un événement, modification des paramètres et export JSON
    Et que le Dieuwrigne consulte le journal d'activité
    Alors le code HTTP est 200
    Et chaque action sensible dispose d'une entrée horodatée mentionnant l'auteur, la catégorie/type d'action et la cible
    Et aucun mot de passe temporaire, aucun password_hash et aucun jeton de session ne figure dans aucune entrée du journal

  @L4-10 @RM-22 @valide @journal-activite-consultation-et-filtres
  Scénario: Le Dieuwrigne filtre le journal d'activité par catégorie, par auteur et par période
    Étant donné une dahira active dont le journal d'activité contient des actions de catégories "members", "finances", "events" et "settings" réalisées par deux auteurs différents sur des dates distinctes
    Et le Dieuwrigne authentifié de cette dahira
    Quand il filtre le journal par catégorie "events", puis par auteur spécifique, puis par plage de dates valide
    Alors le code HTTP est 200 pour chaque requête
    Et les entrées retournées sont triées par ordre chronologique décroissant et correspondent exactement aux filtres demandés

  @L4-10 @invalide @journal-activite-filtres-invalides
  Plan du scénario: Des filtres de journal d'activité invalides sont refusés
    Étant donné le Dieuwrigne authentifié d'une dahira active
    Quand il consulte le journal d'activité avec une catégorie <categorie> et la plage de dates <date_debut> à <date_fin>
    Alors la requête est refusée
    Et le code HTTP est 400
    Et le code d'erreur applicatif est VALIDATION_ERROR

    Exemples:
      | categorie   | date_debut             | date_fin               |
      | "inconnue"  | null                   | null                   |
      | null        | "2027-02-20T00:00:00Z" | "2027-02-10T00:00:00Z" |
      | null        | "date-invalide"        | null                   |

  @L4-10 @RM-22 @invalide @journal-activite-non-dieuwrigne
  Plan du scénario: Tout utilisateur autre que le Dieuwrigne ne peut pas consulter le journal d'activité
    Étant donné un utilisateur authentifié au rôle "<role>" dans une dahira active
    Quand il tente de consulter le journal d'activité de la dahira
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

    Exemples:
      | role                              |
      | Adjoint                           |
      | Trésorier                         |
      | Secrétaire                        |
      | Responsable culturel              |
      | Rôle personnalisé (members:manage) |
      | Membre                            |

  @L4-10 @RM-15 @invalide @journal-activite-autre-dahira
  Scénario: Le Dieuwrigne d'une dahira A ne peut consulter aucune entrée du journal d'activité d'une dahira B
    Étant donné le Dieuwrigne authentifié de la dahira A
    Et des entrées d'activité enregistrées dans la dahira B
    Quand le Dieuwrigne de la dahira A consulte le journal d'activité ou cible une ressource de journal de la dahira B
    Alors aucune entrée de la dahira B n'est retournée
    Et toute tentative ciblant directement la dahira B reçoit le code HTTP 404


Fonctionnalité: Sécurité transverse, isolation multi-dahiras et cache hors ligne du Lot 4 (L4-11)

  @L4-11 @RM-04 @invalide @lot4-non-authentifie
  Plan du scénario: Une requête non authentifiée sur toute route Lot 4 reçoit 401 avant 403
    Étant donné une personne qui n'est pas connectée
    Quand elle appelle la route Lot 4 "<route>"
    Alors l'accès est refusé
    Et le code HTTP est 401
    Et le code HTTP n'est pas 403

    Exemples:
      | route                    |
      | événements ou calendrier |
      | présences ou RSVP        |
      | tableau de bord          |
      | alertes dashboard        |
      | paramètres dahira        |
      | logo ou photo de membre  |
      | export JSON              |
      | journal d'activité       |

  @L4-11 @RM-03 @invalide @lot4-changement-mdp-obligatoire
  Plan du scénario: Un compte devant changer son mot de passe temporaire est bloqué sur toutes les routes Lot 4
    Étant donné un utilisateur authentifié dont le changement de mot de passe initial est encore requis
    Quand il appelle la route Lot 4 "<route>"
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est PASSWORD_CHANGE_REQUIRED

    Exemples:
      | route                    |
      | événements ou détail     |
      | déclaration RSVP         |
      | tableau de bord          |
      | alertes dashboard        |
      | paramètres dahira        |
      | logo ou photo de membre  |
      | export JSON              |
      | journal d'activité       |

  @L4-11 @RM-03 @valide @lot4-acces-apres-changement-mdp
  Scénario: Un utilisateur accède normalement aux routes Lot 4 autorisées après changement de son mot de passe temporaire
    Étant donné un compte connecté avec un mot de passe temporaire
    Quand il change son mot de passe via POST /auth/password/change
    Alors le code HTTP est 204
    Quand il consulte ensuite les événements de sa dahira et son espace autorisé
    Alors la consultation réussit avec le code HTTP 200

  @L4-11 @RM-04 @invalide @lot4-revocation-role-immediate
  Scénario: Le retrait d'un rôle events:manage révoque immédiatement les droits de gestion d'événements et met à jour le tableau de bord
    Étant donné un utilisateur connecté disposant uniquement d'un rôle personnalisé avec la permission events:manage
    Et que le Dieuwrigne lui retire ce rôle
    Quand cet utilisateur appelle avec sa session existante la création d'un événement, le pointage d'une présence ou le tableau de bord /dashboard
    Alors chaque action est immédiatement refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @L4-11 @RM-15 @valide @lot4-isolation-propre-dahira
  Scénario: Un utilisateur autorisé accède normalement aux ressources Lot 4 de sa propre dahira
    Étant donné le Dieuwrigne authentifié de la dahira A
    Et un événement actif, un logo, une photo de membre et des entrées de journal appartenant à la dahira A
    Quand il consulte le tableau de bord, les alertes, l'événement, le logo, la photo, les paramètres, l'export JSON et le journal de la dahira A
    Alors chaque requête réussit avec le code HTTP 200

@L4-11 @RM-15 @invalide @lot4-isolation-autre-dahira
  Plan du scénario: Une dahira ne peut accéder ni agir sur aucune ressource Lot 4 d'une autre dahira
    Étant donné le Dieuwrigne authentifié de la dahira A
    Et une ressource cible appartenant à la dahira B
    Quand le Dieuwrigne de la dahira A tente l'action "<action>" sur cette ressource de la dahira B
    Alors la requête est refusée
    Et le code HTTP est 404
    Et aucune donnée de la dahira B n'est révélée

    Exemples:
      | action                                  |
      | détail, modification ou annulation événement |
      | ajout participant ou pointage présence  |
      | déclaration RSVP sur un événement       |
      | rattachement collecte à un événement    |
      | lecture ou modification paramètres      |
      | lecture ou upload logo dahira           |
      | lecture ou upload photo d'un membre     |
      | export JSON d'une autre dahira          |
      | consultation journal d'une autre dahira |

  @L4-11 @RM-16 @valide @lot4-dahira-active
  Scénario: Une dahira active n'est pas bloquée sur les routes Lot 4 au titre de la suspension
    Étant donné une dahira active et son Dieuwrigne authentifié
    Quand il consulte les événements, le tableau de bord, les paramètres et le journal d'activité
    Alors chaque requête réussit avec le code HTTP 200

  @L4-11 @RM-16 @invalide @lot4-dahira-suspendue
  Plan du scénario: Un compte d'une dahira suspendue ne peut effectuer aucune action Lot 4
    Étant donné une dahira suspendue
    Et un compte authentifié de cette dahira possédant une session encore ouverte et les permissions métier correspondantes
    Quand ce compte appelle l'action Lot 4 "<action>"
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est DAHIRA_SUSPENDED

    Exemples:
      | action                              |
      | liste, création ou annulation événement |
      | pointage présence ou RSVP           |
      | rattachement collecte à événement   |
      | tableau de bord ou alertes          |
      | paramètres ou upload logo/photo     |
      | export JSON de sauvegarde           |
      | journal d'activité                  |

  @L4-11 @RM-18 @valide @lot4-super-admin-espace-separe
  Scénario: Le super admin accède uniquement à son espace séparé sans aucune donnée Lot 4
    Étant donné un super admin authentifié dont le mot de passe initial a été changé
    Et une dahira possédant des événements, des présences, un tableau de bord, un logo, des photos de membres et un journal d'activité
    Quand le super admin consulte la liste des dahiras dans son espace séparé
    Alors le code HTTP est 200
    Et aucun événement, aucune présence, aucun indicateur dashboard, aucun média et aucune entrée du journal d'activité n'est exposé

  @L4-11 @RM-18 @invalide @lot4-super-admin-interdit
  Plan du scénario: Le super admin ne peut accéder à aucune route métier du Lot 4
    Étant donné un super admin authentifié dont le mot de passe initial a été changé
    Quand il appelle la route Lot 4 "<route>"
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN
    Et aucune donnée métier de dahira n'est révélée

    Exemples:
      | route                    |
      | événements ou calendrier |
      | présences ou RSVP        |
      | rattachement collecte    |
      | tableau de bord          |
      | alertes dashboard        |
      | paramètres dahira        |
      | logo ou photo de membre  |
      | export JSON              |
      | journal d'activité       |

  @L4-11 @L4-cache @valide @lot4-cache-hors-ligne
  Scénario: Hors ligne, aucune donnée métier, média ou export du Lot 4 n'est mise en cache
    Étant donné un utilisateur ayant consulté le tableau de bord, les alertes, les événements, les présences, les paramètres, le logo/photo, le journal d'activité et l'export JSON
    Quand l'appareil perd sa connexion réseau
    Alors seule la coquille statique de l'application reste disponible en cache
    Et aucune donnée d'événement, de présence, de tableau de bord, d'alerte, de paramètres, d'image (logo/photo), d'export JSON ou de journal d'activité n'est conservée dans Cache API, localStorage ou IndexedDB

  @L4-11 @L4-cache @valide @lot4-cache-vide-deconnexion
  Scénario: La déconnexion vide le cache applicatif et ne laisse aucune donnée Lot 4 accessible
    Étant donné un utilisateur authentifié ayant consulté des écrans Lot 4
    Quand l'utilisateur se déconnecte via DELETE /auth/sessions/current
    Alors la session est révoquée avec le code HTTP 204
    Et le cache de l'application est vidé
    Et aucune donnée d'événement, de présence, de tableau de bord, d'alerte, de paramètres, de média, d'export JSON ou de journal d'activité ne reste accessible
```

## Tableau récapitulatif de traçabilité — Lot 4

| Règle / Exigence | ID Backlog | Tags Gherkin — cas valides | Tags Gherkin — cas invalides | Codes attendus (valide / invalide) |
|---|---|---|---|---|
| **RM-20** (validité événement : titre, 6 types, `endAt >= startAt`, motif annulation) | `L4-01`, `L4-02` | `@evenement-creation-types`, `@evenement-creation-sans-date-fin`, `@evenement-modification-actif` | `@evenement-creation-invalide`, `@evenement-annulation-sans-motif`, `@evenement-filtres-invalides` | `201` ou `200` / `400` (`VALIDATION_ERROR`) |
| **RM-21** (événement annulé figé, caisse & collecte préservées, Q1) | `L4-01`, `L4-03`, `L4-04`, `L4-05` | `@evenement-annulation-motif`, `@collecte-evenement-annulation-preserve-caisse` | `@evenement-modification-apres-annulation`, `@evenement-double-annulation`, `@evenement-suppression-physique-interdite`, `@presence-evenement-annule`, `@espace-membre-rsvp-evenement-annule`, `@collecte-rattachement-evenement-annule` | `200` / `409` (`EVENT_CANCELLED`, `EVENT_ALREADY_CANCELLED`), `405` (`METHOD_NOT_ALLOWED`) |
| **RM-22** (exclusivité Dieuwrigne : paramètres, logo, export JSON, journal, Q4/Q5) | `L4-08`, `L4-09`, `L4-10` | `@parametres-dahira-modification-dieuwrigne`, `@media-upload-logo-et-photo-valides`, `@export-json-dieuwrigne-sans-secret`, `@journal-activite-enregistrement-sans-secret`, `@journal-activite-consultation-et-filtres` | `@parametres-dahira-non-dieuwrigne`, `@export-json-non-dieuwrigne`, `@journal-activite-non-dieuwrigne` | `200` / `403` (`FORBIDDEN`) |
| **RM-23** (export JSON & journal sans secret + `Cache-Control: no-store`, Q5) | `L4-09`, `L4-10` | `@export-json-dieuwrigne-sans-secret`, `@journal-activite-enregistrement-sans-secret` | Absence vérifiée de `password_hash`, mot de passe temporaire, secret ou jeton ; `@export-json-non-dieuwrigne`, `@journal-activite-non-dieuwrigne` | `200` (`Cache-Control: no-store`) / `403` (`FORBIDDEN`) |
| **RM-24** (dashboard & alertes filtrés serveur par permissions + WhatsApp client, Q3/Q6) | `L4-05`, `L4-06`, `L4-07` | `@dashboard-dieuwrigne-complet`, `@dashboard-tresorier-finances-et-agenda`, `@dashboard-secretaire-membres-et-agenda`, `@dashboard-delegue-agenda-seul`, `@redirection-post-login-selon-role`, `@alertes-calcul-serveur-et-filtrage-permissions`, `@alertes-rappel-whatsapp-client`, `@collecte-evenement-visibilite-montants-selon-permission` | `@dashboard-membre-simple-refuse`, `@alertes-membre-simple-refuse` (et absence de données hors permission vérifiée pour Trésorier/Secrétaire/Resp. culturel) | `200` / `403` (`FORBIDDEN`) |
| **Upload sécurisé logo/photo & paramètres (Q4)** | `L4-08` | `@parametres-dahira-modification-dieuwrigne`, `@media-upload-logo-et-photo-valides` | `@parametres-dahira-champs-vides`, `@media-upload-type-ou-magic-bytes-invalides`, `@media-upload-taille-depassee`, `@media-photo-membre-sans-permission`, `@media-et-parametres-autre-dahira` | `200` (`Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`) / `400`, `413`, `403`, `404` |
| **RSVP membre distinct du pointage officiel (Q2)** | `L4-04` | `@espace-membre-evenements-et-propre-presence`, `@espace-membre-rsvp-declaration-et-modification` | `@espace-membre-rsvp-statut-invalide`, `@espace-membre-rsvp-evenement-annule`, `@espace-membre-presences-rsvp-autrui-refuse` | `200` / `400`, `409`, `403` |
| **RM-03** (changement obligatoire MDP) | `L4-11` | `@lot4-acces-apres-changement-mdp` | `@lot4-changement-mdp-obligatoire` | `204` puis `200` / `403` (`PASSWORD_CHANGE_REQUIRED`) |
| **RM-04** (permissions serveur & révocation immédiate) | `L4-01`, `L4-03`, `L4-05`..`L4-08`, `L4-11` | `@evenement-creation-types`, `@presence-ajout-selection-et-pointage`, `@collecte-evenement-rattachement-et-detachement`, `@dashboard-dieuwrigne-complet` | `@evenement-gestion-sans-permission`, `@presence-sans-permission`, `@collecte-rattachement-sans-permission`, `@dashboard-membre-simple-refuse`, `@alertes-membre-simple-refuse`, `@media-photo-membre-sans-permission`, `@lot4-non-authentifie`, `@lot4-revocation-role-immediate` | `200`/`201` / `401`, `403` (`FORBIDDEN`) |
| **RM-05** (données personnelles membre, zéro fuite présences/RSVP d'autrui) | `L4-04` | `@espace-membre-evenements-et-propre-presence`, `@espace-membre-rsvp-declaration-et-modification` | `@espace-membre-presences-rsvp-autrui-refuse` | `200` / `403` (`FORBIDDEN`) |
| **RM-09 & RM-12** (immuabilité caisse & collecte clôturée lors du lien événement) | `L4-05` | `@collecte-evenement-annulation-preserve-caisse` | `@collecte-cloturee-rattachement-refuse` | `200` / `409` (`COLLECTION_CLOSED`) |
| **RM-13** (membre `disabled` exclu de l'ajout/pointage, historique lisible) | `L4-03` | `@presence-ajout-tous-membres-actifs`, `@presence-historique-membre-desactive-lisible` | `@presence-membre-desactive` | `200` / `400` (`MEMBER_DISABLED`) |
| **RM-15** (isolation stricte multi-dahiras) | `L4-01`..`L4-11` | `@lot4-isolation-propre-dahira`, `@evenement-liste-filtres`, `@evenement-calendrier-mensuel-et-detail` | `@evenement-detail-autre-dahira`, `@presence-autre-dahira`, `@collecte-rattachement-autre-dahira`, `@media-et-parametres-autre-dahira`, `@journal-activite-autre-dahira`, `@lot4-isolation-autre-dahira` | `200` / `404` (`NOT_FOUND`) |
| **RM-16** (dahira suspendue) | `L4-11` | `@lot4-dahira-active` | `@lot4-dahira-suspendue` | `200` / `403` (`DAHIRA_SUSPENDED`) |
| **RM-18** (étanchéité super admin) | `L4-11` | `@lot4-super-admin-espace-separe` | `@lot4-super-admin-interdit` | `200` / `403` (`FORBIDDEN`) |
| **Cache hors ligne Lot 4 & déconnexion** | `L4-11` | `@lot4-cache-hors-ligne`, `@lot4-cache-vide-deconnexion` | Absence de données événements, présences, dashboard, alertes, paramètres, médias, export JSON et journal dans Cache API / storage | `204` (déconnexion) |
