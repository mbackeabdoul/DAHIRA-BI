# Backlog produit — Lot 2 : Sass mensuel, caisse et import CSV des membres

## 1. Objet et cadrage du Lot 2

Ce document transforme le cahier des charges en backlog produit pour le **Lot 2** (jalon **G1-Lot2 validé par le demandeur le 2026-12-31**). Le Lot 1 (authentification, gestion des dahiras, membres, rôles et 4 permissions fixes, espace super admin, isolation multi-dahiras et coquille hors ligne) est terminé, validé et fusionné sur `main`. Aucun détail d'implémentation technique ni contenu des lots ultérieurs n'est inclus.

**Objectif du Lot 2 :** permettre au Dieuwrigne et à ses délégués autorisés de gérer les cotisations mensuelles régulières (Sass mensuel) et la caisse immuable de la dahira avec des calculs fiables côté serveur, permettre aux membres de suivre leur propre situation de cotisation, et accélérer l'enrôlement des membres par import CSV avec aperçu préalable.

### Périmètre fonctionnel détaillé

#### 1.1 Sass mensuel (cotisations mensuelles régulières)
- **Configuration du Sass mensuel :** définition du montant mensuel unique par dahira (entier strictement positif en FCFA, RM-07), de la date limite mensuelle (jour d'échéance dans le mois) et du délai en nombre de mois impayés avant passage au statut « en retard de cotisation ». Un changement de montant ne s'applique qu'aux mois suivants et ne modifie jamais rétroactivement les mois passés ou déjà réglés.
- **Échéances et enregistrement des paiements :** saisie côté serveur d'un paiement complet, partiel ou anticipé/excédentaire pour un membre actif de la dahira.
  - Un paiement partiel laisse le mois concerné au statut **partiel** tant que le cumul versé reste inférieur au montant dû du mois.
  - Un paiement supérieur au reste dû du mois couvre d'abord les échéances en retard les plus anciennes, puis le mois courant, puis les mois suivants par anticipation.
  - Chaque paiement validé génère automatiquement une écriture d'entrée en caisse de type Sass mensuel, dotée d'une référence de reçu unique (RM-08), de son auteur et de sa date.
- **Exonérations :** un membre peut être exonéré de Sass mensuel pour un ou plusieurs mois donnés (par exemple pour motif social ou décision du Dieuwrigne). Un membre exonéré n'apparaît pas en retard pour la période concernée et n'est pas compté parmi les impayés sur ces mois.
- **Calcul des statuts côté serveur :** les statuts de cotisation (**à jour**, **partiel**, **en retard**, **exonéré**) et les montants dus/payés sont calculés exclusivement côté serveur.
- **Distinction stricte avec le statut de compte `disabled` :** le statut financier « en retard de cotisation » relève uniquement du suivi Sass ; il ne désactive jamais automatiquement un compte utilisateur. À l'inverse, un membre dont le compte est **désactivé** (`disabled`, Lot 1) ne peut recevoir aucun paiement (RM-13, refus `400`).

#### 1.2 Caisse (journal financier immuable)
- **Journal d'écritures immuable :** toutes les opérations financières de la dahira sont enregistrées dans un journal unique comprenant les entrées issues du Sass mensuel, les autres entrées manuelles et les sorties/dépenses (avec catégorisation des dépenses). Chaque écriture conserve de façon immuable son auteur, sa date, son type, son montant entier strictement positif en FCFA (RM-07), son libellé et sa référence de reçu unique dans la dahira (RM-08).
- **Calcul du solde côté serveur :** le solde de caisse et les totaux agrégés par type d'écriture sont systématiquement calculés côté serveur à partir des écritures, sans jamais faire confiance aux montants calculés côté client.
- **Immuabilité et annulation par contre-écriture :** aucune écriture de caisse ne peut être modifiée ni supprimée (RM-09, refus `405`, règle permanente `AGENTS.md`). En cas d'erreur de saisie, une écriture active est annulée **une seule fois**, avec un **motif obligatoire** (RM-10 : refus `400` sans motif, refus `409` si déjà annulée ou si l'on tente d'annuler une contre-écriture), par génération d'une contre-écriture datée portant son auteur, puis ressaisie si nécessaire.
- **Consultation et filtrage :** consultation de l'historique complet des écritures avec filtrage par type (entrée Sass, autre entrée, dépense, annulation) et par période/date.
- **Contrôle de dépassement de solde (RM-11) :** la règle à appliquer lorsqu'une dépense dépasse le solde disponible fait l'objet d'un arbitrage explicite avant G2-Lot2 (Question 1).

#### 1.3 Import CSV des membres (US-06–07)
- **Modèle et analyse CSV :** téléchargement d'un modèle CSV simple (colonnes obligatoires `nom_complet` et `telephone`, colonne facultative `date_adhesion`). L'envoi d'un fichier qui n'est pas un CSV valide ou auquel il manque une colonne obligatoire est refusé (`400`).
- **Aperçu avant confirmation :** le serveur analyse le fichier sans rien créer en base et restitue un aperçu ligne par ligne distinguant les lignes valides, les erreurs de format (nom vide, téléphone mal formé, date invalide) et les doublons (doublons internes au fichier ou téléphones déjà utilisés sur toute la plateforme selon RM-06).
- **Confirmation et remise unique des mots de passe temporaires :** lors de la confirmation, le serveur revalide les règles métier (dont l'unicité globale du téléphone RM-06), génère les numéros de membres et génère pour chaque compte créé un mot de passe temporaire aléatoire cryptographiquement sûr. Seul le hash est conservé en base ; la liste des mots de passe temporaires est remise **une seule fois** dans la réponse de confirmation, avec `Cache-Control: no-store`, jamais journalisée et jamais relisible ensuite. Chaque membre importé doit obligatoirement changer son mot de passe à sa première connexion (RM-03).

#### 1.4 Permissions, sécurité et contraintes transverses du Lot 2
- **Permission `finances:manage` (`finances`) :** requise pour toute action de gestion du Sass mensuel et de la caisse (configuration, paiements, exonérations, suivi collectif, entrées manuelles, dépenses, annulations, journal de caisse). Elle est détenue par le Dieuwrigne, l'Adjoint, le Trésorier ou tout membre disposant d'un rôle personnalisé incluant `finances:manage`. Tout autre utilisateur reçoit `403` (`FORBIDDEN`, RM-04).
- **Permission `members:manage` (`membres`) :** requise pour prévisualiser et confirmer un import CSV de membres (Dieuwrigne, Adjoint, Secrétaire ou rôle personnalisé incluant `members:manage`). Tout autre utilisateur reçoit `403` (`FORBIDDEN`, RM-04).
- **Membre simple :** accède uniquement à son propre statut et à son historique de Sass mensuel (RM-05, refus `403` sur les données d'autrui). La visibilité d'une synthèse caisse côté membre simple fait l'objet de la Question 2 ; en aucun cas un membre simple ne peut voir les écritures nominatives ou les paiements d'un autre membre.
- **Isolation multi-dahiras (RM-15) :** toute tentative d'accéder ou d'agir sur une configuration Sass, un paiement, une exonération, une écriture de caisse ou un membre appartenant à une autre dahira est refusée avec `404` sans révéler l'existence de la ressource.
- **Interdiction totale pour le super admin (RM-18) :** toute tentative du super admin d'accéder aux données ou actions Sass, caisse ou import CSV de membres est refusée avec `403` (`FORBIDDEN`).
- **Ordre de priorité et suspension :** l'ordre `429` → `401` → `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED`, `FORBIDDEN`) établi au Lot 1 s'applique à toutes les actions du Lot 2 (RM-16, RM-03).
- **Hors ligne et confidentialité :** conformément à la décision du Lot 1, aucune donnée financière ni personnelle (Sass, caisse, mots de passe temporaires d'import CSV) n'est mise en cache sur l'appareil ; seule la coquille applicative reste en cache et le cache est vidé à la déconnexion.

---

## 2. Backlog priorisé et critères d'acceptation

Les critères sont formulés pour être directement vérifiables par tests (unitaires, intégration et bout en bout). Conformément à `AGENTS.md`, chaque règle métier en périmètre doit disposer d'au moins un cas valide et un cas invalide.

| ID | Besoin | Priorité | Critères d'acceptation | Traçabilité |
|---|---|---:|---|---|
| **L2-01** | Configurer le Sass mensuel de la dahira | P1 | Un utilisateur autorisé (`finances:manage`) peut définir et mettre à jour le montant mensuel du Sass (entier strictement positif en FCFA), le jour limite de paiement dans le mois (1 à 28) et le nombre de mois impayés déclenchant le statut « en retard de cotisation ». Un montant nul, négatif, décimal ou non numérique est refusé (`400`, RM-07). Une modification du montant mensuel s'applique uniquement aux mois futurs et ne modifie ni le montant dû ni le statut des mois passés ou déjà réglés. Sans permission `finances:manage`, l'action est refusée (`403`, RM-04). | US-16–18 ; §7 ; RM-04, RM-07 |
| **L2-02** | Enregistrer un paiement de Sass mensuel (complet, partiel ou anticipé) | P1 | Un utilisateur autorisé (`finances:manage`) peut enregistrer un paiement pour un membre actif de sa dahira en indiquant le montant entier strictement positif en FCFA (RM-07), la référence de reçu unique (RM-08) et la date de paiement. Un paiement partiel laisse l'échéance au statut `partiel` jusqu'à atteinte du montant mensuel complet. Un paiement supérieur au reste dû couvre automatiquement les échéances en retard les plus anciennes, puis le mois courant, puis les mois suivants par anticipation. Chaque paiement crée automatiquement une écriture d'entrée en caisse de type Sass mensuel conservant auteur et date. Sont refusés : montant invalide (`400`, RM-07), référence de reçu déjà utilisée dans la dahira (`409`, RM-08), paiement pour un membre désactivé (`400`, RM-13), membre d'une autre dahira (`404`, RM-15), absence de permission `finances:manage` (`403`, RM-04). | US-19–21 ; §7 ; RM-04, RM-07–08, RM-13, RM-15 |
| **L2-03** | Exonérer un membre du Sass mensuel sur une période | P2 | Un utilisateur autorisé (`finances:manage`) peut exonérer un membre actif de sa dahira sur un ou plusieurs mois donnés (avec motif facultatif, auteur et date enregistrés). Pour chaque mois exonéré, le statut calculé du membre est `exonéré` et ce mois ne compte jamais dans les impayés ni dans le retard de cotisation. Une exonération peut être annulée/levée pour un mois non réglé afin de restaurer le calcul normal. Toute tentative sur un membre d'une autre dahira reçoit `404` (RM-15) et toute tentative sans permission `finances:manage` reçoit `403` (RM-04). | US-22 ; §7 ; RM-04, RM-15 |
| **L2-04** | Suivre les membres à jour, partiels, en retard et exonérés | P1 | Un utilisateur autorisé (`finances:manage`) consulte la situation mensuelle des membres de sa dahira avec leurs statuts calculés côté serveur (`à jour`, `partiel`, `en retard`, `exonéré`), les montants payés/restants et le taux de cotisation du mois sélectionné. Il peut filtrer la liste par mois et par statut. Les membres désactivés restent clairement distingués par leur statut de compte (`disabled`) afin de ne jamais être confondus avec les membres « en retard de cotisation ». L'accès sans permission `finances:manage` est refusé (`403`, RM-04). | US-23 ; §7 ; RM-04, RM-15 |
| **L2-05** | Consulter son statut et son historique de Sass (espace membre) | P1 | Tout membre actif authentifié consulte dans son espace personnel son statut actuel de cotisation (`à jour`, `partiel`, `en retard`, `exonéré`), le détail de ses échéances et son historique de paiements et d'exonérations, calculés côté serveur. Aucune donnée financière d'un autre membre n'est accessible ; toute tentative de lecture de l'historique ou du statut Sass d'un autre membre sans permission `finances:manage` est refusée (`403`, RM-05). | US-24–25 ; §4 ; RM-05, RM-15 |
| **L2-06** | Consulter le solde et l'historique de la caisse | P1 | Un utilisateur autorisé (`finances:manage`) consulte le solde actuel de la caisse et les totaux agrégés par type d'écriture (entrées Sass mensuel, autres entrées manuelles, dépenses), tous calculés côté serveur à partir des écritures non annulées et des contre-écritures. Il consulte l'historique complet (date, type, catégorie éventuelle, libellé, montant en FCFA, référence de reçu, auteur, statut actif/annulé et lien éventuel vers la contre-écriture) et peut filtrer par type et par plage de dates. L'accès sans permission `finances:manage` est refusé (`403`, RM-04). | US-38–40, US-44–45 ; §7 ; RM-04, RM-15 |
| **L2-07** | Enregistrer une entrée manuelle en caisse | P1 | Un utilisateur autorisé (`finances:manage`) peut enregistrer une entrée manuelle distincte du Sass mensuel (montant entier strictement positif en FCFA, libellé obligatoire, référence de reçu unique, date). L'auteur et la date sont enregistrés côté serveur et le solde est immédiatement recalculé. Sont refusés : montant invalide (`400`, RM-07), libellé vide (`400`), référence de reçu déjà utilisée dans la dahira (`409`, RM-08), absence de permission `finances:manage` (`403`, RM-04). | US-38, US-41 ; §7 ; RM-04, RM-07–08 |
| **L2-08** | Enregistrer une dépense catégorisée en caisse | P1 | Un utilisateur autorisé (`finances:manage`) peut enregistrer une sortie/dépense en précisant le montant entier strictement positif en FCFA, une catégorie de dépense, un libellé/motif obligatoire, une référence de pièce/reçu unique et la date. L'auteur et la date sont enregistrés côté serveur et le solde est immédiatement recalculé. Sont refusés : montant invalide (`400`, RM-07), libellé ou catégorie manquant (`400`), référence de reçu en doublon (`409`, RM-08), dépassement du solde selon la règle arbitrée en Question 1 (RM-11), absence de permission `finances:manage` (`403`, RM-04). | US-42–43 ; §7 ; RM-04, RM-07–08, RM-11 |
| **L2-09** | Garantir l'immuabilité et annuler une écriture de caisse avec motif | P1 | Aucune écriture de caisse ne peut être modifiée ni supprimée ; toute tentative de modification ou de suppression est refusée (`405`, RM-09). Un utilisateur autorisé (`finances:manage`) peut annuler une écriture active de sa dahira en fournissant un motif obligatoire : l'annulation crée une contre-écriture immuable portant son auteur, sa date et le motif, qui neutralise l'impact de l'écriture initiale sur le solde. Une annulation sans motif est refusée (`400`, RM-10). Une seconde tentative d'annulation sur une écriture déjà annulée, ou une tentative d'annuler une contre-écriture, est refusée (`409`, RM-10). L'effet sur un paiement Sass lié suit la décision retenue en Question 3. | US-69 ; §7 ; RM-04, RM-09–10, RM-15 |
| **L2-10** | Consulter la visibilité caisse autorisée côté membre simple | P2 | Selon l'option retenue en Question 2 : soit aucun écran caisse n'est exposé au membre simple, soit le membre simple consulte en lecture seule uniquement le solde global ou la synthèse mensuelle agrégée (total entrées, total dépenses, solde) de sa dahira, calculée côté serveur. En aucun cas le membre simple ne peut voir le détail nominatif des écritures ni la situation financière d'un autre membre (`403`, RM-05). | §13, §15 ; RM-05, RM-15 |
| **L2-11** | Télécharger le modèle CSV et prévisualiser un import de membres | P2 | Un utilisateur autorisé (`members:manage`) peut télécharger un modèle CSV (`nom_complet`, `telephone`, `date_adhesion` facultative) et soumettre un fichier CSV pour analyse préalable. Un fichier non CSV, illisible ou dépourvu des colonnes obligatoires est refusé (`400`). L'aperçu restitue ligne par ligne le statut (`valide` ou `erreur` avec motif précis : nom vide, téléphone invalide, date invalide, doublon dans le fichier ou téléphone déjà utilisé sur la plateforme selon RM-06) et les compteurs de synthèse, sans créer aucun compte ni fiche en base. L'action sans permission `members:manage` est refusée (`403`, RM-04). | US-06–07 ; §18 ; RM-04, RM-06 |
| **L2-12** | Confirmer l'import CSV et remettre les mots de passe temporaires une seule fois | P2 | Après aperçu, un utilisateur autorisé (`members:manage`) confirme l'import selon le mode retenu en Question 4 (lignes valides uniquement ou tout-ou-rien). Le serveur revalide toutes les règles métier à la confirmation (dont l'unicité globale du téléphone RM-06), crée les comptes et fiches membres avec numéro de membre généré côté serveur et date d'adhésion (date du jour par défaut), et génère pour chaque compte un mot de passe temporaire aléatoire cryptographiquement sûr. Seul le hash est conservé ; la réponse de confirmation porte `Cache-Control: no-store`, remet les mots de passe temporaires une seule fois, n'est jamais journalisée et ne peut jamais être relue ensuite. Chaque membre créé doit changer son mot de passe à sa première connexion (`403 PASSWORD_CHANGE_REQUIRED`, RM-03). | US-06–07 ; §6.1, §18 ; RM-03–04, RM-06 |
| **L2-13** | Garantir permissions, isolation multi-dahiras et étanchéité super admin sur le Lot 2 | P1 | Toutes les actions Sass et caisse exigent `finances:manage` et les actions d'import CSV exigent `members:manage` côté serveur (`403 FORBIDDEN` sinon, RM-04), y compris après retrait immédiat d'un rôle. Toute lecture ou action sur une ressource Sass, caisse ou membre appartenant à une autre dahira reçoit `404` sans fuite d'information (RM-15). Toute action d'une dahira suspendue est bloquée avec `403` (`DAHIRA_SUSPENDED`, RM-16). Le super admin reçoit systématiquement `403` (`FORBIDDEN`, RM-18) sur toute opération Sass, caisse ou import CSV. Aucune donnée financière ou mot de passe temporaire n'est mis en cache hors ligne. | §4, §8, §17 ; RM-04, RM-15–16, RM-18 |

### Matrice des permissions applicables au Lot 2

| Action Lot 2 | Dieuwrigne | Adjoint | Trésorier | Secrétaire | Resp. culturel | Membre | Rôle perso (`finances:manage`) | Rôle perso (`members:manage`) | Super admin |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Configurer et gérer le Sass mensuel, paiements, exonérations, suivi collectif (`finances:manage`) | Oui | Oui | Oui | Non | Non | Non | Oui | Non | Non (`403`) |
| Consulter son propre statut et historique Sass | Oui | Oui | Oui | Oui | Oui | Oui | Oui | Oui | Non (`403`) |
| Gérer la caisse : solde, journal, entrées manuelles, dépenses, annulations (`finances:manage`) | Oui | Oui | Oui | Non | Non | Non | Oui | Non | Non (`403`) |
| Voir la synthèse agrégée de caisse (selon Question 2) | Oui | Oui | Oui | Selon Q2 | Selon Q2 | Selon Q2 | Oui | Selon Q2 | Non (`403`) |
| Importer des membres par CSV : aperçu et confirmation (`members:manage`) | Oui | Oui | Non | Oui | Non | Non | Non | Oui | Non (`403`) |

---

## 3. Clarifications et résolutions du cahier pour le Lot 2

| Point du cahier nécessitant précision | Décision de cadrage retenue pour le Lot 2 |
|---|---|
| Le §6.3 évoque des cotisations « hebdomadaires, mensuelles ou annuelles » (US-16..25) et le §6.4 des « Sass » personnalisés liés aux événements (US-26..33), tandis que les §§7, 11, 15 et 16 nomment le Lot 2 « Sass mensuel, caisse et import CSV ». | Le Lot 2 livre le **Sass mensuel** (cotisation régulière mensuelle, montant unique par dahira avec exonérations individuelles, US-16..25). Les **Collectes / Sass événementiels ou personnalisés** (US-26..33) et les **Diayante** (US-34..37) relèvent du **Lot 3**. La confirmation du montant unique au Lot 2 fait l'objet de la Question 6. |
| RM-08 impose l'unicité de la référence de reçu (`409`) sans préciser si l'unicité est globale ou par dahira. | L'unicité de la référence de reçu est appliquée **par dahira** : chaque dahira gère librement sa propre numérotation (ex. `REC-2026-001`) sans pouvoir deviner ni entrer en collision avec les références d'une autre dahira (respect de RM-15). |
| Le tableau §14 associe le code `409` à RM-11 (dépense dépassant le solde), alors qu'une règle de validation métier peut aussi être discutée en `400` ou `409`. | Le principe métier (bloquer vs autoriser avec alerte) est soumis à arbitrage en Question 1 ; en cas de blocage, le contrat de spécification G2-Lot2 alignera le code d'erreur retenu de façon uniforme entre spécifications, API et tests. |
| US-70 prévoit un tableau de bord global incluant le prochain événement, alors que les événements sont livrés au Lot 4. | Au Lot 2, les indicateurs financiers clés (solde de caisse, taux de cotisation du mois, répartition des statuts Sass) sont affichés dans les vues Sass et Caisse. Le tableau de bord global unifié intégrant le prochain événement relève du **Lot 4**. |
| Le §18 mentionne un bouton WhatsApp par membre après l'import CSV pour transmettre le message d'accueil. | S'il est proposé à l'écran de résultat immédiat, il s'appuie uniquement sur l'affichage unique en mémoire côté interface au moment de la confirmation ; le serveur ne stocke et ne restitue jamais les mots de passe temporaires en clair après cette réponse unique. |

---

## 4. Traçabilité des règles métier (RM) — Lot 2

### Règles cœur introduites ou activées au Lot 2

| Règle | Énoncé | Couverture backlog Lot 2 | Cas invalides à tester obligatoirement |
|---|---|---|---|
| **RM-07** | Tout montant financier est un entier strictement positif en FCFA | L2-01, L2-02, L2-07, L2-08 | Montant nul (`0`), négatif, décimal ou texte → `400` |
| **RM-08** | La référence de reçu est unique au sein de la dahira | L2-02, L2-07, L2-08 | Même référence envoyée deux fois dans la même dahira → `409` (référence identique dans deux dahiras différentes autorisée) |
| **RM-09** | Une écriture de caisse ne se modifie pas et ne se supprime pas | L2-09 | Tentative de modification ou de suppression d'une écriture existante → `405` |
| **RM-10** | Une annulation d'écriture exige un motif et ne se fait qu'une seule fois | L2-09 | Annulation sans motif → `400` ; annulation d'une écriture déjà annulée ou d'une contre-écriture → `409` |
| **RM-11** | Dépense par rapport au solde de caisse (à arbitrer en Question 1) | L2-08 | Dépense supérieure au solde disponible → comportement selon arbitrage Q1 (recommandé : bloqué) |
| **RM-13** | Un membre désactivé ne reçoit plus de paiement | L2-02 | Enregistrement d'un paiement Sass pour un membre au statut `disabled` → `400` |

### Règles transverses rappelées et vérifiées sur le Lot 2

| Règle | Application au Lot 2 | Couverture backlog Lot 2 | Cas invalides à tester obligatoirement |
|---|---|---|---|
| **RM-03** | Les membres créés par import CSV reçoivent un mot de passe temporaire à changer avant tout accès | L2-12 | Accès à une fonction métier avant changement du mot de passe temporaire → `403` (`PASSWORD_CHANGE_REQUIRED`) |
| **RM-04** | Permissions vérifiées côté serveur (`finances:manage` pour Sass/caisse, `members:manage` pour import CSV) | L2-01–04, L2-06–09, L2-11–13 | Membre, Secrétaire ou Resp. culturel agissant sur Sass/caisse → `403` (`FORBIDDEN`) ; Trésorier ou Membre lançant un import CSV → `403` (`FORBIDDEN`) |
| **RM-05** | Un membre ne voit que ses propres données personnelles et financières | L2-05, L2-10 | Membre simple demandant l'historique Sass d'un autre membre ou le détail nominatif de la caisse → `403` (`FORBIDDEN`) |
| **RM-06** | Téléphone unique sur toute la plateforme | L2-11, L2-12 | Import CSV contenant un doublon dans le fichier ou un numéro déjà existant dans la même dahira ou une autre dahira → ligne signalée en erreur, jamais créée en doublon |
| **RM-15** | Isolation stricte entre dahiras | L2-02–06, L2-09–10, L2-13 | Accès ou action sur un paiement, une exonération, un membre ou une écriture d'une autre dahira → `404` sans fuite de données |
| **RM-16** | Dahira suspendue bloquée | L2-13 | Toute opération Sass, caisse ou import CSV d'une dahira suspendue → `403` (`DAHIRA_SUSPENDED`) |
| **RM-18** | Super admin strictement isolé des données métier et financières | L2-13 | Super admin appelant toute fonction Sass, caisse ou import CSV → `403` (`FORBIDDEN`) |

### Règle métier toujours hors périmètre du Lot 2

- **RM-12** (une collecte clôturée n'accepte plus de paiement) : reportée au **Lot 3** avec les collectes / Sass événementiels.

---

## 5. Hors périmètre explicite du Lot 2

- **Lot 3 :** Collectes et Sass événementiels ou personnalisés (US-26–33, RM-12), campagnes et dons Diayante (US-34–37), génération et impression PDF de rapports mensuels (US-46–47), génération et impression de cartes de membres avec QR code (US-11, US-15).
- **Lot 4 :** Événements, calendrier, participants et présences (US-48–55), paramètres généraux de la dahira (modification nom, ville, logo US-64), photo de membre, export/import JSON (US-65–66), journal d'activité global (US-68), tableau de bord global incluant le prochain événement (US-70).
- **Lot 5 :** Module d'apprentissage Coran et Mouridiyyah (US-56–63).
- **Espace super admin ultérieur :** Réinitialisation de l'accès du Dieuwrigne (US-74) et statistiques globales (US-75).
- **Consultation hors ligne des données financières ou personnelles :** reportée à un lot ultérieur, conditionnée à la validation préalable d'une règle de confidentialité dédiée.
- **Hors v1 :** Paiement en ligne (Wave, Orange Money), notifications et rappels automatiques, audio du Coran, saisie hors ligne avec synchronisation, version wolof.

---

## 6. Décisions arbitrées par le demandeur (G1-Lot2 validé le 2026-12-31)

| Question | Décision validée |
|---|---|
| **Q1 — Dépense > solde (RM-11)** | **Option A retenue :** blocage strict côté serveur (pas de solde négatif ; code d'erreur aligné en G2-Lot2). |
| **Q2 — Visibilité caisse côté membre simple** | **Option C retenue :** synthèse mensuelle agrégée en lecture seule (total entrées du mois, total dépenses du mois, solde global), sans aucune donnée nominative ni fiche d'autrui. |
| **Q3 — Annulation d'une écriture liée à un paiement Sass (RM-09/RM-10)** | **Option A retenue :** annulation couplée automatique (annuler l'écriture de caisse annule le paiement Sass lié et recalcule immédiatement les échéances et le statut mensuel du membre). |
| **Q4 — Import CSV avec erreurs partielles (US-06/US-07)** | **Option A retenue :** import des seules lignes valides + rapport explicite des lignes en erreur ignorées (avec revalidation serveur et remise unique des mots de passe temporaires en `Cache-Control: no-store`). |
| **Q5 — Seuil de retard Sass (US-18 / RM-13)** | **Option A retenue :** statut Sass « en retard de cotisation » uniquement, jamais de désactivation automatique du compte utilisateur. |
| **Q6 — Montant Sass mensuel au Lot 2** | **Option A retenue :** montant mensuel unique par dahira + exonérations individuelles par mois. |

## 7. Statut G1-Lot2

Le jalon **G1-Lot2** est **validé le 2026-12-31** avec l'ensemble des arbitrages Q1 à Q6 ci-dessus et le maintien des invariants de sécurité (`AGENTS.md`). Passage au jalon **G2-Lot2** (scénarios Gherkin + architecture).
