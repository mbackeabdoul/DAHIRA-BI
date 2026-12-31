# Procédure de retour à la version précédente (Rollback) — Dahira-Bi

> **Règle absolue (`AGENTS.md`)** : aucun déploiement ni retour arrière en production n'est déclenché automatiquement par un agent. Toute opération sur l'environnement de production exige une **validation humaine explicite**.

---

## 1. Prérequis avant toute mise en production

Avant de déployer une nouvelle version (`N`) en production, l'opérateur humain doit valider l'ensemble des prérequis suivants :

### 1.1 Traçabilité Git et artefacts Docker
- Vérifier que la CI (`.github/workflows/ci.yml`) est entièrement verte sur la branche validée (`backend-unit-and-integration`, `frontend-check`, `e2e-playwright`, `docker-validate`).
- Poser un **tag Git annoté** immuable sur la release (ex. `v1.1.0`) et noter le tag précédent actuellement en production (`PREVIOUS_TAG`, ex. `v1.0.0`).
- Si un registre d'images Docker est utilisé, noter les **tags et digests (`sha256:...`)** exacts des images `backend` et `frontend` actuellement en service.

```bash
# Exemple : consigner le tag et le commit en production avant mise à jour
git describe --tags --always
docker compose images
```

### 1.2 Sauvegarde PostgreSQL préalable (`pg_dump`)
Réaliser systématiquement une sauvegarde logique complète en format custom (`-Fc`) **avant** toute mise à jour applicative ou évolution de schéma, et contrôler qu'elle est lisible :

```bash
export BACKUP_DIR="/var/backups/dahira-bi"
export TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
export BACKUP_FILE="${BACKUP_DIR}/dahira_bi_${TIMESTAMP}_pre_release.dump"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

# Sauvegarde au format custom compressé (sans mot de passe en clair sur la ligne de commande)
docker compose exec -T postgres pg_dump \
  -U "${POSTGRES_USER}" \
  -d "${POSTGRES_DB}" \
  --format=custom \
  --no-owner \
  --no-privileges \
  > "${BACKUP_FILE}"

# Contrôle d'intégrité immédiat du fichier de sauvegarde
pg_restore --list "${BACKUP_FILE}" > /dev/null
echo "Sauvegarde validée : ${BACKUP_FILE}"
```

> Stocker une copie chiffrée de `${BACKUP_FILE}` en dehors du serveur ou du volume Docker avant de poursuivre.

### 1.3 Vérification des variables d'environnement
Aucun secret ne doit se trouver dans Git ou dans les images Docker. Vérifier les variables injectées dans l'environnement de production (`.env` hors Git avec droits `600`, ou gestionnaire de secrets) :

| Variable | Valeur attendue en production | Point de contrôle |
|---|---|---|
| `NODE_ENV` | `production` | Ne jamais combiner `NODE_ENV=production` avec `COOKIE_SECURE=false` |
| `COOKIE_SECURE` | `true` | HTTPS obligatoire derrière le reverse proxy TLS |
| `COOKIE_SAME_SITE` | `lax` (ou `strict`) | `none` exige impérativement `COOKIE_SECURE=true` |
| `FRONTEND_ORIGIN` | `https://<domaine-prod>` | Origine exacte utilisée pour CORS et protection CSRF |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | Valeurs de production | Injectées uniquement via l'environnement, jamais journalisées |

---

## 2. Procédure de rollback applicatif (API + Frontend)

Si la version `N` présente une anomalie et que le schéma PostgreSQL reste compatible avec la version `N-1`, effectuer un **rollback applicatif seul** (sans toucher au volume `dahira_bi_pgdata`, afin de ne perdre aucune donnée métier créée depuis le déploiement).

### 2.1 Retour à la version précédente

**Option A — Déploiement depuis un registre d'images taguées (recommandé)** :
1. Positionner les tags d'images `backend` et `frontend` sur `PREVIOUS_TAG` (ou leurs digests `sha256` consignés avant mise en production).
2. Redémarrer uniquement les conteneurs applicatifs sans recréer PostgreSQL :

```bash
docker compose pull backend frontend
docker compose up -d --no-deps backend frontend
```

**Option B — Déploiement par build local depuis un tag Git** :
1. Basculer le répertoire de déploiement sur le tag Git précédent validé :

```bash
git fetch --tags
git checkout "tags/${PREVIOUS_TAG}"
```

2. Reconstruire et redémarrer uniquement `backend` et `frontend` (le volume `dahira_bi_pgdata` est conservé intact) :

```bash
docker compose up -d --build --no-deps backend frontend
```

### 2.2 Vérification immédiate de santé

1. Vérifier que les services `postgres` et `backend` sont `healthy` :

```bash
docker compose ps
```

2. Vérifier le endpoint de santé de l'API :

```bash
curl -fsS http://127.0.0.1:3001/api/v1/health
# Réponse attendue : {"status":"ok","app":"Dahira-Bi"}
```

3. Vérifier le service frontend (Nginx) et les en-têtes de sécurité / revalidation PWA :

```bash
curl -fsSI http://127.0.0.1:5173/index.html
# Vérifier la présence de :
# - X-Content-Type-Options: nosniff
# - X-Frame-Options: DENY
# - Referrer-Policy: strict-origin-when-cross-origin
# - Cache-Control: no-cache

curl -fsSI http://127.0.0.1:5173/sw.js | grep -i 'cache-control'
# Attendu : Cache-Control: no-cache (assure la mise à jour du Service Worker client)
```

---

## 3. Procédure de rollback base de données

### 3.1 Règle de gestion des migrations (non destructives)
Pour limiter les restaurations complètes en production :
- Appliquer le pattern **Expand & Contract** :
  - **Expand** : ajouter les nouvelles tables, colonnes nullables ou colonnes avec valeur par défaut sans supprimer ni renommer les colonnes utilisées par la version `N-1`.
  - **Contract** : ne supprimer les anciennes colonnes ou contraintes obsolètes que dans une release ultérieure, une fois la stabilité confirmée.
- Tant qu'une release ne contient que des migrations non destructives, **ne pas restaurer la base** lors d'un rollback applicatif.
- **Règle métier permanente (caisse)** : aucune écriture de caisse ne doit être modifiée ni supprimée manuellement en SQL ; toute correction passe par une annulation métier tracée.

### 3.2 Restauration complète (`pg_restore` / `psql`)
À n'exécuter **que si** une migration incompatible ou une altération des données empêche la version `N-1` de fonctionner.

> **Attention** : restaurer un dump annule toutes les écritures effectuées entre l'heure du dump et l'instant de la restauration.

#### Étape 1 — Mettre l'application hors ligne (stop écritures)
```bash
docker compose stop frontend backend
```

#### Étape 2 — Sauvegarder l'état courant avant restauration (filet de sécurité)
```bash
export INCIDENT_DUMP="/var/backups/dahira-bi/dahira_bi_$(date -u +%Y%m%dT%H%M%SZ)_before_rollback.dump"
docker compose exec -T postgres pg_dump \
  -U "${POSTGRES_USER}" \
  -d "${POSTGRES_DB}" \
  --format=custom \
  --no-owner \
  --no-privileges \
  > "${INCIDENT_DUMP}"
```

#### Étape 3 — Restaurer la sauvegarde validée de pré-déploiement

**Cas 1 — Sauvegarde au format custom (`.dump`, recommandé) avec `pg_restore`** :
```bash
# Fermer les éventuelles connexions résiduelles sur la base cible
docker compose exec -T postgres psql -U "${POSTGRES_USER}" -d postgres -v ON_ERROR_STOP=1 -c "
  SELECT pg_terminate_backend(pid)
  FROM pg_stat_activity
  WHERE datname = '${POSTGRES_DB}' AND pid <> pg_backend_pid();
"

# Restaurer proprement les objets et données
docker compose exec -T postgres pg_restore \
  -U "${POSTGRES_USER}" \
  -d "${POSTGRES_DB}" \
  --clean \
  --if-exists \
  --single-transaction \
  --no-owner \
  --no-privileges \
  < "${BACKUP_FILE}"
```

**Cas 2 — Sauvegarde au format SQL brut (`.sql`) avec `psql`** :
```bash
docker compose exec -T postgres psql -U "${POSTGRES_USER}" -d postgres -v ON_ERROR_STOP=1 -c "
  SELECT pg_terminate_backend(pid)
  FROM pg_stat_activity
  WHERE datname = '${POSTGRES_DB}' AND pid <> pg_backend_pid();
  DROP DATABASE IF EXISTS \"${POSTGRES_DB}\";
  CREATE DATABASE \"${POSTGRES_DB}\" OWNER \"${POSTGRES_USER}\";
"

docker compose exec -T postgres psql \
  -U "${POSTGRES_USER}" \
  -d "${POSTGRES_DB}" \
  -v ON_ERROR_STOP=1 \
  < "${BACKUP_SQL_FILE}"
```

#### Étape 4 — Redémarrer l'application sur la version `N-1`
```bash
docker compose up -d --no-deps backend frontend
docker compose ps
```

---

## 4. Checklist de vérification post-rollback

Valider chaque point avant de déclarer le service rétabli :

### Santé technique
- [ ] `docker compose ps` indique `postgres` et `backend` en état `healthy` et `frontend` en état `running`.
- [ ] `GET /api/v1/health` répond `200 OK` avec `{"status":"ok","app":"Dahira-Bi"}`.
- [ ] Le frontend charge correctement sans erreur console ni boucle de cache Service Worker (`Cache-Control: no-cache` sur `/index.html`, `/sw.js`, `/registerSW.js`).
- [ ] Les en-têtes HTTP de sécurité sont présents (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`).

### Authentification et sécurité de session
- [ ] Connexion d'un compte valide opérationnelle (`POST /api/v1/auth/login`), suivie de `GET /api/v1/auth/me` et `POST /api/v1/auth/logout`.
- [ ] Le cookie de session est émis avec `HttpOnly`, `Secure` (HTTPS) et la politique `SameSite` attendue.
- [ ] Les protections actives fonctionnent toujours (changement obligatoire de mot de passe `must_change_password`, blocage temporaire après 5 échecs de connexion, refus CORS/Origin non autorisée).

### Isolation multi-dahira
- [ ] Un utilisateur authentifié sur une dahira A ne peut consulter, modifier ni désactiver aucun membre ou rôle appartenant à une dahira B (contrôle serveur obligatoire).
- [ ] Une dahira suspendue voit ses sessions révoquées et ses accès bloqués.

### Logs et confidentialité (zéro fuite de secret)
- [ ] Les logs récents (`docker compose logs --tail=200 backend frontend`) ne contiennent aucun secret : ni `POSTGRES_PASSWORD`, ni `DATABASE_URL`, ni `password_hash`, ni mot de passe temporaire, ni jeton de session brut.
- [ ] Aucune réponse API n'expose le champ `password_hash`.
- [ ] Les réponses remettant un mot de passe temporaire unique (création de membre / réinitialisation) portent bien l'en-tête `Cache-Control: no-store`.

### Clôture d'incident
- [ ] Consigner l'horodatage du rollback, la version (`PREVIOUS_TAG`) restaurée, le fait que la base ait été restaurée ou non, et la cause racine identifiée.
- [ ] Ouvrir un correctif sur une branche `feat/*` validé par la CI complète avant toute nouvelle mise en production.
