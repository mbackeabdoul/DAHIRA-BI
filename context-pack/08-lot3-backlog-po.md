# Backlog produit — Lot 3 : Collectes, Diayante, rapports financiers mensuels et cartes de membre

## 1. Objet et cadrage du Lot 3

Ce document transforme le cahier des charges en backlog produit pour le **Lot 3** (jalon **G1-Lot3 validé par le demandeur le 2026-12-31**). Les Lots 1 et 2 (authentification, gestion des dahiras, membres, rôles et 4 permissions fixes, espace super admin, Sass mensuel, caisse immuable, import CSV en 3 étapes, espace membre enrichi et coquille hors ligne) sont terminés, validés, testés (116/116) et fusionnés sur `main`. Aucun détail technique d'implémentation ni contenu des lots ultérieurs n'est inclus.

**Objectif du Lot 3 :** doter la dahira d'un suivi complet des collectes ponctuelles (Sass événementiels ou personnalisés) et des dons volontaires (Diayante) reliés automatiquement à la caisse immuable, fournir des rapports financiers mensuels fiables et imprimables calculés côté serveur, et permettre l'édition et l'impression de cartes de membre numériques avec QR code.

### Périmètre fonctionnel détaillé

#### 1.1 Collectes / Sass événementiels ou personnalisés (US-26–33, RM-12)
- **Création d'une collecte :** un utilisateur autorisé (`finances:manage`) crée une collecte en précisant son nom, une description facultative, son objectif financier global et/ou le montant cible demandé par participant (entier strictement positif en FCFA, RM-07), sa date limite, son caractère obligatoire ou facultatif, ainsi que les participants concernés (tous les membres actifs de la dahira ou une sélection de membres actifs).
- **Suivi de progression côté serveur :** pour chaque collecte, le serveur calcule le montant total collecté, l'objectif, le reste à collecter, le taux d'avancement et la situation individuelle de chaque participant ciblé (`à jour` / `payé`, `partiel`, `non payé`), ainsi que la liste des participants ayant déjà payé ou non. Les membres dont le compte est `disabled` restent clairement distingués de tout retard financier.
- **Enregistrement des paiements de collecte :** un utilisateur autorisé (`finances:manage`) enregistre un paiement (complet ou partiel) pour un membre actif de sa dahira, avec un montant entier strictement positif en FCFA (RM-07), une référence de reçu unique dans la dahira (RM-08) et la date de paiement. Chaque paiement génère automatiquement une écriture d'entrée dans la caisse immuable dotée d'un type d'écriture dédié « Collecte », distinct du Sass mensuel, des Diayante et des autres entrées manuelles (US-38), conservant auteur et date. Un membre `disabled` ne peut recevoir aucun paiement (`400`, RM-13).
- **Clôture d'une collecte (RM-12) :** un utilisateur autorisé (`finances:manage`) peut clôturer une collecte ouverte. Dès la clôture, la collecte est fermée aux paiements : toute tentative d'enregistrer un paiement sur une collecte clôturée est refusée (`409`, RM-12). La possibilité ou non de rouvrir une collecte fait l'objet de la Question 3.
- **Visibilité côté membre (US-32–33) :** chaque membre actif consulte dans son espace personnel les collectes qui le concernent (en cours et clôturées), son statut personnel pour chacune, le montant attendu et versé ainsi que l'historique de ses propres versements, sans jamais accéder aux versements nominatifs des autres membres (`403`, RM-05).

#### 1.2 Diayante — dons volontaires (US-34–38)
- **Campagnes ou causes Diayante :** un utilisateur autorisé (`finances:manage`) peut lancer et gérer des campagnes ou causes Diayante (nom, cause/description, objectif indicatif facultatif, état ouverte ou clôturée) afin de structurer les dons volontaires (Ziar, achat de matériel, entraide, etc.). Un don peut également être associé à une cause libre.
- **Dons volontaires libres :** le Diayante est par nature un don volontaire et libre, jamais obligatoire, dont le montant est un entier strictement positif en FCFA (RM-07). Le flux exact de saisie — déclaration/promesse par le membre suivie d'une confirmation de réception par le gestionnaire avant entrée en caisse, ou saisie directe uniquement par le gestionnaire — fait l'objet de la Question 1.
- **Enregistrement séparé dans la caisse immuable :** chaque Diayante encaissé génère automatiquement une écriture d'entrée en caisse de type dédié « Diayante », clairement distinguée du Sass mensuel, des Collectes et des autres entrées manuelles (US-38), avec référence de reçu unique dans la dahira (RM-08), auteur et date. Un membre `disabled` ne peut pas faire l'objet d'un encaissement (`400`, RM-13).
- **Visibilité côté membre (US-36) :** chaque membre actif consulte dans son espace personnel l'historique de ses propres Diayante (date, cause/campagne, montant, statut éventuel selon Question 1), sans jamais voir les Diayante d'un autre membre (`403`, RM-05).

#### 1.3 Rapports financiers mensuels (US-46–47)
- **Synthèse financière mensuelle calculée côté serveur :** pour un mois choisi (`AAAA-MM`), le serveur calcule intégralement à partir du journal de caisse immuable :
  - le **solde d'ouverture** du mois (cumul net des écritures antérieures au mois sélectionné),
  - le **détail des entrées du mois par nature** : Sass mensuel, Collectes, Diayante, autres entrées manuelles, et le total des entrées,
  - le **détail des dépenses du mois par catégorie** et le total des dépenses,
  - le **suivi des annulations et contre-écritures** de la période (nombre, motifs et impact neutralisé, sans jamais altérer les écritures d'origine),
  - la **variation nette du mois** et le **solde de clôture** (`solde d'ouverture + variation nette = solde de clôture`, garantissant un écart de 0 FCFA avec la caisse).
- **Impression et export (US-47) :** mise à disposition d'une vue imprimable propre et/ou d'un export PDF/données selon l'arbitrage de la Question 5. L'accès au rapport mensuel détaillé et à son impression/export est strictement réservé aux utilisateurs disposant de `finances:manage` (`403`, RM-04).
- **Continuité avec la synthèse caisse côté membre simple (Lot 2) :** la synthèse mensuelle agrégée en lecture seule déjà consultable par les membres simples continue d'intégrer l'ensemble des entrées (Sass mensuel, Collectes, Diayante, autres entrées) et dépenses de la dahira, sans jamais exposer le rapport détaillé ni aucune donnée nominative (RM-05).

#### 1.4 Cartes de membre numériques imprimables avec QR code (US-11, US-15)
- **Présentation et contenu de la carte :** carte numérique au format carte bancaire, consultable sur mobile et optimisée pour l'impression, affichant le nom de la dahira, le nom complet du membre, son numéro de membre (`DH-xxx`), sa date d'adhésion et un **QR code**. Conformément aux décisions des lots précédents, le logo personnalisé de la dahira et la photo du membre restent reportés au Lot 4.
- **Sécurité stricte du QR code :** le QR code encode **exclusivement** des données d'identification publiques de la carte (contenu exact arbitré en Question 6). Il ne contient **jamais** de secret, de mot de passe, de jeton de session, ni aucune donnée financière ou de caisse.
- **Droits d'accès :**
  - Un utilisateur disposant de `members:manage` peut consulter et imprimer la carte de tout membre de sa dahira (US-11).
  - Tout membre actif peut consulter, télécharger et imprimer **sa propre carte uniquement** depuis son espace personnel (US-15). Toute tentative de consulter la carte d'un autre membre sans `members:manage` est refusée (`403`, RM-05).
  - Le traitement des membres `disabled` (carte bloquée ou portant mention « Compte désactivé ») fait l'objet de la Question 6.

#### 1.5 Permissions, sécurité et invariants transverses du Lot 3
- **Permission `finances:manage` (`finances`) :** requise pour créer/clôturer une collecte, enregistrer un paiement de collecte, suivre la progression collective, gérer les campagnes Diayante, encaisser/confirmer un Diayante, annuler une écriture de caisse et consulter/imprimer le rapport financier mensuel. Tout autre utilisateur reçoit `403` (`FORBIDDEN`, RM-04).
- **Permission `members:manage` (`membres`) :** requise pour afficher et imprimer la carte de membre d'un autre membre de sa dahira (`403 FORBIDDEN` sinon, RM-04).
- **Membre simple :** limité à ses propres collectes et versements, ses propres Diayante, sa propre carte de membre (`403 FORBIDDEN` sur les données d'autrui, RM-05) et la synthèse agrégée de caisse autorisée au Lot 2.
- **Immuabilité de la caisse et intégrité financière :** aucune écriture de caisse issue d'une collecte ou d'un Diayante ne peut être modifiée ni supprimée (`405`, RM-09) ; toute correction passe par une annulation unique et motivée (`400` sans motif, `409` si déjà annulée ou contre-écriture, RM-10 ; couplage soumis à la Question 4). Les dépenses restent bloquées au-delà du solde disponible (RM-11).
- **Membre désactivé :** tout paiement de collecte ou encaissement Diayante pour un membre `disabled` est refusé (`400`, RM-13).
- **Isolation multi-dahiras (RM-15) :** toute demande ou action portant sur une collecte, un paiement, une campagne ou un don Diayante, un rapport mensuel ou une carte d'un membre appartenant à une autre dahira reçoit `404` sans fuite d'information.
- **Ordre de priorité et suspension :** l'ordre `429` → `401` → `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`, `FORBIDDEN`) s'applique à toutes les fonctions du Lot 3 (RM-16, RM-03).
- **Étanchéité totale super admin (RM-18) :** toute tentative du super admin d'accéder aux collectes, Diayante, rapports financiers ou cartes de membre reçoit `403` (`FORBIDDEN`).
- **Hors ligne et confidentialité :** seule la coquille applicative reste en cache hors ligne ; aucune donnée de collecte, de Diayante, de rapport financier ni aucune carte de membre n'est conservée en cache sur l'appareil, et le cache est vidé à la déconnexion.

---

## 2. Backlog priorisé et critères d'acceptation

Les critères sont formulés pour être directement vérifiables par tests (unitaires, intégration et bout en bout). Conformément à `AGENTS.md`, chaque règle métier en périmètre doit disposer d'au moins un cas valide et un cas invalide.

| ID | Besoin | Priorité | Critères d'acceptation | Traçabilité |
|---|---|---:|---|---|
| **L3-01** | Créer et configurer une collecte (Sass événementiel ou personnalisé) | P2 | Un utilisateur autorisé (`finances:manage`) peut créer une collecte pour sa dahira avec un nom obligatoire, une description facultative, un objectif global et/ou un montant demandé par participant (entier strictement positif en FCFA selon RM-07, et modalité retenue en Q2), une date limite, un caractère obligatoire ou facultatif et le périmètre des participants (tous les membres actifs ou une sélection de membres actifs de la dahira). Sont refusés : nom vide (`400`), montant nul, négatif, décimal ou texte (`400`, RM-07), sélection contenant un membre d'une autre dahira (`404`, RM-15), absence de permission `finances:manage` (`403`, RM-04). | US-26–27 ; §6.4 ; RM-04, RM-07, RM-15 |
| **L3-02** | Enregistrer un paiement de collecte relié à la caisse immuable | P2 | Un utilisateur autorisé (`finances:manage`) peut enregistrer un paiement (complet ou partiel) sur une collecte ouverte pour un membre actif de sa dahira en indiquant un montant entier strictement positif en FCFA (RM-07), une référence de reçu unique dans la dahira (RM-08) et la date de paiement. Chaque paiement crée automatiquement une écriture d'entrée en caisse de type dédié « Collecte » (distinct du Sass mensuel, des Diayante et des entrées manuelles, US-38), portant auteur et date, et met à jour les totaux calculés côté serveur. Sont refusés : montant invalide (`400`, RM-07), référence de reçu en doublon dans la dahira (`409`, RM-08), paiement sur une collecte clôturée (`409`, RM-12), paiement pour un membre `disabled` (`400`, RM-13), collecte ou membre d'une autre dahira (`404`, RM-15), absence de permission `finances:manage` (`403`, RM-04). | US-29, US-38 ; §6.4, §7 ; RM-04, RM-07–08, RM-12–13, RM-15 |
| **L3-03** | Suivre la progression d'une collecte et les participants | P2 | Un utilisateur autorisé (`finances:manage`) consulte la liste des collectes de sa dahira (filtrables par état ouverte/clôturée) et le détail d'une collecte : montant total collecté, objectif, reste à collecter, pourcentage de progression, et liste des participants avec montant attendu, montant versé, reste dû et statut calculé côté serveur (`payé`, `partiel`, `non payé`). Il peut filtrer les participants ayant payé ou non. Les membres `disabled` sont clairement distingués. Tout calcul est effectué côté serveur. L'accès sans permission `finances:manage` est refusé (`403`, RM-04) et l'accès à une collecte d'une autre dahira reçoit `404` (RM-15). | US-30 ; §6.4 ; RM-04, RM-15 |
| **L3-04** | Clôturer une collecte et bloquer tout paiement ultérieur | P2 | Un utilisateur autorisé (`finances:manage`) peut clôturer une collecte ouverte de sa dahira ; la date et l'auteur de clôture sont enregistrés. Dès la clôture, son état passe à `clôturée` (définitivement selon Q3) et toute tentative d'enregistrer un paiement sur cette collecte est refusée côté serveur (`409`, RM-12). Une seconde tentative de clôture sur une collecte déjà clôturée est refusée (`409`). L'action sans permission `finances:manage` est refusée (`403`, RM-04) et sur une collecte d'une autre dahira reçoit `404` (RM-15). | US-31 ; §6.4, §14 ; RM-04, RM-12, RM-15 |
| **L3-05** | Consulter ses collectes et versements (espace membre) | P2 | Tout membre actif authentifié consulte dans son espace personnel les collectes de sa dahira qui le concernent (ouvertes et clôturées), son statut personnel (`payé`, `partiel`, `non payé`), le montant attendu/versé et l'historique de ses propres versements, tous calculés côté serveur. Aucune donnée nominative de paiement d'un autre membre n'est visible ; toute tentative de lecture des versements d'un autre membre sans `finances:manage` est refusée (`403`, RM-05). | US-32–33 ; §4, §6.4 ; RM-05, RM-15 |
| **L3-06** | Créer et gérer des campagnes ou causes Diayante | P2 | Un utilisateur autorisé (`finances:manage`) peut créer et consulter les campagnes/causes Diayante de sa dahira (nom obligatoire, description/cause, objectif indicatif facultatif entier > 0 si renseigné selon RM-07, état ouverte/clôturée) et clôturer une campagne lorsque la collecte de dons volontaires est terminée. Une campagne clôturée n'accepte plus de nouveau don rattaché (`409`). Toute action sans `finances:manage` est refusée (`403`, RM-04) et toute ressource d'une autre dahira reçoit `404` (RM-15). | US-37 ; §6.5 ; RM-04, RM-07, RM-15 |
| **L3-07** | Enregistrer (ou déclarer puis confirmer selon Q1) un don volontaire Diayante en caisse immuable | P2 | Selon le flux retenu en Q1 : (Option A) un membre actif peut déclarer une intention de Diayante (montant entier > 0 FCFA, campagne ou cause libre) qui n'entre pas encore en caisse, puis un utilisateur `finances:manage` confirme la réception avec référence de reçu unique (RM-08) — ou enregistre directement un don remis en main propre ; (Option B) seul un utilisateur `finances:manage` enregistre directement le don. Dans tous les cas, tout don encaissé génère automatiquement une écriture d'entrée en caisse immuable de type dédié « Diayante » (distinct du Sass mensuel, des Collectes et des autres entrées manuelles, US-38), avec auteur, date et référence de reçu unique dans la dahira (RM-08). Sont refusés : montant invalide (`400`, RM-07), référence de reçu en doublon (`409`, RM-08), don encaissé pour un membre `disabled` (`400`, RM-13), confirmation ou encaissement sans `finances:manage` (`403`, RM-04), campagne ou membre d'une autre dahira (`404`, RM-15). | US-34–35, US-37–38 ; §6.5, §7 ; RM-04, RM-07–08, RM-13, RM-15 |
| **L3-08** | Consulter l'historique de ses propres Diayante (espace membre) | P2 | Tout membre actif authentifié consulte dans son espace personnel l'historique de ses propres Diayante (date, campagne/cause, montant en FCFA, référence de reçu si encaissé, et statut « en attente » / « confirmé » si Option A en Q1) ainsi que son cumul personnel. Un utilisateur `finances:manage` consulte la vue globale de tous les Diayante de sa dahira. Toute tentative d'un membre simple de lire les Diayante d'un autre membre est refusée (`403`, RM-05). | US-36–37 ; §4, §6.5 ; RM-05, RM-15 |
| **L3-09** | Garantir l'immuabilité et l'annulation motivée des écritures Collecte et Diayante en caisse | P1 | Les écritures de caisse générées par une collecte ou un Diayante sont strictement immuables : toute tentative de modification ou de suppression est refusée (`405`, RM-09). Leur annulation par un utilisateur `finances:manage` exige un motif obligatoire (`400` sinon) et ne peut avoir lieu qu'une seule fois (`409` si déjà annulée ou contre-écriture, RM-10). Selon Q4 (recommandé : couplage automatique), l'annulation crée la contre-écriture en caisse, annule le versement de collecte ou le Diayante associé et recalcule immédiatement le solde de caisse, la progression de la collecte, l'historique membre et le rapport mensuel. Les écritures de type « Collecte » et « Diayante » sont filtrables séparément dans le journal de caisse (US-38, US-45). | US-38, US-45, US-69 ; §7 ; RM-04, RM-09–11, RM-15 |
| **L3-10** | Générer le rapport financier mensuel complet côté serveur | P2 | Un utilisateur autorisé (`finances:manage`) sélectionne un mois (`AAAA-MM`) et obtient le rapport financier mensuel complet de sa dahira calculé exclusivement côté serveur : solde d'ouverture, entrées ventilées par nature (Sass mensuel, Collectes, Diayante, autres entrées manuelles) et total des entrées, dépenses ventilées par catégorie et total des dépenses, récapitulatif des annulations/contre-écritures du mois, variation nette et solde de clôture. L'égalité comptable `solde d'ouverture + total entrées - total dépenses = solde de clôture` (en tenant compte des contre-écritures) est garantie sans écart. Un mois mal formé est refusé (`400`). L'accès sans permission `finances:manage` est refusé (`403`, RM-04). | US-46 ; §6.6, §7 ; RM-04, RM-15 |
| **L3-11** | Imprimer et exporter le rapport financier mensuel | P2 | Un utilisateur autorisé (`finances:manage`) dispose pour le mois sélectionné d'une vue imprimable structurée et lisible (en-tête avec nom de la dahira, période, date d'édition, tableaux de synthèse entrées/dépenses/annulations et soldes d'ouverture et de clôture) permettant une sortie PDF propre et/ou un export selon l'option arbitrée en Q5. Les chiffres imprimés ou exportés proviennent exclusivement des calculs serveur du rapport. L'accès sans permission `finances:manage` est refusé (`403`, RM-04). | US-47 ; §6.6 ; RM-04, RM-15 |
| **L3-12** | Afficher et imprimer la carte de membre avec QR code (gestionnaire) | P2 | Un utilisateur autorisé (`members:manage`) peut consulter et imprimer la carte numérique au format carte bancaire d'un membre de sa dahira, affichant le nom de la dahira, le nom complet du membre, son numéro `DH-xxx`, sa date d'adhésion et un QR code. Le QR code contient uniquement les données d'identification publiques arbitrées en Q6 et ne contient jamais de secret, mot de passe, jeton ni donnée financière. Le comportement pour un membre `disabled` suit la décision de Q6. Toute tentative sans `members:manage` sur la carte d'un autre membre est refusée (`403`, RM-04/RM-05), et toute tentative sur un membre d'une autre dahira reçoit `404` (RM-15). | US-11 ; §6.2 ; RM-04, RM-15 |
| **L3-13** | Afficher, télécharger et imprimer sa propre carte de membre avec QR code (espace membre) | P2 | Tout membre actif authentifié peut afficher, télécharger/imprimer sa propre carte numérique au format carte bancaire depuis son espace personnel, comportant le nom de la dahira, son nom complet, son numéro `DH-xxx`, sa date d'adhésion et son QR code non sensible (Q6). Toute tentative d'un membre simple d'accéder à la carte d'un autre membre est refusée (`403`, RM-05). | US-15 ; §6.2 ; RM-05, RM-15 |
| **L3-14** | Garantir permissions, isolation multi-dahiras, suspension et étanchéité super admin sur le Lot 3 | P1 | Toutes les actions Collectes, Diayante (gestion/encaissement/confirmation) et Rapports mensuels exigent `finances:manage`, et la carte d'autrui exige `members:manage` côté serveur (`403 FORBIDDEN` sinon, RM-04), avec effet immédiat en cas de retrait de rôle. Toute lecture ou action sur une ressource Lot 3 appartenant à une autre dahira reçoit `404` sans révéler son existence (RM-15). Toute action d'une dahira suspendue reçoit `403` (`DAHIRA_SUSPENDED`, RM-16) et un compte devant changer son mot de passe reçoit `403` (`PASSWORD_CHANGE_REQUIRED`, RM-03). Le super admin reçoit systématiquement `403` (`FORBIDDEN`, RM-18) sur toute fonctionnalité Lot 3. Aucune donnée financière, rapport ou carte n'est mis en cache hors ligne. | §4, §8, §17 ; RM-03–05, RM-15–16, RM-18 |

### Matrice des permissions applicables au Lot 3

| Action Lot 3 | Dieuwrigne | Adjoint | Trésorier | Secrétaire | Resp. culturel | Membre | Rôle perso (`finances:manage`) | Rôle perso (`members:manage`) | Super admin |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Créer, suivre et clôturer une collecte ; enregistrer un paiement de collecte (`finances:manage`) | Oui | Oui | Oui | Non | Non | Non | Oui | Non | Non (`403`) |
| Consulter ses propres collectes et versements | Oui | Oui | Oui | Oui | Oui | Oui | Oui | Oui | Non (`403`) |
| Créer/clôturer une campagne Diayante ; encaisser ou confirmer un Diayante ; voir tous les Diayante (`finances:manage`) | Oui | Oui | Oui | Non | Non | Non | Oui | Non | Non (`403`) |
| Déclarer son propre Diayante (si Option A en Q1) et consulter l'historique de ses propres Diayante | Oui | Oui | Oui | Oui | Oui | Oui | Oui | Oui | Non (`403`) |
| Annuler une écriture de caisse liée à une collecte ou un Diayante (`finances:manage`) | Oui | Oui | Oui | Non | Non | Non | Oui | Non | Non (`403`) |
| Consulter et imprimer/exporter le rapport financier mensuel détaillé (`finances:manage`) | Oui | Oui | Oui | Non | Non | Non | Oui | Non | Non (`403`) |
| Consulter et imprimer la carte de membre d'un autre membre de sa dahira (`members:manage`) | Oui | Oui | Non | Oui | Non | Non | Non | Oui | Non (`403`) |
| Consulter, télécharger et imprimer sa propre carte de membre | Oui | Oui | Oui | Oui | Oui | Oui | Oui | Oui | Non (`403`) |

---

## 3. Clarifications et résolutions du cahier pour le Lot 3

| Point du cahier nécessitant précision | Décision de cadrage retenue pour le Lot 3 |
|---|---|
| US-28 et US-53 prévoient de lier une collecte (Sass événementiel) à un événement, alors que le module Événements est livré au Lot 4. | Au Lot 3, une collecte est créée avec un nom/libellé libre (ex. « Collecte Magal 2026 »). Le rattachement formel à un événement du calendrier sera activé au **Lot 4** sans remettre en cause les collectes existantes. |
| US-32 mentionne entre parenthèses « et se fixer un Sass si souhaité », alors que la création et le suivi des Sass/collectes sont pilotés par le Dieuwrigne et ses délégués financiers, tandis que les contributions libres d'initiative individuelle relèvent du Diayante. | Au Lot 3, les collectes sont créées par les gestionnaires (`finances:manage`) et les dons volontaires initiés librement par un membre passent par le **Diayante** (US-34–36). L'auto-fixation d'un Sass personnel par un membre est écartée pour éviter toute confusion entre engagement collectif et don libre. |
| US-38 impose de distinguer clairement les Diayante des cotisations et des Sass dans la caisse. | Le journal de caisse immuable distingue explicitement quatre types d'entrées : **Sass mensuel**, **Collecte**, **Diayante** et **Autre entrée manuelle**, ainsi que les dépenses catégorisées et les contre-écritures d'annulation. |
| Une collecte clôturée (RM-12) n'accepte plus de nouveau paiement, mais une erreur de saisie comptable découverte après clôture doit pouvoir être corrigée sans casser l'immuabilité (RM-09/RM-10). | La clôture bloque strictement tout **nouveau paiement** (`409`, RM-12). En revanche, l'annulation motivée d'une écriture de caisse erronée reste autorisée une seule fois (RM-10) afin de garantir l'exactitude de la caisse et du rapport mensuel. |
| La carte de membre (US-11, US-15) mentionne la dahira, le nom, le numéro de membre et la date d'adhésion, tandis que logo de dahira et photo de membre ont été reportés au Lot 4. | La carte du Lot 3 affiche le nom de la dahira, le nom complet du membre, son numéro `DH-xxx`, sa date d'adhésion et son QR code non sensible. L'ajout éventuel du logo personnalisé et de la photo interviendra au **Lot 4**. |

---

## 4. Traçabilité des règles métier (RM) — Lot 3

À l'issue du Lot 3, l'ensemble des règles métier `RM-01` à `RM-19` définies dans le cahier des charges seront couvertes et testées.

### Nouvelle règle cœur introduite au Lot 3

| Règle | Énoncé | Couverture backlog Lot 3 | Cas invalides à tester obligatoirement |
|---|---|---|---|
| **RM-12** | Une collecte clôturée est fermée aux paiements | L3-02, L3-04 | Tentative d'enregistrer un paiement sur une collecte clôturée → `409` |

### Règles financières et métier étendues au Lot 3

| Règle | Application au Lot 3 | Couverture backlog Lot 3 | Cas invalides à tester obligatoirement |
|---|---|---|---|
| **RM-07** | Tout montant (objectif/part de collecte, paiement de collecte, don Diayante, objectif de campagne) est un entier strictement positif en FCFA | L3-01, L3-02, L3-06, L3-07 | Montant nul (`0`), négatif, décimal ou texte → `400` |
| **RM-08** | La référence de reçu est unique au sein de la dahira pour tous les encaissements (Collectes et Diayante inclus) | L3-02, L3-07 | Référence déjà utilisée dans la même dahira (y compris par un Sass mensuel ou une autre écriture) → `409` ; même référence dans une autre dahira autorisée |
| **RM-09** | Aucune écriture de caisse (Collecte ou Diayante) ne peut être modifiée ni supprimée | L3-09 | Tentative de modification ou suppression d'une écriture Collecte ou Diayante → `405` |
| **RM-10** | L'annulation d'une écriture Collecte ou Diayante exige un motif et ne se fait qu'une seule fois | L3-09 | Annulation sans motif → `400` ; seconde annulation ou annulation d'une contre-écriture → `409` |
| **RM-11** | Le solde de caisse consolidé (incluant Collectes et Diayante) reste vérifié côté serveur sans solde négatif lors des dépenses | L3-09, L3-10 | Dépense dépassant le solde (y compris après annulation d'une entrée Collecte ou Diayante) → refusée côté serveur |
| **RM-13** | Un membre désactivé (`disabled`) ne peut recevoir aucun paiement ni encaissement | L3-02, L3-07 | Enregistrement d'un paiement de collecte ou d'un Diayante encaissé pour un membre `disabled` → `400` |

### Règles transverses vérifiées sur le Lot 3

| Règle | Application au Lot 3 | Couverture backlog Lot 3 | Cas invalides à tester obligatoirement |
|---|---|---|---|
| **RM-03** | Un compte devant changer son mot de passe temporaire n'accède à aucune fonction Lot 3 | L3-14 | Accès aux collectes, Diayante, rapports ou carte avant changement du mot de passe initial → `403` (`PASSWORD_CHANGE_REQUIRED`) |
| **RM-04** | Permissions vérifiées côté serveur (`finances:manage` pour Collectes, Diayante gestion et Rapports ; `members:manage` pour la carte d'autrui) | L3-01–04, L3-06–07, L3-09–12, L3-14 | Membre, Secrétaire ou Resp. culturel agissant sur Collectes/Diayante/Rapports → `403` (`FORBIDDEN`) ; Trésorier ou Membre demandant la carte d'un autre membre → `403` (`FORBIDDEN`) |
| **RM-05** | Un membre simple ne voit que ses propres collectes/versements, ses propres Diayante et sa propre carte | L3-05, L3-08, L3-13, L3-14 | Membre simple demandant les versements de collecte, les Diayante ou la carte d'un autre membre → `403` (`FORBIDDEN`) |
| **RM-15** | Isolation stricte entre dahiras | L3-01–14 | Accès ou action sur une collecte, un paiement, une campagne/don Diayante ou la carte d'un membre d'une autre dahira → `404` sans divulgation |
| **RM-16** | Une dahira suspendue est bloquée sur toutes les opérations Lot 3 | L3-14 | Toute requête Collectes, Diayante, Rapports ou Carte d'une dahira suspendue → `403` (`DAHIRA_SUSPENDED`) |
| **RM-18** | Le super admin n'accède à aucune donnée métier, financière ni carte de membre | L3-14 | Super admin appelant toute fonction Collectes, Diayante, Rapports ou Cartes → `403` (`FORBIDDEN`) |

---

## 5. Hors périmètre explicite du Lot 3

- **Lot 4 :** Événements, calendrier, participants, présences et lien formel collecte ↔ événement (US-28, US-48–55), paramètres généraux de la dahira (modification nom, ville, logo US-64), photo de membre sur fiche et carte, export/import JSON (US-65–66), journal d'activité global (US-68), tableau de bord global incluant le prochain événement (US-70).
- **Lot 5 :** Module d'apprentissage Coran et Mouridiyyah (US-56–63).
- **Espace super admin ultérieur :** Réinitialisation de l'accès du Dieuwrigne (US-74) et statistiques globales (US-75).
- **Consultation hors ligne des données financières ou personnelles** (collectes, Diayante, rapports, cartes de membre) : reportée à un lot ultérieur, conditionnée à la validation préalable d'une règle de confidentialité dédiée.
- **Hors v1 :** Paiement en ligne (Wave, Orange Money), notifications et rappels automatiques, audio du Coran, saisie hors ligne avec synchronisation, version wolof, portail public non authentifié de vérification des QR codes.

---

## 6. Décisions arbitrées par le demandeur (G1-Lot3 validé le 2026-12-31)

| Question | Décision validée |
|---|---|
| **Q1 — Diayante (flux de saisie, US-34/37)** | **Option A retenue :** le membre actif peut déclarer une promesse de Diayante (statut « en attente », non créditée en caisse) confirmée ensuite par `finances:manage` avec référence de reçu unique (RM-08) pour entrer en caisse ; `finances:manage` peut aussi enregistrer directement un don reçu en main propre. |
| **Q2 — Collectes (montant par participant, US-26/27)** | **Option A retenue :** montant cible identique pour tous les participants ciblés (tous les membres actifs ou une sélection), ou collecte libre avec objectif global seul ; paiements partiels possibles. |
| **Q3 — Collectes (réouverture après clôture, RM-12)** | **Option A retenue :** clôture définitive (`409` sur tout paiement ultérieur, aucune réouverture). |
| **Q4 — Annulation en caisse d'une écriture Collecte/Diayante (RM-10)** | **Option A retenue :** annulation couplée automatique (identique au Lot 2 pour le Sass : annule le versement Collecte ou le Diayante associé et recalcule immédiatement progression, historique membre et rapport mensuel). |
| **Q5 — Rapport financier mensuel (format, US-46/47)** | **Option A retenue :** vue imprimable A4/PDF propre depuis le navigateur + export CSV côté serveur des lignes et totaux du mois. |
| **Q6 — Carte de membre (QR code & membres désactivés, US-11/15)** | **Option A retenue :** QR code contenant uniquement les données non sensibles (nom dahira, nom complet, numéro `DH-xxx`, date d'adhésion — jamais téléphone, secret ni donnée financière) ; carte bloquée (non émise) pour un membre `disabled`. |

## 7. Statut G1-Lot3

Le jalon **G1-Lot3** est **validé le 2026-12-31** avec les arbitrages Q1 à Q6 ci-dessus. Passage au jalon **G2-Lot3** (scénarios Gherkin + architecture technique).
