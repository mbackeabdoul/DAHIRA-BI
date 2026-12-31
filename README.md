# Dahira-Bi

**Dahira-Bi** est une plateforme web (PWA) multi-dahiras dédiée à la gestion des dahiras mourides.

> **Statut actuel : Lot 2 (`feat/lot-2`)** — Socle Lot 1 (authentification, dahiras, membres, rôles, espace super admin) **+** Lot 2 (**Sass mensuel**, **caisse immuable**, **import CSV en 3 étapes**, **espace membre `/my-space` en 3 onglets**). Les lots suivants (collectes/Diayante/PDF/cartes, événements, apprentissage) seront livrés de manière incrémentale.
>
> **Guide utilisateur (sans jargon technique) :** consultez [`docs/guide-utilisation.md`](docs/guide-utilisation.md) pour prendre en main Dahira-Bi par profil (*Dieuwrigne*, *Délégués*, *Membre simple*, *Super admin*).

---

## Périmètre du Lot 2

- **Sass mensuel (`/sass`)** : configuration par dahira (montant mensuel unique entier strictement positif en FCFA `RM-07`, jour limite d'échéance `1..28`, seuil de mois impayés avant passage en retard ; toute modification de tarif s'applique uniquement au mois suivant sans effet rétroactif), enregistrement de paiements complets, partiels ou anticipés/excédentaires (imputation automatique sur les arriérés les plus anciens → mois courant → mois suivants + écriture d'entrée en caisse générée automatiquement avec référence de reçu unique par dahira `RM-08`), exonérations mensuelles individuelles (création et levée), suivi collectif filtrable par mois et par statut (`à jour`, `partiel`, `en retard`, `exonéré`, `en attente`) avec taux de cotisation calculés côté serveur. Le statut financier « en retard de cotisation » ne désactive jamais un compte ; un membre `disabled` ne peut recevoir aucun paiement (`400`, `RM-13`).
- **Caisse immuable (`/cash`)** : journal financier unique (entrées Sass mensuel, entrées manuelles, dépenses catégorisées, contre-écritures) avec solde global et totaux agrégés calculés exclusivement côté serveur, filtrage par type et par dates, blocage strict de toute dépense dépassant le solde disponible (`409 INSUFFICIENT_BALANCE`, `RM-11`), interdiction absolue de modifier ou supprimer une écriture (`405 METHOD_NOT_ALLOWED`, `RM-09`), annulation unique par contre-écriture avec motif obligatoire (`RM-10`) entraînant l'annulation couplée automatique du paiement Sass lié et le recalcul immédiat des échéances.
- **Import CSV des membres en 3 étapes (`/members`)** : téléchargement du modèle CSV (`nom_complet`, `telephone`, `date_adhesion` facultative), aperçu ligne par ligne sans écriture en base (erreurs de format, doublons internes, téléphones déjà utilisés sur toute la plateforme `RM-06`), puis confirmation sélective des lignes valides avec revalidation complète côté serveur, création transactionnelle par lot et remise unique des mots de passe temporaires (`Cache-Control: no-store`, stockés uniquement en mémoire éphémère côté client puis purgés à la fermeture/déconnexion, changement obligatoire à la première connexion `RM-03`).
- **Espace membre enrichi (`/my-space` en 3 onglets)** :
  1. *Ma fiche & Sécurité* : consultation de sa fiche personnelle et changement volontaire de mot de passe (`US-14`) ;
  2. *Mon Sass mensuel* : statut personnel, échéances mois par mois et historique de ses paiements et exonérations (`RM-05`, aucun accès aux données d'autrui) ;
  3. *Synthèse caisse* : transparence mensuelle en lecture seule limitée aux totaux agrégés (entrées du mois, dépenses du mois, solde global), sans aucune donnée nominative.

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
| **Application** | Cas d'usage par module (`auth`, `members`, `roles`, `sass`, `cash`, `super-admin`), contrôle des permissions et orchestration transactionnelle | TypeScript (Node.js 22) |
| **Domaine** | Règles métier pures (contrôle d'accès, permissions fixes, téléphone, mots de passe, rate limiting, montants FCFA, calculs Sass, invariants caisse, analyse CSV), sans dépendance Express ni Prisma | TypeScript pur |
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
│   ├── guide-utilisation.md    # Guide d'utilisation sans jargon par profil utilisateur
│   └── rollback.md             # Procédure de retour à la version précédente
├── context-pack/               # Référentiel produit/specs/architecture/design (données)
│   ├── 01-cahier-des-charges.md
│   ├── 02-backlog-po.md        # Backlog Lot 1 (jalon G1)
│   ├── 03-scenarios.md         # Scénarios Gherkin Lot 1 (jalon G2)
│   ├── 04-architecture.md      # Architecture et contrat d'API Lot 1 (jalon G2)
│   ├── 05-lot2-backlog-po.md   # Backlog Lot 2 (jalon G1-Lot2)
│   ├── 06-lot2-scenarios.md    # Scénarios Gherkin Lot 2 (jalon G2-Lot2)
│   ├── 07-lot2-architecture.md # Architecture et contrat d'API Lot 2 (jalon G2-Lot2)
│   ├── DESIGN.md               # Charte et écrans Dahira-Bi (Lots 1 et 2)
│   └── design/                 # Maquettes et logo
├── backend/
│   ├── .env.example            # Exemple de variables d'environnement backend
│   ├── Dockerfile              # Image backend Node/TypeScript + Prisma embarqué
│   ├── prisma/schema.prisma    # Modèle de données PostgreSQL (Lots 1 et 2)
│   ├── src/
│   │   ├── domain/             # Règles métier pures (auth, money, sass, cash, csv-import)
│   │   ├── infrastructure/     # Prisma, config, sécurité Argon2, cookies, logger
│   │   ├── presentation/       # Middlewares transverses (auth, CSRF, erreurs)
│   │   ├── modules/            # Modules métier : auth, members, roles, sass, cash, super-admin
│   │   └── scripts/            # init-super-admin.ts (initialisation unique)
│   └── tests/
│       ├── unit/               # Tests unitaires (67 tests)
│       └── integration/        # Tests d'intégration API + PostgreSQL (14 tests)
├── frontend/
│   ├── .env.example            # Exemple de variables d'environnement frontend
│   ├── Dockerfile              # Build Vite + serveur Nginx
│   ├── nginx.conf              # Configuration Nginx SPA + proxy /api
│   ├── public/logo-dahira-bi.png
│   └── src/
│       ├── api/                # Clients HTTP et types
│       ├── components/         # AppShell, ConfirmDialog, OfflineShell, modale MDP
│       ├── context/            # AuthContext
│       ├── features/           # auth, members (+ import CSV), roles, sass, cash, super-admin
│       ├── lib/                # queryClient, formatage FCFA/dates, vidage de cache
│       └── __tests__/          # Tests UI Testing Library / Vitest (21 tests)
└── e2e/
    ├── helpers/                # Serveur E2E isolé, helpers DB et UI
    ├── playwright.config.ts    # Configuration Playwright (port 4199 -> API 3199)
    └── tests/                  # Suites E2E Playwright Chrome réel (14 scénarios)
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
| `http://localhost:5173/members` | Gestion des membres (liste, ajout, **import CSV en 3 étapes**, édition, statut, réinitialisation MDP) | Dieuwrigne ou rôle avec `members:manage` |
| `http://localhost:5173/sass` | Gestion du Sass mensuel (configuration, suivi collectif, paiements complets/partiels/anticipés, exonérations) | Dieuwrigne ou rôle avec `finances:manage` |
| `http://localhost:5173/cash` | Caisse immuable (solde, journal filtré, entrées manuelles, dépenses catégorisées, annulation par contre-écriture) | Dieuwrigne ou rôle avec `finances:manage` |
| `http://localhost:5173/roles` | Création de rôles personnalisés et délégation directe aux membres | Dieuwrigne uniquement |
| `http://localhost:5173/my-space` | Espace personnel en **3 onglets** (*Ma fiche & Sécurité*, *Mon Sass mensuel*, *Synthèse caisse*) | Tout compte de dahira authentifié |
| `http://localhost:5173/super-admin/login` | Connexion de l'espace super admin séparé *(URL volontairement non liée depuis les écrans publics)* | Super admin uniquement (`/super-admin` et `/super-admin/profile` après connexion) |
| `http://127.0.0.1:3001/api/v1/health` | Vérification de santé de l'API | Interne / supervision |

---

## Stratégie et commandes de tests

Conformément à [`AGENTS.md`](AGENTS.md), le développement suit une démarche **TDD** (cas valides et invalides pour chaque règle métier) et l'ensemble des suites est relancé à chaque lot (**116 tests** au total sur les Lots 1 + 2).

| Niveau | Périmètre | Commande |
|---|---|---|
| **Unitaires backend** (67 tests) | Domaine (contrôle d'accès, permissions, téléphone, mots de passe, rate limiting, FCFA `RM-07`, calculs Sass, invariants caisse, parser/validation CSV), middlewares, infrastructure et services | `cd backend && npm run test:unit` |
| **Intégration backend** (14 tests) | Contrats API Lots 1 & 2, isolation inter-dahiras (`RM-15`), suspension (`RM-16`), rate limits (`RM-02`/`RM-19`), super admin (`RM-17`/`RM-18`), concurrence dépenses/annulations (`RM-10`/`RM-11`), non-rétroactivité Sass et import CSV sur PostgreSQL `dahira_bi_test` | `cd backend && npm run test:integration` |
| **Suite backend complète** (81 tests) | Unitaires + intégration | `cd backend && npm test` |
| **UI frontend** (21 tests) | Écrans auth, membres, import CSV 3 étapes, rôles, Sass mensuel, caisse immuable, espace personnel 3 onglets, super admin, suspension, hors ligne | `cd frontend && npm test` |
| **Bout en bout Playwright** (14 scénarios) | Parcours complets navigateur Chrome réel + API + PostgreSQL de test (Lots 1 et 2) | Voir procédure ci-dessous |
| **Vérification de types** | TypeScript strict | `cd backend && npm run typecheck` et `cd frontend && npm run typecheck` |

### Exécuter les tests E2E Playwright (`e2e/`)

Le serveur E2E (`e2e/helpers/e2e-server.mjs`) sert le build statique du frontend sur `127.0.0.1:4199`, démarre l'API dédiée sur `127.0.0.1:3199` et **refuse par sécurité** de s'exécuter si `TEST_DATABASE_URL` est absente ou identique à `DATABASE_URL`.

```bash
# 1. Construire le frontend
cd frontend && npm run build

# 2. Installer les dépendances E2E (une première fois)
cd ../e2e && npm install

# 3. Lancer les 14 scénarios Playwright sur Chrome réel (headless)
npm test

# Option : exécution avec navigateur visible
npm run test:headed
```

> Les tests d'intégration et E2E requièrent que PostgreSQL tourne sur `127.0.0.1:5433`, que la base `dahira_bi_test` existe avec le schéma Prisma poussé et que `TEST_DATABASE_URL` soit configurée dans `backend/.env` (ou l'environnement du shell).

---

## Sécurité et exploitation

Principes appliqués sur les Lots 1 et 2 :

- **Zéro secret dans le code ou Git** : toute configuration sensible passe exclusivement par `process.env`.
- **Gestion stricte des mots de passe** : hachage Argon2 ; aucun `password_hash` n'est jamais exposé dans une réponse API. Les mots de passe temporaires (création individuelle, réinitialisation ou import CSV) sont générés côté serveur via `crypto.randomInt`, renvoyés une seule fois avec l'en-tête `Cache-Control: no-store`, jamais journalisés, jamais mis en cache côté client et impossibles à relire ensuite. La réutilisation du mot de passe actuel lors d'un changement est refusée (`400`).
- **Immuabilité et intégrité financière côté serveur** : tous les montants FCFA (entiers `> 0`), statuts Sass, soldes et totaux agrégés sont calculés côté serveur. Toute modification ou suppression d'écriture de caisse répond `405 METHOD_NOT_ALLOWED` ; toute correction passe par une contre-écriture unique avec motif obligatoire. Un verrou transactionnel PostgreSQL (`pg_advisory_xact_lock`) empêche tout solde négatif et toute double annulation sous requêtes concurrentes, et toutes les routes `/api/v1/sass/*` et `/api/v1/cash/*` portent `Cache-Control: no-store`.
- **Protection CSRF et cookies** : sessions opaques en cookie `HttpOnly` ; vérification des en-têtes `Sec-Fetch-Site: cross-site` et `Origin` / `Referer` sur les requêtes mutantes, et garde empêchant `COOKIE_SAME_SITE=none` sans `COOKIE_SECURE=true`.
- **Permissions, ordre de contrôle et isolation côté serveur** : chaque requête vérifie dans l'ordre strict `429` → `401` → `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`, `FORBIDDEN`), filtre systématiquement par `dahira_id` issu de la session (`404` inter-dahiras), isole strictement le super admin de toute donnée membre ou financière (`403`), et protège le compte Dieuwrigne contre toute désactivation (`409`) ou édition non autorisée (`403`).
- **Protection anti-abus partagée en base** : verrou transactionnel PostgreSQL anti-TOCTOU pour `RM-19` (5 inscriptions / IP / 60 min) et suivi persistant `RM-02` (5 échecs / numéro / 15 min -> blocage 15 min avec `Retry-After`).
- **Aucune suppression de membre et zéro donnée sensible hors ligne** : en v1, un membre est uniquement désactivé ou réactivé afin de préserver l'intégrité historique ; le service worker ne met en cache que la coquille applicative statique et purge le cache à la déconnexion.
- **Gouvernance Git** : tout développement se fait sur des branches `feat/*` ; la fusion sur `main` et le déploiement en production requièrent une validation humaine explicite.

### Documentation associée

- **Guide d'utilisation par profil (sans jargon technique)** : [`docs/guide-utilisation.md`](docs/guide-utilisation.md)
- Procédure de retour à la version précédente : [`docs/rollback.md`](docs/rollback.md)
- Journal des modifications : [`CHANGELOG.md`](CHANGELOG.md)
- Règles permanentes et stratégie de tests : [`AGENTS.md`](AGENTS.md)
