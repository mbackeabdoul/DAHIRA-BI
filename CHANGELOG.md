# Journal des modifications (Changelog)

Toutes les modifications notables de **Dahira-Bi** sont documentées dans ce fichier.

Le format suit les conventions de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et le projet adhère au [Gestionnaire de version sémantique (SemVer)](https://semver.org/lang/fr/).

## [Unreleased]

- Lot 1 finalisé sur la branche `feat/lot-1`, en attente de validation humaine avant fusion sur `main`.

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
