# Architecture technique — Lot 2 : Sass mensuel, caisse immuable et import CSV

## 1. Statut et principes directeurs

Ce document définit l'architecture technique du **Lot 2** (jalon **G2-Lot2 validé par le demandeur le 2026-12-31**), dans la continuité exacte du monolithe modulaire validé et livré au Lot 1 ([04-architecture.md](04-architecture.md)) et des six arbitrages produit validés à **G1-Lot2** ([05-lot2-backlog-po.md](05-lot2-backlog-po.md) — Q1 à Q6).

Principes structurants du Lot 2 :

- **Continuité 4 couches (`Présentation → Application → Domaine → Infrastructure`)** : le domaine pur (`backend/src/domain/`) reste 100 % indépendant d'Express et de Prisma, afin que chaque règle financière, de calcul de statut Sass, d'immuabilité de caisse et d'analyse CSV soit couverte en TDD par des tests unitaires rapides avant toute implémentation.
- **Calculs et permissions exclusivement côté serveur** : aucun montant dû, aucun statut Sass (`up_to_date`, `partial`, `late`, `exempt`, `pending`), aucun solde de caisse, aucun total agrégé et aucune permission ne font confiance aux données calculées par le client.
- **Entiers FCFA strictement positifs (RM-07)** : tous les montants sont stockés en `INT4` PostgreSQL (entiers sûrs `1 .. 2_147_483_647` FCFA), jamais en flottant ni en décimal.
- **Immuabilité comptable stricte (RM-09 / RM-10)** : aucune écriture de caisse (`CashEntry`) n'est jamais modifiée ni supprimée (ni colonne `updated_at`, ni méthode `update`/`delete` dans le dépôt, ni route autorisée : `PUT|PATCH|DELETE` retournent `405 METHOD_NOT_ALLOWED`). Toute correction passe par une contre-écriture unique avec motif obligatoire, couplée atomiquement à l'annulation du paiement Sass éventuel (**Q3**).
- **Solde jamais négatif sous concurrence (RM-11 / Q1)** : les écritures mutantes financières d'une dahira sont sérialisées par un verrou transactionnel PostgreSQL (`pg_advisory_xact_lock`) empêchant toute course critique entre dépenses concurrentes ou doubles annulations.
- **Confidentialité & remise unique des secrets (AGENTS.md / Q4)** : les mots de passe temporaires générés lors de l'import CSV utilisent `crypto.randomInt`, ne sont stockés que sous forme de hash Argon2, sont remis une seule fois avec `Cache-Control: no-store`, ne sont jamais journalisés et ne sont jamais persistés côté client (purge mémoire immédiate à la fermeture de la modale ou à la déconnexion).
- **Référentiel temporel métier** : les mois de cotisation sont représentés au format canonique `YYYY-MM` évalués sur le fuseau `Africa/Dakar` (UTC+0 permanent, sans changement d'heure).

---

## 2. Architecture en couches et modules du Lot 2

Le Lot 2 ajoute deux modules métier (`sass` et `cash`), étend le module `members` pour l'import CSV et enrichit le domaine pur `backend/src/domain/`. Le *Composition Root* de `backend/src/app.ts` câble les services sur leurs interfaces de dépôts (*Dependency Inversion*).

| Module Lot 2 | Présentation (`*.routes.ts`) | Application (`*.service.ts`) | Domaine pur (`backend/src/domain/`) | Infrastructure (`prisma-*.repository.ts`) |
|---|---|---|---|---|
| **Domaine transverse** | Middleware existants (`requireAuth`, `requireDahiraAccess`, `errorHandler`) + garde `405` sur `/cash/entries/:entryId` | — | `money.ts` (validation FCFA entier > 0, RM-07) ; `access-control.ts` (extension `ErrorCode` + `assertCanReadMemberSass`) ; `sass.ts` (mois `YYYY-MM`, tarifs versionnés, allocation paiements, statuts Sass, taux de cotisation) ; `cash.ts` (solde, totaux actifs, validation dépense/annulation, catégories) ; `csv-import.ts` (parser RFC 4180 pur, validation colonnes/lignes, détection doublons internes) | Verrou transactionnel PostgreSQL `pg_advisory_xact_lock` dans les dépôts Prisma |
| **Sass mensuel (`modules/sass/`)** | `sass.routes.ts` : config, suivi collectif, paiements, exonérations, espace membre (`/sass/me`, `/sass/members/:memberId`) | `sass.service.ts` : permissions `finances:manage` / lecture propre, non-rétroactivité tarifaire, refus membre `disabled` (RM-13), allocation et création atomique paiement + écriture de caisse, gestion exonérations | `sass.ts` + `money.ts` | `sass.repository.ts` (interface) + `prisma-sass.repository.ts` (transactions atomiques `SassPayment` + `SassPaymentAllocation` + `CashEntry` sous verrou dahira) |
| **Caisse (`modules/cash/`)** | `cash.routes.ts` : synthèse membre (`/cash/summary`), journal filtré (`/cash/entries`), entrées manuelles, dépenses, annulation, `405` sur `PUT/PATCH/DELETE` | `cash.service.ts` : séparation stricte vue agrégée membre (Q2) vs journal complet (`finances:manage`), contrôle solde (Q1/RM-11), annulation couplée `CashEntry` + `SassPayment` (Q3/RM-10) | `cash.ts` + `money.ts` | `cash.repository.ts` (interface **sans** `update` ni `delete`) + `prisma-cash.repository.ts` (verrou `pg_advisory_xact_lock`, calculs SQL/transactionnels, contrainte `reversal_of_entry_id` unique) |
| **Import CSV (extension `modules/members/`)** | Extension `members.routes.ts` (montée **avant** `/:memberId`) : `GET /import/template`, `POST /import/preview`, `POST /import/confirm` (`Cache-Control: no-store`) | `members-import.service.ts` : vérification `members:manage`, limite taille/lignes, aperçu sans écriture DB, revalidation complète à la confirmation, création sélective des lignes valides (Q4), génération numéros membres + mots de passe temporaires | `csv-import.ts` + `phone.ts` + `password.ts` (existants Lot 1) | Extension `prisma-members.repository.ts` : requête batch de contrôle d'unicité globale `Account.phone` (RM-06) et création transactionnelle par lot (avec gestion gracieuse des courses sur contrainte unique `phone`) |

### Règles d'indépendance du domaine (`backend/src/domain/`)

- `domain/money.ts` : valide qu'un montant est un entier strictement positif (`Number.isSafeInteger(n) && n >= 1 && n <= 2_147_483_647`). Rejette `0`, négatifs, flottants (`1000.5`), chaînes numériques ou `NaN` avec `DomainError(400, 'VALIDATION_ERROR', ...)`.
- `domain/sass.ts` :
  - Manipulation pure de mois `YYYY-MM` (`isValidYearMonth`, `compareYearMonth`, `addMonths`, `enumerateMonths`, `getCurrentYearMonthAndDay(now)`).
  - **Résolution du tarif mensuel** (`resolveMonthlyRate(month, rates)`) : sélectionne l'entrée `SassMonthlyRate` ayant le plus grand `effectiveFromMonth <= month`.
  - **Allocation pure d'un paiement** (`allocateSassPayment(params)`) :
    - Détermine la séquence ordonnée des mois dus du membre à partir de `startMonth = max(config.firstConfiguredMonth, memberJoinedMonth)` jusqu'au `referenceMonth` (mois de `paidAt`, ou mois courant si `paidAt` est dans le mois courant), puis les mois futurs successifs.
    - Ignore tout mois présent dans l'ensemble des exonérations actives du membre.
    - Pour chaque mois déjà partiellement couvert par une allocation active antérieure, le montant attendu reste le `expectedAmount` figé sur cette allocation (garantie absolue de non-rétroactivité). Pour un mois sans allocation active, le montant attendu est `resolveMonthlyRate(month, rates)`.
    - **Ordre strict d'imputation** :
      1. Mois passés (`< referenceMonth`) incomplets, du plus ancien au plus récent ;
      2. Mois courant (`=== referenceMonth`) s'il est incomplet ;
      3. Mois futurs (`> referenceMonth`) successifs par anticipation, jusqu'à épuisement complet du montant versé.
    - Retourne la liste des `{ month, expectedAmount, allocatedAmount }` dont la somme des `allocatedAmount` est exactement égale au montant payé.
  - **Calcul des statuts Sass** (`computeMemberMonthStatus` et `computeMemberSassOverview`) :
    - Pour un mois `M` donné à la date de référence `(todayMonth, todayDay)` :
      - `exempt` : exonération active sur `M`.
      - `up_to_date` : `allocatedAmount >= expectedAmount`.
      - `partial` : `0 < allocatedAmount < expectedAmount`.
      - `late` : `allocatedAmount === 0` et le mois `M` est échu (`M < todayMonth` ou (`M === todayMonth && todayDay > dueDay`)).
      - `pending` : `allocatedAmount === 0` et le mois `M` n'est pas encore échu (`M > todayMonth` ou (`M === todayMonth && todayDay <= dueDay`)).
    - **Statut global de cotisation du membre (`sassStatus`, intégrant `lateThresholdMonths`, US-18 / Q5)** :
      - `unpaidDueMonthsCount` = nombre de mois échus dans `[startMonth .. lastDueMonth]` qui ne sont ni `exempt` ni `up_to_date`.
      - Si `unpaidDueMonthsCount >= lateThresholdMonths` → `late` (« En retard de cotisation »).
      - Sinon si le mois de référence `M` est `exempt` → `exempt`.
      - Sinon si le mois de référence `M` est `up_to_date` → `up_to_date`.
      - Sinon si le mois de référence `M` est `partial` → `partial`.
      - Sinon → `pending` (« À régler », échéance non encore échue ou sous le seuil de retard).
    - **Taux de cotisation du mois `M`** : calculé exclusivement sur les membres actifs (`member.status === 'active'`) dont `memberJoinedMonth <= M` et non exonérés sur `M` :
      - `collectionRatePercent = totalExpectedAmount > 0 ? Math.round((totalCollectedAmount * 100) / totalExpectedAmount) : 0` (taux financier recouvré) ;
      - `upToDateMembersRatePercent = eligibleMembersCount > 0 ? Math.round((upToDateCount * 100) / eligibleMembersCount) : 0` (taux de membres à jour).
      - Les membres désactivés (`member.status === 'disabled'`) sont comptés à part (`disabledMembersCount`) et signalés explicitement (`memberStatus: 'disabled'`) sans jamais être comptés dans le retard de cotisation (**Q5**).
- `domain/cash.ts` :
  - Catalogue fermé des catégories de dépenses (`EXPENSE_CATEGORIES`) : `utilities` (Eau / Électricité), `rent` (Loyer / Local), `event_logistics` (Organisation & logistique), `social_aid` (Aide sociale), `supplies` (Fournitures & matériel), `transport` (Transport), `other` (Autre).
  - Calcul pur du solde (`SUM(in) - SUM(out)`), calcul des totaux agrégés sur écritures actives (non annulées), validation des invariants d'annulation (motif non vide, écriture non déjà annulée, écriture cible non `reversal`, maintien du solde `>= 0`).
- `domain/csv-import.ts` :
  - Parseur CSV pur (gestion UTF-8 BOM, auto-détection du séparateur `,` ou `;` sur l'en-tête, champs entre guillemets RFC 4180, rejet d'octets nuls / fichiers binaires).
  - En-têtes requis (insensibles à la casse et aux espaces) : `nom_complet`, `telephone` ; colonne facultative : `date_adhesion`.
  - Validation pure ligne par ligne (réutilise `isValidPhone` / `normalizePhone` du Lot 1, format date `YYYY-MM-DD` ou ISO valide) + détection des doublons internes au fichier (la première ligne valide conserve le numéro, les suivantes reçoivent l'erreur `DUPLICATE_IN_FILE`).

---

## 3. Modèle de données Prisma (extension de `backend/prisma/schema.prisma`)

### 3.1 Nouveaux enums et modèles

Les modèles existants du Lot 1 (`Dahira`, `Account`, `Member`, `Role`, `Permission`, `RolePermission`, `RoleAssignment`, `Session`, `DahiraStatusEvent`, `RegistrationRateRecord`, `LoginAttempt`, `LoginBlock`) sont conservés tels quels et enrichis uniquement des relations inverses vers les nouvelles tables Lot 2.

```prisma
enum CashEntryDirection {
  in
  out
}

enum CashEntryType {
  sass_monthly
  manual_in
  expense
  reversal
}

enum ExpenseCategory {
  utilities
  rent
  event_logistics
  social_aid
  supplies
  transport
  other
}

enum SassPaymentStatus {
  active
  cancelled
}

model SassConfig {
  id                   String   @id @default(uuid())
  dahiraId             String   @unique @map("dahira_id")
  monthlyAmount        Int      @map("monthly_amount")
  dueDay               Int      @map("due_day")
  lateThresholdMonths  Int      @map("late_threshold_months")
  firstConfiguredMonth String   @map("first_configured_month")
  createdAt            DateTime @default(now()) @map("created_at")
  updatedAt            DateTime @updatedAt @map("updated_at")
  dahira               Dahira   @relation(fields: [dahiraId], references: [id], onDelete: Cascade)

  @@map("sass_configs")
}

model SassMonthlyRate {
  id                 String   @id @default(uuid())
  dahiraId           String   @map("dahira_id")
  effectiveFromMonth String   @map("effective_from_month")
  monthlyAmount      Int      @map("monthly_amount")
  createdByAccountId String   @map("created_by_account_id")
  createdAt          DateTime @default(now()) @map("created_at")
  dahira             Dahira   @relation(fields: [dahiraId], references: [id], onDelete: Cascade)
  createdBy          Account  @relation("SassRateCreator", fields: [createdByAccountId], references: [id])

  @@unique([dahiraId, effectiveFromMonth])
  @@index([dahiraId, effectiveFromMonth])
  @@map("sass_monthly_rates")
}

model CashEntry {
  id                 String             @id @default(uuid())
  dahiraId           String             @map("dahira_id")
  direction          CashEntryDirection
  entryType          CashEntryType      @map("entry_type")
  category           ExpenseCategory?
  amount             Int
  label              String
  receiptReference   String             @map("receipt_reference")
  occurredAt         DateTime           @map("occurred_at")
  createdByAccountId String             @map("created_by_account_id")
  reversalOfEntryId  String?            @unique @map("reversal_of_entry_id")
  cancellationReason String?            @map("cancellation_reason")
  createdAt          DateTime           @default(now()) @map("created_at")

  dahira      Dahira       @relation(fields: [dahiraId], references: [id], onDelete: Cascade)
  createdBy   Account      @relation("CashEntryCreator", fields: [createdByAccountId], references: [id])
  reversalOf  CashEntry?   @relation("CashEntryReversal", fields: [reversalOfEntryId], references: [id])
  reversedBy  CashEntry?   @relation("CashEntryReversal")
  sassPayment SassPayment?

  @@unique([dahiraId, receiptReference])
  @@index([dahiraId, occurredAt])
  @@index([dahiraId, entryType])
  @@map("cash_entries")
}

model SassPayment {
  id                   String                  @id @default(uuid())
  dahiraId             String                  @map("dahira_id")
  memberId             String                  @map("member_id")
  cashEntryId          String                  @unique @map("cash_entry_id")
  amount               Int
  receiptReference     String                  @map("receipt_reference")
  paidAt               DateTime                @map("paid_at")
  status               SassPaymentStatus       @default(active)
  cancelledAt          DateTime?               @map("cancelled_at")
  cancelledByAccountId String?                 @map("cancelled_by_account_id")
  cancellationReason   String?                 @map("cancellation_reason")
  createdByAccountId   String                  @map("created_by_account_id")
  createdAt            DateTime                @default(now()) @map("created_at")

  dahira      Dahira                  @relation(fields: [dahiraId], references: [id], onDelete: Cascade)
  member      Member                  @relation(fields: [memberId], references: [id], onDelete: Cascade)
  cashEntry   CashEntry               @relation(fields: [cashEntryId], references: [id])
  createdBy   Account                 @relation("SassPaymentCreator", fields: [createdByAccountId], references: [id])
  cancelledBy Account?                @relation("SassPaymentCanceller", fields: [cancelledByAccountId], references: [id])
  allocations SassPaymentAllocation[]

  @@index([dahiraId, memberId, status])
  @@index([dahiraId, paidAt])
  @@map("sass_payments")
}

model SassPaymentAllocation {
  id              String      @id @default(uuid())
  dahiraId        String      @map("dahira_id")
  sassPaymentId   String      @map("sass_payment_id")
  memberId        String      @map("member_id")
  month           String
  expectedAmount  Int         @map("expected_amount")
  allocatedAmount Int         @map("allocated_amount")
  createdAt       DateTime    @default(now()) @map("created_at")

  dahira      Dahira      @relation(fields: [dahiraId], references: [id], onDelete: Cascade)
  sassPayment SassPayment @relation(fields: [sassPaymentId], references: [id], onDelete: Cascade)
  member      Member      @relation(fields: [memberId], references: [id], onDelete: Cascade)

  @@unique([sassPaymentId, month])
  @@index([dahiraId, memberId, month])
  @@index([dahiraId, month])
  @@map("sass_payment_allocations")
}

model SassExemption {
  id                 String   @id @default(uuid())
  dahiraId           String   @map("dahira_id")
  memberId           String   @map("member_id")
  month              String
  reason             String?
  createdByAccountId String   @map("created_by_account_id")
  createdAt          DateTime @default(now()) @map("created_at")

  dahira    Dahira  @relation(fields: [dahiraId], references: [id], onDelete: Cascade)
  member    Member  @relation(fields: [memberId], references: [id], onDelete: Cascade)
  createdBy Account @relation("SassExemptionCreator", fields: [createdByAccountId], references: [id])

  @@unique([dahiraId, memberId, month])
  @@index([dahiraId, month])
  @@map("sass_exemptions")
}
```

### 3.2 Contraintes PostgreSQL d'intégrité

En complément des index et clés uniques Prisma, les invariants suivants sont vérifiés côté domaine et en base :

- `sass_configs` : `monthly_amount > 0`, `due_day BETWEEN 1 AND 28`, `late_threshold_months >= 1`.
- `sass_monthly_rates` : `monthly_amount > 0`.
- `cash_entries` :
  - `amount > 0` (RM-07) ;
  - `category` obligatoire pour `expense` et `NULL` pour les autres types ;
  - `reversal_of_entry_id` et `cancellation_reason` non vide obligatoires pour `reversal` et `NULL` sinon ;
  - Aucune colonne `updated_at` ; contrainte `UNIQUE (dahira_id, receipt_reference)` (RM-08 par dahira) et `UNIQUE (reversal_of_entry_id)` (garantie physique RM-10 : une écriture ne peut jamais être annulée deux fois).
- `sass_payments` : `amount > 0`.
- `sass_payment_allocations` : `expected_amount > 0`, `allocated_amount > 0`, `allocated_amount <= expected_amount`.

### 3.3 Référence de reçu des contre-écritures

Une contre-écriture devant respecter `UNIQUE (dahira_id, receipt_reference)`, le serveur génère automatiquement sa référence lors de `POST /cash/entries/:entryId/cancel` : `ANN-<receiptReference>` (ou `ANN-<receiptReference>-<4chars>` en cas de collision avec une référence manuelle existante). Le client ne fournit jamais la référence de la contre-écriture.

---

## 4. Atomicité, calcul du solde et gestion de la concurrence PostgreSQL

### 4.1 Verrou transactionnel par dahira

Toutes les opérations mutantes financières s'exécutent dans une transaction PostgreSQL (`prisma.$transaction`) qui acquiert en première instruction un verrou consultatif transactionnel scopé à la dahira :

```sql
SELECT pg_advisory_xact_lock(hashtext('finance'), hashtext($1)); -- $1 = dahiraId
```

Pourquoi un verrou unique par dahira (`'finance'`, `dahiraId`) :

1. **Protection contre la concurrence sur RM-11 (dépenses simultanées)** : si deux requêtes `POST /cash/entries/out` arrivent en même temps alors que le solde est de `10 000 FCFA` pour deux dépenses de `7 000 FCFA`, la première acquiert le verrou, constate `balance = 10 000 >= 7 000`, insère et libère le verrou au commit ; la seconde lit `balance = 3 000 < 7 000` et est refusée avec `409 INSUFFICIENT_BALANCE`. Le solde ne devient **jamais** négatif.
2. **Protection contre la double annulation concurrente (RM-10) et atomicité couplée (Q3)** : `POST /cash/entries/:entryId/cancel` vérifie sous verrou que l'écriture cible n'est pas une contre-écriture et n'est pas déjà annulée, vérifie si `direction === 'in'` que `balance >= entry.amount` (afin que l'annulation d'une entrée déjà dépensée ne rende pas le solde négatif — `409 INSUFFICIENT_BALANCE`), crée la contre-écriture `CashEntry` (`reversalOfEntryId = entry.id`, direction opposée) et passe l'éventuel `SassPayment` lié à `status = 'cancelled'` dans la **même** transaction. La contrainte PostgreSQL `UNIQUE (reversal_of_entry_id)` double cette garantie en base.
3. **Allocation déterministe des paiements Sass** : deux paiements simultanés pour le même membre sont sérialisés ; le second calcule ses allocations sur la base exacte des allocations commitées par le premier.
4. **Absence totale de deadlock** : un seul verrou par dahira supprime tout risque d'interblocage croisé et n'impacte aucunement les transactions des autres dahiras.

### 4.2 Calcul exact du solde et des totaux agrégés

- **Direction des écritures** :
  - `sass_monthly` → `direction = 'in'`
  - `manual_in` → `direction = 'in'`
  - `expense` → `direction = 'out'`
  - `reversal` → direction **opposée** à l'écriture cible (`out` si l'originale était `in` ; `in` si l'originale était `out`).
- **Solde global de caisse** : `SUM(in) - SUM(out)`. L'impact net d'une écriture et de sa contre-écriture est exactement `0` sans jamais modifier ni supprimer l'écriture d'origine.
- **Totaux agrégés (journal et synthèse mensuelle Q2)** :
  - Calculés exclusivement sur les écritures **actives** (types `sass_monthly`, `manual_in`, `expense` sans contre-écriture `reversedBy`).
  - Sur l'ensemble de l'historique : `(sassMonthlyIn + manualIn) - expensesOut === balance`.
  - Sur un mois donné (`GET /cash/summary?month=YYYY-MM`) : `monthlyTotalIn` = somme des `sass_monthly` + `manual_in` actives dont `occurredAt` appartient à `month` ; `monthlyTotalOut` = somme des `expense` actives dont `occurredAt` appartient à `month` ; `balance` = solde global de la dahira.

---

## 5. Règle exacte de non-rétroactivité de `PUT /sass/config`

Afin de lever toute ambiguïté entre configuration initiale et mise à jour tarifaire (L2-01) :

1. **Première configuration de la dahira** (aucun `SassConfig` existant) :
   - Crée `SassConfig` avec `firstConfiguredMonth = currentMonth` (`YYYY-MM` courant en `Africa/Dakar`), `monthlyAmount`, `dueDay` (`1..28`), `lateThresholdMonths` (`1..12`).
   - Crée la première ligne `SassMonthlyRate(dahiraId, effectiveFromMonth = currentMonth, monthlyAmount)`.
   - Le tarif s'applique donc **immédiatement à partir du mois courant** (`currentMonth`).
2. **Modification ultérieure d'une configuration existante** :
   - `dueDay` et `lateThresholdMonths` sont mis à jour sur `SassConfig`.
   - Si `monthlyAmount` est **identique** au tarif courant/planifié : aucune nouvelle entrée tarifaire n'est créée.
   - Si `monthlyAmount` est **modifié** :
     - Le nouveau montant prend effet à partir du **mois suivant** (`effectiveFromMonth = nextMonth(currentMonth)`).
     - Un `upsert` sur `SassMonthlyRate(dahiraId, effectiveFromMonth = nextMonth)` enregistre le nouveau tarif (corriger plusieurs fois le tarif pendant le mois courant met à jour le tarif du mois suivant sans jamais altérer le mois courant ni les mois passés).
     - `SassConfig.monthlyAmount` reflète le dernier montant configuré ; le mois courant et les mois passés continuent d'utiliser leur `SassMonthlyRate` antérieur.
     - Si un membre a déjà payé tout ou partie d'un mois futur par anticipation avant ce changement de tarif, le champ `expectedAmount` figé sur `SassPaymentAllocation` prime pour ce membre sur ce mois : aucun mois passé ou déjà réglé n'est jamais recalculé rétroactivement.
3. **Avant toute configuration** :
   - `GET /api/v1/sass/config` retourne `200` avec `{ "config": null }`.
   - `POST /api/v1/sass/payments` retourne `400` (`SASS_NOT_CONFIGURED`).

---

## 6. Contrat d'API REST `/api/v1` — Lot 2

### 6.1 Conventions et codes d'erreur transverses

- Format d'erreur inchangé : `{ "code": "<CODE_APPLICATIF>", "message": "..." }`.
- Ordre de priorité strict hérité du Lot 1 : **`429` → `401` → `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`, `FORBIDDEN`) → `405` → `404` / `400` / `409`**.
- Nouveaux `ErrorCode` ajoutés dans `backend/src/domain/access-control.ts` :
  - `405` : `METHOD_NOT_ALLOWED`
  - `409` : `RECEIPT_REFERENCE_ALREADY_EXISTS`, `INSUFFICIENT_BALANCE`, `ALREADY_CANCELLED`, `CANNOT_CANCEL_REVERSAL`, `EXEMPTION_ALREADY_EXISTS`, `MONTH_ALREADY_PAID`
  - `400` : `MEMBER_DISABLED`, `SASS_NOT_CONFIGURED`, `INVALID_CSV`, `NO_VALID_ROWS`
- Toutes les routes `/api/v1/sass/*`, `/api/v1/cash/*` et `/api/v1/members/import/*` appliquent `requireAuth` puis `requireDahiraAccess()` : le super admin reçoit systématiquement **`403 FORBIDDEN`** (RM-18), une dahira suspendue reçoit **`403 DAHIRA_SUSPENDED`** (RM-16) et un compte en attente de changement de mot de passe reçoit **`403 PASSWORD_CHANGE_REQUIRED`** (RM-03).

### 6.2 Module Sass mensuel (`/api/v1/sass`)

| Méthode et route | Autorisation | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|---|
| `GET /sass/config` | `finances:manage` | — | `200` : `{ config: { monthlyAmount, currentMonthAmount, nextMonthAmount, nextEffectiveFromMonth, dueDay, lateThresholdMonths, firstConfiguredMonth, rates: [{ effectiveFromMonth, monthlyAmount }] } \| null }` | `401` ; `403` (`FORBIDDEN`, `DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`) |
| `PUT /sass/config` | `finances:manage` | `{ monthlyAmount: int > 0, dueDay: int 1..28, lateThresholdMonths: int 1..12 }` | `200` : `{ config: SassConfigDto }` (tarif appliqué dès `currentMonth` si 1re config, sinon `nextMonth`) | `400` (`VALIDATION_ERROR`, RM-07) ; `401` ; `403` |
| `GET /sass/overview` | `finances:manage` | Query : `month=YYYY-MM` (défaut : mois courant), `status` facultatif (`up_to_date\|partial\|late\|exempt\|pending`) | `200` : `{ month, config, summary: { totalActiveMembers, eligibleMembersCount, upToDateCount, partialCount, lateCount, exemptCount, pendingCount, disabledMembersCount, totalExpectedAmount, totalCollectedAmount, collectionRatePercent, upToDateMembersRatePercent }, members: [{ memberId, fullName, memberNumber, memberStatus, monthStatus, sassStatus, expectedAmount, paidAmount, remainingAmount, unpaidDueMonthsCount, exemptionId, exemptionReason }] }` | `400` (`VALIDATION_ERROR` si `month` ou `status` invalide) ; `401` ; `403` |
| `POST /sass/payments` | `finances:manage` | `{ memberId: uuid, amount: int > 0, receiptReference: string, paidAt?: ISO8601 }` (défaut `paidAt` : maintenant) | `201` : `{ payment: { id, memberId, cashEntryId, amount, receiptReference, paidAt, status: 'active' }, allocations: [{ month, expectedAmount, allocatedAmount }], cashEntry: CashEntryDto }` | `400` (`VALIDATION_ERROR` RM-07, `MEMBER_DISABLED` RM-13, `SASS_NOT_CONFIGURED`) ; `401` ; `403` ; `404` (`NOT_FOUND` RM-15 membre hors dahira/inconnu) ; `409` (`RECEIPT_REFERENCE_ALREADY_EXISTS` RM-08) |
| `POST /sass/exemptions` | `finances:manage` | `{ memberId: uuid, months: ["YYYY-MM", ...], reason?: string }` (1 à 24 mois) | `201` : `{ exemptions: [{ id, memberId, month, reason, createdByAccountId, createdAt }] }` | `400` (`VALIDATION_ERROR`, `MEMBER_DISABLED`) ; `401` ; `403` ; `404` (`NOT_FOUND` RM-15) ; `409` (`EXEMPTION_ALREADY_EXISTS`, `MONTH_ALREADY_PAID`) |
| `DELETE /sass/exemptions/:exemptionId` | `finances:manage` | Paramètre `exemptionId` | `204` : exonération levée et calcul normal restauré | `401` ; `403` ; `404` (`NOT_FOUND` RM-15) ; `409` (`MONTH_ALREADY_PAID`) |
| `GET /sass/me` | Tout membre actif de dahira | — | `200` : `{ member: { id, fullName, memberNumber, status, joinedAt }, config, currentMonth, sassStatus, unpaidDueMonthsCount, months: [{ month, expectedAmount, paidAmount, remainingAmount, status, exemptionReason }], payments: [{ id, amount, receiptReference, paidAt, status, cancelledAt, cancellationReason, allocations: [{ month, expectedAmount, allocatedAmount }] }], exemptions: [{ id, month, reason, createdAt }] }` | `401` ; `403` (`FORBIDDEN` super admin, `DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`) |
| `GET /sass/members/:memberId` | `finances:manage` **ou** `actor.memberId === memberId` | Paramètre `memberId` | `200` : même structure que `GET /sass/me` | `401` ; `403` (`FORBIDDEN` RM-05 si autre membre sans `finances:manage`, ou super admin RM-18) ; `404` (`NOT_FOUND` RM-15 si `finances:manage` et membre hors dahira/inconnu) |

> **Précision d'ordre des contrôles sur `GET /sass/members/:memberId`** : identique à `GET /members/:memberId` du Lot 1 (`assertCanReadMemberSass` vérifié **avant** la requête DB). Ainsi, un membre simple qui tente d'accéder à un `memberId` différent du sien reçoit systématiquement `403 FORBIDDEN` (RM-05), tandis qu'un utilisateur autorisé `finances:manage` visant un `memberId` d'une autre dahira reçoit `404 NOT_FOUND` (RM-15).

### 6.3 Module Caisse immuable (`/api/v1/cash`)

| Méthode et route | Autorisation | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|---|
| `GET /cash/summary` | Tout membre actif de dahira (**Q2**) | Query : `month=YYYY-MM` (défaut : mois courant) | `200` : `{ month, monthlyTotalIn, monthlyTotalOut, balance }` — **strictement agrégé, aucune écriture ni donnée nominative** | `400` (`VALIDATION_ERROR` si `month` invalide) ; `401` ; `403` (`FORBIDDEN` super admin, `DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`) |
| `GET /cash/entries` | `finances:manage` | Query facultatives : `type` (`sass_monthly\|manual_in\|expense\|reversal`), `from` (`YYYY-MM-DD`), `to` (`YYYY-MM-DD`) | `200` : `{ balance, totals: { sassMonthlyIn, manualIn, totalIn, expensesOut, netPeriod }, entries: [{ id, direction, entryType, category, amount, label, receiptReference, occurredAt, createdBy: { accountId, fullName }, isCancelled, reversalOfEntryId, reversedByEntryId, cancellationReason, sassPaymentId, createdAt }] }` | `400` (`VALIDATION_ERROR` si `type`, `from` ou `to` invalide ou `from > to`) ; `401` ; `403` |
| `POST /cash/entries/in` | `finances:manage` | `{ amount: int > 0, label: string, receiptReference: string, occurredAt?: ISO8601 }` | `201` : `{ entry: CashEntryDto, balance }` | `400` (`VALIDATION_ERROR` RM-07, libellé/référence vide) ; `401` ; `403` ; `409` (`RECEIPT_REFERENCE_ALREADY_EXISTS` RM-08) |
| `POST /cash/entries/out` | `finances:manage` | `{ amount: int > 0, category: ExpenseCategory, label: string, receiptReference: string, occurredAt?: ISO8601 }` | `201` : `{ entry: CashEntryDto, balance }` | `400` (`VALIDATION_ERROR` RM-07, catégorie invalide/manquante, libellé/référence vide) ; `401` ; `403` ; `409` (`RECEIPT_REFERENCE_ALREADY_EXISTS` RM-08 ou `INSUFFICIENT_BALANCE` RM-11/Q1) |
| `PUT /cash/entries/:entryId` `PATCH /cash/entries/:entryId` `DELETE /cash/entries/:entryId` | Auth + Dahira + `finances:manage` | — | **Jamais de succès** — en-tête `Allow: GET, POST` | **`405 METHOD_NOT_ALLOWED`** (RM-09), évalué **après** `401` et `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`, `FORBIDDEN`) pour ne jamais court-circuiter les contrôles d'accès et sans révéler l'existence de `:entryId` |
| `POST /cash/entries/:entryId/cancel` | `finances:manage` | `{ reason: string }` (non vide après `trim()`) | `201` : `{ reversalEntry: CashEntryDto, cancelledEntryId, cancelledSassPaymentId: uuid \| null, balance }` (annulation couplée du `SassPayment` lié — **Q3**) | `400` (`VALIDATION_ERROR` si motif absent/vide RM-10) ; `401` ; `403` ; `404` (`NOT_FOUND` RM-15) ; `409` (`ALREADY_CANCELLED` RM-10, `CANNOT_CANCEL_REVERSAL` RM-10, `INSUFFICIENT_BALANCE` si l'annulation d'une entrée rendrait le solde négatif Q1) |

### 6.4 Import CSV des membres (`/api/v1/members/import`)

Dans `members.routes.ts`, les routes `/import/*` sont déclarées **avant** `/:memberId`. Le routeur accepte `application/json` (`{ csvContent: string }`, limite `256kb` héritée de `app.ts`) ainsi que `text/csv` / `text/plain` brut (limite `256kb`) sur `/import/preview` et `/import/confirm`.

| Méthode et route | Autorisation | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|---|
| `GET /members/import/template` | `members:manage` | — | `200`, `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="modele-membres-dahira.csv"` ; en-tête `nom_complet,telephone,date_adhesion` + ligne d'exemple | `401` ; `403` |
| `POST /members/import/preview` | `members:manage` | `{ csvContent: string }` ou corps `text/csv` brut (max `256 Ko`, max `500` lignes de données) | `200` : `{ summary: { totalRows, validCount, errorCount }, rows: [{ rowNumber, fullName, phone, normalizedPhone, joinedAt, status: 'valid' \| 'error', errors: [{ code, message }] }] }` — **zéro écriture DB** | `400` (`INVALID_CSV` si fichier vide/binaire/mal formé/colonnes obligatoires absentes ou `> 500` lignes) ; `401` ; `403` |
| `POST /members/import/confirm` | `members:manage` | `{ csvContent: string }` ou corps `text/csv` brut (revalidé intégralement côté serveur) | `201`, en-tête **`Cache-Control: no-store`** : `{ summary: { totalRows, createdCount, skippedCount }, created: [{ rowNumber, member: MemberDto, temporaryPassword }], skipped: [{ rowNumber, fullName, phone, errors: [{ code, message }] }] }` — crée uniquement les lignes valides (**Q4**), chaque membre créé a `mustChangePassword = true` (RM-03), secret jamais journalisé et jamais relisible | `400` (`INVALID_CSV`, `NO_VALID_ROWS` si 0 ligne valide) ; `401` ; `403` |

> **Codes d'erreur par ligne CSV** : `EMPTY_FULL_NAME`, `INVALID_PHONE`, `INVALID_JOINED_AT`, `DUPLICATE_IN_FILE`, `PHONE_ALREADY_EXISTS` (RM-06 global sur toute la plateforme). En cas de course concurrente entre la vérification et l'insertion d'une ligne (`P2002` Prisma sur `accounts.phone`), la ligne concernée est basculée dans `skipped` avec `PHONE_ALREADY_EXISTS` sans annuler les autres lignes valides ni exposer de secret.

---

## 7. Architecture Frontend Lot 2, navigation et politique hors ligne

### 7.1 Nouvelles pages et évolution de la navigation (`frontend/src/`)

- **Arborescence modulaire** (continuité `frontend/src/features/`) :
  - `features/sass/` : `api.ts`, `pages/SassPage.tsx`, composants (formulaire config Sass, tableau suivi collectif, modale paiement Sass, modale exonérations, panneau personnel `MySassSection.tsx`).
  - `features/cash/` : `api.ts`, `pages/CashPage.tsx`, composants (cartes solde & totaux, filtres journal, modales entrée manuelle / dépense / annulation avec motif obligatoire, panneau agrégé `MemberCashSummaryCard.tsx`).
  - `features/members/` : extension `api.ts` + composant `MembersCsvImportModal.tsx` (flux 3 étapes : modèle & fichier → aperçu ligne par ligne → résultat unique avec mots de passe temporaires).
- **Routes et habilitations (`App.tsx` et `AppShell.tsx`)** :
  - `canManageMembers = permissions.includes('members:manage')`
  - `canManageFinances = permissions.includes('finances:manage')`
  - Route par défaut après connexion dahira : `canManageMembers ? '/members' : canManageFinances ? '/sass' : '/my-space'`.
  - `/sass` : accessible si `canManageFinances` (Dieuwrigne, Adjoint, Trésorier ou rôle personnalisé `finances:manage`).
  - `/cash` : accessible si `canManageFinances`.
  - `/my-space` : accessible à tout membre actif de dahira ; affiche sa fiche personnelle (Lot 1), sa section **Mon Sass mensuel** (`GET /sass/me`) et la carte **Synthèse de la caisse** (`GET /cash/summary`, Q2).
  - `/members` : accessible si `canManageMembers` ; ajoute le bouton « Importer CSV » ouvrant `MembersCsvImportModal`.
  - L'espace super admin (`/super-admin*`) reste strictement séparé et n'affiche aucun lien ni donnée financière.

### 7.2 Sécurité client, secrets éphémères et cache hors ligne

- **Mots de passe temporaires d'import CSV** : stockés **uniquement** dans un état React local du composant de modale (`useState`), jamais dans TanStack Query, `localStorage`, `sessionStorage`, IndexedDB ni Cache API. L'état est remis à `null` dès la fermeture de la modale, le démontage du composant ou la déconnexion. Tout bouton de copie ou lien WhatsApp d'accueil consomme exclusivement cet état mémoire éphémère.
- **Cache hors ligne (inchangé par rapport au Lot 1)** : le Service Worker met uniquement en cache la coquille applicative statique. Aucune réponse `/api/v1/sass/*`, `/api/v1/cash/*` ou `/api/v1/members/import/*` n'est mise en cache. La déconnexion appelle `queryClient.clear()` et purge le cache applicatif.

---

## 8. Tableau de vérification croisée RM / Contrat d'API (Lot 2)

| RM | Règle métier | Cas valides et codes HTTP | Cas invalides et codes HTTP / applicatifs | Cohérence contrat & DB |
|---|---|---|---|---|
| **RM-03** | Mot de passe temporaire obligatoire à changer (membres importés CSV) | `POST /auth/password/change` → `204`, puis `GET /sass/me` → `200` | Accès à `/sass/me` ou `/cash/summary` avant changement → `403` (`PASSWORD_CHANGE_REQUIRED`) | Conforme (`requireDahiraAccess`) |
| **RM-04** | Permissions vérifiées côté serveur (`finances:manage`, `members:manage`) | Trésorier sur `/sass/*` et `/cash/*` → `200`/`201`/`204` ; Secrétaire sur `/members/import/*` → `200`/`201` | Secrétaire ou Membre sur `/sass/config`, `/sass/payments`, `/cash/entries*` → `403` (`FORBIDDEN`) ; Trésorier ou Membre sur `/members/import/*` → `403` (`FORBIDDEN`) ; retrait de rôle effectif dès la requête suivante | Conforme |
| **RM-05** | Membre simple limité à ses propres données (et synthèse agrégée Q2) | `GET /sass/me` → `200` ; `GET /sass/members/{propreId}` → `200` ; `GET /cash/summary` → `200` (totaux agrégés uniquement) | `GET /sass/members/{autreId}` sans `finances:manage` → `403` (`FORBIDDEN`) ; `GET /cash/entries` → `403` (`FORBIDDEN`) | Conforme |
| **RM-06** | Téléphone unique sur toute la plateforme (import CSV) | Import CSV de téléphones libres → `201` (`createdCount > 0`) | Doublon interne CSV (`DUPLICATE_IN_FILE`) ou téléphone existant dans la même dahira ou une autre dahira (`PHONE_ALREADY_EXISTS`) → signalé en preview (`200`) et ignoré en confirm (`skipped`, jamais créé en doublon) | Conforme (`Account.phone @unique` + revalidation confirm) |
| **RM-07** | Montant entier strictement positif en FCFA | Montant `2000` sur `PUT /sass/config`, `POST /sass/payments`, `POST /cash/entries/in`, `POST /cash/entries/out` → `200`/`201` | `0`, `-500`, `12.5`, `"abc"` sur chacune des 4 routes → `400` (`VALIDATION_ERROR`) | Conforme (`domain/money.ts`) |
| **RM-08** | Référence de reçu unique par dahira | Même référence dans Dahira A et Dahira B → `201` chacune ; références distinctes dans la même dahira → `201` | Même référence réutilisée dans la même dahira (paiement Sass, entrée manuelle ou dépense) → `409` (`RECEIPT_REFERENCE_ALREADY_EXISTS`) | Conforme (`@@unique([dahiraId, receiptReference])`) |
| **RM-09** | Écriture de caisse ni modifiable ni supprimable | Consultation `GET /cash/entries` → `200` ; annulation `POST /cash/entries/:entryId/cancel` → `201` | `PUT`, `PATCH`, `DELETE /cash/entries/:entryId` → `405` (`METHOD_NOT_ALLOWED`, après `401`/`403`) | Conforme (pas de `updated_at`, pas de méthode update/delete en dépôt) |
| **RM-10** | Annulation avec motif obligatoire et unique | `POST /cash/entries/:entryId/cancel` avec motif → `201` (contre-écriture + annulation couplée `SassPayment` Q3) | Sans motif ou motif vide → `400` (`VALIDATION_ERROR`) ; seconde annulation → `409` (`ALREADY_CANCELLED`) ; annulation d'une contre-écriture → `409` (`CANNOT_CANCEL_REVERSAL`) | Conforme (`reversalOfEntryId @unique` + verrou `pg_advisory_xact_lock`) |
| **RM-11** | Dépense supérieure au solde bloquée (Q1) | Dépense `<= balance` → `201` (y compris dépense égale au solde laissant `balance = 0`) | Dépense `> balance` → `409` (`INSUFFICIENT_BALANCE`) ; deux dépenses concurrentes dépassant ensemble le solde → 1 seule `201`, l'autre `409` (`INSUFFICIENT_BALANCE`) ; annulation d'entrée qui rendrait le solde négatif → `409` (`INSUFFICIENT_BALANCE`) | Conforme (`pg_advisory_xact_lock`) |
| **RM-13** | Membre désactivé ne reçoit plus de paiement | Paiement Sass pour membre `active` → `201` (et membre `late` reste `active` et peut payer, Q5) | `POST /sass/payments` ou `POST /sass/exemptions` pour membre `disabled` → `400` (`MEMBER_DISABLED`) | Conforme |
| **RM-15** | Isolation stricte multi-dahiras | Accès aux ressources de sa dahira → `200`/`201`/`204` | `POST /sass/payments`, `POST /sass/exemptions`, `DELETE /sass/exemptions/:id`, `GET /sass/members/:id` (avec `finances:manage`), `POST /cash/entries/:id/cancel` visant une ressource d'une autre dahira → `404` (`NOT_FOUND`) sans aucune donnée | Conforme (filtrage systématique par `req.auth.dahiraId`) |
| **RM-16** | Dahira suspendue bloquée | Opérations Lot 2 sur dahira `active` → `200`/`201`/`204` | Toute route `/sass/*`, `/cash/*`, `/members/import/*` sur dahira `suspended` → `403` (`DAHIRA_SUSPENDED`) | Conforme (`requireDahiraAccess`) |
| **RM-18** | Super admin isolé des données métier et financières | — | Toute route `/sass/*`, `/cash/*`, `/members/import/*` appelée par le super admin → `403` (`FORBIDDEN`) | Conforme (`requireDahiraAccess`) |
| **RM-12** *(hors Lot 2)* | Collecte clôturée n'accepte plus de paiement | Reportée au Lot 3 (Collectes / Sass événementiels) | Reportée au Lot 3 | Hors périmètre Lot 2 |

---

## 9. Points de vigilance pour l'implémentation TDD (Lot 2)

1. **Tests unitaires purs avant le code (`backend/tests/unit/`)** : couvrir `money.ts`, `sass.ts` (allocation arriérés + courant + anticipé, saut des mois exonérés, non-rétroactivité après hausse de tarif, calcul des statuts et seuils `dueDay`/`lateThresholdMonths`, distinction `disabled`), `cash.ts` (solde, totaux actifs, règles d'annulation) et `csv-import.ts` (virgule/point-virgule, guillemets, BOM, doublons internes, lignes invalides) avec cas valides et invalides pour chaque règle.
2. **Tests d'intégration PostgreSQL (`backend/tests/integration/`)** : inclure obligatoirement un test de **concurrence réelle** (`Promise.all`) sur deux dépenses simultanées (`POST /cash/entries/out`, RM-11) et sur deux annulations simultanées (`POST /cash/entries/:id/cancel`, RM-10), un test d'isolation multi-dahiras sur chaque route Lot 2 (RM-15), un test de non-rétroactivité tarifaire, un test de couplage annulation caisse → recalcul Sass (Q3), et la vérification des en-têtes `Cache-Control: no-store` et de l'absence de `passwordHash` / fuite de secret sur `/members/import/confirm`.
3. **Non-régression complète** : relancer l'intégralité des tests unitaires, d'intégration et E2E du Lot 1 en plus des nouveaux tests Lot 2.
