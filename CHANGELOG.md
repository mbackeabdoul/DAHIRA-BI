# Journal des modifications (Changelog)

Toutes les modifications notables de **Dahira-Bi** sont documentées dans ce fichier.

Le format suit les conventions de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et le projet adhère au [Gestionnaire de version sémantique (SemVer)](https://semver.org/lang/fr/).

## [Unreleased]

- Lot 2 finalisé sur la branche `feat/lot-2`, en attente de validation humaine avant fusion sur `main`.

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
