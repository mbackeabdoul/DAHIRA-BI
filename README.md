# Dahira-Bi

**Dahira-Bi** est une plateforme web (PWA) multi-dahiras dédiée à la gestion des dahiras mourides.

> **Statut actuel : Lots 1, 2 et 3 livrés (`feat/lot-3`)** — Socle Lot 1 (authentification, dahiras, membres, rôles, espace super admin) **+** Lot 2 (**Sass mensuel**, **caisse immuable**, **import CSV en 3 étapes**) **+** Lot 3 (**Collectes**, **Diayante**, **rapports financiers mensuels A4/CSV**, **cartes de membre avec QR code** et **espace membre `/my-space` en 6 onglets**). Les lots suivants (événements, apprentissage) seront livrés de manière incrémentale.
>
> **Guide utilisateur (sans jargon technique) :** consultez [`docs/guide-utilisation.md`](docs/guide-utilisation.md) pour prendre en main Dahira-Bi par profil (*Dieuwrigne*, *Délégués*, *Membre simple*, *Super admin*).

---

## Périmètre du Lot 3

- **Collectes — Sass événementiels ou personnalisés (`/collections`)** : création de collectes par les utilisateurs `finances:manage` avec objectif global et/ou montant cible identique par participant (entier FCFA `> 0`, `RM-07`, Q2), date limite, caractère obligatoire ou facultatif et périmètre au choix (*tous les membres actifs* ou *sélection ciblée*). Enregistrement de paiements complets ou partiels créant automatiquement une écriture d'entrée en caisse dédiée (`collection`, reçu unique par dahira `RM-08`, refus sur membre désactivé `400`, `RM-13`), suivi de progression et statuts participants (`payé`, `partiel`, `non payé`) calculés côté serveur, et **clôture définitive** (`RM-12`, Q3 : fige les participants et bloque tout paiement ultérieur en `409`).
- **Diayante — dons volontaires (`/diayante`)** : gestion de campagnes/causes ouvertes ou clôturées et dons volontaires libres (jamais obligatoires) selon le double flux Q1 :
  - un membre actif peut déclarer une **promesse de Diayante** depuis **Mon espace → Diayante** (statut `pending`, sans écriture en caisse), puis la trésorerie (`finances:manage`) la confirme avec un numéro de reçu unique (`RM-08`) pour l'inscrire automatiquement en caisse ;
  - la trésorerie peut aussi **enregistrer directement** un don reçu en main propre sur place.
  Chaque don confirmé crée atomiquement une écriture d'entrée en caisse de type dédié (`diayante`).
- **Caisse étendue & annulation couplée unifiée (`/cash`)** : prise en charge des types `collection` et `diayante` dans le journal immuable, les filtres et les totaux (dont la synthèse agrégée `/cash/summary`). L'annulation motivée unique (`RM-10`, Q4) annule automatiquement l'opération métier associée — paiement Sass mensuel, versement de Collecte ou don Diayante — avec recalcul immédiat du solde, de l'avancement et du rapport mensuel.
- **Rapports financiers mensuels (`/reports`)** : bilan mensuel calculé 100 % côté serveur à partir du journal de caisse immuable garantissant l'égalité `Solde d'ouverture + Variation nette = Solde de clôture` (0 FCFA d'écart), avec ventilation des entrées par nature, des dépenses par catégorie et récapitulatif des annulations/contre-écritures. Vue **imprimable A4 / PDF** propre depuis le navigateur et **export CSV serveur** (`Cache-Control: no-store`, UTF-8 BOM, séparateur `;`, protection anti-injection de formules CSV, Q5).
- **Cartes de membre numériques avec QR code (`/my-space` & `/members`)** : carte au format carte bancaire consultable et imprimable par le membre lui-même (**Mon espace → Ma carte**) ou par un gestionnaire `members:manage` depuis la fiche membre. Le QR code est généré **localement côté client en SVG** via `qrcode` (zéro appel réseau externe), encode exclusivement des données non sensibles (`nom de dahira`, `nom complet`, `numéro DH-xxx`, `date d'adhésion` — aucun téléphone, secret ni donnée financière), et la carte est bloquée pour tout membre désactivé (`400 MEMBER_DISABLED`, Q6).
- **Espace membre enrichi (`/my-space` en 6 onglets)** :
  1. *Ma fiche & Sécurité* : fiche personnelle et changement volontaire de mot de passe (`US-14`) ;
  2. *Mon Sass mensuel* : suivi personnel des échéances, paiements et exonérations (`RM-05`) ;
  3. *Collectes* : collectes qui concernent le membre et historique de ses propres versements ;
  4. *Diayante* : historique de ses propres dons et déclaration de nouvelles promesses ;
  5. *Ma carte* : affichage et impression de sa carte de membre avec QR code ;
  6. *Synthèse caisse* : transparence mensuelle agrégée (totaux uniquement, sans donnée nominative).

---

## Périmètre du Lot 2

- **Sass mensuel (`/sass`)** : configuration par dahira (montant mensuel unique entier strictement positif en FCFA `RM-07`, jour limite d'échéance `1..28`, seuil de mois impayés avant passage en retard ; toute modification de tarif s'applique uniquement au mois suivant sans effet rétroactif), enregistrement de paiements complets, partiels ou anticipés/excédentaires (imputation automatique sur les arriérés les plus anciens → mois courant → mois suivants + écriture d'entrée en caisse générée automatiquement avec référence de reçu unique par dahira `RM-08`), exonérations mensuelles individuelles (création et levée), suivi collectif filtrable par mois et par statut (`à jour`, `partiel`, `en retard`, `exonéré`, `en attente`) avec taux de cotisation calculés côté serveur. Le statut financier « en retard de cotisation » ne désactive jamais un compte ; un membre `disabled` ne peut recevoir aucun paiement (`400`, `RM-13`).
- **Caisse immuable (`/cash`)** : journal financier unique (entrées Sass mensuel, entrées manuelles, dépenses catégorisées, contre-écritures) avec solde global et totaux agrégés calculés exclusivement côté serveur, filtrage par type et par dates, blocage strict de toute dépense dépassant le solde disponible (`409 INSUFFICIENT_BALANCE`, `RM-11`), interdiction absolue de modifier ou supprimer une écriture (`405 METHOD_NOT_ALLOWED`, `RM-09`), annulation unique par contre-écriture avec motif obligatoire (`RM-10`) entraînant l'annulation couplée automatique du paiement Sass lié et le recalcul immédiat des échéances.
- **Import CSV des membres en 3 étapes (`/members`)** : téléchargement du modèle CSV (`nom_complet`, `telephone`, `date_adhesion` facultative), aperçu ligne par ligne sans écriture en base (erreurs de format, doublons internes, téléphones déjà utilisés sur toute la plateforme `RM-06`), puis confirmation sélective des lignes valides avec revalidation complète côté serveur, création transactionnelle par lot et remise unique des mots de passe temporaires (`Cache-Control: no-store`, stockés uniquement en mémoire éphémère côté client puis purgés à la fermeture/déconnexion, changement obligatoire à la première connexion `RM-03`).
- **Espace membre enrichi (`/my-space`, porté à 6 onglets au Lot 3)** : introduit au Lot 2 avec *Ma fiche & Sécurité*, *Mon Sass mensuel* (`RM-05`, aucun accès aux données d'autrui) et *Synthèse caisse* (transparence mensuelle en lecture seule limitée aux totaux agrégés, sans aucune donnée nominative), puis complété au Lot 3 par *Collectes*, *Diayante* et *Ma carte*.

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
| **Présentation** | Routes HTTP Express, validation d'entrées (Zod), middlewares auth/CSRF/erreurs ; interface SPA/PWA React et génération locale de QR code SVG | React 19, Vite 6, TypeScript, Tailwind CSS 4, React Router 7, TanStack Query, `vite-plugin-pwa`, `qrcode` (local côté client), Express 4 |
| **Application** | Cas d'usage par module (`auth`, `members` dont cartes, `roles`, `sass`, `cash` dont rapports mensuels, `collections`, `diayante`, `super-admin`), contrôle des permissions et orchestration transactionnelle | TypeScript (Node.js 22) |
| **Domaine** | Règles métier pures (contrôle d'accès, permissions fixes, téléphone, mots de passe, rate limiting, montants FCFA, calculs Sass, invariants caisse, import CSV, collectes, Diayante, rapport mensuel & neutralisation CSV, carte membre & payload QR), sans dépendance Express ni Prisma | TypeScript pur |
| **Infrastructure** | Persistance PostgreSQL/Prisma, verrou transactionnel financier partagé (`pg_advisory_xact_lock`), hachage Argon2, gestion des cookies de session, journalisation Pino, script CLI d'initialisation | PostgreSQL 16, Prisma 6, Argon2, Pino, Helmet |

> **Règle qualité permanente (`AGENTS.md`)** : aucun nouveau fichier de code ou de test (`*.ts`, `*.tsx`, `*.mjs`) ne dépasse **300 lignes** — les modules, dépôts (lecture/écriture), composants/modales et suites de tests sont découpés par responsabilité.

### Arborescence du dépôt

```text
.
├── AGENTS.md                     # Règles permanentes (dont limite <= 300 lignes/fichier) et stratégie de tests
├── CHANGELOG.md                  # Journal des modifications (Keep a Changelog)
├── README.md                     # Documentation du projet (ce fichier)
├── .env.example                  # Exemple de variables d'environnement Docker (racine)
├── docker-compose.yml            # Stack locale PostgreSQL 16 + backend + frontend Nginx
├── .github/                      # Workflows d'intégration continue (CI)
├── docs/
│   ├── guide-utilisation.md      # Guide d'utilisation sans jargon par profil utilisateur
│   └── rollback.md               # Procédure de retour à la version précédente
├── context-pack/                 # Référentiel produit/specs/architecture/design (données)
│   ├── 01-cahier-des-charges.md
│   ├── 02-backlog-po.md          # Backlog Lot 1 (jalon G1)
│   ├── 03-scenarios.md           # Scénarios Gherkin Lot 1 (jalon G2)
│   ├── 04-architecture.md        # Architecture et contrat d'API Lot 1 (jalon G2)
│   ├── 05-lot2-backlog-po.md     # Backlog Lot 2 (jalon G1-Lot2)
│   ├── 06-lot2-scenarios.md      # Scénarios Gherkin Lot 2 (jalon G2-Lot2)
│   ├── 07-lot2-architecture.md   # Architecture et contrat d'API Lot 2 (jalon G2-Lot2)
│   ├── 08-lot3-backlog-po.md     # Backlog Lot 3 (jalon G1-Lot3, arbitrages Q1..Q6)
│   ├── 09-lot3-scenarios.md      # Scénarios Gherkin Lot 3 (jalon G2-Lot3)
│   ├── 10-lot3-architecture.md   # Architecture et contrat d'API Lot 3 (jalon G2-Lot3)
│   ├── DESIGN.md                 # Charte et écrans Dahira-Bi (Lots 1, 2 et 3)
│   └── design/                   # Maquettes et logo
├── backend/
│   ├── .env.example              # Exemple de variables d'environnement backend
│   ├── Dockerfile                # Image backend Node/TypeScript + Prisma embarqué
│   ├── prisma/schema.prisma      # Modèle de données PostgreSQL (Lots 1, 2 et 3)
│   ├── src/
│   │   ├── domain/               # Règles métier pures (auth, money, sass, cash, csv-import, collections, diayante, financial-report, member-card)
│   │   ├── infrastructure/       # Prisma, verrou financier partagé, config, Argon2, cookies, logger
│   │   ├── presentation/         # Middlewares transverses (auth, CSRF, erreurs)
│   │   ├── modules/              # Modules métier : auth, members (+ cartes), roles, sass, cash (+ rapports), collections, diayante, super-admin
│   │   └── scripts/              # init-super-admin.ts (initialisation unique)
│   └── tests/
│       ├── unit/                 # Suite unitaire découpée par domaine, middlewares, infra et services
│       └── integration/          # Suite d'intégration API + PostgreSQL découpée par module, concurrence et isolation/RBAC
├── frontend/
│   ├── .env.example              # Exemple de variables d'environnement frontend
│   ├── Dockerfile                # Build Vite + serveur Nginx
│   ├── nginx.conf                # Configuration Nginx SPA + proxy /api
│   ├── public/logo-dahira-bi.png
│   └── src/
│       ├── api/                  # Clients HTTP et types
│       ├── components/           # AppShell, ConfirmDialog, OfflineShell, modale MDP
│       ├── context/              # AuthContext
│       ├── features/             # auth, members (+ import CSV & cartes QR), member-space, roles, sass, cash, collections, diayante, reports, super-admin
│       ├── lib/                  # queryClient, formatage FCFA/dates, vidage de cache
│       ├── __tests__/            # Tests UI Lots 1 & 2 (Vitest + Testing Library)
│       └── test/                 # Tests UI Lot 3 découpés par fonctionnalité (collectes, Diayante, rapports, carte & /my-space)
└── e2e/
    ├── helpers/                  # Serveur E2E isolé, helpers DB et UI
    ├── playwright.config.ts      # Configuration Playwright (port 4199 -> API 3199)
    └── tests/                    # Suites E2E Playwright Chrome réel (scénarios découpés par parcours)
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
| `http://localhost:5173/members` | Gestion des membres (liste, ajout, **import CSV en 3 étapes**, édition, statut, **carte de membre QR**, réinitialisation MDP) | Dieuwrigne ou rôle avec `members:manage` |
| `http://localhost:5173/sass` | Gestion du Sass mensuel (configuration, suivi collectif, paiements complets/partiels/anticipés, exonérations) | Dieuwrigne ou rôle avec `finances:manage` |
| `http://localhost:5173/collections` | Gestion des collectes / Sass événementiels ou personnalisés (création, suivi d'avancement, paiements, clôture définitive `RM-12`) | Dieuwrigne ou rôle avec `finances:manage` |
| `http://localhost:5173/diayante` | Gestion des Diayante (campagnes/causes, confirmation des promesses membre, saisie directe des dons volontaires) | Dieuwrigne ou rôle avec `finances:manage` |
| `http://localhost:5173/cash` | Caisse immuable (solde, journal filtré par nature dont *Collecte* et *Diayante*, entrées manuelles, dépenses catégorisées, annulation couplée unifiée) | Dieuwrigne ou rôle avec `finances:manage` |
| `http://localhost:5173/reports` | Rapports financiers mensuels (bilan calculé côté serveur, vue imprimable A4/PDF et export CSV sécurisé) | Dieuwrigne ou rôle avec `finances:manage` |
| `http://localhost:5173/roles` | Création de rôles personnalisés et délégation directe aux membres | Dieuwrigne uniquement |
| `http://localhost:5173/my-space` | Espace personnel en **6 onglets** (*Ma fiche & Sécurité*, *Mon Sass mensuel*, *Collectes*, *Diayante*, *Ma carte* avec QR code, *Synthèse caisse*) | Tout compte de dahira authentifié |
| `http://localhost:5173/super-admin/login` | Connexion de l'espace super admin séparé *(URL volontairement non liée depuis les écrans publics)* | Super admin uniquement (`/super-admin` et `/super-admin/profile` après connexion) |
| `http://127.0.0.1:3001/api/v1/health` | Vérification de santé de l'API | Interne / supervision |

---

## Stratégie et commandes de tests

Conformément à [`AGENTS.md`](AGENTS.md), le développement suit une démarche **TDD** (cas valides et invalides pour chaque règle métier), respecte la règle permanente **`≤ 300 lignes/fichier`** sur l'ensemble des fichiers de code et de tests, et relance les **4 suites de tests** (unitaires backend, intégration PostgreSQL, UI frontend et bout en bout Playwright) à chaque lot.

| Suite | Périmètre et découpage | Commande |
|---|---|---|
| **1. Unitaires backend** | Domaine pur découpé par module (`auth`, `money` `RM-07`, `sass`, `cash`, `csv-import`, `collections`, `diayante`, `financial-report` + neutralisation CSV, `member-card` QR non sensible), middlewares, infrastructure et services (`backend/tests/unit/`) | `cd backend && npm run test:unit` |
| **2. Intégration PostgreSQL** | Contrats API Lots 1, 2 & 3 sur la base dédiée `dahira_bi_test`, découpés par module (`lot1`, `lot2`, `collections`, `collections-concurrency`, `diayante`, `cash-reports`, `member-cards`, `lot3-isolation-rbac`) : isolation inter-dahiras (`RM-15`), suspension (`RM-16`), rate limits (`RM-02`/`RM-19`), super admin (`RM-17`/`RM-18`), concurrence réelle (`RM-10`/`RM-11`/`RM-12`) et export CSV | `cd backend && npm run test:integration` |
| **Suite backend complète** | Exécute les suites unitaires + intégration PostgreSQL | `cd backend && npm test` |
| **3. UI frontend** | Tests Vitest / Testing Library découpés par lot et fonctionnalité (`frontend/src/__tests__/` pour Lots 1–2 ; `frontend/src/test/` pour Collectes, Diayante, Rapports mensuels, Cartes QR & `/my-space`) | `cd frontend && npm test` |
| **4. Bout en bout Playwright** | Parcours complets sur navigateur Chrome réel + API + PostgreSQL de test (`e2e/tests/`, découpés par parcours métier) | Voir procédure ci-dessous |
| **Vérification de types** | TypeScript strict | `cd backend && npm run typecheck` et `cd frontend && npm run typecheck` |

### Exécuter les tests E2E Playwright (`e2e/`)

Le serveur E2E (`e2e/helpers/e2e-server.mjs`) sert le build statique du frontend sur `127.0.0.1:4199`, démarre l'API dédiée sur `127.0.0.1:3199` et **refuse par sécurité** de s'exécuter si `TEST_DATABASE_URL` est absente ou identique à `DATABASE_URL`.

```bash
# 1. Construire le frontend
cd frontend && npm run build

# 2. Installer les dépendances E2E (une première fois)
cd ../e2e && npm install

# 3. Lancer la suite E2E Playwright sur Chrome réel (headless)
npm test

# Option : exécution avec navigateur visible
npm run test:headed
```

> Les tests d'intégration et E2E requièrent que PostgreSQL tourne sur `127.0.0.1:5433`, que la base `dahira_bi_test` existe avec le schéma Prisma poussé et que `TEST_DATABASE_URL` soit configurée dans `backend/.env` (ou l'environnement du shell).

---

## Sécurité et exploitation

Principes appliqués sur les Lots 1, 2 et 3 :

- **Zéro secret dans le code ou Git** : toute configuration sensible passe exclusivement par `process.env`.
- **Gestion stricte des mots de passe** : hachage Argon2 ; aucun `password_hash` n'est jamais exposé dans une réponse API. Les mots de passe temporaires (création individuelle, réinitialisation ou import CSV) sont générés côté serveur via `crypto.randomInt`, renvoyés une seule fois avec l'en-tête `Cache-Control: no-store`, jamais journalisés, jamais mis en cache côté client et impossibles à relire ensuite. La réutilisation du mot de passe actuel lors d'un changement est refusée (`400`).
- **Immuabilité et intégrité financière côté serveur** : tous les montants FCFA (entiers `> 0`, `RM-07`), statuts Sass, avancements de collectes, totaux Diayante, soldes et rapports mensuels (`Solde d'ouverture + Variation nette = Solde de clôture`) sont calculés côté serveur. Toute modification ou suppression d'écriture de caisse répond `405 METHOD_NOT_ALLOWED` (`RM-09`) ; toute correction passe par une contre-écriture unique avec motif obligatoire (`RM-10`) annulant automatiquement l'opération métier associée (Sass mensuel, Collecte ou Diayante). La clôture d'une collecte est définitive (`RM-12`, `409`). Un verrou transactionnel PostgreSQL partagé par dahira (`pg_advisory_xact_lock('finance', dahiraId)`) empêche tout solde négatif (`RM-11`), toute double annulation, toute double confirmation Diayante et toute course paiement/clôture.
- **Confidentialité des réponses, exports CSV et QR codes** : toutes les routes financières (`/api/v1/sass/*`, `/api/v1/collections/*`, `/api/v1/diayante/*`, `/api/v1/cash/*` dont les rapports et l'export CSV) et les routes de cartes de membre (`/api/v1/members/me/card`, `/api/v1/members/:memberId/card`) portent `Cache-Control: no-store`. L'export CSV neutralise systématiquement les formules dangereuses (`=`, `+`, `-`, `@`, `\t`, `\r`). Les QR codes de cartes sont générés localement côté client en SVG pur (`qrcode`, zéro appel réseau externe), ne contiennent jamais de téléphone, secret ni donnée financière, et aucune carte n'est émise pour un membre `disabled` (Q6).
- **Protection CSRF et cookies** : sessions opaques en cookie `HttpOnly` ; vérification des en-têtes `Sec-Fetch-Site: cross-site` et `Origin` / `Referer` sur les requêtes mutantes, et garde empêchant `COOKIE_SAME_SITE=none` sans `COOKIE_SECURE=true`.
- **Permissions, ordre de contrôle et isolation côté serveur** : chaque requête vérifie dans l'ordre strict `429` → `401` → `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`, `FORBIDDEN`), filtre systématiquement par `dahira_id` issu de la session (`404` inter-dahiras, `RM-15`), isole strictement le super admin de toute donnée membre, financière ou carte (`403`, `RM-18`), et protège le compte Dieuwrigne contre toute désactivation (`409`) ou édition non autorisée (`403`).
- **Protection anti-abus partagée en base** : verrou transactionnel PostgreSQL anti-TOCTOU pour `RM-19` (5 inscriptions / IP / 60 min) et suivi persistant `RM-02` (5 échecs / numéro / 15 min -> blocage 15 min avec `Retry-After`).
- **Aucune suppression de membre et zéro donnée sensible hors ligne** : en v1, un membre est uniquement désactivé ou réactivé afin de préserver l'intégrité historique ; le service worker ne met en cache que la coquille applicative statique (jamais de données membres, financières, rapports ou cartes) et purge le cache à la déconnexion.
- **Qualité et gouvernance Git** : respect de la règle `≤ 300 lignes/fichier` sur les nouveaux fichiers de code et de tests ; tout développement se fait sur des branches `feat/*`, et la fusion sur `main` ainsi que le déploiement en production requièrent une validation humaine explicite.

### Documentation associée

- **Guide d'utilisation par profil (sans jargon technique)** : [`docs/guide-utilisation.md`](docs/guide-utilisation.md)
- Procédure de retour à la version précédente : [`docs/rollback.md`](docs/rollback.md)
- Journal des modifications : [`CHANGELOG.md`](CHANGELOG.md)
- Règles permanentes et stratégie de tests : [`AGENTS.md`](AGENTS.md)
