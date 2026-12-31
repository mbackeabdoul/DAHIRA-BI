# Dahira-Bi

**Dahira-Bi** est une plateforme web (PWA) multi-dahiras dédiée à la gestion des dahiras mourides.

> **Statut actuel : Lot 1 (`feat/lot-1`)** — Socle d'authentification, gestion des dahiras, des membres, des rôles et espace super admin séparé. Les lots suivants (Sass mensuel et caisse, collectes, événements, apprentissage) seront livrés de manière incrémentale.

---

## Périmètre du Lot 1

- **Inscription et activation immédiate des dahiras** : le Dieuwrigne crée sa dahira (nom, ville, identité, téléphone et mot de passe). La dahira est active immédiatement sans file de validation en v1 ; le compte Dieuwrigne et sa fiche membre (comptée dans les membres actifs et non désactivable) sont créés et la session s'ouvre automatiquement.
- **Authentification sécurisée** : connexion par numéro de téléphone unique sur la plateforme (`409` en cas de doublon) et mot de passe (Argon2), sessions opaques côté serveur portées par cookie `HttpOnly`, changement obligatoire de mot de passe temporaire (`RM-03`) et changement volontaire depuis l'espace personnel (`US-14`).
- **Gestion des membres** : ajout (avec génération serveur d'un mot de passe temporaire remis une seule fois), consultation, modification, recherche et filtre par statut (`active` / `disabled`), désactivation et réactivation sans aucune suppression en v1, réinitialisation du mot de passe réservée au Dieuwrigne (révoquant les anciennes sessions).
- **Rôles et 4 permissions fixes** : catalogue fixe défini dès le Lot 1 (`members:manage`, `finances:manage`, `events:manage`, `lessons:manage`), rôles système (Adjoint, Trésorier, Secrétaire, Responsable culturel, Membre) et rôles personnalisés créés, attribués et retirés uniquement par le Dieuwrigne sur `/roles` (délégation directe, cumul de rôles possible, prise d'effet immédiate à la requête suivante). Aucun rôle personnalisé ne peut gérer les rôles, paramètres, sauvegardes ou réinitialiser un mot de passe.
- **Espace super admin séparé** : compte initialisé une seule fois par script opérationnel (jamais via le formulaire public), connexion dédiée, profil, changement obligatoire du mot de passe initial, liste des dahiras limitée aux champs autorisés (nom, ville, statut, date de création, Dieuwrigne et compteurs agrégés de membres actifs — Dieuwrigne inclus — et désactivés), suspension et réactivation historisées en base (`DahiraStatusEvent`). Le super admin n'accède à aucune identité de membre ni donnée métier (`403 FORBIDDEN`).
- **Isolation inter-dahiras** : chaque requête métier est filtrée côté serveur par la dahira authentifiée ; toute ressource appartenant à une autre dahira répond `404` sans divulguer son existence (`RM-15`).
- **Coquille PWA hors ligne** : le service worker met uniquement en cache les ressources statiques de l'interface (coquille applicative). Aucune donnée personnelle, financière ou réponse API n'est mise en cache et le cache applicatif est vidé à la déconnexion.

---

## Architecture et arborescence

Dahira-Bi repose sur un **monolithe modulaire en 4 couches** :

| Couche | Rôle | Technologies |
|---|---|---|
| **Présentation** | Routes HTTP Express, validation d'entrées (Zod), middlewares auth/CSRF/erreurs ; interface SPA/PWA React | React 19, Vite 6, TypeScript, Tailwind CSS 4, React Router 7, TanStack Query, `vite-plugin-pwa`, Express 4 |
| **Application** | Cas d'usage par module (`auth`, `members`, `roles`, `super-admin`), contrôle des permissions et orchestration transactionnelle | TypeScript (Node.js 22) |
| **Domaine** | Règles métier pures (contrôle d'accès, permissions fixes, normalisation téléphone, règles de mot de passe, rate limiting), sans dépendance Express ni Prisma | TypeScript pur |
| **Infrastructure** | Persistance PostgreSQL/Prisma, hachage Argon2, gestion des cookies de session, journalisation Pino, script CLI d'initialisation | PostgreSQL 16, Prisma 6, Argon2, Pino, Helmet |

### Arborescence du dépôt

```text
.
├── AGENTS.md                   # Règles permanentes, gouvernance et stratégie de tests
├── CHANGELOG.md                # Journal des modifications (Keep a Changelog)
├── README.md                   # Documentation du projet (ce fichier)
├── .env.example                # Exemple de variables d'environnement Docker (racine)
├── docker-compose.yml          # Stack locale PostgreSQL 16 + backend + frontend Nginx
├── .github/                    # Workflows d'intégration continue (CI)
├── docs/
│   └── rollback.md             # Procédure de retour à la version précédente
├── context-pack/               # Référentiel produit/specs/architecture/design (données)
│   ├── 01-cahier-des-charges.md
│   ├── 02-backlog-po.md        # Backlog Lot 1 (jalon G1)
│   ├── 03-scenarios.md         # Scénarios Gherkin (jalon G2)
│   ├── 04-architecture.md      # Architecture et contrat d'API (jalon G2)
│   ├── DESIGN.md               # Charte et écrans Dahira-Bi (jalon G2b)
│   └── design/                 # Maquettes et logo
├── backend/
│   ├── .env.example            # Exemple de variables d'environnement backend
│   ├── Dockerfile              # Image backend Node/TypeScript + Prisma embarqué
│   ├── prisma/schema.prisma    # Modèle de données PostgreSQL
│   ├── src/
│   │   ├── domain/             # Règles métier pures
│   │   ├── infrastructure/     # Prisma, config, sécurité Argon2, cookies, logger
│   │   ├── presentation/       # Middlewares transverses (auth, CSRF, erreurs)
│   │   ├── modules/            # Modules métier : auth, members, roles, super-admin
│   │   └── scripts/            # init-super-admin.ts (initialisation unique)
│   └── tests/
│       ├── unit/               # Tests unitaires (38 tests)
│       └── integration/        # Tests d'intégration API + PostgreSQL (7 tests)
├── frontend/
│   ├── .env.example            # Exemple de variables d'environnement frontend
│   ├── Dockerfile              # Build Vite + serveur Nginx
│   ├── nginx.conf              # Configuration Nginx SPA + proxy /api
│   ├── public/logo-dahira-bi.png
│   └── src/
│       ├── api/                # Clients HTTP et types
│       ├── components/         # AppShell, ConfirmDialog, OfflineShell, modale MDP
│       ├── context/            # AuthContext
│       ├── features/           # auth, members, roles, super-admin
│       ├── lib/                # queryClient, vidage de cache
│       └── __tests__/          # Tests UI Testing Library / Vitest (9 tests)
└── e2e/
    ├── helpers/                # Serveur E2E isolé, helpers DB et UI
    ├── playwright.config.ts    # Configuration Playwright (port 4199 -> API 3199)
    └── tests/                  # Suites E2E Playwright (9 scénarios)
```

---

## Prérequis et démarrage rapide en local

### Prérequis

- **Node.js** `22+` et **npm** `10+`
- **Docker** et **Docker Compose** (v2)

### 1. Configurer les variables d'environnement

Copier les fichiers d'exemple puis remplacer tous les marqueurs `CHANGE_ME` par des valeurs locales (les fichiers `.env` sont ignorés par Git et ne doivent jamais être commités) :

```bash
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Points d'attention dans `backend/.env` :
- `DATABASE_URL` pointe vers `dahira_bi` sur `127.0.0.1:5433`.
- `TEST_DATABASE_URL` doit pointer vers une base dédiée distincte (`dahira_bi_test` sur `127.0.0.1:5433`).
- `SUPER_ADMIN_PHONE`, `SUPER_ADMIN_INITIAL_PASSWORD` (8 caractères minimum) et `SUPER_ADMIN_FULL_NAME` servent uniquement au script d'initialisation unique du super admin.

### 2. Démarrer PostgreSQL (Docker, port `5433`) et créer la base de test

```bash
docker compose up -d postgres
```

Créer la base dédiée aux tests (`dahira_bi_test`) une première fois (adapter l'utilisateur `dahira` et la base `dahira_bi` si modifiés dans `.env`) :

```bash
docker compose exec postgres psql -U dahira -d dahira_bi -c "CREATE DATABASE dahira_bi_test;"
```

### 3. Installer les dépendances et appliquer le schéma Prisma

```bash
cd backend
npm install
npx prisma generate
npx prisma db push
```

Pour préparer également le schéma sur la base de test `dahira_bi_test` (utilisée par les tests d'intégration et E2E) :

```bash
# Depuis backend/, en utilisant la valeur de TEST_DATABASE_URL définie dans backend/.env
set -a && source .env && set +a
DATABASE_URL="$TEST_DATABASE_URL" npx prisma db push
```

Installer les dépendances frontend :

```bash
cd ../frontend
npm install
```

### 4. Initialiser le compte Super Admin (opération unique)

Depuis `backend/` :

```bash
npm run init:super-admin
```

Ce script lit `SUPER_ADMIN_PHONE`, `SUPER_ADMIN_INITIAL_PASSWORD` et `SUPER_ADMIN_FULL_NAME` depuis `process.env` (`backend/.env`), hache le mot de passe avec Argon2 et force le changement de mot de passe au premier accès (`must_change_password = true`). Il échoue volontairement si un compte super admin existe déjà et n'affiche jamais le mot de passe dans les journaux.

### 5. Lancer l'application en développement

Ouvrir deux terminaux :

```bash
# Terminal 1 — API backend (http://127.0.0.1:3001)
cd backend
npm run dev
```

```bash
# Terminal 2 — Frontend Vite (http://localhost:5173, proxy /api -> http://127.0.0.1:3001)
cd frontend
npm run dev
```

### Option : démarrage complet via Docker Compose

Pour lancer l'ensemble de la stack (`postgres`, `backend`, `frontend` via Nginx) en conteneurs :

```bash
docker compose up --build
```

Une fois les conteneurs démarrés, l'interface est accessible sur `http://localhost:5173` et l'API sur `http://127.0.0.1:3001`. Sur une base vierge, appliquer le schéma Prisma puis initialiser le super admin dans le conteneur backend :

```bash
docker compose exec backend npx prisma db push
docker compose exec \
  -e SUPER_ADMIN_PHONE="+221770000001" \
  -e SUPER_ADMIN_INITIAL_PASSWORD="CHANGE_ME_MIN_8_CHARS" \
  -e SUPER_ADMIN_FULL_NAME="Super Admin Dahira-Bi" \
  backend node dist/src/scripts/init-super-admin.js
```

---

## URLs utiles en local

| URL | Usage | Accès |
|---|---|---|
| `http://localhost:5173/register` | Inscription d'une dahira et de son Dieuwrigne | Public |
| `http://localhost:5173/login` | Connexion Dieuwrigne ou membre | Public |
| `http://localhost:5173/members` | Gestion des membres (liste, ajout, édition, statut, réinitialisation MDP) | Dieuwrigne ou rôle avec `members:manage` |
| `http://localhost:5173/roles` | Création de rôles personnalisés et délégation directe aux membres | Dieuwrigne uniquement |
| `http://localhost:5173/my-space` | Espace personnel (fiche membre et changement volontaire de mot de passe) | Tout compte de dahira authentifié |
| `http://localhost:5173/super-admin/login` | Connexion de l'espace super admin séparé *(URL volontairement non liée depuis les écrans publics)* | Super admin uniquement (`/super-admin` et `/super-admin/profile` après connexion) |
| `http://127.0.0.1:3001/api/v1/health` | Vérification de santé de l'API | Interne / supervision |

---

## Stratégie et commandes de tests

Conformément à [`AGENTS.md`](AGENTS.md), le développement suit une démarche **TDD** (cas valides et invalides pour chaque règle métier) et l'ensemble des suites est relancé à chaque lot.

| Niveau | Périmètre | Commande |
|---|---|---|
| **Unitaires backend** (38 tests) | Domaine (contrôle d'accès, permissions, téléphone, mots de passe, rate limiting), infrastructure et services | `cd backend && npm run test:unit` |
| **Intégration backend** (7 tests) | Contrats API, isolation inter-dahiras (`RM-15`), suspension (`RM-16`), rate limits (`RM-02`/`RM-19`), super admin (`RM-17`/`RM-18`) sur PostgreSQL `dahira_bi_test` | `cd backend && npm run test:integration` |
| **Suite backend complète** | Unitaires + intégration | `cd backend && npm test` |
| **UI frontend** (9 tests) | Écrans auth, membres, rôles, espace personnel, super admin, suspension, hors ligne | `cd frontend && npm test` |
| **Bout en bout Playwright** (9 scénarios) | Parcours complets navigateur + API + PostgreSQL de test | Voir procédure ci-dessous |
| **Vérification de types** | TypeScript strict | `cd backend && npm run typecheck` et `cd frontend && npm run typecheck` |

### Exécuter les tests E2E Playwright (`e2e/`)

Le serveur E2E (`e2e/helpers/e2e-server.mjs`) sert le build statique du frontend sur `127.0.0.1:4199`, démarre l'API dédiée sur `127.0.0.1:3199` et **refuse par sécurité** de s'exécuter si `TEST_DATABASE_URL` est absente ou identique à `DATABASE_URL`.

```bash
# 1. Construire le frontend
cd frontend && npm run build

# 2. Installer les dépendances E2E (une première fois)
cd ../e2e && npm install

# 3. Lancer les 9 scénarios Playwright (headless)
npm test

# Option : exécution avec navigateur visible
npm run test:headed
```

> Les tests d'intégration et E2E requièrent que PostgreSQL tourne sur `127.0.0.1:5433`, que la base `dahira_bi_test` existe avec le schéma Prisma poussé et que `TEST_DATABASE_URL` soit configurée dans `backend/.env` (ou l'environnement du shell).

---

## Sécurité et exploitation

Principes appliqués dès le Lot 1 :

- **Zéro secret dans le code ou Git** : toute configuration sensible passe exclusivement par `process.env`.
- **Gestion stricte des mots de passe** : hachage Argon2 ; aucun `password_hash` n'est jamais exposé dans une réponse API. Les mots de passe temporaires sont générés côté serveur via `crypto.randomInt`, renvoyés une seule fois lors de la création ou réinitialisation d'un membre avec l'en-tête `Cache-Control: no-store`, jamais journalisés et impossibles à relire ensuite. La réutilisation du mot de passe actuel lors d'un changement est refusée (`400`).
- **Protection CSRF et cookies** : sessions opaques en cookie `HttpOnly` ; vérification des en-têtes `Origin` / `Referer` sur les requêtes mutantes et garde empêchant `COOKIE_SAME_SITE=none` sans `COOKIE_SECURE=true`.
- **Permissions, ordre de contrôle et isolation côté serveur** : chaque requête vérifie dans l'ordre strict `429` → `401` → `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`, `FORBIDDEN`), filtre systématiquement par `dahira_id` issu de la session (`404` inter-dahiras) et protège le compte Dieuwrigne contre toute désactivation (`409`) ou édition non autorisée (`403`).
- **Protection anti-abus partagée en base** : verrou transactionnel PostgreSQL anti-TOCTOU pour `RM-19` (5 inscriptions / IP / 60 min) et suivi persistant `RM-02` (5 échecs / numéro / 15 min -> blocage 15 min avec `Retry-After`).
- **Aucune suppression de membre** : en v1, un membre est uniquement désactivé ou réactivé afin de préserver l'intégrité historique pour les lots financiers ultérieurs.
- **Gouvernance Git** : tout développement se fait sur des branches `feat/*` ; la fusion sur `main` et le déploiement en production requièrent une validation humaine explicite.

### Documentation associée

- Procédure de retour à la version précédente : [`docs/rollback.md`](docs/rollback.md)
- Journal des modifications : [`CHANGELOG.md`](CHANGELOG.md)
- Règles permanentes et stratégie de tests : [`AGENTS.md`](AGENTS.md)
