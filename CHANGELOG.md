# Journal des modifications (Changelog)

Toutes les modifications notables de **Dahira-Bi** sont documentées dans ce fichier.

Le format suit les conventions de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et le projet adhère au [Gestionnaire de version sémantique (SemVer)](https://semver.org/lang/fr/).

## [Unreleased]

- Lot 4 finalisé sur la branche `feat/lot-4`, en attente de validation humaine avant fusion sur `main`.

## [0.4.0] — Lot 4 : Événements, Présences/RSVP, Tableau de bord, Paramètres & Traçabilité

### Ajouté

- **Socle documentaire validé Lot 4** :
  - Jalon **G1-Lot4** : backlog produit du Lot 4 et arbitrages validés Q1 à Q6 (`context-pack/11-lot4-backlog-po.md`).
  - Jalon **G2-Lot4** : scénarios Gherkin valides/invalides (`context-pack/12-lot4-scenarios.md`) et architecture technique + contrat d'API Lot 4 (`context-pack/13-lot4-architecture.md`).
- **Événements mourides, présences et RSVP (`backend/src/modules/events/`, `frontend/src/features/events/`, `/events`)** :
  - Création, modification et consultation d'événements propres à la dahira (`GET`/`POST /api/v1/events`, `GET`/`PATCH /api/v1/events/:eventId`) avec **6 types mourides** (`Réunion`, `Gamou`, `Magal`, `Ziar`, `Xassida`, `Autre`) et validation titre/type/dates côté serveur (`RM-20`).
  - Deux modes de consultation sur `/events` : vue **Liste** (filtrable par période *à venir* / *passés* / *tous*, statut et type) et vue **Calendrier** mensuel.
  - **Annulation motivée sans suppression physique (`RM-21`, Q1)** : `POST /api/v1/events/:eventId/cancel` avec motif obligatoire ; un événement annulé refuse toute modification, nouvelle annulation, ajout de participant, pointage de présence, RSVP ou nouveau rattachement de collecte (`409`).
  - **Gestion des participants & pointage officiel des présences (`events:manage`)** : association de tous les membres actifs ou d'une sélection (`PUT /api/v1/events/:eventId/participants`), feuille nominative réservée à `events:manage` (`GET /api/v1/events/:eventId/participants`, `403` sinon), pointage officiel (`present`, `absent`, `excused` via `PUT /api/v1/events/:eventId/attendance`) avec compteurs et taux calculés côté serveur, et refus de tout membre désactivé (`400 MEMBER_DISABLED`, `RM-13`).
  - **Intention de participation RSVP par le membre (Q2)** : tout membre actif déclare son intention (`going`, `maybe`, `not_going` via `PUT /api/v1/events/:eventId/rsvp`) depuis **Mon espace → Événements**, strictement distincte du pointage officiel validé par `events:manage`.
  - **Lien formel optionnel Collecte ↔ Événement (Q1)** : rattachement à la création d'une collecte (`POST /api/v1/collections`) ou sur une collecte ouverte (`PATCH /api/v1/collections/:collectionId/event`, `finances:manage`). La fiche événement affiche les collectes liées (montants exposés uniquement avec `finances:manage`). L'annulation d'un événement conserve intactes la collecte liée et la caisse immuable (`RM-09`, `RM-21`), avec mention « Événement annulé ».
- **Tableau de bord synthétique, cloche d'alertes & partage WhatsApp (`backend/src/modules/dashboard/`, `frontend/src/features/dashboard/`, `/dashboard`)** :
  - Page `/dashboard` (`GET /api/v1/dashboard`) réservée au Dieuwrigne et aux délégués disposant d'au moins une permission (`403` pour Membre simple et Super admin), avec indicateurs calculés et **strictement filtrés côté serveur selon les permissions** (`RM-24`) : membres actifs/désactivés (`members:manage`), solde de caisse, taux Sass du mois et collectes ouvertes (`finances:manage`), prochain événement et agenda proche.
  - **Cloche d'alertes** dans l'en-tête (`AlertsBellPopover`) et section dédiée sur `/dashboard` exposant uniquement les alertes autorisées : retards Sass (`finances:manage`), collectes ouvertes à échéance ≤ 7 jours (`finances:manage`) et événements planifiés dans les 7 prochains jours.
  - **Rappel WhatsApp pré-rédigé côté client (Q3)** : lien `wa.me` généré localement côté navigateur (`whatsapp.ts`, zéro appel serveur tiers ni secret).
  - **Redirection après connexion (Q6)** : redirection automatique du Dieuwrigne et de tout délégué vers `/dashboard`, tandis que le Membre simple reste redirigé vers `/my-space`.
- **Paramètres de la dahira & upload sécurisé Logo / Photo membre (`backend/src/modules/settings/`, `backend/src/modules/members/member-photo.*`, `frontend/src/features/settings/`, `/settings` & `/members`)** :
  - Gestion des informations générales de la dahira (`GET`/`PATCH /api/v1/dahira/settings` : nom, ville, adresse, description) réservée exclusivement au Dieuwrigne (`RM-22`).
  - **Upload sécurisé du logo de la dahira** (`PUT`/`DELETE /api/v1/dahira/logo`, Dieuwrigne seul) et de la **photo de membre** (`PUT`/`DELETE /api/v1/members/:memberId/photo`, `members:manage`, protection fiche Dieuwrigne `RM-06`) : formats **PNG, JPEG ou WebP uniquement, 512 Ko max**, stockés en base PostgreSQL et servis uniquement sur routes authentifiées isolées (`GET /api/v1/dahira/logo`, `GET /api/v1/members/:memberId/photo`), affichés dans l'en-tête, la fiche membre et la carte de membre (Q4) sans jamais modifier le contenu du QR code.
- **Export JSON de sauvegarde sans secret & Journal d'activité (`backend/src/modules/settings/`, `backend/src/modules/activity-logs/`, `/settings`)** :
  - **Export JSON complet (`GET /api/v1/dahira/export`, Dieuwrigne seul `RM-22`, Q5)** : archive structurée versionnée (`formatVersion: 1`) couvrant dahira, membres, rôles, Sass, collectes, Diayante, caisse, événements, présences et journal, portant `Cache-Control: no-store` et excluant tout `password_hash`, mot de passe temporaire, secret ou session (`RM-23`). L'import JSON destructif (`US-66`) reste reporté hors Lot 4 pour préserver l'immuabilité comptable.
  - **Journal d'activité filtrable (`GET /api/v1/activity-logs`, Dieuwrigne seul `RM-22`)** : enregistrement serveur transverse (`ActivityLogRecorder`) des actions sensibles (membres, réinitialisations de mot de passe, rôles, finances/caisse, événements, paramètres, logo/photos, exports JSON) filtrable par catégorie, auteur et période, sans jamais journaliser de secret.
- **Espace membre enrichi (`/my-space` en 7 onglets)** :
  - Ajout de l'onglet **Événements** (`GET /api/v1/events/me`, `MyEventsTab`) permettant à chaque membre actif de consulter les événements de sa dahira, déclarer son RSVP et lire son propre statut de présence officielle (sans jamais voir les présences d'autrui, `RM-05`).
- **Suites de tests et documentation** :
  - Ajout des tests unitaires backend Lot 4 (`events`, `dashboard`, `media`, `dahira-export-and-logs`), des tests d'intégration PostgreSQL Lot 4 (`events`, `events-collections-link`, `dashboard`, `settings-media`, `export-and-activity-logs`, `lot4-isolation-rbac`) et des tests UI frontend Lot 4 (`lot4-dashboard`, `lot4-events`, `lot4-settings-media`), dans le respect de la limite `≤ 300 lignes/fichier`.
  - Mise à jour de [`README.md`](README.md), [`CHANGELOG.md`](CHANGELOG.md) et [`docs/guide-utilisation.md`](docs/guide-utilisation.md) pour le Lot 4.

### Sécurité

- **Validation binaire stricte des images (Q4)** : vérification conjointe du `Content-Type` et des **magic bytes** (PNG, JPEG, WebP) côté serveur (`domain/media.ts` + `image-upload.middleware.ts`), limite stricte `512 Ko` (`413 IMAGE_TOO_LARGE`), rejet absolu de tout fichier SVG, HTML, XML ou polyglot (`400 INVALID_IMAGE`), service exclusivement authentifié et isolé par dahira avec en-têtes `X-Content-Type-Options: nosniff`, `Content-Disposition: inline` et `Cache-Control: private, no-store`.
- **Export JSON sans secret (`RM-23`)** : sélection Prisma explicite excluant `passwordHash`, sessions et binaires, doublée d'une passe défensive récursive (`assertExportPayloadSafe`) et de l'en-tête `Cache-Control: no-store`.
- **Filtrage serveur strict du tableau de bord et des alertes (`RM-24`)** : aucune requête ni clé membres/finances n'est calculée ou renvoyée sans la permission correspondante ; le Membre simple reçoit `403` sur `/api/v1/dashboard`.
- **Prérogatives exclusives du Dieuwrigne (`RM-22`) & journal sans secret** : `403 FORBIDDEN` pour tout non-Dieuwrigne sur les paramètres, le logo, l'export JSON et le journal d'activité ; assainissement récursif des métadonnées journalisées (`sanitizeActivityMetadata`).
- **Invariants transverses Lot 4** : `Cache-Control: no-store` généralisé sur toutes les routes Lot 4, préservation de l'immuabilité comptable lors de l'annulation d'événements (`RM-09`, `RM-21`), isolation multi-dahiras (`RM-15`), blocage dahira suspendue (`RM-16`), changement obligatoire de mot de passe (`RM-03`) et étanchéité totale super admin (`RM-18`).

## [0.3.0] — Lot 3 : Collectes, Diayante, Rapports mensuels & Cartes de membre

### Ajouté

- **Socle documentaire validé Lot 3** :
  - Jalon **G1-Lot3** : backlog produit du Lot 3 et arbitrages validés Q1 à Q6 (`context-pack/08-lot3-backlog-po.md`).
  - Jalon **G2-Lot3** : scénarios Gherkin valides/invalides (`context-pack/09-lot3-scenarios.md`) et architecture technique + contrat d'API Lot 3 (`context-pack/10-lot3-architecture.md`).
  - Jalon **G2b-Lot3** : maquettes Collectes, Diayante, Rapports mensuels et Cartes de membre (`context-pack/DESIGN.md`, `context-pack/design/`).
- **Collectes — Sass événementiels et personnalisés (`backend/src/modules/collections/`, `frontend/src/features/collections/`, `/collections`)** :
  - Création et suivi de collectes (`GET`/`POST /api/v1/collections`, `GET /api/v1/collections/:collectionId`) avec objectif global libre et/ou montant cible identique par participant (`RM-07`, Q2), date limite, caractère obligatoire ou facultatif, et périmètre au choix : **tous les membres actifs** (`all_active`) ou **sélection ciblée** (`selected`).
  - Enregistrement de paiements complets ou partiels (`POST /api/v1/collections/:collectionId/payments`) reliés atomiquement à une écriture d'entrée en caisse de type dédié `collection`, avec référence de reçu unique par dahira (`RM-08`) et refus sur membre désactivé (`400 MEMBER_DISABLED`, `RM-13`).
  - Suivi de progression 100 % côté serveur (total collecté, objectif effectif, reste à collecter, pourcentage, filtrage des participants `payé` / `partiel` / `non payé` et séparation des membres désactivés).
  - **Clôture définitive (`RM-12`, Q3)** : `POST /api/v1/collections/:collectionId/close` fige les participants et ferme définitivement la collecte sans réouverture possible (`409 COLLECTION_CLOSED` sur toute tentative de paiement ultérieur ; `409 COLLECTION_ALREADY_CLOSED` en cas de double clôture).
- **Diayante — dons volontaires (`backend/src/modules/diayante/`, `frontend/src/features/diayante/`, `/diayante`)** :
  - Gestion de campagnes/causes Diayante ouvertes ou clôturées (`GET`/`POST /api/v1/diayante/campaigns`, `POST /api/v1/diayante/campaigns/:campaignId/close`) et support des dons sur cause libre.
  - Double flux validé en **Q1** :
    - **Déclaration de promesse par le membre** (`POST /api/v1/diayante/declarations`) en statut `pending` sans écriture de caisse tant que les fonds ne sont pas reçus ;
    - **Confirmation par la trésorerie** (`POST /api/v1/diayante/donations/:donationId/confirm`, `finances:manage`) avec référence de reçu unique (`RM-08`) créant atomiquement l'écriture de caisse `diayante` ;
    - **Saisie directe** (`POST /api/v1/diayante/donations`, `finances:manage`) pour les dons volontaires remis directement sur place.
  - Vue globale filtrable pour les gestionnaires (`GET /api/v1/diayante/donations`) et vue personnelle pour chaque membre (`GET /api/v1/diayante/me`).
- **Caisse étendue & annulation couplée unifiée (`backend/src/modules/cash/`, `frontend/src/features/cash/`, `/cash`)** :
  - Extension du journal immuable (`GET /api/v1/cash/entries`), des filtres et des totaux agrégés (dont `/api/v1/cash/summary`) aux types d'entrées dédiés **`collection`** et **`diayante`**.
  - **Annulation couplée unifiée (Q4, `RM-10`)** : `POST /api/v1/cash/entries/:entryId/cancel` annule atomiquement la contre-écriture en caisse **et** l'opération métier associée — qu'il s'agisse d'un paiement Sass mensuel, d'un versement de Collecte ou d'un don Diayante — avec recalcul immédiat du solde, de l'avancement de collecte, de l'historique membre et du rapport mensuel.
- **Rapports financiers mensuels & export CSV (`backend/src/modules/cash/cash-report.*`, `frontend/src/features/reports/`, `/reports`)** :
  - Génération 100 % côté serveur (`GET /api/v1/cash/reports/monthly?month=YYYY-MM`) garantissant l'égalité comptable exacte `solde d'ouverture + variation nette = solde de clôture` (0 FCFA d'écart avec la caisse), avec ventilation des entrées par nature, des dépenses par catégorie et détail des annulations/contre-écritures du mois.
  - Vue imprimable A4 / export PDF propre depuis le navigateur (`@media print` masquant la navigation, Q5).
  - Export CSV serveur (`GET /api/v1/cash/reports/monthly/export?month=YYYY-MM`) en UTF-8 BOM avec séparateur `;`, en-tête `Cache-Control: no-store` et neutralisation anti-injection de formules (`=`, `+`, `-`, `@`, `\t`, `\r`).
- **Cartes de membre numériques avec QR code (`backend/src/modules/members/member-card.service.ts`, `frontend/src/features/members/`)** :
  - Consultation et impression au format carte bancaire par le membre lui-même (`GET /api/v1/members/me/card`) ou par un gestionnaire `members:manage` (`GET /api/v1/members/:memberId/card`, contrôle de droits exécuté avant toute requête DB).
  - Génération **locale côté client d'un QR code SVG** via `qrcode` (zéro appel réseau externe), encodant uniquement des données d'identification non sensibles (`{ v, dahira, memberNumber, fullName, joinedAt }` — jamais téléphone, secret ni donnée financière) et refus d'émission pour tout membre désactivé (`400 MEMBER_DISABLED`, Q6).
- **Espace membre enrichi (`/my-space` en 6 onglets)** :
  - *Ma fiche & Sécurité*, *Mon Sass mensuel*, *Collectes* (`GET /api/v1/collections/me`), *Diayante* (`GET /api/v1/diayante/me` + déclaration de promesse), *Ma carte* (carte numérique + impression) et *Synthèse caisse* (totaux globaux agrégés).
- **Règle qualité permanente `≤ 300 lignes/fichier` (`AGENTS.md`)** :
  - Découpage modulaire strict de tous les nouveaux fichiers de code et de tests (`*.ts`, `*.tsx`, `*.mjs`) en sous-modules cohérents : domaine pur, dépôts lecture/écriture séparés, verrou financier partagé (`finance-lock.ts`), composants/modales dédiés et suites de tests découpées par périmètre.
- **Suites de tests et documentation** :
  - Extension des 4 suites de tests (unitaires backend par domaine, intégration PostgreSQL par module + concurrence + isolation/RBAC, UI frontend et E2E Playwright).
  - Mise à jour de [`README.md`](README.md), [`CHANGELOG.md`](CHANGELOG.md) et [`docs/guide-utilisation.md`](docs/guide-utilisation.md) pour le Lot 3.

### Sécurité

- Application généralisée de `Cache-Control: no-store` sur l'ensemble des routes financières (`/api/v1/collections/*`, `/api/v1/diayante/*`, `/api/v1/cash/*` dont les rapports mensuels et l'export CSV) et sur les routes de cartes de membre (`/api/v1/members/me/card`, `/api/v1/members/:memberId/card`).
- Verrou transactionnel PostgreSQL partagé par dahira (`pg_advisory_xact_lock('finance', dahiraId)`) garantissant l'absence de course critique entre paiement et clôture de collecte (`RM-12`), la protection contre la double confirmation Diayante, l'absence de solde négatif (`RM-11`) et l'unicité de l'annulation couplée (`RM-10`).
- Neutralisation systématique anti-injection de formules CSV sur toutes les cellules textuelles exportées.
- QR code strictement non sensible généré localement côté client en SVG pur (sans `dangerouslySetInnerHTML` ni service tiers) et refus d'émission de carte pour les comptes `disabled` (Q6).
- Couverture complète des règles d'isolation multi-dahiras (`RM-15`), permissions serveur (`RM-04`/`RM-05`), changement de mot de passe obligatoire (`RM-03`), dahira suspendue (`RM-16`) et étanchéité totale super admin (`RM-18`) sur toutes les routes du Lot 3.

## [0.2.0] - 2026-12-31 — Lot 2

### Ajouté

- **Socle documentaire validé Lot 2** :
  - Jalon **G1-Lot2** : backlog produit du Lot 2 avec arbitrages validés Q1 à Q6 (`context-pack/05-lot2-backlog-po.md`).
  - Jalon **G2-Lot2** : scénarios Gherkin valides/invalides (`context-pack/06-lot2-scenarios.md`) et architecture + contrat d'API Lot 2 (`context-pack/07-lot2-architecture.md`).
  - Jalon **G2b-Lot2** : maquettes Sass mensuel, caisse immuable, import CSV et espace membre enrichi (`context-pack/DESIGN.md`, `context-pack/design/`).
- **Sass mensuel (`backend/src/modules/sass/`, `frontend/src/features/sass/`, `/sass`)** :
  - Configuration non rétroactive par dahira (`GET`/`PUT /api/v1/sass/config`) : montant mensuel unique en FCFA entier strictement positif (`RM-07`), jour limite d'échéance (`1..28`), seuil de mois impayés avant passage en retard ; toute modification ultérieure du tarif s'applique uniquement à partir du mois suivant (`SassMonthlyRate`).
  - Enregistrement de paiements complets, partiels ou anticipés/excédentaires (`POST /api/v1/sass/payments`) avec imputation automatique côté serveur (arriérés les plus anciens → mois courant → mois suivants), refus sur membre désactivé (`400 MEMBER_DISABLED`, `RM-13`), unicité de référence de reçu par dahira (`409`, `RM-08`) et création atomique de l'écriture d'entrée en caisse associée.
  - Exonérations mensuelles individuelles (`POST /api/v1/sass/exemptions`, `DELETE /api/v1/sass/exemptions/:exemptionId`) exclues du calcul de retard et des impayés.
  - Suivi collectif (`GET /api/v1/sass/overview`) avec taux de cotisation calculés côté serveur, filtrage par mois et par statut (`à jour`, `partiel`, `en retard`, `exonéré`, `en attente`) et séparation explicite des membres désactivés (`disabled`).
- **Caisse immuable (`backend/src/modules/cash/`, `frontend/src/features/cash/`, `/cash`)** :
  - Journal financier unique et immuable (`GET /api/v1/cash/entries`) avec filtrage par type (*Sass mensuel*, *Entrée manuelle*, *Dépense*, *Contre-écriture*) et par plage de dates, solde global et totaux agrégés calculés exclusivement côté serveur.
  - Enregistrement d'entrées manuelles (`POST /api/v1/cash/entries/in`) et de dépenses catégorisées (`POST /api/v1/cash/entries/out`, 7 catégories fermées) avec blocage strict de toute dépense dépassant le solde disponible (`409 INSUFFICIENT_BALANCE`, `RM-11` / Q1).
  - Immuabilité comptable stricte : `PUT`, `PATCH` et `DELETE` sur `/api/v1/cash/entries/:entryId` retournent systématiquement `405 METHOD_NOT_ALLOWED` (`RM-09`).
  - Annulation unique par contre-écriture avec motif obligatoire (`POST /api/v1/cash/entries/:entryId/cancel`, `RM-10`) entraînant l'annulation couplée automatique du paiement Sass éventuellement lié et le recalcul immédiat des échéances (Q3).
- **Import CSV des membres en 3 étapes (`backend/src/modules/members/members-import.service.ts`, `MembersCsvImportModal.tsx`, `/members`)** :
  - Téléchargement du modèle CSV (`GET /api/v1/members/import/template` : `nom_complet`, `telephone`, `date_adhesion` facultative).
  - Aperçu ligne par ligne sans écriture en base (`POST /api/v1/members/import/preview`) signalant erreurs de format, doublons internes au fichier et téléphones déjà utilisés sur la plateforme (`RM-06`).
  - Confirmation sélective des lignes valides (`POST /api/v1/members/import/confirm`, Q4) avec revalidation serveur complète, génération des numéros de membres et remise unique des mots de passe temporaires (`Cache-Control: no-store`, stockés uniquement en état mémoire éphémère côté interface puis purgés à la fermeture/déconnexion, changement obligatoire à la première connexion `RM-03`).
- **Espace membre enrichi (`/my-space`)** :
  - Navigation en **3 onglets** : *Ma fiche & Sécurité*, *Mon Sass mensuel* (`GET /api/v1/sass/me`, strictement limité au membre connecté `RM-05`) et *Synthèse caisse* (`GET /api/v1/cash/summary`, totaux mensuels agrégés et solde global uniquement, aucune donnée nominative, Q2).
- **Suite de tests TDD portée à 116/116 tests verts** :
  - **67 tests unitaires backend** (`backend/tests/unit/`).
  - **14 tests d'intégration API PostgreSQL** (`backend/tests/integration/`), incluant concurrence réelle dépenses/annulations, isolation multi-dahiras (`RM-15`), étanchéité super admin (`RM-18`), non-rétroactivité Sass et import CSV.
  - **21 tests UI frontend** (`frontend/src/__tests__/`).
  - **14 scénarios E2E Playwright sur Chrome réel** (`e2e/tests/`).
- **Documentation** :
  - Création du guide d'utilisation simple et sans jargon par profil utilisateur ([`docs/guide-utilisation.md`](docs/guide-utilisation.md)).
  - Mise à jour de [`README.md`](README.md) et [`CHANGELOG.md`](CHANGELOG.md) pour le Lot 2.

### Sécurité

- Durcissements appliqués à la suite de la revue de sécurité Lot 2 (`M1`, `M2`, `m1..m4`, `S2`) :
  - **M1** : application systématique de l'en-tête `Cache-Control: no-store` sur toutes les routes financières `/api/v1/sass/*` et `/api/v1/cash/*` (en complément de `/api/v1/members/import/confirm`).
  - **M2** : création atomique transactionnelle par lot (`createMembersBatch`) pour la confirmation d'import CSV avec gestion des courses concurrentes sur l'unicité téléphone (`RM-06`) sans compromettre les autres lignes valides, et délai client étendu (`60 s`).
  - **m1..m4 & S2** : validation stricte des dates calendaires réelles en CSV (`YYYY-MM-DD` et ISO), limite de longueur (`150` caractères) et rejet des caractères de contrôle sur `nom_complet` (`INVALID_FULL_NAME`), renforcement de la garde CSRF sur `Sec-Fetch-Site: cross-site` (`403 FORBIDDEN`), gestion JSON dédiée de l'erreur `413` (`INVALID_CSV`) et contrôle côté interface de la limite de taille CSV (`256 Ko`).
  - Verrou transactionnel PostgreSQL par dahira (`pg_advisory_xact_lock`) empêchant tout solde négatif (`RM-11`) et toute double annulation (`RM-10`) sous requêtes concurrentes.

### Corrigé

- **`ANO-QA-01`** : alignement entre l'affichage et le filtrage des statuts Sass mensuels sur `/sass` afin qu'un mois déjà réglé ou exonéré conserve son statut propre tandis que d'éventuels mois d'arriérés restent signalés distinctement.

## [0.1.0] - 2026-12-31 — Lot 1

### Ajouté

- **Socle projet et gouvernance (2026-12-30)** :
  - Initialisation du dépôt, règles permanentes (`AGENTS.md`), registre des 9 sous-agents et cahier des charges de référence (`context-pack/01-cahier-des-charges.md`).
- **Socle documentaire validé (2026-12-31)** :
  - Jalon **G1** : backlog produit du Lot 1 (`context-pack/02-backlog-po.md`).
  - Jalon **G2** : scénarios Gherkin valides/invalides (`context-pack/03-scenarios.md`) et architecture 4 couches + contrat d'API (`context-pack/04-architecture.md`).
  - Jalon **G2b** : maquettes Dahira-Bi, charte (`context-pack/DESIGN.md`) et logo (`logo-dahira-bi.png`).
- **Backend Lot 1 (`backend/`)** :
  - Authentification par téléphone et mot de passe (Argon2), sessions opaques en cookie `HttpOnly`, changement obligatoire (`RM-03`) et changement volontaire (`US-14`) de mot de passe.
  - Inscription publique créant immédiatement une dahira active, le compte et la fiche membre du Dieuwrigne avec ouverture automatique de session (`POST /api/v1/auth/registrations`).
  - Gestion des membres : création avec mot de passe temporaire généré côté serveur (`Cache-Control: no-store`), consultation, édition, recherche/filtre, désactivation/réactivation sans suppression, réinitialisation de mot de passe réservée au Dieuwrigne avec révocation des sessions.
  - Gestion des rôles et catalogue fixe des 4 permissions fonctionnelles (`members:manage`, `finances:manage`, `events:manage`, `lessons:manage`) : création de rôles personnalisés, attribution et retrait par le Dieuwrigne uniquement.
  - Espace super admin séparé : connexion dédiée, profil, changement obligatoire de mot de passe, liste des dahiras aux seuls champs autorisés et compteurs agrégés, suspension/réactivation historisée dans `DahiraStatusEvent`, isolation complète vis-à-vis des routes métier (`403 FORBIDDEN`).
  - Script d'initialisation unique du compte super admin (`npm run init:super-admin`).
  - Limitation de débit partagée en PostgreSQL : `RM-02` (5 échecs par numéro en 15 minutes -> blocage 15 minutes avec `Retry-After`) et `RM-19` (5 inscriptions par IP sur fenêtre glissante de 60 minutes avec `Retry-After`).
- **Frontend Lot 1 (`frontend/`)** :
  - Écrans d'authentification plein écran (`/login`, `/register`, changement obligatoire de mot de passe, écran de dahira suspendue).
  - Coquille applicative avec navigation dashboard fixe (`AppShell`), gestion des membres (`/members`), délégation directe et gestion des rôles sur `/roles`, espace personnel (`/my-space`).
  - Espace super admin séparé (`/super-admin/login`, `/super-admin`, `/super-admin/profile`).
  - Coquille PWA hors ligne (`vite-plugin-pwa` + `OfflineShell`) mettant uniquement en cache les ressources statiques, sans aucune donnée métier, avec vidage du cache à la déconnexion.
- **Suite de tests TDD** :
  - 38 tests unitaires backend (`backend/tests/unit/`).
  - 7 tests d'intégration API sur base PostgreSQL dédiée (`backend/tests/integration/`).
  - 9 tests UI frontend (`frontend/src/__tests__/`).
  - 9 scénarios de tests bout en bout Playwright (`e2e/tests/`).
- **DevOps, CI et documentation** :
  - Conteneurisation Docker (`docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`), intégration continue (`.github/`) et procédure de retour à la version précédente (`docs/rollback.md`).
  - Documentation d'exploitation et de démarrage (`README.md`, `CHANGELOG.md`).

### Sécurité

- Durcissements appliqués à la suite de la revue de sécurité (`reviewer-agent`) :
  - Protection de la fiche du Dieuwrigne contre toute modification non autorisée par un autre rôle (`403`).
  - Refus de la réutilisation du mot de passe actuel lors d'un changement de mot de passe (`400`).
  - Verrou transactionnel PostgreSQL anti-TOCTOU pour garantir le plafond d'inscriptions `RM-19` sous requêtes concurrentes.
  - Garde CSRF vérifiant `Origin` / `Referer` sur les requêtes mutantes et garde empêchant `COOKIE_SAME_SITE=none` sans `COOKIE_SECURE=true`.
  - Génération des mots de passe temporaires avec `crypto.randomInt`.
  - Suppression de tout lien vers `/super-admin/login` depuis les écrans publics d'authentification.

### Corrigé

- Proxy de développement Vite configuré sur `http://127.0.0.1:3001` pour éviter les problèmes de résolution IPv6 locale.
- Journalisation sécurisée des erreurs `500` sans fuite d'informations sensibles.
- Bascule immédiate de l'interface sur `SuspendedDahiraPage` lorsqu'une session ouverte reçoit `403 DAHIRA_SUSPENDED`.
- Liaison explicite `htmlFor` / `id` sur l'ensemble des champs de formulaires (accessibilité et tests).
- Embarquement de Prisma dans le `Dockerfile` backend pour garantir la disponibilité du client et des commandes Prisma dans le conteneur.
