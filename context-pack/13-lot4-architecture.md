# Architecture technique — Lot 4 : Événements, tableau de bord, paramètres et traçabilité

## 1. Statut et principes directeurs

> **Statut :** Validé par décision humaine à **G2-Lot4** le 2027-01-01.

Ce document définit l'architecture technique du **Lot 4** (jalon **G2-Lot4**) pour **Dahira-Bi**, dans la continuité stricte des Lots 1, 2 et 3 ([04-architecture.md](04-architecture.md), [07-lot2-architecture.md](07-lot2-architecture.md), [10-lot3-architecture.md](10-lot3-architecture.md)) et des six arbitrages produit validés à **G1-Lot4 le 2027-01-01** ([11-lot4-backlog-po.md](11-lot4-backlog-po.md) — Options A pour Q1 à Q6).

Principes structurants du Lot 4 :

- **Architecture 4 couches (`Présentation → Application → Domaine → Infrastructure`)** : toute la logique métier (validation et cycle de vie des événements, séparation RSVP / présences, agrégation filtrée du tableau de bord et des alertes, validation binaire magic bytes des images, assainissement garanti sans secret de l'export JSON et du journal d'activité) réside dans `backend/src/domain/` **sans aucune dépendance Express ni Prisma**, afin d'être développée et testée en **TDD** avant tout code applicatif.
- **Découpage modulaire strict `< 300 lignes/fichier` (`AGENTS.md`)** : aucun nouveau fichier de code ou de test (`*.ts`, `*.tsx`, `*.mjs`) ne dépasse **300 lignes**. Les extensions sur des modules existants déjà proches du seuil (`members.routes.ts`, `collections.repository.ts`) sont isolées dans des sous-modules dédiés.
- **Permissions et calculs exclusivement côté serveur** : aucune statistique du tableau de bord, aucune alerte, aucun compteur de présence ni aucun montant de collecte liée n'est calculé ou filtré uniquement côté client (RM-04, RM-05, RM-22, RM-24).
- **Caisse immuable préservée (RM-09, RM-21, Q1, Q5)** : l'annulation d'un événement n'altère ni les collectes rattachées ni aucune écriture `cash_entries`. L'import JSON destructif (US-66) reste hors Lot 4.
- **Confidentialité & `Cache-Control: no-store`** : toutes les nouvelles routes Lot 4 (`/events/*`, `/dashboard`, `/dahira/*`, `/members/:id/photo`, `/activity-logs`) portent `Cache-Control: no-store` (ou `private, no-store` pour les binaires image authentifiés) et ne sont jamais mises en cache hors ligne.
- **Référentiel temporel métier** : les bornes de mois courant (`YYYY-MM`), de fenêtre 7 jours (alertes) et de noms de fichiers d'export (`YYYY-MM-DD`) sont évaluées sur le fuseau `Africa/Dakar` (UTC+0 permanent).

---

## 2. Découpage modulaire strict (`< 300 lignes/fichier`)

### 2.1 Domaine pur (`backend/src/domain/`, zéro Express / zéro Prisma)

| Fichier | Lignes cibles | Responsabilité pure |
|---|---:|---|
| `backend/src/domain/events.ts` | ~190 | Types fermés `EventType` (`reunion`, `gamou`, `magal`, `ziar`, `xassida`, `autre`), `EventStatus` (`scheduled`, `cancelled`), `EventRsvpStatus` (`going`, `not_going`, `maybe`), `EventAttendanceStatus` (`present`, `absent`, `excused`) ; validation création/édition RM-20 (`title` non vide, `type` dans la liste, `endsAt >= startsAt` si renseignée) ; gardes cycle de vie RM-21 (`assertEventScheduled`, `assertCancellationReason`) ; calcul pur `computeEventAttendanceSummary` (présents, absents, excusés, non pointés, taux de présence, compteurs RSVP). |
| `backend/src/domain/dashboard.ts` | ~180 | Construction pure du payload dashboard (`buildDashboardPayload`) strictement filtré par permissions RM-24 (omet structurellement `members` sans `members:manage` et `finances` sans `finances:manage`) ; calcul pur des alertes Q3 (`buildDashboardAlerts` : retards Sass, collectes ouvertes à échéance `<= 7j`, événements planifiés `< 7j`, triées par priorité). |
| `backend/src/domain/media.ts` | ~150 | Constante `MAX_IMAGE_BYTES = 512 * 1024` (`524_288` octets) ; validation binaire stricte par **magic bytes** (`detectImageMimeFromMagicBytes` : PNG, JPEG, WebP), rejet absolu de SVG/HTML/XML/scripts et polyglots, contrôle de cohérence MIME déclaré ↔ signature binaire (`validateUploadedImage`), vérification taille non vide et `<= 512 Ko`. |
| `backend/src/domain/dahira-settings.ts` | ~90 | Validation des champs généraux de la dahira (`validateDahiraSettingsInput` : `name` 2..120 car., `city` 2..80 car., `address` ≤ 250 car. nullable, `description` ≤ 1000 car. nullable). |
| `backend/src/domain/dahira-export.ts` | ~150 | Construction structurée de l'archive JSON versionnée (`formatVersion: 1`, `exportedAt`, nom de fichier `dahira-export-YYYY-MM-DD.json`) et **assainissement défensif récursif** (`assertExportPayloadSafe`) garantissant zéro `passwordHash`, `password_hash`, `temporaryPassword`, `tokenHash`, `secret` ni donnée de session (RM-23). |
| `backend/src/domain/activity-log.ts` | ~110 | Catégories fermées `ActivityCategory` (`members`, `roles`, `finances`, `events`, `settings`), catalogue typé d'actions, et `sanitizeActivityMetadata` supprimant/rejetant toute clé sensible (`password*`, `token*`, `secret*`, `cookie*`, `authorization`) avant persistance. |
| `backend/src/domain/member-card.ts` *(étendu)* | ~180 | Ajout des champs non sensibles `memberId`, `hasPhoto`, `photoUpdatedAt`, `dahiraHasLogo`, `dahiraLogoUpdatedAt` dans `MemberCardDto` — **`qrPayload` et `ALLOWED_QR_KEYS` restent strictement inchangés** (aucune image ni champ additionnel dans le QR). |
| `backend/src/domain/access-control.ts` *(étendu)* | ~265 | Ajout des `ErrorCode` Lot 4 (`EVENT_CANCELLED`, `EVENT_ALREADY_CANCELLED`, `INVALID_IMAGE`, `IMAGE_TOO_LARGE`) et des gardes `assertCanAccessDashboard(accountType, permissions)` et `assertIsDieuwrigne(accountType)` (RM-22, RM-24). |

### 2.2 Modules backend (`backend/src/`)

| Module | Fichiers | Lignes cibles | Rôle |
|---|---|---:|---|
| **Upload image (transverse)** | `presentation/image-upload.middleware.ts` | ~75 | Garde pré-lecture sur `Content-Type` (rejet immédiat `image/svg+xml` ou MIME hors PNG/JPEG/WebP → `400 INVALID_IMAGE`) + `express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '512kb' })` + interception locale `entity.too.large` → `413 IMAGE_TOO_LARGE` (sans altérer le `413 INVALID_CSV` existant dans `middleware.ts`). |
| **Journal d'activité (`modules/activity-logs/`)** | `activity-logs.repository.ts` | ~70 | DTOs et contrat `ActivityLogsRepository`. |
| | `prisma-activity-logs.repository.ts` | ~120 | Insertion et requête filtrée paginée (`dahiraId`, `category`, `actorAccountId`, `from`, `to`, `limit`, `offset`). |
| | `activity-log.recorder.ts` | ~85 | Service léger `ActivityLogRecorder` injectable dans tous les services (nouveaux et existants), appliquant `sanitizeActivityMetadata` et garantissant zéro secret journalisé. |
| | `activity-logs.service.ts` | ~80 | Vérification Dieuwrigne (`assertIsDieuwrigne` RM-22), validation filtres/UUID/dates, lecture paginée. |
| | `activity-logs.routes.ts` | ~65 | Routeur `/api/v1/activity-logs` (`GET /`, `Cache-Control: no-store`). |
| **Événements (`modules/events/`)** | `events.repository.ts` | ~120 | Interfaces DTOs (`EventListItemDto`, `EventDetailDto`, `MyEventItemDto`) et contrat `EventsRepository`. |
| | `prisma-events-read.repository.ts` | ~195 | Lecture liste filtrée, vue `/events/me`, détail événement avec collectes liées et participants/compteurs. |
| | `prisma-events-write.repository.ts` | ~220 | Création, modification, annulation motivée, gestion participants (`all_active` / `selected`), pointage présences par lot, RSVP membre (isolé de `attendanceStatus`). |
| | `prisma-events.repository.ts` | ~55 | Façade `PrismaEventsRepository` déléguant aux dépôts lecture/écriture. |
| | `events-read.service.ts` | ~150 | Filtrage strict par permissions sur `GET /events`, `GET /events/me`, `GET /events/:eventId` (montants collectes réservés à `finances:manage`, liste nominative réservée à `events:manage`) et `GET /events/:eventId/participants` (`events:manage` obligatoire → `403` RM-05). |
| | `events-write.service.ts` | ~210 | Contrôles `events:manage` / membre actif, validation domaine RM-20/RM-21/RM-13, délégation dépôt + `ActivityLogRecorder`. |
| | `events.routes.ts` | ~185 | Routeur `/api/v1/events` (`GET /`, `POST /`, `GET /me`, `GET /:eventId`, `GET /:eventId/participants`, `PATCH /:eventId`, `POST /:eventId/cancel`, `PUT /:eventId/participants`, `PUT /:eventId/attendance`, `PUT /:eventId/rsvp`). |
| **Tableau de bord (`modules/dashboard/`)** | `dashboard.repository.ts` | ~75 | Contrats de lecture ciblés (ne déclenche les requêtes membres / finances que si la permission est détenue). |
| | `prisma-dashboard.repository.ts` | ~175 | Requêtes agrégées Prisma par bloc : compteurs membres, solde caisse + taux/retards Sass du mois + collectes ouvertes à échéance `<= 7j`, prochain événement et événements `< 7j` / du mois. |
| | `dashboard.service.ts` | ~130 | Contrôle `assertCanAccessDashboard`, exécution conditionnelle par permission (RM-24), appel `buildDashboardPayload` + `buildDashboardAlerts`. |
| | `dashboard.routes.ts` | ~45 | Routeur `/api/v1/dashboard` (`GET /`, `Cache-Control: no-store`). |
| **Paramètres, Logo & Export (`modules/settings/`)** | `settings.repository.ts` | ~95 | Contrats lecture/édition paramètres, logo binaire, et chargement complet sans secret pour l'export JSON. |
| | `prisma-settings.repository.ts` | ~210 | Lecture/update `Dahira`, lecture/update/suppression `logoBytes`, requêtes `select` explicites sans secret pour `loadExportData(dahiraId)`. |
| | `settings.service.ts` | ~185 | Contrôle Dieuwrigne (`assertIsDieuwrigne` RM-22), validation `dahira-settings.ts` & `media.ts`, `getLogo` (tout membre actif de la dahira), `exportDahiraJson` (`assertExportPayloadSafe` RM-23) + `ActivityLogRecorder`. |
| | `settings.routes.ts` | ~150 | Routeur `/api/v1/dahira` (`GET /settings`, `PATCH /settings`, `PUT /logo`, `DELETE /logo`, `GET /logo`, `GET /export`). |
| **Extension Collectes (`modules/collections/`)** | `collections-event.repository.ts` | ~110 | Rattachement/détachement transactionnel d'une collecte ouverte à un événement `scheduled` de la même dahira (vérification RM-12, RM-15, RM-21) ; ajout léger de `eventId?` dans `createCollection` et exposition `event: { id, title, status, startsAt } | null` dans les DTOs collecte. |
| **Extension Membres (`modules/members/`)** | `member-photo.repository.ts` | ~85 | Lecture/mise à jour/suppression `photoBytes`, `photoMimeType`, `photoUpdatedAt` (scoping `dahiraId`). |
| | `member-photo.service.ts` | ~125 | `uploadPhoto` / `deletePhoto` (`members:manage` + `assertCanUpdateMember` RM-06 + `validateUploadedImage` + `ActivityLogRecorder`) et `getPhoto` (`assertCanReadMember` avant DB, RM-04/RM-05/RM-15). |
| | `member-photo.routes.ts` | ~95 | Sous-routeur monté sur `/api/v1/members` (`PUT /:memberId/photo`, `DELETE /:memberId/photo`, `GET /:memberId/photo`). |
| **Composition Root** | `backend/src/app.ts` | ~140 | Instanciation de `ActivityLogRecorder` (injecté en paramètre optionnel dans les services existants + nouveaux) et montage de `/api/v1/events`, `/api/v1/dashboard`, `/api/v1/dahira`, `/api/v1/activity-logs` et du sous-routeur photo. |

### 2.3 Découpage des suites de tests (`< 300 lignes/fichier`)

- **Tests unitaires purs (`backend/tests/unit/`)** :
  - `events.unit.test.ts` (~220 lignes : RM-20, RM-21, compteurs de présences et séparation RSVP/présences Q2)
  - `dashboard.unit.test.ts` (~190 lignes : filtrage strict RM-24 par combinaison de permissions, génération et tri des alertes Q3)
  - `media.unit.test.ts` (~180 lignes : magic bytes PNG/JPEG/WebP valides, dépassement 512 Ko, rejet SVG/HTML/polyglot/MIME usurpé)
  - `dahira-export-and-logs.unit.test.ts` (~190 lignes : `dahira-settings.ts`, `assertExportPayloadSafe` RM-23, `sanitizeActivityMetadata`)
- **Tests d'intégration PostgreSQL (`backend/tests/integration/`)** :
  - `events.integration.test.ts` (~270 lignes : CRUD, filtres liste/calendrier, annulation motivée RM-21, participants `all_active`/`selected`, pointage RM-13, RSVP Q2, `/events/me`)
  - `events-collections-link.integration.test.ts` (~190 lignes : création collecte avec `eventId`, `PATCH /collections/:id/event`, affichage montants filtrés `finances:manage`, annulation événement laissant collecte & caisse intactes Q1/RM-09)
  - `dashboard.integration.test.ts` (~240 lignes : payloads par profil Dieuwrigne/Adjoint/Trésorier/Secrétaire/Resp. culturel/rôle perso/Membre `403`, alertes Sass/Collectes/Événements filtrées RM-24)
  - `settings-media.integration.test.ts` (~260 lignes : paramètres dahira RM-22, upload/lecture/suppression logo + photo membre, magic bytes, rejet SVG, `413` > 512 Ko, `nosniff`, `private, no-store`, carte membre avec booléens sans image dans le QR)
  - `export-and-activity-logs.integration.test.ts` (~240 lignes : export JSON Dieuwrigne `no-store` sans `passwordHash`/secret RM-23, refus non-Dieuwrigne RM-22, traçabilité des actions sensibles + filtres journal)
  - `lot4-isolation-rbac.integration.test.ts` (~250 lignes : RM-03, RM-04, RM-05, RM-15 multi-dahiras sur toutes les routes Lot 4 y compris logo/photo/export/journal, RM-16 dahira suspendue, RM-18 super admin)
- **Tests E2E Playwright (`e2e/` — à charge `qa-agent`, `< 300 lignes/fichier`)** :
  - `e2e/lot4-events.spec.ts` (~220 lignes : création, vues Liste/Calendrier, lien collecte, pointage présences, RSVP membre dans `/my-space`, annulation)
  - `e2e/lot4-dashboard-settings.spec.ts` (~220 lignes : redirection `/dashboard` Q6, cloche alertes + lien WhatsApp Q3, paramètres + logo + photo carte membre Q4, export JSON + journal d'activité Q5)

---

## 3. Extension du schéma Prisma (`backend/prisma/schema.prisma`)

### 3.1 Nouveaux enums

```prisma
enum EventType {
  reunion
  gamou
  magal
  ziar
  xassida
  autre
}

enum EventStatus {
  scheduled
  cancelled
}

enum EventRsvpStatus {
  going
  not_going
  maybe
}

enum EventAttendanceStatus {
  present
  absent
  excused
}

enum ActivityCategory {
  members
  roles
  finances
  events
  settings
}
```

### 3.2 Extensions non destructives des modèles existants

- **`Dahira`** :
  ```prisma
  address       String?
  description   String?
  logoBytes     Bytes?        @map("logo_bytes")
  logoMimeType  String?       @map("logo_mime_type")
  logoUpdatedAt DateTime?     @map("logo_updated_at")
  events        Event[]
  eventParticipants EventParticipant[]
  activityLogs  ActivityLog[]
  ```
- **`Member`** :
  ```prisma
  photoBytes          Bytes?             @map("photo_bytes")
  photoMimeType       String?            @map("photo_mime_type")
  photoUpdatedAt      DateTime?          @map("photo_updated_at")
  eventParticipations EventParticipant[]
  ```
- **`Collection`** :
  ```prisma
  eventId String? @map("event_id")
  event   Event?  @relation(fields: [eventId], references: [id], onDelete: SetNull)

  @@index([dahiraId, eventId])
  ```
- **`Account`** (relations inverses uniquement) :
  ```prisma
  eventsCreated            Event[]            @relation("EventCreator")
  eventsCancelled          Event[]            @relation("EventCanceller")
  eventAttendancesMarked   EventParticipant[] @relation("EventAttendanceMarker")
  activityLogs             ActivityLog[]      @relation("ActivityLogActor")
  ```

### 3.3 Nouveaux modèles

```prisma
model Event {
  id                   String      @id @default(uuid())
  dahiraId             String      @map("dahira_id")
  title                String
  type                 EventType
  startsAt             DateTime    @map("starts_at")
  endsAt               DateTime?   @map("ends_at")
  location             String?
  description          String?
  status               EventStatus @default(scheduled)
  cancelledAt          DateTime?   @map("cancelled_at")
  cancelledByAccountId String?     @map("cancelled_by_account_id")
  cancellationReason   String?     @map("cancellation_reason")
  createdByAccountId   String      @map("created_by_account_id")
  createdAt            DateTime    @default(now()) @map("created_at")
  updatedAt            DateTime    @updatedAt @map("updated_at")

  dahira       Dahira             @relation(fields: [dahiraId], references: [id], onDelete: Cascade)
  createdBy    Account            @relation("EventCreator", fields: [createdByAccountId], references: [id])
  cancelledBy  Account?           @relation("EventCanceller", fields: [cancelledByAccountId], references: [id])
  participants EventParticipant[]
  collections  Collection[]

  @@index([dahiraId, startsAt])
  @@index([dahiraId, status, startsAt])
  @@index([dahiraId, type, startsAt])
  @@map("events")
}

model EventParticipant {
  id                          String                 @id @default(uuid())
  dahiraId                    String                 @map("dahira_id")
  eventId                     String                 @map("event_id")
  memberId                    String                 @map("member_id")
  rsvpStatus                  EventRsvpStatus?       @map("rsvp_status")
  rsvpUpdatedAt               DateTime?              @map("rsvp_updated_at")
  attendanceStatus            EventAttendanceStatus? @map("attendance_status")
  attendanceMarkedAt          DateTime?              @map("attendance_marked_at")
  attendanceMarkedByAccountId String?                @map("attendance_marked_by_account_id")
  createdAt                   DateTime               @default(now()) @map("created_at")
  updatedAt                   DateTime               @updatedAt @map("updated_at")

  dahira             Dahira   @relation(fields: [dahiraId], references: [id], onDelete: Cascade)
  event              Event    @relation(fields: [eventId], references: [id], onDelete: Cascade)
  member             Member   @relation(fields: [memberId], references: [id], onDelete: Cascade)
  attendanceMarkedBy Account? @relation("EventAttendanceMarker", fields: [attendanceMarkedByAccountId], references: [id])

  @@unique([eventId, memberId])
  @@index([dahiraId, eventId])
  @@index([dahiraId, memberId])
  @@map("event_participants")
}

model ActivityLog {
  id             String           @id @default(uuid())
  dahiraId       String           @map("dahira_id")
  actorAccountId String           @map("actor_account_id")
  category       ActivityCategory
  action         String
  summary        String
  targetType     String?          @map("target_type")
  targetId       String?          @map("target_id")
  metadata       Json?
  createdAt      DateTime         @default(now()) @map("created_at")

  dahira Dahira  @relation(fields: [dahiraId], references: [id], onDelete: Cascade)
  actor  Account @relation("ActivityLogActor", fields: [actorAccountId], references: [id])

  @@index([dahiraId, createdAt])
  @@index([dahiraId, category, createdAt])
  @@index([dahiraId, actorAccountId, createdAt])
  @@map("activity_logs")
}
```

### 3.4 Justification du stockage binaire PostgreSQL (`Bytes`, ≤ 512 Ko) pour logo et photo (Q4)

Le stockage direct en colonne `BYTEA` (`Bytes?`) dans PostgreSQL est retenu délibérément pour le logo de dahira et la photo de membre :

1. **Application 100 % stateless** : aucun fichier sur le système de fichiers du conteneur backend, compatibilité native avec Docker, CI GitHub Actions et redéploiements sans volume persistant dédié ni risque de désynchronisation.
2. **Isolation multi-dahiras garantie en base** : chaque binaire vit dans la ligne `dahiras` ou `members` (portant `dahira_id`), servi uniquement après contrôle de session, d'appartenance à la dahira et de permission ; aucun chemin de fichier exposable ni risque de *path traversal*.
3. **Zéro dépendance externe ni secret tiers** : aucun bucket S3/Cloudflare R2, aucune clé d'accès externe à gérer ou rotationner, conforme aux contraintes v1.
4. **Performance maîtrisée** : limite stricte à **512 Ko** par image et **exclusion systématique** des colonnes `logoBytes` et `photoBytes` de toutes les requêtes `select` de listes (seul le booléen dérivé `logoUpdatedAt !== null` / `photoUpdatedAt !== null` est chargé sur les listes, fiches et exports JSON).

---

## 4. Sécurité images (Q4), Export JSON (Q5) et Journal d'activité

### 4.1 Pipeline sécurisé d'upload et de service d'images (Q4)

#### Réception upload (`express.raw`, zéro dépendance `multer`)
Sur `PUT /api/v1/dahira/logo` et `PUT /api/v1/members/:memberId/photo` :
1. `requireAuth` puis `requireDahiraAccess()` s'exécutent **en premier** (respect strict de `429 → 401 → 403`).
2. `imageUploadMiddleware` vérifie le header `Content-Type` (en ignorant les paramètres `; ...`) : tout type hors `image/png`, `image/jpeg`, `image/webp` — notamment **`image/svg+xml`** — est rejeté immédiatement (`400 INVALID_IMAGE`).
3. `express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '512kb' })` lit le flux binaire brut dans `req.body` (`Buffer`). Tout dépassement (> `512 * 1024` octets) est intercepté localement et converti en `413 IMAGE_TOO_LARGE` (sans impacter le `413 INVALID_CSV` existant de l'import CSV).
4. Côté frontend (`axios`), l'envoi ne nécessite aucune dépendance supplémentaire :
   ```ts
   await httpClient.put('/dahira/logo', file, { headers: { 'Content-Type': file.type } });
   ```
   et côté Supertest en intégration :
   ```ts
   await request(app).put('/api/v1/dahira/logo').set('Content-Type', 'image/png').send(pngBuffer);
   ```

#### Validation binaire stricte par magic bytes (`backend/src/domain/media.ts`)
`validateUploadedImage(buffer, declaredContentType)` applique 5 vérifications cumulatives :
1. `buffer.length > 0` et `buffer.length <= 524_288` (`512 * 1024` octets).
2. **Détection de signature binaire réelle** :
   - **PNG** : 8 octets exacts `89 50 4E 47 0D 0A 1A 0A` + présence du chunk `IHDR` aux octets `12..15` (`49 48 44 52`).
   - **JPEG** : 3 octets `FF D8 FF` suivis d'un marqueur JPEG valide (`E0`..`EF`, `DB`, `C0`..`C2`).
   - **WebP** : `RIFF` (`52 49 46 46`) aux octets `0..3`, taille RIFF cohérente, et `WEBP` (`57 45 42 50`) aux octets `8..11`.
3. **Refus absolu de SVG / HTML / polyglots** : rejet explicite si les octets initiaux contiennent `<svg`, `<?xml`, `<!doctype`, `<html`, `<script` (en ASCII/UTF-8 insensible à la casse) ou ne correspondent pas exactement à l'une des 3 signatures ci-dessus.
4. **Cohérence MIME déclaré ↔ signature réelle** : si un client envoie un JPEG sous `Content-Type: image/png`, la requête est rejetée (`400 INVALID_IMAGE`).
5. Le `mimeType` stocké en base est toujours la valeur canonique déduite des magic bytes (`'image/png' | 'image/jpeg' | 'image/webp'`).

#### Service des images sur routes authentifiées isolées
- `GET /api/v1/dahira/logo` et `GET /api/v1/members/:memberId/photo` répondent avec :
  - `Content-Type: <mimeType canonique>`
  - `X-Content-Type-Options: nosniff`
  - `Content-Disposition: inline`
  - `Cache-Control: private, no-store`
- Dans `app.ts`, `helmet({ crossOriginResourcePolicy: { policy: 'same-site' } })` garantit le chargement sûr des `<img>` authentifiées sur le même site (Vite/Nginx) tout en bloquant toute inclusion cross-site.
- **Carte de membre (`MemberCardDto`)** : expose `hasPhoto`, `photoUpdatedAt`, `dahiraHasLogo`, `dahiraLogoUpdatedAt` (booléens/dates). **Aucune image ni URL ne figure jamais dans `qrPayload`** (invariant Q6 Lot 3 préservé).

### 4.2 Export JSON de sauvegarde sans secret (Q5, RM-22, RM-23)

- Route réservée au Dieuwrigne : `GET /api/v1/dahira/export`.
- En-têtes obligatoires :
  - `Content-Type: application/json; charset=utf-8`
  - `Content-Disposition: attachment; filename="dahira-export-<YYYY-MM-DD>.json"`
  - `Cache-Control: no-store`
- Contenu exporté (100 % scopé `dahiraId`) :
  - `formatVersion: 1`, `exportedAt` (ISO8601),
  - `dahira` (`id, name, city, address, description, status, hasLogo, logoUpdatedAt, createdAt`),
  - `members` (informations membre + `fullName, phone, accountType, isActive, hasPhoto, roles` — **zéro `passwordHash`, zéro `mustChangePassword` secret**),
  - `roles` (rôles et leurs `permissionIds`),
  - `sass` (`config`, `monthlyRates`, `payments` avec `allocations`, `exemptions`),
  - `collections` (avec `eventId`, `participants`, `payments`),
  - `diayante` (`campaigns`, `donations`),
  - `cashEntries` (journal immuable complet avec contre-écritures),
  - `events` (avec `participants` RSVP + présences),
  - `activityLogs` (historique de la dahira).
- **Exclusions structurelles** : tables `Session`, `LoginAttempt`, `LoginBlock`, `RegistrationRateRecord`, colonnes `passwordHash`, `logoBytes`, `photoBytes`.
- **Double verrouillage RM-23** : `select` explicites côté Prisma **+** passe de vérification récursive `assertExportPayloadSafe(payload)` (`domain/dahira-export.ts`) bloquant toute clé interdite avant envoi HTTP.

### 4.3 `ActivityLogRecorder` et traçabilité transverse

`ActivityLogRecorder` (`modules/activity-logs/activity-log.recorder.ts`) expose :
```ts
record(entry: {
  dahiraId: string;
  actorAccountId: string;
  category: ActivityCategory;
  action: string;
  summary: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
}): Promise<void>
```
- **Injection non intrusive** : passé en dépendance optionnelle (`activityLog?: ActivityLogRecorder`) aux services existants (`MembersService`, `MembersImportService`, `RolesService`, `SassService`, `CashService`, `CollectionsWriteService`, `DiayanteService`) et obligatoire aux nouveaux services (`EventsWriteService`, `SettingsService`, `MemberPhotoService`). Ainsi tous les tests unitaires existants des Lots 1–3 continuent de passer sans modification de constructeur.
- **Zéro secret** : `sanitizeActivityMetadata` filtre récursivement toute clé contenant `password`, `hash`, `token`, `secret`, `cookie`. Sur `member.password_reset` ou `member.created`, seul `{ memberId, memberNumber }` est enregistré (jamais le mot de passe temporaire).
- **Actions tracées** :
  - `members` : `member.created`, `member.updated`, `member.status_changed`, `member.password_reset`, `member.csv_imported`, `member.photo_updated`, `member.photo_deleted`
  - `roles` : `role.created`, `role.updated`, `role.deleted`, `role.assignments_updated`
  - `finances` : `sass.config_updated`, `sass.payment_recorded`, `sass.exemption_created`, `cash.entry_recorded`, `cash.entry_cancelled`, `collection.created`, `collection.payment_recorded`, `collection.closed`, `collection.event_linked`, `diayante.campaign_created`, `diayante.campaign_closed`, `diayante.donation_recorded`, `diayante.donation_confirmed`
  - `events` : `event.created`, `event.updated`, `event.cancelled`, `event.participants_updated`, `event.attendance_updated`
  - `settings` : `settings.updated`, `settings.logo_updated`, `settings.logo_deleted`, `settings.export_downloaded`

---

## 5. Contrat d'API REST `/api/v1` — Lot 4

### 5.1 Conventions communes et priorité des contrôles

- Ordre strict inchangé : **`429` → `401` → `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`, `FORBIDDEN`) → `405` → `404` / `400` / `409` / `413`**.
- **Toutes** les routes ci-dessous appliquent `requireAuth`, `requireDahiraAccess()` et `Cache-Control: no-store` (ou `private, no-store` sur `GET /logo` et `GET /:memberId/photo`). Le super admin reçoit systématiquement `403 FORBIDDEN` (RM-18).

### 5.2 Module Événements (`/api/v1/events`)

> **Ordre de déclaration dans `events.routes.ts`** : `GET /me` est déclarée **avant** `GET /:eventId`.

| Méthode et route | Autorisation | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|---|
| `GET /events` | Tout membre actif de dahira | Query facultatives : `period=upcoming\|past\|all`, `status=scheduled\|cancelled`, `type=EventType`, `month=YYYY-MM` (pour la vue calendrier) | `200` : `{ events: [{ id, title, type, startsAt, endsAt, location, description, status, cancelledAt, cancellationReason, myRsvpStatus, myAttendanceStatus, linkedCollectionsCount, ...(si events:manage : { attendanceSummary }) }] }` | `400` (`VALIDATION_ERROR`) ; `401` ; `403` |
| `POST /events` | `events:manage` | `{ title, type, startsAt: ISO8601, endsAt?: ISO8601\|null, location?, description? }` | `201` : `{ event: EventDetailDto }` | `400` (`VALIDATION_ERROR` RM-20 : titre vide, type invalide, `endsAt < startsAt`) ; `401` ; `403` (`FORBIDDEN` RM-04) |
| `GET /events/me` | Tout membre actif de dahira | Query facultative : `period=upcoming\|past\|all` | `200` : `{ events: [{ id, title, type, startsAt, endsAt, location, description, status, cancellationReason, isParticipant, myRsvpStatus, myAttendanceStatus, linkedCollections: [{ id, name, status, dueDate, isMandatory, ...(si finances:manage : { totalCollected, effectiveTargetAmount, progressPercent }) }] }] }` (zéro donnée nominative d'autrui RM-05) | `400` ; `401` ; `403` |
| `GET /events/:eventId` | Tout membre actif de dahira (filtré par permissions) | — | `200` : `{ event: { id, title, type, startsAt, endsAt, location, description, status, cancelledAt, cancellationReason, myRsvpStatus, myAttendanceStatus, linkedCollections: [{ id, name, status, dueDate, isMandatory, ...(si finances:manage : { totalCollected, effectiveTargetAmount, progressPercent }) }], ...(si events:manage : { attendanceSummary, participants: [{ memberId, fullName, memberNumber, memberStatus, rsvpStatus, rsvpUpdatedAt, attendanceStatus, attendanceMarkedAt }] }) } }` | `400` (UUID invalide) ; `401` ; `403` ; `404` (`NOT_FOUND` RM-15) |
| `GET /events/:eventId/participants` | `events:manage` | — | `200` : `{ eventId, attendanceSummary, participants: [...] }` (feuille nominative strictement réservée à `events:manage`) | `400` ; `401` ; `403` (`FORBIDDEN` RM-04/RM-05 avant DB) ; `404` (`NOT_FOUND` RM-15) |
| `PATCH /events/:eventId` | `events:manage` | `{ title?, type?, startsAt?, endsAt?, location?, description? }` | `200` : `{ event: EventDetailDto }` | `400` (`VALIDATION_ERROR` RM-20) ; `401` ; `403` ; `404` (RM-15) ; `409` (`EVENT_CANCELLED` RM-21) |
| `POST /events/:eventId/cancel` | `events:manage` | `{ reason: string }` (obligatoire non vide, Q1) | `200` : `{ event: EventDetailDto }` (passe `status = 'cancelled'`, conserve intactes les collectes liées et la caisse) | `400` (`VALIDATION_ERROR` si motif vide) ; `401` ; `403` ; `404` (RM-15) ; `409` (`EVENT_ALREADY_CANCELLED` RM-21) |
| `PUT /events/:eventId/participants` | `events:manage` | `{ mode: 'all_active' }` **ou** `{ mode: 'selected', memberIds: uuid[] }` | `200` : `{ eventId, attendanceSummary, participants }` (ne supprime jamais les présences déjà pointées d'un membre historique `disabled` ; ajoute les actifs sans écraser les `rsvpStatus`/`attendanceStatus` existants) | `400` (`VALIDATION_ERROR`, `MEMBER_DISABLED` RM-13) ; `401` ; `403` ; `404` (RM-15 événement ou membre hors dahira) ; `409` (`EVENT_CANCELLED` RM-21) |
| `PUT /events/:eventId/attendance` | `events:manage` | `{ entries: [{ memberId: uuid, status: 'present'\|'absent'\|'excused' }] }` (1..500 entrées) | `200` : `{ eventId, attendanceSummary, participants }` (met à jour uniquement `attendanceStatus`/`attendanceMarkedAt`/`attendanceMarkedByAccountId`, préserve `rsvpStatus` Q2) | `400` (`VALIDATION_ERROR`, `MEMBER_DISABLED` RM-13) ; `401` ; `403` ; `404` (RM-15) ; `409` (`EVENT_CANCELLED` RM-21) |
| `PUT /events/:eventId/rsvp` | Tout membre actif de dahira (**Q2**) | `{ status: 'going'\|'not_going'\|'maybe' }` | `200` : `{ eventId, memberId, rsvpStatus, rsvpUpdatedAt, attendanceStatus }` (`memberId` forcé à `req.auth.memberId`, ne modifie jamais `attendanceStatus`) | `400` (`VALIDATION_ERROR`) ; `401` ; `403` ; `404` (RM-15) ; `409` (`EVENT_CANCELLED` RM-21) |

### 5.3 Extension Module Collectes (`/api/v1/collections`)

| Méthode et route | Autorisation | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|---|
| `POST /collections` *(étendu)* | `finances:manage` | Ajout du champ optionnel `eventId?: uuid \| null` | `201` : `{ collection: CollectionSummaryDto + { event: { id, title, type, status, startsAt } \| null } }` | `400` ; `403` ; `404` (RM-15 si `eventId` hors dahira) ; `409` (`EVENT_CANCELLED` RM-21 si l'événement est annulé) |
| `PATCH /collections/:collectionId/event` | `finances:manage` | `{ eventId: uuid \| null }` (`null` pour détacher) | `200` : `{ collection: CollectionSummaryDto + { event } }` | `400` (UUID invalide) ; `401` ; `403` (`FORBIDDEN` RM-04) ; `404` (`NOT_FOUND` RM-15 collecte ou événement hors dahira) ; `409` (`COLLECTION_CLOSED` RM-12 si collecte clôturée, `EVENT_CANCELLED` RM-21 si rattachement à un événement annulé) |

> Les réponses de `GET /collections`, `GET /collections/:collectionId` et `GET /collections/me` incluent désormais `event: { id, title, type, status, startsAt } | null` afin d'afficher la mention « Événement annulé » (Q1) sans jamais bloquer ni altérer une collecte ou la caisse.

### 5.4 Module Tableau de bord (`/api/v1/dashboard`)

| Méthode et route | Autorisation | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|---|
| `GET /dashboard` | Dieuwrigne ou tout délégué ayant `permissions.length > 0` | — | `200`, `Cache-Control: no-store` : `{ generatedAt, dahira: { id, name, city, hasLogo, logoUpdatedAt }, ...(si members:manage : { members: { activeCount, disabledCount, totalCount } }), ...(si finances:manage : { finances: { cashBalance, currentMonth, sassConfigured, sassPaymentRatePercent, sassPaidMembersCount, sassExpectedMembersCount, sassLateMembersCount, openCollectionsCount } }), events: { nextEvent, upcomingThisMonthCount, upcomingNext7DaysCount }, alertsCount, alerts: [{ id, type: 'sass_late'\|'collection_due_soon'\|'upcoming_event', severity: 'warning'\|'info', title, message, actionPath, entityId?, dueDate?, startsAt?, count? }] }` | `401` ; `403` (`FORBIDDEN` RM-04 pour Membre simple sans permission ou Super admin RM-18) |

### 5.5 Module Paramètres, Logo & Export (`/api/v1/dahira`)

| Méthode et route | Autorisation | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|---|
| `GET /dahira/settings` | Dieuwrigne uniquement (RM-22) | — | `200`, `Cache-Control: no-store` : `{ settings: { id, name, city, address, description, hasLogo, logoUpdatedAt, createdAt, updatedAt } }` | `401` ; `403` (`FORBIDDEN` RM-22) |
| `PATCH /dahira/settings` | Dieuwrigne uniquement (RM-22) | `{ name?, city?, address?, description? }` | `200`, `Cache-Control: no-store` : `{ settings }` (+ entrée journal `settings.updated`) | `400` (`VALIDATION_ERROR` si nom ou ville vide) ; `401` ; `403` (`FORBIDDEN` RM-22) |
| `PUT /dahira/logo` | Dieuwrigne uniquement (RM-22) | Binaire brut (`Content-Type: image/png\|image/jpeg\|image/webp`, `≤ 512 Ko`) | `200`, `Cache-Control: no-store` : `{ hasLogo: true, logoMimeType, logoUpdatedAt }` (+ journal `settings.logo_updated`) | `400` (`INVALID_IMAGE` magic bytes/SVG/MIME invalide) ; `401` ; `403` (RM-22) ; `413` (`IMAGE_TOO_LARGE` > 512 Ko) |
| `DELETE /dahira/logo` | Dieuwrigne uniquement (RM-22) | — | `200`, `Cache-Control: no-store` : `{ hasLogo: false, logoUpdatedAt: null }` (+ journal `settings.logo_deleted`) | `401` ; `403` (RM-22) |
| `GET /dahira/logo` | Tout membre actif de la dahira | — | `200`, binaire image avec `Content-Type`, `X-Content-Type-Options: nosniff`, `Content-Disposition: inline`, `Cache-Control: private, no-store` | `401` ; `403` ; `404` (`NOT_FOUND` si aucun logo enregistré) |
| `GET /dahira/export` | Dieuwrigne uniquement (RM-22) | — | `200`, `Content-Type: application/json; charset=utf-8`, `Content-Disposition: attachment; filename="dahira-export-<YYYY-MM-DD>.json"`, `Cache-Control: no-store` — sauvegarde JSON complète **zéro secret** (RM-23) (+ journal `settings.export_downloaded`) | `401` ; `403` (`FORBIDDEN` RM-22) |

> **Extension non destructive de `GET /api/v1/auth/me`** : l'objet `dahira` inclut `hasLogo: boolean` et `logoUpdatedAt: string | null` afin d'afficher immédiatement le logo personnalisé dans `AppShell` sans requête supplémentaire inutile si aucun logo n'existe.

### 5.6 Extension Photos Membres (`/api/v1/members`)

| Méthode et route | Autorisation | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|---|
| `PUT /members/:memberId/photo` | `members:manage` (+ RM-06 : seul le Dieuwrigne modifie sa propre photo) | Binaire brut (`Content-Type: image/png\|image/jpeg\|image/webp`, `≤ 512 Ko`) | `200`, `Cache-Control: no-store` : `{ memberId, hasPhoto: true, photoMimeType, photoUpdatedAt }` (+ journal `member.photo_updated`) | `400` (`VALIDATION_ERROR`, `INVALID_IMAGE`) ; `401` ; `403` (RM-04/RM-06) ; `404` (RM-15) ; `413` (`IMAGE_TOO_LARGE`) |
| `DELETE /members/:memberId/photo` | `members:manage` (+ RM-06) | — | `200`, `Cache-Control: no-store` : `{ memberId, hasPhoto: false, photoUpdatedAt: null }` (+ journal `member.photo_deleted`) | `400` ; `401` ; `403` ; `404` (RM-15) |
| `GET /members/:memberId/photo` | `members:manage` **ou** `actor.memberId === memberId` (vérifié **avant** DB) | — | `200`, binaire image avec `Content-Type`, `X-Content-Type-Options: nosniff`, `Content-Disposition: inline`, `Cache-Control: private, no-store` | `400` ; `401` ; `403` (`FORBIDDEN` RM-04/RM-05 avant DB) ; `404` (`NOT_FOUND` RM-15 ou pas de photo) |

> `MemberDto` (`/members`, `/members/me`, `/members/:id`) ajoute `hasPhoto` et `photoUpdatedAt`. `MemberCardDto` (`/members/me/card`, `/members/:id/card`) ajoute `memberId`, `hasPhoto`, `photoUpdatedAt`, `dahiraHasLogo`, `dahiraLogoUpdatedAt` sans jamais modifier `qrPayload`.

### 5.7 Module Journal d'activité (`/api/v1/activity-logs`)

| Méthode et route | Autorisation | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|---|
| `GET /activity-logs` | Dieuwrigne uniquement (RM-22) | Query facultatives : `category=members\|roles\|finances\|events\|settings`, `actorAccountId=uuid`, `from=YYYY-MM-DD\|ISO8601`, `to=YYYY-MM-DD\|ISO8601`, `limit=1..200` (défaut `50`), `offset>=0` (défaut `0`) | `200`, `Cache-Control: no-store` : `{ total, limit, offset, items: [{ id, category, action, summary, targetType, targetId, metadata, actor: { id, fullName, accountType }, createdAt }] }` | `400` (`VALIDATION_ERROR` filtre invalide) ; `401` ; `403` (`FORBIDDEN` RM-22) |

---

## 6. Architecture Frontend Lot 4 (`< 300 lignes/fichier`, mobile-friendly, modales à la demande)

### 6.1 Découpage des modules et pages (`frontend/src/features/`)

| Feature | Fichiers (< 300 lignes chacun) | Rôle UI |
|---|---|---|
| **Tableau de bord & Alertes (`features/dashboard/`)** | `api.ts`, `hooks/useDashboard.ts`, `lib/whatsapp.ts` (`buildWhatsAppShareUrl` pur côté client, zéro API tierce), `pages/DashboardPage.tsx`, `components/DashboardStatCards.tsx`, `components/DashboardAlertsSection.tsx`, `components/AlertsBellPopover.tsx` | Route `/dashboard` (Dieuwrigne et tout délégué ≥ 1 permission) : cartes conditionnelles par permission (Membres, Finances, Prochain événement), section alertes actionnables + bouton de partage/rappel **WhatsApp** pré-rédigé (`https://wa.me/?text=...`, `rel="noopener noreferrer"`). Cloche `AlertsBellPopover` dans l'en-tête `AppShell` avec pastille compteur. |
| **Événements (`features/events/`)** | `api.ts`, `hooks/useEvents.ts`, `pages/EventsPage.tsx`, `components/EventsListView.tsx`, `components/EventsCalendarView.tsx` (grille mensuelle responsive), `components/EventFormModal.tsx` (création/édition), `components/CancelEventModal.tsx` (annulation motivée), `components/EventDetailModal.tsx` (détail + collectes liées filtrées + onglet participants & pointage présences `present`/`absent`/`excused`), `components/MyEventsTab.tsx` (onglet `/my-space` avec sélecteur RSVP `going`/`maybe`/`not_going` et badge de présence officielle) | Route `/events` (accessible en consultation à tous les profils dahira, actions de gestion visibles uniquement si `events:manage`) + onglet **Événements** dans `/my-space`. |
| **Paramètres, Logo, Export & Journal (`features/settings/`)** | `api.ts`, `hooks/useSettings.ts`, `pages/SettingsPage.tsx`, `components/DahiraInfoForm.tsx`, `components/DahiraLogoUploader.tsx` (validation client MIME/512 Ko + prévisualisation + upload binaire `PUT /dahira/logo` + suppression), `components/DahiraBackupSection.tsx` (téléchargement Blob JSON `/dahira/export`), `components/ActivityLogSection.tsx` (filtres catégorie/auteur/dates + pagination) | Route `/settings` réservée exclusivement au **Dieuwrigne** : 3 onglets clairs (**Informations & Logo**, **Sauvegarde JSON**, **Journal d'activité**). |
| **Photos membres & Carte (`features/members/`)** | `components/MemberPhotoUploader.tsx` (~140 lignes), extension légère `MemberDetailPanel.tsx` & `MemberCardVisual.tsx` | Upload/suppression photo membre (PNG/JPEG/WebP ≤ 512 Ko) depuis `MemberDetailPanel` (`members:manage`) ; affichage de `/api/v1/members/:id/photo?v=<photoUpdatedAt>` sur la fiche et `MemberCardVisual` (avec fallback initiales si `hasPhoto === false`), et logo `/api/v1/dahira/logo?v=<logoUpdatedAt>` dans `AppShell` et `MemberCardVisual` (avec fallback `/logo-dahira-bi.png`). |
| **Lien Collecte ↔ Événement (`features/collections/`)** | Extension légère `CreateCollectionModal.tsx` et `CollectionDetailPanel.tsx` | Sélecteur facultatif d'événement actif lors de la création ou sur le détail d'une collecte ouverte (`PATCH /collections/:id/event`), badge « Événement annulé » conservant la collecte intacte (Q1). |

### 6.2 Navigation responsive et impact Q6 sur la non-régression

#### Évolution de `frontend/src/App.tsx` et `frontend/src/components/AppShell.tsx`
- **Nouvelles permissions / drapeaux dans `App.tsx`** :
  ```ts
  const isDieuwrigne = account.accountType === 'dieuwrigne';
  const canManageMembers = permissions.includes('members:manage');
  const canManageFinances = permissions.includes('finances:manage');
  const canManageEvents = permissions.includes('events:manage');
  const canAccessDashboard = isDieuwrigne || permissions.length > 0;
  const defaultRoute = canAccessDashboard ? '/dashboard' : '/my-space';
  const badge = isDieuwrigne ? 'Dieuwrigne' : permissions.length > 0 ? 'Délégué' : 'Membre';
  ```
- **Nouvelles routes déclarées dans `App.tsx`** :
  - `/dashboard` (si `canAccessDashboard`)
  - `/events` (accessible à tout membre actif authentifié ; `canManageEvents` et `canManageFinances` passés en props pour les actions et montants)
  - `/settings` (si `isDieuwrigne`)
- **Logo personnalisé & cloche d'alertes dans `AppShell.tsx`** :
  - Affiche `<img src="/api/v1/dahira/logo?v=..." />` dans la barre latérale si `dahira.hasLogo`, sinon `/logo-dahira-bi.png`.
  - Affiche `AlertsBellPopover` dans l'en-tête uniquement si `canAccessDashboard`.
  - **Barre mobile** : conserve des cibles tactiles `>= 44px` avec défilement horizontal propre (ou 4 entrées prioritaires + tiroir « Plus ») et `print:hidden` inchangé.

#### Impact Q6 sur la non-régression (à vérifier impérativement par `developer-agent` et `qa-agent`)
- Avant le Lot 4, la connexion d'un Dieuwrigne ou d'un Secrétaire redirigeait vers `/members`, et celle d'un Trésorier vers `/sass`.
- Avec **Q6 Option A**, la connexion de **tout responsable** (Dieuwrigne, Adjoint, Trésorier, Secrétaire, Resp. culturel, rôle personnalisé avec ≥ 1 permission) redirige désormais vers **`/dashboard`**, tandis que le Membre simple reste redirigé vers **`/my-space`**.
- **Conséquence sur les suites existantes** :
  1. Les tests unitaires/UI frontend (`frontend/src/**/*.test.tsx`) et les scénarios E2E Playwright des Lots 1, 2 et 3 qui testent la connexion d'un Dieuwrigne/Trésorier/Secrétaire et vérifient immédiatement l'URL `/members` ou `/sass` devront soit vérifier `/dashboard` en sortie de login puis cliquer sur l'entrée de navigation dédiée, soit naviguer explicitement après connexion.
  2. Aucun test existant ne doit être supprimé ni affaibli ; l'ensemble des suites Lots 1, 2 et 3 (unitaires, intégration et E2E) doit rester 100 % vert à la clôture du Lot 4 (`AGENTS.md`).

---

## 7. Tableau de vérification croisée RM / Contrat d'API (Lot 4)

| RM | Règle métier | Cas valides et codes HTTP | Cas invalides et codes HTTP / applicatifs | Garantie architecture & DB |
|---|---|---|---|---|
| **RM-03** | Changement obligatoire du mot de passe temporaire | Changement via `/auth/password/change` → `204`, puis accès routes Lot 4 → `200`/`201` | Appel `/events*`, `/dashboard`, `/dahira/*`, `/members/:id/photo`, `/activity-logs` avant changement → `403` (`PASSWORD_CHANGE_REQUIRED`) | `requireDahiraAccess()` sur tous les routeurs Lot 4 |
| **RM-04** | Permissions vérifiées côté serveur (`events:manage`, `finances:manage`, `members:manage`) | Secrétaire/`events:manage` sur écriture événements & présences → `200`/`201` ; Trésorier/`finances:manage` sur `PATCH /collections/:id/event` → `200` ; `members:manage` sur `PUT /members/:id/photo` → `200` | Trésorier ou Membre créant/modifiant/annulant un événement ou pointant une présence → `403` ; Secrétaire rattachant une collecte → `403` ; Membre simple sur `/dashboard` → `403` | `assertHasPermission` / `assertCanAccessDashboard` côté serveur |
| **RM-05** | Un membre simple ne voit que ses propres présences et sa propre photo | `GET /events/me`, `GET /events/:id` (sans liste nominative), `PUT /events/:id/rsvp`, `GET /members/{propreId}/photo` → `200` | `GET /events/:id/participants` sans `events:manage` → `403` ; `GET /members/{autreId}/photo` sans `members:manage` → `403` | Vérifié **avant** DB + scoping strict `req.auth.memberId` |
| **RM-09** | Immuabilité comptable de la caisse | Annulation d'un événement lié à une collecte ayant des paiements → `200`, collecte et `cash_entries` inchangées | Aucun endpoint d'import destructif ni de modification/suppression de caisse introduit au Lot 4 | `Collection.eventId` nullable `onDelete: SetNull`, zéro mutation `cash_entries` |
| **RM-13** | Membre `disabled` bloqué sur les événements | Ajout/pointage de membres `active` → `200` ; présences historiques d'un membre passé `disabled` restent lisibles | Ajout (`PUT /events/:id/participants`) ou pointage (`PUT /events/:id/attendance`) d'un membre `disabled` → `400` (`MEMBER_DISABLED`) | Vérifié en transaction côté serveur |
| **RM-15** | Isolation stricte multi-dahiras | Lecture/action sur les ressources de sa propre dahira → `200`/`201` | Accès/action sur un événement, participants, photo d'un membre d'une autre dahira ou rattachement collecte ↔ événement d'une autre dahira → `404` (`NOT_FOUND`) ; export/journal/logo toujours scopés `actor.dahiraId` | Scoping systématique `where: { id, dahiraId: actor.dahiraId }` |
| **RM-16** | Dahira suspendue bloquée | Opérations sur dahira `active` → `200`/`201` | Toute route Lot 4 d'une dahira `suspended` → `403` (`DAHIRA_SUSPENDED`) | `requireDahiraAccess()` |
| **RM-18** | Super admin isolé des données métier | — | Toute route `/events*`, `/dashboard`, `/dahira/*`, `/members/:id/photo`, `/activity-logs` appelée par super admin → `403` (`FORBIDDEN`) | `requireDahiraAccess()` |
| **RM-20** | Validation titre, type (6 valeurs) et dates d'événement | Titre non vide, type parmi `reunion\|gamou\|magal\|ziar\|xassida\|autre`, `endsAt >= startsAt` → `201`/`200` | Titre vide, type inconnu ou `endsAt < startsAt` → `400` (`VALIDATION_ERROR`) | `domain/events.ts` |
| **RM-21** | Événement annulé figé, collecte liée préservée | Annulation motivée d'un événement `scheduled` → `200` ; collecte liée affiche `event.status === 'cancelled'` intacte | Modification, seconde annulation, ajout participant, pointage, RSVP ou nouveau rattachement de collecte sur événement `cancelled` → `409` (`EVENT_CANCELLED` / `EVENT_ALREADY_CANCELLED`) | `assertEventScheduled` + contrôle en transaction |
| **RM-22** | Prérogatives exclusives du Dieuwrigne | Dieuwrigne sur `GET/PATCH /dahira/settings`, `PUT/DELETE /dahira/logo`, `GET /dahira/export`, `GET /activity-logs` → `200` | Adjoint, Trésorier, Secrétaire, Resp. culturel, rôle personnalisé ou Membre sur ces routes → `403` (`FORBIDDEN`) | `assertIsDieuwrigne(actor.accountType)` |
| **RM-23** | Export JSON sans secret + `Cache-Control: no-store` | `GET /dahira/export` par Dieuwrigne → `200`, `Cache-Control: no-store`, zéro `passwordHash`/secret/session | Rejet interne garanti si un champ interdit tente de fuiter ; accès non-Dieuwrigne → `403` | `select` explicites Prisma + `assertExportPayloadSafe` |
| **RM-24** | Tableau de bord et alertes filtrés par permissions | Dieuwrigne/Adjoint : tout ; Trésorier : finances + agenda ; Secrétaire : membres + agenda ; Resp. culturel : agenda seul → `200` | Secrétaire appelant `/dashboard` : aucune clé `finances` ni alerte financière ; Trésorier : aucune clé `members` ; Membre simple → `403` (`FORBIDDEN`) | Requêtes conditionnelles + `buildDashboardPayload` / `buildDashboardAlerts` |
| **Q4 (Images)** | Upload sécurisé PNG/JPEG/WebP ≤ 512 Ko sans SVG | PNG/JPEG/WebP valide ≤ 512 Ko → `200`, servi sur route authentifiée avec `nosniff` + `private, no-store` | SVG (`image/svg+xml` ou contenu `<svg>`), MIME usurpé ou fichier corrompu → `400` (`INVALID_IMAGE`) ; fichier > 512 Ko → `413` (`IMAGE_TOO_LARGE`) | `image-upload.middleware.ts` + `domain/media.ts` (magic bytes) |
