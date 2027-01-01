# Backlog produit — Lot 4 : Événements, tableau de bord, paramètres et traçabilité

## 1. Objet et cadrage du Lot 4

Ce document transforme le cahier des charges en backlog produit pour le **Lot 4** (jalon **G1-Lot4**). Il s'inscrit dans la continuité exacte des Lots 1, 2 et 3 (authentification, dahiras, membres, rôles et 4 permissions fixes `members:manage`, `finances:manage`, `events:manage`, `learning:manage`, espace super admin, Sass mensuel, caisse immuable, import CSV, Collectes, Diayante, rapports financiers mensuels et cartes de membre avec QR code). Aucun choix technique d'implémentation ni contenu du Lot 5 n'est inclus.

**Objectif du Lot 4 :** permettre à chaque dahira de planifier et suivre ses événements mourides et présences (avec lien formel optionnel vers les collectes du Lot 3), offrir aux responsables un tableau de bord synthétique avec alertes utiles strictement filtrées par permissions, et doter le Dieuwrigne des paramètres de la dahira, d'un export JSON de sauvegarde sans secret et d'un journal d'activité traçable.

### 1.1 Événements, présences et lien avec les collectes (US-28, US-48–55)
- **Gestion des événements (`events:manage`) :** création, consultation, modification et annulation d'événements propres à la dahira, caractérisés par un titre obligatoire, un type mouride parmi la liste fermée (`Réunion`, `Gamou`, `Magal`, `Ziar`, `Xassida`, `Autre`), une date et heure de début (et fin facultative), un lieu/adresse et une description facultative.
- **Vues Calendrier et Liste :** consultation des événements de la dahira en vue **Calendrier** mensuel et en vue **Liste** filtrable (à venir, passés, annulés, type d'événement).
- **Participants et pointage des présences (`events:manage`) :** gestion des participants (tous les membres actifs de la dahira ou sélection) et pointage individuel des présences avec trois statuts normalisés (`present`, `absent`, `excused`), plus compteurs récapitulatifs calculés côté serveur. Un membre `disabled` ne peut pas être ajouté comme nouveau participant (RM-13) ; ses présences historiques passées restent lisibles. Les modalités d'inscription/RSVP par le membre font l'objet de la Question 2.
- **Lien formel optionnel Collecte ↔ Événement (US-28, US-53) :** une collecte du Lot 3 peut être rattachée de façon optionnelle à un événement actif de la même dahira (par `finances:manage`). La fiche événement affiche les collectes qui lui sont rattachées sans jamais exposer de détails financiers aux profils dépourvus de `finances:manage`.
- **Visibilité espace membre (`/my-space`, US-54–55) :** tout membre actif consulte les événements à venir et passés de sa dahira, leur détail complet et son propre statut de présence, sans jamais voir les présences nominatives des autres membres (`403`, RM-05).

### 1.2 Tableau de bord synthétique et alertes (US-70)
- **Indicateurs clés calculés côté serveur :** page d'accueil synthétique (`/dashboard`) adaptée au rôle et aux permissions effectives du compte connecté (Dieuwrigne et délégués) :
  - bloc **Membres** (visible si `members:manage`) : nombre de membres actifs et désactivés ;
  - bloc **Finances** (visible si `finances:manage`) : solde réel de caisse en FCFA, taux de paiement du Sass du mois en cours, collectes ouvertes ;
  - bloc **Événements** (visible par tout responsable accédant au dashboard, gestion si `events:manage`) : prochain événement à venir de la dahira et nombre d'événements du mois.
- **Alertes / cloche de notifications calculées côté serveur :** liste d'alertes actionnables strictement filtrées par permissions : cotisations Sass en retard (`finances:manage`), collectes ouvertes arrivant à échéance dans les 7 jours (`finances:manage`), événements planifiés dans les 7 prochains jours (tous profils dashboard ; rappel WhatsApp soumis à la Question 3). Aucune donnée hors permission n'est calculée ni renvoyée par l'API.

### 1.3 Paramètres de la dahira, export JSON et journal d'activité (US-64–66, US-68)
- **Paramètres de la dahira (Dieuwrigne uniquement, US-64) :** consultation et modification des informations générales de la dahira (nom, ville, adresse, description). La gestion du logo de la dahira et de la photo de membre fait l'objet de la Question 4.
- **Export JSON de sauvegarde (Dieuwrigne uniquement, US-65) :** téléchargement d'une sauvegarde JSON complète des données métier de la dahira (informations dahira, membres, rôles, configurations et paiements Sass, collectes, Diayante, écritures de caisse, événements, présences). Réponse systématiquement accompagnée de `Cache-Control: no-store`, excluant strictement tout `password_hash`, mot de passe temporaire, secret ou jeton de session. Le sort de l'import JSON (US-66) est soumis à la Question 5.
- **Journal d'activité (Dieuwrigne uniquement, US-68) :** consultation chronologique et filtrable (type d'action, auteur, période) des actions sensibles réalisées dans la dahira (gestion des membres et réinitialisations de mot de passe, rôles, paiements/annulations de caisse, collectes, événements, modifications des paramètres et exports JSON), sans jamais journaliser aucun secret ni mot de passe.

### 1.4 Invariants transverses de sécurité
- Catalogue de permissions inchangé : `members:manage`, `finances:manage`, `events:manage`, `learning:manage` + prérogatives exclusives du Dieuwrigne (paramètres, export JSON, journal d'activité, rôles, réinitialisation mot de passe membre).
- Isolation multi-dahiras stricte (`404`, RM-15), ordre de contrôle `429` → `401` → `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`, `FORBIDDEN`), étanchéité totale du super admin (`403`, RM-18).
- Hors ligne : seule la coquille applicative reste mise en cache ; aucune donnée d'événement, de tableau de bord, de paramètres, d'export JSON ou de journal n'est conservée en cache et le cache est vidé à la déconnexion.

---

## 2. Backlog priorisé et critères d'acceptation

Chaque règle métier en périmètre comporte au moins un cas valide et un cas invalide testés en TDD (`AGENTS.md`).

| ID | Besoin | Priorité | Critères d'acceptation | Traçabilité |
|---|---|---:|---|---|
| **L4-01** | Créer, modifier et annuler un événement mouride | P2 | Un utilisateur `events:manage` crée un événement pour sa dahira (titre obligatoire, type parmi `reunion`, `gamou`, `magal`, `ziar`, `xassida`, `autre`, date/heure début obligatoire, fin optionnelle ≥ début, lieu/adresse, description). Il peut modifier un événement actif et l'annuler avec motif (selon Q1). Sont refusés : titre vide, type invalide ou date/heure incohérente (`400`, RM-20), modification ou seconde annulation d'un événement déjà annulé (`409`, RM-21), absence de `events:manage` (`403`, RM-04), événement d'une autre dahira (`404`, RM-15). | US-48–49 ; RM-04, RM-15, RM-20–21 |
| **L4-02** | Consulter les événements en vue Calendrier et en vue Liste | P2 | Tout membre actif de la dahira consulte les événements de sa dahira en vue Liste (filtrable par période à venir/passés, statut et type) et en vue Calendrier mensuel, ainsi que le détail d'un événement. Un utilisateur `events:manage` accède aux actions de gestion sur ces vues. Tout accès à un événement d'une autre dahira reçoit `404` (RM-15). | US-50, US-54–55 ; RM-15 |
| **L4-03** | Gérer les participants et pointer les présences | P2 | Un utilisateur `events:manage` associe des membres actifs (tous ou sélection) à un événement non annulé et pointe leur présence parmi `present`, `absent`, `excused`. Le serveur calcule les totaux (présents, absents, excusés, taux de présence). Sont refusés : statut invalide (`400`), ajout/pointage d'un membre `disabled` (`400`, RM-13), pointage sur un événement annulé (`409`, RM-21), membre ou événement d'une autre dahira (`404`, RM-15), absence de `events:manage` (`403`, RM-04). | US-51–52 ; RM-04, RM-13, RM-15, RM-21 |
| **L4-04** | Consulter les événements et ses propres présences dans `/my-space` (+ RSVP selon Q2) | P2 | Tout membre actif voit dans `/my-space` les événements à venir et passés de sa dahira, leur détail et son propre statut de présence (plus son choix RSVP si Option A en Q2). Il ne voit jamais la liste nominative ni les présences des autres membres ; toute tentative de lecture ou de pointage des présences d'autrui sans `events:manage` est refusée (`403`, RM-05). | US-54–55 ; RM-05, RM-15 |
| **L4-05** | Lier de façon optionnelle une collecte (Lot 3) à un événement | P2 | Un utilisateur `finances:manage` peut associer (à la création ou par rattachement) une collecte ouverte de sa dahira à un événement non annulé de la même dahira, ou la détacher. La fiche événement expose les collectes liées (nom et statut ; montants collectés uniquement si l'utilisateur possède `finances:manage`). Sont refusés : rattachement à un événement annulé (`409`, RM-21) ou d'une autre dahira (`404`, RM-15), rattachement sans `finances:manage` (`403`, RM-04). L'annulation d'un événement n'altère ni la collecte ni les écritures de caisse existantes (RM-09, RM-21). | US-28, US-53 ; RM-04, RM-09, RM-15, RM-21 |
| **L4-06** | Afficher le tableau de bord synthétique adapté aux permissions | P1 | Le tableau de bord `/dashboard` (accessible au Dieuwrigne et aux délégués détenant au moins une permission) renvoie uniquement les indicateurs autorisés par les permissions du compte connecté, calculés côté serveur : membres actifs/désactivés (`members:manage`), solde de caisse réel et taux Sass du mois (`finances:manage`), prochain événement et agenda proche (tous profils dashboard). Un Membre simple sans permission reçoit `403` sur l'API dashboard (RM-04) et reste sur `/my-space` (selon Q6). Aucune donnée financière ou membre hors permission ne figure dans la réponse API (RM-24). | US-70 ; RM-04, RM-15, RM-24 |
| **L4-07** | Afficher les alertes utiles / cloche de notifications (et rappel WhatsApp selon Q3) | P2 | Le serveur calcule et expose les alertes pertinentes de la dahira selon les permissions : membres en retard de Sass (`finances:manage`), collectes ouvertes à échéance ≤ 7 jours (`finances:manage`), événements planifiés dans les 7 prochains jours. Aucune alerte financière n'est exposée sans `finances:manage` (RM-24). Si Option A en Q3, un lien de partage/rappel WhatsApp pré-rédigé côté client est proposé sans aucun appel serveur tiers ni secret. | US-70 ; RM-04, RM-15, RM-24 |
| **L4-08** | Modifier les paramètres généraux de la dahira (+ logo/photo selon Q4) | P2 | Seul le Dieuwrigne peut consulter en édition et modifier le nom, la ville, l'adresse et la description de sa dahira (et le logo/photo selon Q4). Un nom ou une ville vide est refusé (`400`). Tout délégué (Adjoint, Trésorier, Secrétaire, Resp. culturel), rôle personnalisé ou membre reçoit `403` (`FORBIDDEN`, RM-22). Toute tentative sur une autre dahira reçoit `404` (RM-15). | US-64 ; §4 ; RM-15, RM-22 |
| **L4-09** | Exporter les données de la dahira en JSON (sauvegarde sans secret) | P2 | Seul le Dieuwrigne peut déclencher l'export JSON complet des données métier de sa dahira. La réponse porte obligatoirement `Cache-Control: no-store`, contient un horodatage et la version du format, et exclut strictement tout `password_hash`, mot de passe temporaire, secret ou jeton de session (RM-23). L'export est tracé dans le journal d'activité. Tout non-Dieuwrigne reçoit `403` (RM-22). | US-65 ; §4, §6.9 ; RM-15, RM-22–23 |
| **L4-10** | Enregistrer et consulter le journal d'activité de la dahira | P2 | Les actions sensibles de la dahira (membres, réinitialisations mot de passe, rôles, paiements/annulations caisse, collectes, événements, paramètres, exports JSON) sont enregistrées côté serveur avec horodatage, auteur, type d'action et cible, sans jamais journaliser de secret ni mot de passe. Seul le Dieuwrigne peut consulter et filtrer le journal (par catégorie, auteur, date). Tout non-Dieuwrigne reçoit `403` (RM-22). Le journal d'une autre dahira est inaccessible (`404`, RM-15). | US-68 ; §4 ; RM-15, RM-22 |
| **L4-11** | Garantir permissions, isolation multi-dahiras, suspension et étanchéité super admin sur le Lot 4 | P1 | Toutes les routes Lot 4 appliquent l'ordre `429` → `401` → `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`, `FORBIDDEN`), l'effet immédiat d'un retrait de rôle, l'isolation stricte entre dahiras (`404`, RM-15), le blocage d'une dahira suspendue (`403`, RM-16) et le refus systématique du super admin (`403`, RM-18). Aucune donnée Lot 4 n'est mise en cache hors ligne. | §4, §8, §17 ; RM-03–05, RM-15–16, RM-18 |

### Matrice des permissions applicables au Lot 4

| Action Lot 4 | Dieuwrigne | Adjoint | Trésorier | Secrétaire | Resp. culturel | Membre | Rôle perso (`events:manage`) | Super admin |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Créer, modifier, annuler un événement ; gérer participants et présences (`events:manage`) | Oui | Oui | Non | Oui | Non | Non | Oui | Non (`403`) |
| Voir les événements, leur détail et ses propres présences (`/my-space`) | Oui | Oui | Oui | Oui | Oui | Oui | Oui | Non (`403`) |
| Lier / détacher une collecte à un événement (`finances:manage`) | Oui | Oui | Oui | Non | Non | Non | Non | Non (`403`) |
| Accéder au tableau de bord `/dashboard` et alertes (filtrés par permissions) | Oui (tout) | Oui (tout) | Oui (finances + agenda) | Oui (membres + agenda) | Oui (agenda) | Non (`403`) | Oui (agenda) | Non (`403`) |
| Modifier les paramètres de la dahira, exporter le JSON, consulter le journal d'activité | Oui | Non (`403`) | Non (`403`) | Non (`403`) | Non (`403`) | Non (`403`) | Non (`403`) | Non (`403`) |

---

## 3. Clarifications et résolutions de contradictions du cahier des charges

| Point ambigu ou contradictoire dans le cahier | Décision de cadrage retenue pour le Lot 4 |
|---|---|
| §6.9 note « D » (Dieuwrigne ou délégué) pour US-64 (paramètres), US-65 (export JSON) et US-66 (import JSON), alors que §4 réserve explicitement paramètres et sauvegardes au **Dieuwrigne seul**. | Application stricte de §4 : paramètres de la dahira, export JSON et journal d'activité (US-68) sont **exclusivement réservés au Dieuwrigne** (`403 FORBIDDEN` pour tout délégué ou rôle personnalisé). |
| US-70 affiche sur le tableau de bord membres, solde, prochain événement et taux de cotisation pour « D », mais un Secrétaire n'a pas `finances:manage` et un Trésorier n'a pas `members:manage`. | Le tableau de bord et les alertes sont **filtrés côté serveur selon les permissions exactes** du compte connecté : aucune donnée financière n'est renvoyée sans `finances:manage` ni statistique membres sans `members:manage` (RM-24). |
| §5 classe « notifications et rappels » hors v1, alors que les responsables ont besoin d'alertes utiles (retards, événements proches, collectes à échéance). | Aucun envoi externe (push serveur, SMS, email payant) n'est introduit : seules des **alertes internes calculées côté serveur** (et éventuellement un lien WhatsApp pré-rédigé côté client selon Q3) sont livrées au Lot 4. |
| US-28 / US-53 lient Collecte et Événement entre deux permissions distinctes (`finances:manage` et `events:manage`). | Le rattachement/détachement relève de `finances:manage` sur la collecte ; la fiche événement affiche les collectes liées en lecture (montants réservés à `finances:manage`). |
| US-49 cite 5 types (`Gamou`, `Magal`, `Réunion`, `Ziar`, `Xassida`) sans catégorie générique. | Ajout du type `Autre` dans la liste fermée des 6 types d'événements. |
| US-66 (import JSON, P3) peut entrer en conflit avec l'immuabilité comptable de la caisse (RM-09). | Export JSON livré au Lot 4 sans secret (`Cache-Control: no-store`) ; report de l'import JSON recommandé en Q5. |

---

## 4. Traçabilité des règles métier (RM) — Lot 4

### Nouvelles règles propres au Lot 4

| Règle | Énoncé | Couverture backlog | Cas invalides à tester obligatoirement |
|---|---|---|---|
| **RM-20** | Un événement possède un titre non vide, un type parmi les 6 types autorisés et une date/heure cohérente (`fin >= début` si renseignée) | L4-01 | Titre vide, type hors liste ou date de fin antérieure au début → `400` |
| **RM-21** | Un événement annulé n'accepte plus de modification, de pointage de présence ni de nouveau rattachement de collecte ; son annulation n'altère ni les collectes ni la caisse | L4-01, L4-03, L4-05 | Modification, pointage ou rattachement de collecte sur un événement annulé → `409` ; collecte liée et solde de caisse inchangés |
| **RM-22** | Seul le Dieuwrigne modifie les paramètres de la dahira, exporte la sauvegarde JSON et consulte le journal d'activité | L4-08, L4-09, L4-10 | Adjoint, Trésorier, Secrétaire, rôle personnalisé ou Membre appelant paramètres, export JSON ou journal → `403` (`FORBIDDEN`) |
| **RM-23** | L'export JSON de sauvegarde ne contient jamais aucun `password_hash`, mot de passe temporaire, secret ou jeton, et porte `Cache-Control: no-store` | L4-09 | Vérification sur la réponse export : absence de `password_hash`/secrets et présence de `Cache-Control: no-store` |
| **RM-24** | Le tableau de bord et les alertes sont filtrés côté serveur selon les permissions du compte ; aucune donnée hors permission n'est exposée | L4-06, L4-07 | Secrétaire appelant `/dashboard` ne reçoit aucun solde/taux Sass/alerte financière ; Membre simple → `403` (`FORBIDDEN`) |

### Règles existantes vérifiées sur le Lot 4

| Règle | Application au Lot 4 | Couverture backlog | Cas invalides à tester obligatoirement |
|---|---|---|---|
| **RM-03** | Changement obligatoire du mot de passe temporaire avant tout accès Lot 4 | L4-11 | Accès événements, dashboard, paramètres, export ou journal avant changement → `403` (`PASSWORD_CHANGE_REQUIRED`) |
| **RM-04** | Permissions vérifiées côté serveur (`events:manage`, `finances:manage`, `members:manage`) | L4-01, L4-03, L4-05–07, L4-11 | Trésorier ou Membre créant un événement ou pointant une présence → `403` ; Secrétaire liant une collecte → `403` |
| **RM-05** | Un membre simple ne voit que ses propres présences, jamais celles d'autrui | L4-04, L4-11 | Membre simple demandant la feuille de présence d'un événement ou d'un autre membre → `403` (`FORBIDDEN`) |
| **RM-13** | Un membre désactivé (`disabled`) ne peut pas être ajouté ni pointé sur un événement | L4-03 | Ajout ou pointage d'un membre `disabled` → `400` |
| **RM-15** | Isolation stricte multi-dahiras sur toutes les ressources Lot 4 | L4-01–11 | Lecture/action sur un événement, une présence, les paramètres ou le journal d'une autre dahira → `404` |
| **RM-16** | Dahira suspendue bloquée sur toutes les opérations Lot 4 | L4-11 | Requête d'une dahira suspendue sur toute route Lot 4 → `403` (`DAHIRA_SUSPENDED`) |
| **RM-18** | Super admin bloqué sur toutes les routes métier Lot 4 | L4-11 | Super admin appelant événements, dashboard, paramètres, export ou journal → `403` (`FORBIDDEN`) |

---

## 5. Hors périmètre explicite du Lot 4

- **Lot 5 :** Module d'apprentissage Coran & Mouridiyyah, niveaux et suivi de progression (US-56–63).
- **Espace super admin ultérieur :** Réinitialisation de l'accès du Dieuwrigne (US-74) et statistiques globales (US-75).
- **Hors v1 :** Paiements en ligne / Mobile Money (Wave, Orange Money), notifications push serveur / SMS / emails automatisés payants, audio du Coran, consultation hors ligne des données métier (conditionnée à une règle de confidentialité dédiée), saisie hors ligne avec synchronisation, version wolof.
- **Import JSON de réinitialisation (US-66) :** recommandé hors Lot 4 (arbitré en Q5).

---

## 6. Décisions arbitrées par le demandeur (G1-Lot4 validé le 2027-01-01)

| Question | Décision retenue |
|---|---|
| **Q1 — Cycle de vie d'un événement & collecte liée** | **Option A** : modification autorisée tant que l'événement est actif, annulation avec motif (pas de suppression physique), pointage réservé à `events:manage` ; toute collecte liée reste intacte (jamais annulée ni supprimée en caisse) avec mention « Événement annulé » et refus de tout nouveau rattachement (`409`). |
| **Q2 — Participation / RSVP d'un membre** | **Option A** : un membre actif peut déclarer son intention (RSVP : `going` / `not_going` / `maybe`) depuis `/my-space`, distincte du pointage officiel des présences (`present` / `absent` / `excused`) exclusivement validé par `events:manage`. |
| **Q3 — Alertes & rappels** | **Option A** : alertes calculées côté serveur dans la cloche du tableau de bord (retards Sass, événements < 7 jours, collectes à échéance, strictement filtrées par permissions) **+** bouton de partage/rappel WhatsApp pré-rédigé côté client (zéro serveur externe ni secret). |
| **Q4 — Logo de la dahira & photo de membre** | **Option A** : upload image sécurisé au Lot 4 (PNG/JPEG/WebP uniquement, max 512 Ko, validation stricte MIME et signature binaire côté serveur, servi uniquement via route authentifiée isolée par dahira, zéro service tiers), affiché dans l'en-tête, la fiche membre et la carte de membre. |
| **Q5 — Export JSON & Journal d'activité** | **Option A** : export JSON complet sans `password_hash`/secret (`Cache-Control: no-store`) et journal d'activité réservés au Dieuwrigne ; import JSON destructif (US-66) reporté hors Lot 4 pour préserver l'immuabilité comptable de la caisse. |
| **Q6 — Page d'accueil après connexion** | **Option A** : redirection automatique après connexion du Dieuwrigne et de tout délégué (détenant au moins une permission) vers `/dashboard`, tout en conservant `/my-space` comme page d'accueil par défaut du Membre simple. |

---

## 7. Statut G1-Lot4

**Validé par décision humaine le 2027-01-01** (Options A retenues pour Q1 à Q6). Passage autorisé au jalon **G2-Lot4** (scénarios Gherkin et architecture technique).
