# Architecture technique — Lot 3 : Collectes, Diayante, rapports financiers mensuels et cartes de membre

## 1. Statut et principes directeurs

> **Statut :** Validé par décision humaine à **G2-Lot3** le 2026-12-31.

Ce document définit l'architecture technique du **Lot 3** (jalon **G2-Lot3**), dans la continuité exacte des Lots 1 et 2 ([04-architecture.md](04-architecture.md), [07-lot2-architecture.md](07-lot2-architecture.md)) et des six arbitrages produit validés à **G1-Lot3 le 2026-12-31** ([08-lot3-backlog-po.md](08-lot3-backlog-po.md) — Q1 à Q6).

Principes structurants du Lot 3 :

- **Architecture 4 couches (`Présentation → Application → Domaine → Infrastructure`)** : toute la logique métier (progression de collecte, machine à états Diayante, calcul et égalité comptable du rapport mensuel, neutralisation CSV, construction du payload QR non sensible) réside dans `backend/src/domain/` sans aucune dépendance Express ni Prisma, afin d'être développée et vérifiée en **TDD** avant tout code applicatif.
- **Découpage modulaire strict `< 300 lignes` par fichier (`AGENTS.md`)** : aucun nouveau fichier de code ou de test (`*.ts`, `*.tsx`, `*.mjs`) ne dépasse **300 lignes**. Chaque module backend, composant frontend et suite de tests est découpé en sous-unités cohérentes (lecture/écriture, domaine pur, modales dédiées, scénarios ciblés).
- **Permissions et calculs d'argent exclusivement côté serveur** : aucun montant collecté, pourcentage d'avancement, statut de participant, solde d'ouverture/clôture ou droit d'accès ne fait confiance au client.
- **Entiers FCFA strictement positifs (RM-07)** : tous les montants sont des `INT4` PostgreSQL (`1 .. 2_147_483_647`), validés par `domain/money.ts`.
- **Immuabilité de caisse et annulation couplée unifiée (RM-09, RM-10, Q4)** : les écritures de caisse `collection` et `diayante` partagent le même journal immuable `cash_entries` (aucun `update`/`delete`, `405` sur `PUT|PATCH|DELETE`). Toute annulation passe exclusivement par `POST /api/v1/cash/entries/:entryId/cancel` sous verrou PostgreSQL, annulant atomiquement `SassPayment`, `CollectionPayment` ou `DiayanteDonation` selon le lien de l'écriture.
- **Confidentialité & en-têtes `Cache-Control: no-store`** : toutes les routes financières (`/collections/*`, `/diayante/*`, `/cash/*`) et les routes de cartes de membre (`/members/me/card`, `/members/:memberId/card`) portent `Cache-Control: no-store`. Le QR code est généré **localement côté client en SVG** (zéro appel réseau externe) et ne contient aucune donnée sensible (Q6).
- **Référentiel temporel métier** : les périodes mensuelles `YYYY-MM` et dates du jour sont évaluées sur le fuseau `Africa/Dakar` (UTC+0 permanent).

---

## 2. Découpage modulaire strict (`< 300 lignes/fichier`)

### 2.1 Domaine pur (`backend/src/domain/`, zéro Express / zéro Prisma)

| Fichier | Lignes cibles | Responsabilité pure |
|---|---:|---|
| `backend/src/domain/collections.ts` | ~180 | Validation création collecte (Q2 : `targetAmount` et/ou `amountPerMember` entiers > 0 RM-07, `scope`), calcul `effectiveTargetAmount`, progression (`totalCollected`, `remainingAmount`, `progressPercent`), statut participant (`paid` \| `partial` \| `unpaid`), séparation `disabled`, garde clôture définitive RM-12 / Q3 (`assertCollectionOpenForPayment`, `assertCollectionCanClose`). |
| `backend/src/domain/diayante.ts` | ~160 | Machine à états `pending` \| `confirmed` \| `cancelled`, validation campagne/cause libre (`resolveDiayanteCause`), gardes Q1 (`assertCampaignOpen`, `assertDonationCanBeConfirmed`), calcul cumul personnel et totaux campagne (`confirmedTotal`, `pendingTotal`). |
| `backend/src/domain/financial-report.ts` | ~200 | Calcul pur du rapport mensuel (`computeMonthlyFinancialReport`) : `openingBalance`, `entriesByType` (`sassMonthly`, `collection`, `diayante`, `manualIn`), `totalIn`, `expensesByCategory`, `totalOut`, `cancellations` (`count`, `totalReversedIn`, `totalReversedOut`, `netImpact`, `items`), `netVariation`, `closingBalance` + assertion d'égalité comptable ; générateur CSV sûr (`formatMonthlyReportCsv`) avec neutralisation anti-formules (`=`, `+`, `-`, `@`, `\t`, `\r`). |
| `backend/src/domain/member-card.ts` | ~80 | Validation d'émission de carte (rejet `disabled` → `400 MEMBER_DISABLED` Q6) et construction du payload QR déterministe non sensible (`buildMemberCardQrPayload`, `assertQrPayloadSafe`). |
| `backend/src/domain/cash.ts` *(étendu)* | ~190 | Extension de `CashEntryType` (`collection`, `diayante`) et de `ActiveCashTotals` (`collectionIn`, `diayanteIn`, `totalIn = sassMonthlyIn + collectionIn + diayanteIn + manualIn`). |
| `backend/src/domain/access-control.ts` *(étendu)* | ~230 | Ajout des `ErrorCode` Lot 3 (`COLLECTION_CLOSED`, `COLLECTION_ALREADY_CLOSED`, `MEMBER_NOT_IN_COLLECTION`, `CAMPAIGN_CLOSED`, `CAMPAIGN_ALREADY_CLOSED`, `ALREADY_CONFIRMED`) et de `assertCanReadMemberCard`. |

### 2.2 Infrastructure transverse et modules backend (`backend/src/`)

Pour respecter `< 300 lignes/fichier` partout (y compris sur le module `cash` existant dont `prisma-cash.repository.ts` atteint 349 lignes au Lot 2), le verrou financier et le mappage de caisse sont factorisés et les dépôts volumineux sont séparés en lecture/écriture :

| Module | Fichiers | Lignes cibles | Rôle |
|---|---|---:|---|
| **Transverse** | `infrastructure/finance-lock.ts` | ~45 | `lockDahiraFinance(tx, dahiraId)` (`pg_advisory_xact_lock`) et `computeDahiraBalanceTx(tx, dahiraId)` partagés par `cash`, `sass`, `collections`, `diayante`. |
| **Collectes (`modules/collections/`)** | `collections.repository.ts` | ~110 | Interfaces DTO + contrat `CollectionsRepository`. |
| | `prisma-collections-read.repository.ts` | ~190 | Lecture liste, détail (avec résolution des participants `all_active`/`selected`), et vue membre `listForMember`. |
| | `prisma-collections-write.repository.ts` | ~200 | Création collecte, paiement atomique (`CollectionPayment` + `CashEntry` sous verrou), clôture définitive avec snapshot des participants. |
| | `prisma-collections.repository.ts` | ~60 | Façade implémentant `CollectionsRepository` par délégation aux dépôts lecture/écriture. |
| | `collections.service.ts` | ~180 | Contrôle `finances:manage`, validation Zod/domaine, orchestration lecture/écriture et `/collections/me`. |
| | `collections.routes.ts` | ~130 | Routeur Express `/api/v1/collections` avec `Cache-Control: no-store`, `requireAuth`, `requireDahiraAccess()`. |
| **Diayante (`modules/diayante/`)** | `diayante.repository.ts` | ~120 | Interfaces DTO + contrat `DiayanteRepository`. |
| | `prisma-diayante-read.repository.ts` | ~170 | Liste campagnes (avec agrégats réservés aux gestionnaires), liste globale dons filtrée, vue personnelle `listForMember`. |
| | `prisma-diayante-write.repository.ts` | ~220 | Création/clôture campagne, déclaration `pending` (sans caisse), confirmation atomique (`DiayanteDonation` + `CashEntry` sous verrou), saisie directe main propre. |
| | `prisma-diayante.repository.ts` | ~60 | Façade implémentant `DiayanteRepository`. |
| | `diayante.service.ts` | ~210 | Contrôles `finances:manage` vs membre actif, validation campagne/cause libre, délégation domaine & dépôt. |
| | `diayante.routes.ts` | ~150 | Routeur Express `/api/v1/diayante` avec `Cache-Control: no-store`, `requireAuth`, `requireDahiraAccess()`. |
| **Caisse & Rapports (`modules/cash/`)** | `cash-entry-mapper.ts` | ~60 | `CASH_ENTRY_INCLUDE` et `mapCashEntry` enrichis avec `collectionPaymentId` et `diayanteDonationId`. |
| | `prisma-cash-report.repository.ts` | ~110 | Requêtes lecture pour le rapport mensuel (métadonnées dahira, solde d'ouverture `< monthStart`, écritures du mois `[monthStart, monthEndExclusive)` avec libellé/référence d'origine sur les contre-écritures). |
| | `cash-report.service.ts` | ~110 | Vérification `finances:manage`, validation `YYYY-MM`, appel `computeMonthlyFinancialReport` et `formatMonthlyReportCsv`. |
| | `cash-report.routes.ts` | ~60 | Sous-routeur monté dans `cash.routes.ts` : `GET /reports/monthly` et `GET /reports/monthly/export` (`text/csv`, `no-store`). |
| | `prisma-cash.repository.ts` *(allégé)* | ~260 | Utilise `finance-lock.ts` et `cash-entry-mapper.ts` ; `cancelEntry` annule atomiquement `sassPayment` OU `collectionPayment` OU `diayanteDonation` (Q4). |
| **Cartes membre (`modules/members/`)** | `member-card.service.ts` | ~90 | `getMyCard(actor)` et `getMemberCard(actor, memberId)` avec `assertCanReadMemberCard` avant DB, `404` RM-15 et `400 MEMBER_DISABLED` Q6. |
| | `members.routes.ts` *(étendu)* | ~210 | Ajout `GET /me/card` (déclarée **avant** `/:memberId`) et `GET /:memberId/card` avec `Cache-Control: no-store`. |
| **Composition Root** | `backend/src/app.ts` | ~100 | Câblage de `CollectionsService`, `DiayanteService`, `CashReportService`, `MemberCardService` et montage `/api/v1/collections` et `/api/v1/diayante`. |

### 2.3 Découpage des suites de tests (`< 300 lignes/fichier`)

- **Tests unitaires purs (`backend/tests/unit/`)** :
  - `collections.unit.test.ts` (~220 lignes)
  - `diayante.unit.test.ts` (~180 lignes)
  - `financial-report.unit.test.ts` (~240 lignes : inclut égalité comptable, annulations intra-mois et inter-mois, et vecteurs d'injection CSV `=`, `+`, `-`, `@`)
  - `member-card.unit.test.ts` (~120 lignes : payload QR strictement sans données sensibles, refus `disabled`)
- **Tests d'intégration PostgreSQL (`backend/tests/integration/`)** :
  - `collections.integration.test.ts` (~260 lignes : CRUD, paiements, progression, `/collections/me`, RM-07/08/12/13)
  - `collections-concurrency.integration.test.ts` (~160 lignes : `Promise.all` paiement vs clôture RM-12 + annulation couplée Q4)
  - `diayante.integration.test.ts` (~260 lignes : campagnes, déclaration `pending`, confirmation + concurrence double confirmation, saisie directe, `/diayante/me`, annulation couplée Q4)
  - `cash-reports.integration.test.ts` (~240 lignes : rapport mensuel multi-sources, égalité comptable, annulation inter-mois, export CSV anti-injection, synthèse `/cash/summary`)
  - `member-cards.integration.test.ts` (~180 lignes : `/members/me/card`, `/members/:id/card`, RM-04/05/15, `disabled` → `400`, `no-store`, payload QR non sensible)
  - `lot3-isolation-rbac.integration.test.ts` (~240 lignes : RM-03, RM-04, RM-05, RM-15 multi-dahiras, RM-16 dahira suspendue, RM-18 super admin sur l'ensemble des routes Lot 3)

---

## 3. Extension du schéma Prisma (`backend/prisma/schema.prisma`)

### 3.1 Enums étendus et nouveaux

```prisma
enum CashEntryType {
  sass_monthly
  collection
  diayante
  manual_in
  expense
  reversal
}

enum CollectionScope {
  all_active
  selected
}

enum CollectionStatus {
  open
  closed
}

enum CollectionPaymentStatus {
  active
  cancelled
}

enum DiayanteCampaignStatus {
  open
  closed
}

enum DiayanteStatus {
  pending
  confirmed
  cancelled
}
```

### 3.2 Nouveaux modèles et relations inverses

Les modèles existants `Dahira`, `Account`, `Member` et `CashEntry` reçoivent uniquement leurs relations inverses (aucune rupture ascendante sur les Lots 1 et 2).

```prisma
model Collection {
  id                 String                  @id @default(uuid())
  dahiraId           String                  @map("dahira_id")
  name               String
  description        String?
  targetAmount       Int?                    @map("target_amount")
  amountPerMember    Int?                    @map("amount_per_member")
  dueDate            DateTime?               @map("due_date")
  isMandatory        Boolean                 @default(false) @map("is_mandatory")
  scope              CollectionScope         @default(all_active)
  status             CollectionStatus        @default(open)
  closedAt           DateTime?               @map("closed_at")
  closedByAccountId  String?                 @map("closed_by_account_id")
  createdByAccountId String                  @map("created_by_account_id")
  createdAt          DateTime                @default(now()) @map("created_at")

  dahira       Dahira                  @relation(fields: [dahiraId], references: [id], onDelete: Cascade)
  createdBy    Account                 @relation("CollectionCreator", fields: [createdByAccountId], references: [id])
  closedBy     Account?                @relation("CollectionCloser", fields: [closedByAccountId], references: [id])
  participants CollectionParticipant[]
  payments     CollectionPayment[]

  @@index([dahiraId, status, createdAt])
  @@map("collections")
}

model CollectionParticipant {
  collectionId String   @map("collection_id")
  memberId     String   @map("member_id")
  dahiraId     String   @map("dahira_id")
  createdAt    DateTime @default(now()) @map("created_at")

  collection Collection @relation(fields: [collectionId], references: [id], onDelete: Cascade)
  member     Member     @relation(fields: [memberId], references: [id], onDelete: Cascade)
  dahira     Dahira     @relation(fields: [dahiraId], references: [id], onDelete: Cascade)

  @@id([collectionId, memberId])
  @@index([dahiraId, memberId])
  @@map("collection_participants")
}

model CollectionPayment {
  id                   String                  @id @default(uuid())
  dahiraId             String                  @map("dahira_id")
  collectionId         String                  @map("collection_id")
  memberId             String                  @map("member_id")
  cashEntryId          String                  @unique @map("cash_entry_id")
  amount               Int
  receiptReference     String                  @map("receipt_reference")
  paidAt               DateTime                @map("paid_at")
  status               CollectionPaymentStatus @default(active)
  cancelledAt          DateTime?               @map("cancelled_at")
  cancelledByAccountId String?                 @map("cancelled_by_account_id")
  cancellationReason   String?                 @map("cancellation_reason")
  createdByAccountId   String                  @map("created_by_account_id")
  createdAt            DateTime                @default(now()) @map("created_at")

  dahira      Dahira     @relation(fields: [dahiraId], references: [id], onDelete: Cascade)
  collection  Collection @relation(fields: [collectionId], references: [id], onDelete: Cascade)
  member      Member     @relation(fields: [memberId], references: [id], onDelete: Cascade)
  cashEntry   CashEntry  @relation(fields: [cashEntryId], references: [id])
  createdBy   Account    @relation("CollectionPaymentCreator", fields: [createdByAccountId], references: [id])
  cancelledBy Account?   @relation("CollectionPaymentCanceller", fields: [cancelledByAccountId], references: [id])

  @@index([dahiraId, collectionId, status])
  @@index([dahiraId, memberId, status])
  @@map("collection_payments")
}

model DiayanteCampaign {
  id                 String                 @id @default(uuid())
  dahiraId           String                 @map("dahira_id")
  name               String
  description        String?
  targetAmount       Int?                   @map("target_amount")
  status             DiayanteCampaignStatus @default(open)
  closedAt           DateTime?              @map("closed_at")
  closedByAccountId  String?                @map("closed_by_account_id")
  createdByAccountId String                 @map("created_by_account_id")
  createdAt          DateTime               @default(now()) @map("created_at")

  dahira    Dahira             @relation(fields: [dahiraId], references: [id], onDelete: Cascade)
  createdBy Account            @relation("DiayanteCampaignCreator", fields: [createdByAccountId], references: [id])
  closedBy  Account?           @relation("DiayanteCampaignCloser", fields: [closedByAccountId], references: [id])
  donations DiayanteDonation[]

  @@index([dahiraId, status, createdAt])
  @@map("diayante_campaigns")
}

model DiayanteDonation {
  id                   String            @id @default(uuid())
  dahiraId             String            @map("dahira_id")
  campaignId           String?           @map("campaign_id")
  causeLabel           String            @map("cause_label")
  memberId             String            @map("member_id")
  amount               Int
  status               DiayanteStatus    @default(pending)
  cashEntryId          String?           @unique @map("cash_entry_id")
  receiptReference     String?           @map("receipt_reference")
  declaredAt           DateTime          @default(now()) @map("declared_at")
  confirmedAt          DateTime?         @map("confirmed_at")
  confirmedByAccountId String?           @map("confirmed_by_account_id")
  cancelledAt          DateTime?         @map("cancelled_at")
  cancelledByAccountId String?           @map("cancelled_by_account_id")
  cancellationReason   String?           @map("cancellation_reason")
  createdByAccountId   String            @map("created_by_account_id")
  createdAt            DateTime          @default(now()) @map("created_at")

  dahira      Dahira            @relation(fields: [dahiraId], references: [id], onDelete: Cascade)
  campaign    DiayanteCampaign? @relation(fields: [campaignId], references: [id], onDelete: SetNull)
  member      Member            @relation(fields: [memberId], references: [id], onDelete: Cascade)
  cashEntry   CashEntry?        @relation(fields: [cashEntryId], references: [id])
  createdBy   Account           @relation("DiayanteDonationCreator", fields: [createdByAccountId], references: [id])
  confirmedBy Account?          @relation("DiayanteDonationConfirmer", fields: [confirmedByAccountId], references: [id])
  cancelledBy Account?          @relation("DiayanteDonationCanceller", fields: [cancelledByAccountId], references: [id])

  @@index([dahiraId, status, declaredAt])
  @@index([dahiraId, memberId, status])
  @@index([dahiraId, campaignId, status])
  @@map("diayante_donations")
}
```

Relations inverses ajoutées sur `CashEntry` :

```prisma
  sassPayment       SassPayment?
  collectionPayment CollectionPayment?
  diayanteDonation  DiayanteDonation?
```

### 3.3 Résolution des participants de collecte (`all_active` vs `selected`)

Afin que la progression reste exacte à la fois pendant l'ouverture et après la clôture définitive (Q3) :

1. **`scope === 'selected'`** :
   - À la création (`POST /collections`), le serveur vérifie que `participantMemberIds` est non vide, que chaque membre appartient à la `dahiraId` (`404 NOT_FOUND` sinon, RM-15) et est `active` (`400 MEMBER_DISABLED` sinon, RM-13). Les lignes `CollectionParticipant` sont insérées à la création.
   - Seuls ces participants sont ciblés pour le suivi et le paiement (`POST /collections/:id/payments` pour un membre absent de la sélection retourne `400 MEMBER_NOT_IN_COLLECTION`).
   - Si l'un de ces membres est désactivé ultérieurement, il reste visible avec `memberStatus: 'disabled'` (distingué des actifs impayés) mais tout nouveau paiement est refusé (`400 MEMBER_DISABLED`, RM-13).
2. **`scope === 'all_active'`** :
   - **Tant que `status === 'open'`** : `collection_participants` reste vide ; la liste des participants est résolue dynamiquement comme l'union de tous les membres `active` actuels de la dahira et de tout membre `disabled` ayant déjà un `CollectionPayment` sur cette collecte (afin qu'un versement historique ne disparaisse jamais). Tout membre `active` de la dahira peut payer.
   - **Lors de la clôture (`POST /collections/:id/close`)** : dans la transaction de clôture sous verrou, le serveur fige l'ensemble courant (membres `active` + membres ayant déjà payé) dans `collection_participants` (`createMany({ skipDuplicates: true })`). Ainsi, l'adhésion d'un nouveau membre plusieurs mois après la clôture n'altère jamais l'historique ni le taux d'avancement d'une collecte clôturée.
3. **Vue membre (`GET /collections/me`)** :
   - Retourne les collectes de sa dahira pour lesquelles le membre est soit présent dans `collection_participants`, soit concerné par une collecte `open` de `scope = 'all_active'`, soit titulaire d'un `CollectionPayment` existant.

---

## 4. Atomicité, verrou PostgreSQL et égalité comptable

### 4.1 Réutilisation du verrou unique par dahira

Toutes les mutations financières Lot 3 réutilisent le **même verrou consultatif transactionnel** que le Lot 2 (`backend/src/infrastructure/finance-lock.ts`) :

```sql
SELECT pg_advisory_xact_lock(hashtext('finance'), hashtext($1)); -- $1 = dahiraId
```

Scénarios de concurrence protégés sans aucun risque de deadlock :

| Opération mutante | Garantie sous verrou `('finance', dahiraId)` |
|---|---|
| `POST /collections/:id/payments` | Vérifie `collection.status === 'open'` (RM-12), `member.status === 'active'` (RM-13), appartenance au périmètre, crée atomiquement `CashEntry(in, collection)` + `CollectionPayment`. Une course critique entre un paiement et `POST /collections/:id/close` est sérialisée : soit le paiement passe avant la clôture, soit il reçoit `409 COLLECTION_CLOSED`. |
| `POST /collections/:id/close` | Vérifie `collection.status === 'open'` (`409 COLLECTION_ALREADY_CLOSED` sinon), fige les participants `all_active` dans `collection_participants`, passe `status = 'closed'` de façon définitive (Q3). |
| `POST /diayante/donations/:id/confirm` | Vérifie `donation.status === 'pending'` (`409 ALREADY_CONFIRMED` / `409 ALREADY_CANCELLED`), campagne ouverte (`409 CAMPAIGN_CLOSED`), membre `active` (`400 MEMBER_DISABLED`), crée atomiquement `CashEntry(in, diayante)` et met à jour `DiayanteDonation(confirmed, cashEntryId, receiptReference)`. Deux confirmations simultanées ne peuvent jamais créer deux écritures de caisse : une réussit (`200`), la seconde reçoit `409 ALREADY_CONFIRMED`. |
| `POST /diayante/donations` | Vérifie campagne ouverte (si fournie) et membre `active`, crée atomiquement `CashEntry(in, diayante)` + `DiayanteDonation(confirmed)`. |
| `POST /cash/entries/:entryId/cancel` | Vérifie non-réversal, non déjà annulée, solde suffisant si annulation d'une entrée (`409 INSUFFICIENT_BALANCE`), crée la contre-écriture `reversal` et passe atomiquement à `cancelled` l'éventuel `SassPayment` **OU** `CollectionPayment` **OU** `DiayanteDonation` associé (Q4). |

### 4.2 Égalité comptable exacte du rapport financier mensuel (US-46, Q5)

Pour un mois `M` (`[monthStart, monthEndExclusive)` en `Africa/Dakar` / UTC+0) :

- `openingBalance` = `SUM(in) - SUM(out)` sur toutes les `cash_entries` de la dahira avec `occurredAt < monthStart`.
- Sur les `cash_entries` du mois (`monthStart <= occurredAt < monthEndExclusive`) :
  - `entriesByType` : `{ sassMonthly, collection, diayante, manualIn }` (sommes par `entryType` des entrées du mois).
  - `totalIn = sassMonthly + collection + diayante + manualIn`.
  - `expensesByCategory` : liste ordonnée des 7 catégories (`EXPENSE_CATEGORIES`) avec `{ category, label, amount, count }`, et `totalOut = SUM(expensesByCategory.amount)`.
  - `cancellations` : récapitulatif des écritures `entryType === 'reversal'` survenues dans le mois :
    - `count` : nombre de contre-écritures du mois ;
    - `totalReversedIn` : somme des contre-écritures de `direction === 'out'` (annulation d'une entrée) ;
    - `totalReversedOut` : somme des contre-écritures de `direction === 'in'` (annulation d'une dépense) ;
    - `netImpact = totalReversedOut - totalReversedIn` ;
    - `items` : détail de chaque annulation (date, référence de contre-écriture, référence et nature de l'écriture annulée, direction, montant, motif, auteur).
  - `netVariation = totalIn - totalOut + cancellations.netImpact`.
  - `closingBalance = openingBalance + netVariation`.

**Invariants garantis avec 0 FCFA d'écart (même lors d'annulations à cheval sur deux mois)** :
1. `openingBalance + netVariation === closingBalance` ;
2. `closingBalance` est exactement égal au solde cumulé du journal de caisse à `monthEndExclusive` ;
3. `rapport(M).closingBalance === rapport(M + 1).openingBalance`.

### 4.3 Sécurité anti-injection de formules CSV (`domain/financial-report.ts`)

Lors de l'export `GET /api/v1/cash/reports/monthly/export?month=YYYY-MM` :
- Encodage `UTF-8` avec BOM (`\uFEFF`), séparateur `;` (compatible Excel francophone), en-tête `Cache-Control: no-store`.
- Toute cellule textuelle (`dahiraName`, `label`, `receiptReference`, `reason`, `createdBy`) est passée dans `sanitizeCsvCell` :
  - les retours ligne `\r`/`\n` sont normalisés en espace ;
  - si la chaîne (brute ou après espaces initiaux) commence par `=`, `+`, `-`, `@`, `\t` ou `\r`, elle est préfixée par `'` avant encadrement RFC 4180 par guillemets doubles (`"` échappé en `""`).
- Les cellules numériques sont validées par `Number.isSafeInteger` et formatées en entier brut (aucune formule possible).

---

## 5. Contrat d'API REST `/api/v1` — Lot 3

### 5.1 Conventions communes et priorité des contrôles

- Ordre strict inchangé : **`429` → `401` → `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`, `FORBIDDEN`) → `405` → `404` / `400` / `409`**.
- **Toutes** les routes `/collections/*`, `/diayante/*`, `/cash/*`, `/members/me/card` et `/members/:memberId/card` renvoient `Cache-Control: no-store`.
- Toutes ces routes exigent `requireAuth` et `requireDahiraAccess()` : le super admin reçoit systématiquement `403 FORBIDDEN` (RM-18), une dahira suspendue `403 DAHIRA_SUSPENDED` (RM-16) et un compte en mot de passe temporaire `403 PASSWORD_CHANGE_REQUIRED` (RM-03).

### 5.2 Module Collectes (`/api/v1/collections`)

| Méthode et route | Autorisation | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|---|
| `GET /collections` | `finances:manage` | Query facultative : `status=open\|closed` | `200` : `{ collections: [{ id, name, description, targetAmount, amountPerMember, effectiveTargetAmount, dueDate, isMandatory, scope, status, totalCollected, remainingAmount, progressPercent, paidParticipantsCount, activeParticipantsCount, closedAt, createdAt }] }` | `400` (`VALIDATION_ERROR` si `status` invalide) ; `401` ; `403` |
| `POST /collections` | `finances:manage` | `{ name, description?, targetAmount?, amountPerMember?, dueDate?, isMandatory?, scope: 'all_active'\|'selected', participantMemberIds?: uuid[] }` | `201` : `{ collection: CollectionSummaryDto }` (au moins `targetAmount` ou `amountPerMember` requis, entiers > 0 RM-07) | `400` (`VALIDATION_ERROR` RM-07, `MEMBER_DISABLED` RM-13 si un sélectionné est `disabled`) ; `401` ; `403` ; `404` (`NOT_FOUND` RM-15 si un sélectionné est hors dahira) |
| `GET /collections/me` | Tout membre actif de dahira | — | `200` : `{ collections: [{ id, name, description, dueDate, isMandatory, status, amountPerMember, myPaidAmount, myRemainingAmount, myStatus: 'paid'\|'partial'\|'unpaid', payments: [{ id, amount, receiptReference, paidAt, status, cancelledAt, cancellationReason }] }] }` (strictement personnel, zéro donnée nominative d'autrui) | `401` ; `403` |
| `GET /collections/:collectionId` | `finances:manage` | Query facultative : `participantStatus=paid\|partial\|unpaid` | `200` : `{ collection: CollectionSummaryDto, summary: { activeParticipantsCount, disabledParticipantsCount, paidCount, partialCount, unpaidActiveCount }, participants: [{ memberId, fullName, memberNumber, memberStatus, expectedAmount, paidAmount, remainingAmount, status: 'paid'\|'partial'\|'unpaid' }], payments: [{ id, memberId, memberFullName, memberNumber, cashEntryId, amount, receiptReference, paidAt, status, cancelledAt, cancellationReason }] }` | `400` (`VALIDATION_ERROR`) ; `401` ; `403` ; `404` (`NOT_FOUND` RM-15) |
| `POST /collections/:collectionId/payments` | `finances:manage` | `{ memberId: uuid, amount: int > 0, receiptReference: string, paidAt?: ISO8601 }` | `201` : `{ payment: CollectionPaymentDto, cashEntry: CashEntryDto, collectionProgress: { totalCollected, remainingAmount, progressPercent } }` | `400` (`VALIDATION_ERROR` RM-07, `MEMBER_DISABLED` RM-13, `MEMBER_NOT_IN_COLLECTION`) ; `401` ; `403` ; `404` (`NOT_FOUND` RM-15 collecte ou membre hors dahira) ; `409` (`COLLECTION_CLOSED` RM-12, `RECEIPT_REFERENCE_ALREADY_EXISTS` RM-08) |
| `POST /collections/:collectionId/close` | `finances:manage` | — | `200` : `{ collection: CollectionSummaryDto }` (clôture définitive Q3, snapshot des participants `all_active`) | `401` ; `403` ; `404` (`NOT_FOUND` RM-15) ; `409` (`COLLECTION_ALREADY_CLOSED`) |

> **Ordre de déclaration dans `collections.routes.ts`** : `GET /me` est déclarée **avant** `GET /:collectionId`.

### 5.3 Module Diayante (`/api/v1/diayante`)

| Méthode et route | Autorisation | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|---|
| `GET /diayante/campaigns` | Tout membre actif de dahira (`finances:manage` reçoit en plus les agrégats) | Query facultative : `status=open\|closed` | `200` : `{ campaigns: [{ id, name, description, targetAmount, status, closedAt, createdAt, ...(si finances:manage : { confirmedTotal, confirmedCount, pendingTotal, pendingCount }) }] }` | `400` (`VALIDATION_ERROR`) ; `401` ; `403` |
| `POST /diayante/campaigns` | `finances:manage` | `{ name: string, description?: string, targetAmount?: int > 0 }` | `201` : `{ campaign: DiayanteCampaignDto }` | `400` (`VALIDATION_ERROR` RM-07) ; `401` ; `403` |
| `POST /diayante/campaigns/:campaignId/close` | `finances:manage` | — | `200` : `{ campaign: DiayanteCampaignDto }` | `401` ; `403` ; `404` (`NOT_FOUND` RM-15) ; `409` (`CAMPAIGN_ALREADY_CLOSED`) |
| `GET /diayante/me` | Tout membre actif de dahira | — | `200` : `{ summary: { confirmedTotal, confirmedCount, pendingTotal, pendingCount }, donations: [{ id, campaignId, campaignName, causeLabel, amount, status, receiptReference, declaredAt, confirmedAt, cancelledAt, cancellationReason }] }` | `401` ; `403` |
| `POST /diayante/declarations` | Tout membre actif de dahira (**Q1**) | `{ amount: int > 0, campaignId?: uuid, causeLabel?: string }` (au moins `campaignId` ou `causeLabel`) | `201` : `{ donation: DiayanteDonationDto }` (`status: 'pending'`, **zéro écriture caisse**, `memberId` forcé à `req.auth.memberId`) | `400` (`VALIDATION_ERROR` RM-07) ; `401` ; `403` ; `404` (`NOT_FOUND` RM-15 si `campaignId` hors dahira) ; `409` (`CAMPAIGN_CLOSED`) |
| `GET /diayante/donations` | `finances:manage` | Query facultatives : `status=pending\|confirmed\|cancelled`, `campaignId=uuid` | `200` : `{ summary: { confirmedTotal, confirmedCount, pendingTotal, pendingCount, cancelledCount }, donations: [{ id, memberId, memberFullName, memberNumber, memberStatus, campaignId, campaignName, causeLabel, amount, status, cashEntryId, receiptReference, declaredAt, confirmedAt, cancelledAt, cancellationReason }] }` | `400` (`VALIDATION_ERROR`) ; `401` ; `403` |
| `POST /diayante/donations` | `finances:manage` (**Q1** saisie directe) | `{ memberId: uuid, amount: int > 0, receiptReference: string, campaignId?: uuid, causeLabel?: string, receivedAt?: ISO8601 }` | `201` : `{ donation: DiayanteDonationDto, cashEntry: CashEntryDto }` (`status: 'confirmed'` + écriture caisse `diayante` atomique) | `400` (`VALIDATION_ERROR` RM-07, `MEMBER_DISABLED` RM-13) ; `401` ; `403` ; `404` (`NOT_FOUND` RM-15 membre ou campagne hors dahira) ; `409` (`CAMPAIGN_CLOSED`, `RECEIPT_REFERENCE_ALREADY_EXISTS` RM-08) |
| `POST /diayante/donations/:donationId/confirm` | `finances:manage` (**Q1** confirmation promesse) | `{ receiptReference: string, receivedAt?: ISO8601 }` | `200` : `{ donation: DiayanteDonationDto, cashEntry: CashEntryDto }` (passe `pending` → `confirmed` + écriture caisse `diayante` atomique) | `400` (`VALIDATION_ERROR`, `MEMBER_DISABLED` RM-13) ; `401` ; `403` ; `404` (`NOT_FOUND` RM-15) ; `409` (`ALREADY_CONFIRMED`, `ALREADY_CANCELLED`, `CAMPAIGN_CLOSED`, `RECEIPT_REFERENCE_ALREADY_EXISTS` RM-08) |

### 5.4 Extensions Caisse & Rapports mensuels (`/api/v1/cash`)

| Méthode et route | Autorisation | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|---|
| `GET /cash/entries` *(étendu)* | `finances:manage` | `type` étendu à `sass_monthly\|collection\|diayante\|manual_in\|expense\|reversal`, `from`, `to` | `200` : `{ balance, totals: { sassMonthlyIn, collectionIn, diayanteIn, manualIn, totalIn, expensesOut, netPeriod }, entries: [CashEntryDto + { collectionPaymentId, diayanteDonationId }] }` | `400` ; `401` ; `403` |
| `GET /cash/summary` *(étendu)* | Tout membre actif | `month=YYYY-MM` | `200` : `{ month, monthlyTotalIn, monthlyTotalOut, balance }` (`monthlyTotalIn` inclut automatiquement `sass_monthly + collection + diayante + manual_in` actifs, sans fuite nominative) | `400` ; `401` ; `403` |
| `POST /cash/entries/:entryId/cancel` *(étendu Q4)* | `finances:manage` | `{ reason: string }` | `201` : `{ reversalEntry, cancelledEntryId, cancelledSassPaymentId, cancelledCollectionPaymentId, cancelledDiayanteDonationId, balance }` | `400` ; `401` ; `403` ; `404` ; `409` (`ALREADY_CANCELLED`, `CANNOT_CANCEL_REVERSAL`, `INSUFFICIENT_BALANCE`) |
| `GET /cash/reports/monthly` | `finances:manage` | Query : `month=YYYY-MM` (défaut : mois courant) | `200` : `{ month, generatedAt, dahira: { name, city }, openingBalance, entriesByType: { sassMonthly, collection, diayante, manualIn }, totalIn, expensesByCategory: [{ category, label, amount, count }], totalOut, cancellations: { count, totalReversedIn, totalReversedOut, netImpact, items: [...] }, netVariation, closingBalance }` | `400` (`VALIDATION_ERROR` si `month` invalide) ; `401` ; `403` |
| `GET /cash/reports/monthly/export` | `finances:manage` | Query : `month=YYYY-MM` (défaut : mois courant) | `200`, `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="rapport-financier-<YYYY-MM>.csv"`, `Cache-Control: no-store` — synthèse et lignes du mois avec neutralisation anti-injection CSV | `400` (`VALIDATION_ERROR`) ; `401` ; `403` |

### 5.5 Cartes de membre (`/api/v1/members`)

| Méthode et route | Autorisation | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|---|
| `GET /members/me/card` | Tout membre actif de dahira | — | `200`, `Cache-Control: no-store` : `{ card: { dahiraName, dahiraCity, fullName, memberNumber, joinedAt, status: 'active', qrPayload } }` (`qrPayload` JSON compact : `{ v: 1, dahira, memberNumber, fullName, joinedAt }` — **aucun téléphone, secret ni donnée financière** Q6) | `400` (`MEMBER_DISABLED` si compte membre désactivé) ; `401` ; `403` |
| `GET /members/:memberId/card` | `members:manage` **ou** `actor.memberId === memberId` (vérifié **avant** DB) | Paramètre `memberId` | `200`, `Cache-Control: no-store` : même structure `card` que `/members/me/card` | `400` (`MEMBER_DISABLED` Q6) ; `401` ; `403` (`FORBIDDEN` RM-04/RM-05 avant toute requête DB, ou super admin RM-18) ; `404` (`NOT_FOUND` RM-15 si autorisé et membre hors dahira) |

> **Ordre de déclaration dans `members.routes.ts`** : `GET /me/card` est déclarée **avant** `GET /:memberId` et `GET /:memberId/card`.

---

## 6. Architecture Frontend Lot 3 (`< 300 lignes/fichier`, mobile-friendly, modales à la demande)

### 6.1 Découpage des modules et pages (`frontend/src/features/`)

| Feature | Fichiers (< 300 lignes chacun) | Rôle UI |
|---|---|---|
| **Collectes (`features/collections/`)** | `api.ts`, `hooks/useCollections.ts`, `pages/CollectionsPage.tsx`, `components/CreateCollectionModal.tsx`, `components/CollectionDetailPanel.tsx`, `components/RecordCollectionPaymentModal.tsx`, `components/CloseCollectionModal.tsx` | Route `/collections` (`finances:manage`) : filtre ouvertes/clôturées, création en modale, panneau détail avec barre de progression, filtre participants (`tous`/`payé`/`partiel`/`non payé`), enregistrement paiement en modale et clôture définitive confirmée. |
| **Diayante (`features/diayante/`)** | `api.ts`, `hooks/useDiayante.ts`, `pages/DiayantePage.tsx`, `components/DiayanteCampaignsSection.tsx`, `components/CreateCampaignModal.tsx`, `components/DiayanteDonationsTable.tsx`, `components/DirectDiayanteModal.tsx`, `components/ConfirmDiayanteModal.tsx` | Route `/diayante` (`finances:manage`) : campagnes ouvertes/clôturées, liste des promesses en attente avec action « Confirmer » (modale reçu), saisie directe main propre en modale. |
| **Rapports mensuels (`features/reports/`)** | `api.ts`, `hooks/useMonthlyReport.ts`, `pages/MonthlyReportPage.tsx`, `components/ReportSummaryCards.tsx`, `components/ReportBreakdownTables.tsx`, `components/ReportCancellationsSection.tsx` | Route `/reports` (`finances:manage`) : sélecteur `YYYY-MM`, cartes solde d'ouverture / entrées / dépenses / variation / clôture, ventilation par nature et catégorie, annulations, bouton **Imprimer / PDF** (`window.print()` avec styles `@media print` masquant la navigation `AppShell`) et bouton **Exporter CSV** (téléchargement Blob depuis `/cash/reports/monthly/export`). |
| **Cartes membre (`features/members/`)** | `components/QrCodeSvg.tsx` (~60 lignes), `components/MemberCardVisual.tsx` (~130 lignes), `components/MemberCardModal.tsx` (~140 lignes), extension `MemberDetailPanel.tsx` | Génération locale du QR code en `<svg>` pur via `qrcode` (`QRCode.create(payload).modules`, **zéro appel réseau externe**, **zéro `dangerouslySetInnerHTML`**). Bouton « Carte membre » dans `MemberDetailPanel` (désactivé avec explication si `member.status === 'disabled'` Q6). Impression au format carte bancaire (`85.6mm × 53.98mm`) et téléchargement SVG/PNG client-side. |
| **Espace membre (`/my-space`)** | `features/collections/components/MyCollectionsDiayanteSection.tsx`, `features/diayante/components/DeclareDiayanteModal.tsx`, `features/members/components/MyCardTab.tsx`, extension `MySpacePage.tsx` | Onglets propres sans surcharge : **Ma fiche**, **Ma carte**, **Mon Sass**, **Collectes & Diayante** (avec bouton « Déclarer un Diayante » ouvrant `DeclareDiayanteModal` à la demande), **Caisse**. |
| **Caisse (`/cash`)** | Extension `CashPage.tsx` & `CashFiltersBar.tsx` | Ajout des types `collection` (« Collecte ») et `diayante` (« Diayante ») dans le filtre et dans les cartes de totaux. |

### 6.2 Navigation responsive (`App.tsx` et `AppShell.tsx`)

- Nouvelles routes protégées par `canManageFinances` : `/collections`, `/diayante`, `/reports`.
- **Navigation mobile (`AppShell.tsx`)** : pour éviter toute compression sur petit écran lorsque l'utilisateur cumule `members:manage` + `finances:manage` + `Dieuwrigne` (jusqu'à 8 entrées), la barre inférieure mobile conserve les 4 accès principaux + un bouton « Plus » ouvrant une feuille modale mobile légère listant les sections secondaires (ou défilement horizontal fluide avec cibles tactiles `>= 44px`), et la barre de navigation + en-tête portent `print:hidden` pour une impression A4/carte parfaitement propre.
- **Politique hors ligne inchangée** : le Service Worker ne met jamais en cache `/api/v1/collections/*`, `/api/v1/diayante/*`, `/api/v1/cash/reports/*` ni `/api/v1/members/*/card`. `queryClient.clear()` vide la mémoire à la déconnexion.

---

## 7. Tableau de vérification croisée RM / Contrat d'API (Lot 3)

| RM | Règle métier | Cas valides et codes HTTP | Cas invalides et codes HTTP / applicatifs | Garantie architecture & DB |
|---|---|---|---|---|
| **RM-03** | Changement de mot de passe temporaire obligatoire | Changement via `/auth/password/change` → `204`, puis accès routes Lot 3 → `200`/`201` | Appel de toute route `/collections/*`, `/diayante/*`, `/cash/reports/*`, `/members/*/card` avant changement → `403` (`PASSWORD_CHANGE_REQUIRED`) | `requireDahiraAccess()` sur tous les routeurs |
| **RM-04** | Permissions vérifiées côté serveur (`finances:manage`, `members:manage`) | Trésorier sur `/collections`, `/diayante/donations*`, `/cash/reports/*` → `200`/`201` ; Secrétaire sur `GET /members/:id/card` → `200` | Membre ou Secrétaire sur gestion Collectes/Diayante/Rapports → `403` (`FORBIDDEN`) ; Trésorier ou Membre sur carte d'un autre membre → `403` (`FORBIDDEN`) | `assertHasPermission` / `assertCanReadMemberCard` côté serveur |
| **RM-05** | Membre simple limité à ses propres données | `GET /collections/me`, `GET /diayante/me`, `POST /diayante/declarations`, `GET /members/me/card`, `GET /members/{propreId}/card` → `200`/`201` | `GET /members/{autreId}/card` sans `members:manage` → `403` (`FORBIDDEN`) ; `GET /collections/:id`, `GET /diayante/donations`, `GET /cash/reports/monthly*` → `403` (`FORBIDDEN`) | Vérifié avant requête DB + scoping strict sur `req.auth.memberId` |
| **RM-07** | Montant entier strictement positif en FCFA | Montant `5000` sur création/paiement collecte, campagne/déclaration/don Diayante → `200`/`201` | `0`, `-100`, `150.5`, `"abc"` → `400` (`VALIDATION_ERROR`) | `domain/money.ts` (`INT4 > 0`) |
| **RM-08** | Référence de reçu unique par dahira | Même référence dans Dahira A et Dahira B → `201` chacune ; référence libre → `200`/`201` | Référence déjà utilisée (Sass, Collecte, Diayante, caisse manuelle ou dépense) dans la même dahira → `409` (`RECEIPT_REFERENCE_ALREADY_EXISTS`) | `@@unique([dahiraId, receiptReference])` sur `cash_entries` |
| **RM-09** | Écriture de caisse immuable (Collecte & Diayante inclus) | Lecture `GET /cash/entries?type=collection\|diayante` → `200` | `PUT`, `PATCH`, `DELETE /cash/entries/:id` sur écriture Collecte ou Diayante → `405` (`METHOD_NOT_ALLOWED`) | Aucune méthode update/delete en dépôt, garde `405` |
| **RM-10** | Annulation motivée, unique et couplée (Q4) | `POST /cash/entries/:id/cancel` avec motif → `201` (`cancelledCollectionPaymentId` ou `cancelledDiayanteDonationId` renseigné) | Motif vide → `400` (`VALIDATION_ERROR`) ; seconde annulation → `409` (`ALREADY_CANCELLED`) ; annulation d'une contre-écriture → `409` (`CANNOT_CANCEL_REVERSAL`) | `reversalOfEntryId @unique` + verrou `('finance', dahiraId)` |
| **RM-11** | Solde de caisse jamais négatif | Dépense `<=` solde incluant Collectes & Diayante → `201` | Dépense `>` solde ou annulation d'une entrée Collecte/Diayante déjà dépensée → `409` (`INSUFFICIENT_BALANCE`) | Verrou `pg_advisory_xact_lock('finance', dahiraId)` |
| **RM-12** | Collecte clôturée fermée aux paiements (définitif Q3) | Paiement sur collecte `open` → `201` ; clôture `POST /collections/:id/close` → `200` | Paiement sur collecte `closed` → `409` (`COLLECTION_CLOSED`) ; seconde clôture → `409` (`COLLECTION_ALREADY_CLOSED`) ; concurrence paiement/clôture sérialisée | Verrou `('finance', dahiraId)` + `assertCollectionOpenForPayment` |
| **RM-13** | Membre `disabled` bloqué sur encaissements (et carte Q6) | Paiement collecte, don/confirmation Diayante et carte pour membre `active` → `200`/`201` | Paiement collecte, saisie/confirmation Diayante, sélection collecte ou carte pour membre `disabled` → `400` (`MEMBER_DISABLED`) | Vérifié en transaction côté serveur |
| **RM-15** | Isolation stricte multi-dahiras | Ressources de sa propre dahira → `200`/`201` | Accès/action sur collecte, paiement, campagne/don Diayante, ou carte (`members:manage`) d'une autre dahira → `404` (`NOT_FOUND`) sans aucune donnée | Scoping systématique `where: { id, dahiraId: actor.dahiraId }` |
| **RM-16** | Dahira suspendue bloquée | Opérations sur dahira `active` → `200`/`201` | Toute route Lot 3 d'une dahira `suspended` → `403` (`DAHIRA_SUSPENDED`) | `requireDahiraAccess()` |
| **RM-18** | Super admin isolé des données métier/financières/cartes | — | Toute route `/collections/*`, `/diayante/*`, `/cash/reports/*`, `/members/*/card` appelée par super admin → `403` (`FORBIDDEN`) | `requireDahiraAccess()` |
| **Q6 (Sécurité QR)** | QR code sans donnée sensible ni fuite réseau | `GET /members/me/card` et `/members/:id/card` retournent `qrPayload` avec uniquement `{ v, dahira, memberNumber, fullName, joinedAt }` + `Cache-Control: no-store` | Aucun téléphone, `passwordHash`, jeton ni donnée financière dans la réponse ou le QR ; génération SVG locale sans appel réseau externe | `domain/member-card.ts` + `QrCodeSvg.tsx` |
