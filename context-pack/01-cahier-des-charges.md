# Dahira-Bi — Plateforme de gestion de dahira mouride

## 1. Résumé

Les dahiras mourides gèrent souvent leurs membres et leur argent avec des cahiers, des listes papier et WhatsApp. Il en résulte des pertes d’informations, des erreurs de caisse et un suivi faible. Le produit est une application web mobile, installable sur le téléphone, qui permet au Dieuwrigne et à ses délégués de gérer les membres, les cotisations, la caisse, les événements et l’apprentissage.
## 2. Objectifs et indicateurs
Les cibles ci-dessous sont des propositions à valider avec une dahira pilote.

| Objectif | Indicateur | Cible proposée |
| --- | --- | --- |
| Remplacer le cahier | Paiements saisis dans l’application | 90 % après 2 mois |
| Fiabiliser la caisse | Écart entre caisse réelle et solde affiché | 0 FCFA au rapport mensuel |
| Gagner du temps | Saisie d’un paiement | moins de 30 secondes |
| Impliquer les membres | Membres connectés au moins une fois par mois | 50 % |

## 3. Évolutions par rapport au cahier initial

| Sujet | Cahier initial | PRD v2 | Raison |
| --- | --- | --- | --- |
| Technologies | HTML, CSS, JavaScript sans bibliothèque | React, Node.js, base de données serveur | Sécurité des rôles et code maintenable |
| Données | localStorage | Base centrale | Partage entre les téléphones |
| Hors ligne | 100 % | Coquille hors ligne au Lot 1 (consultation hors ligne des données reportée) | La base est sur un serveur et aucune donnée personnelle ou financière n’est mise en cache au Lot 1 |
| Rôles | Évolution future | Inclus en v1 | Délégation nécessaire |
| Livrable | Un fichier HTML | Application déployée en ligne | Nouvelle architecture |

Ces changements sont acceptés par le validateur du cahier initial.
## 4. Utilisateurs et permissions
- Dieuwrigne : responsable principal, accès complet à sa dahira uniquement (le super admin est décrit en section 17), seul à gérer les rôles.
- Membre : accède à son espace personnel.
- Membre délégué : membre qui reçoit en plus un ou plusieurs rôles.

| Action | Dieuwrigne | Adjoint | Trésorier | Secrétaire | Resp. culturel | Membre |
| --- | --- | --- | --- | --- | --- | --- |
| Gérer les membres (`membres`) | Oui | Oui | Non | Oui | Non | Non |
| Réinitialiser le mot de passe d’un membre | Oui | Non | Non | Non | Non | Non |
| Gérer les Sass et la caisse (`finances`) | Oui | Oui | Oui | Non | Non | Non |
| Gérer les événements et présences (`événements`) | Oui | Oui | Non | Oui | Non | Non |
| Gérer les leçons (`leçons`) | Oui | Oui | Non | Non | Oui | Non |
| Gérer les rôles, paramètres, sauvegardes | Oui | Non | Non | Non | Non | Non |
| Voir son espace personnel | Oui | Oui | Oui | Oui | Oui | Oui |

Un membre peut cumuler plusieurs rôles. Dès le Lot 1, le catalogue fixe comprend quatre permissions fonctionnelles (`membres`, `finances`, `événements`, `leçons`), même si les écrans de finances, d’événements et de leçons sont livrés dans les lots ultérieurs. Le Dieuwrigne peut créer un rôle personnalisé dont les permissions sont choisies dans cette liste fixe. Un rôle personnalisé ne peut jamais gérer les rôles, les paramètres ou les sauvegardes, ni réinitialiser le mot de passe d’un membre. Le retrait d’un rôle prend effet immédiatement. Le Dieuwrigne est lui-même un membre de sa dahira, compté parmi les membres actifs, et son compte ne peut pas être désactivé.
## 5. Périmètre
Priorités : P1 indispensable au premier lancement, P2 nécessaire à la v1, P3 peut attendre la v1.1.
Hors périmètre v1 : paiement en ligne (Wave, Orange Money), notifications et rappels, audio du Coran, consultation hors ligne des données (reportée à un lot ultérieur avec règle de confidentialité à définir avant ce lot), saisie hors ligne avec synchronisation, version wolof.
## 6. Exigences fonctionnelles
D désigne le Dieuwrigne ou un délégué autorisé, M désigne le membre.
### 6.1 Authentification

| ID | Qui | Besoin | Priorité |
| --- | --- | --- | --- |
| US-01 | D | Inscrire sa dahira, active immédiatement | P1 |
| US-02 | D | Se connecter avec téléphone et mot de passe | P1 |
| US-03 | M | Se connecter avec téléphone et mot de passe temporaire | P1 |
| US-04 | M | Changer obligatoirement le mot de passe à la première connexion | P1 |

Critères : numéro unique sur toute la plateforme ; après l'inscription, la dahira est active et une session du Dieuwrigne est ouverte automatiquement ; mot de passe temporaire généré côté serveur avec un générateur aléatoire sécurisé, affiché une seule fois dans la réponse de création ou de réinitialisation avec `Cache-Control: no-store`, jamais journalisé et jamais relisible ensuite ; changement obligatoire avant tout autre accès ; cinq échecs de connexion pour un même numéro en 15 minutes déclenchent un blocage de 15 minutes, avec réponse 429 et délai d'attente. Le Dieuwrigne réinitialise les mots de passe de ses membres ; seul le super admin peut réinitialiser celui du Dieuwrigne. Toute réinitialisation ferme les anciennes sessions du compte concerné.
### 6.2 Membres

| ID | Qui | Besoin | Priorité |
| --- | --- | --- | --- |
| US-05 | D | Ajouter un membre | P1 |
| US-06 | D | Importer des membres par CSV | P2 |
| US-07 | D | Voir un aperçu avant de confirmer l’import | P2 |
| US-08 | D | Modifier un membre | P1 |
| US-09 | D | Désactiver ou réactiver un membre (suppression hors v1) | P1 |
| US-10 | D | Voir la fiche complète d’un membre | P1 |
| US-11 | D | Imprimer une carte membre | P2 |
| US-12 | D | Rechercher et filtrer les membres | P1 |
| US-13 | M | Voir sa fiche | P1 |
| US-14 | M | Changer son mot de passe | P1 |
| US-15 | M | Télécharger et imprimer sa carte | P2 |

Critères : la fiche d’un membre comprend son nom complet, son téléphone, son numéro de membre et sa date d’adhésion (la photo de membre et le logo de la dahira sont reportés à un lot ultérieur) ; l’aperçu d’import signale les lignes invalides et les doublons ; en v1, un membre peut être désactivé et réactivé mais jamais supprimé ; le Dieuwrigne est lui-même un membre de sa dahira et ne peut pas être désactivé ; tout membre peut changer volontairement son mot de passe depuis son espace personnel (US-14) en plus du changement obligatoire à la première connexion (US-04) ; la carte est au format carte bancaire avec nom de la dahira, nom, numéro de membre et date d’adhésion.
### 6.3 Cotisations régulières (hebdomadaires, mensuelles ou annuelles)

La cotisation est une contribution **constante et régulière** définie par la dahira selon la périodicité qu’elle choisit (**semaine, mois ou année**).

| ID | Qui | Besoin | Priorité |
| --- | --- | --- | --- |
| US-16 | D | Configurer la périodicité (hebdomadaire, mensuelle ou annuelle) et le montant de la cotisation | P1 |
| US-17 | D | Définir la date limite | P1 |
| US-18 | D | Définir le délai avant passage « en retard de cotisation » | P2 |
| US-19 | D | Enregistrer un paiement de cotisation | P1 |
| US-20 | D | Enregistrer un paiement partiel | P1 |
| US-21 | D | Enregistrer un paiement en avance | P2 |
| US-22 | D | Exonérer un membre | P2 |
| US-23 | D | Voir les membres à jour et en retard | P1 |
| US-24 | M | Voir son historique de cotisations | P1 |
| US-25 | M | Voir son statut de cotisation | P1 |

### 6.4 Sass (engagements obligatoires)

Le **Sass** est une somme **obligatoire** (souvent liée à un événement) que le Dieuwrigne assigne à **tous les membres ou à certains membres**, avec un montant **identique ou personnalisé par membre** ; un membre peut aussi se fixer lui-même son propre Sass.

| ID | Qui | Besoin | Priorité |
| --- | --- | --- | --- |
| US-26 | D | Créer un Sass (pour tous ou une sélection de membres) | P2 |
| US-27 | D | Définir le montant (identique ou personnalisé par membre), la date limite et le caractère obligatoire | P2 |
| US-28 | D | Lier le Sass à un événement | P2 |
| US-29 | D | Enregistrer les paiements d’un Sass | P2 |
| US-30 | D | Voir la progression du Sass | P2 |
| US-31 | D | Clôturer un Sass | P2 |
| US-32 | M | Voir ses Sass en cours (et se fixer un Sass si souhaité) | P2 |
| US-33 | M | Voir son statut pour chaque Sass | P2 |

Critères : l’objectif d’un Sass est défini à sa création ; un Sass clôturé n’accepte plus de paiement.
### 6.5 Diayante (dons volontaires sur campagnes)

Le **Diayante** est un don **volontaire et libre**, décidé par le membre selon son gré (jamais forcé), par exemple lors d’une campagne lancée par la dahira (Ziar, achat de matériel, cause précise).

| ID | Qui | Besoin | Priorité |
| --- | --- | --- | --- |
| US-34 | M | Déclarer un Diayante de montant libre selon son gré | P2 |
| US-35 | M | Dédier son Diayante à une campagne, un événement ou une cause | P3 |
| US-36 | M | Voir l’historique de ses Diayante | P2 |
| US-37 | D | Lancer des campagnes Diayante et voir tous les dons en caisse | P2 |
| US-38 | D | Distinguer les Diayante des cotisations et des Sass | P1 |

Critères : sans paiement en ligne, le membre déclare son Diayante ; il n’entre en caisse qu’après confirmation de réception par le trésorier.
### 6.6 Caisse

| ID | Qui | Besoin | Priorité |
| --- | --- | --- | --- |
| US-39 | D | Voir le solde | P1 |
| US-40 | D | Voir les entrées par type | P1 |
| US-41 | D | Ajouter une entrée manuelle | P1 |
| US-42 | D | Enregistrer une dépense | P1 |
| US-43 | D | Catégoriser les dépenses | P2 |
| US-44 | D | Voir l’historique complet | P1 |
| US-45 | D | Filtrer par type et date | P2 |
| US-46 | D | Générer un rapport mensuel | P2 |
| US-47 | D | Imprimer le rapport en PDF | P2 |

### 6.7 Événements

| ID | Qui | Besoin | Priorité |
| --- | --- | --- | --- |
| US-48 | D | Créer un événement | P2 |
| US-49 | D | Définir son type (Gamou, Magal, Réunion, Ziar, Xassida) | P2 |
| US-50 | D | Voir le calendrier | P2 |
| US-51 | D | Gérer les participants | P3 |
| US-52 | D | Marquer les présences | P3 |
| US-53 | D | Lier une collecte à un événement (même lien que US-28) | P2 |
| US-54 | M | Voir les événements à venir | P2 |
| US-55 | M | Voir le détail d’un événement | P2 |

### 6.8 Apprentissage

| ID | Qui | Besoin | Priorité |
| --- | --- | --- | --- |
| US-56 | D | Ajouter une leçon de Coran | P3 |
| US-57 | D | Ajouter une leçon sur la Mouridiyyah | P3 |
| US-58 | D | Organiser par niveau (débutant, intermédiaire, avancé) | P3 |
| US-59 | D | Suivre la progression des membres | P3 |
| US-60 | M | Choisir une catégorie | P3 |
| US-61 | M | Lire une leçon | P3 |
| US-62 | M | Marquer une leçon comme lue | P3 |
| US-63 | M | Voir sa progression globale | P3 |

### 6.9 Paramètres et ajouts

| ID | Qui | Besoin | Priorité |
| --- | --- | --- | --- |
| US-64 | D | Modifier nom, ville et logo | P2 |
| US-65 | D | Exporter les données en JSON | P2 |
| US-66 | D | Importer des données JSON | P3 |
| US-67 | Dieuwrigne | Attribuer et retirer des rôles | P1 |
| US-68 | Dieuwrigne | Consulter le journal d’activité | P2 |
| US-69 | D | Annuler une écriture de caisse avec un motif | P1 |
| US-70 | D | Voir le tableau de bord : membres, solde, prochain événement, taux de cotisation | P1 |

L’export ne contient jamais les mots de passe. L’import est réservé au Dieuwrigne et demande une confirmation.
## 7. Règles métier financières
- Les montants sont des entiers en FCFA, strictement positifs.
- Le solde est toujours calculé à partir des écritures.
- Aucune écriture n’est modifiée ni supprimée : on l’annule, puis on la ressaisit.
- Un paiement partiel laisse le mois au statut « partiel » jusqu’au montant complet.
- Un paiement supérieur au dû couvre d’abord les retards les plus anciens, puis les mois suivants.
- Un changement de montant du Sass ne s’applique qu’aux mois suivants.
- Un membre exonéré n’apparaît pas en retard pour la période concernée.
- Un membre passe au statut « en retard de cotisation » après le nombre de mois impayés configuré ; le retour au statut à jour est automatique après régularisation (à confirmer). Ce statut de cotisation est distinct du statut « désactivé » d’un compte.
- Chaque écriture conserve son auteur et sa date.
## 8. Exigences non fonctionnelles

| Domaine | Exigence |
| --- | --- |
| Mobile | Conçu d’abord pour smartphone, barre de navigation fixe en bas, compatible tablette et ordinateur |
| Performance | Écrans principaux utilisables en moins de 3 secondes en 3G, hors démarrage à froid du serveur |
| Hors ligne | Application installable ; au Lot 1, seule la coquille de l'application est disponible hors réseau et mise en cache ; aucune donnée personnelle ou financière n'est conservée sur l'appareil ; cache vidé à la déconnexion ; consultation hors ligne des données reportée à un lot ultérieur, avec règle de confidentialité à définir avant ce lot |
| Sécurité | HTTPS, mots de passe hachés (argon2), permissions vérifiées par le serveur à chaque action |
| Données personnelles | Accès limité selon le rôle, mention de confidentialité ; conformité CDP obligatoire avant la mise en production, non bloquante pour G1 |
| Sauvegarde | Sauvegarde quotidienne de la base et test de restauration avant le lancement |
| Accessibilité | Textes lisibles, gros boutons, libellés simples |

## 9. Identité visuelle — Dahira-Bi
- **Nom officiel :** **Dahira-Bi** (`Dahira` en vert émeraude profond, `-Bi` en doré sobre).
- **Logo :** étoile géométrique à 8 branches (Rub el Hizb) encadrant un livre ouvert et un point doré ([logo-dahira-bi.png](./design/logo-dahira-bi.png)).
- **Couleurs :** vert émeraude profond (`#14532D`) en couleur principale, doré sobre (`#C9A227`) en accent secondaire, fond blanc cassé chaud (`#FAF8F3`), cartes blanc pur (`#FFFFFF`) à bordure sable (`#E5E2D9`). États : succès `#15803D`, alerte/partiel `#B45309`, erreur/suspendu `#B91C1C`.
- **Typographie :** `Manrope` (titres & logotype) et `Inter` (corps et formulaires). Style épuré et moderne, avec des motifs géométriques islamiques discrets.
## 10. Architecture technique

| Élément | Choix proposé |
| --- | --- |
| Frontend | React, Vite, TypeScript, PWA |
| Backend | Node.js, Express, TypeScript |
| Base de données | PostgreSQL avec Prisma |
| Cache | Cache navigateur et PWA ; Redis reporté |
| Hébergement | Vercel (front), Render (API), Neon (base), région Europe |

L’API est un monolithe modulaire : auth, membres, rôles, Sass, Diayante, caisse, événements, apprentissage, paramètres. Chaque module a quatre couches : présentation (requêtes et validation), application (cas d’usage), domaine (règles métier) et infrastructure (base, cache, fichiers). Le domaine ne dépend ni d’Express ni de Prisma.
Les principes SOLID s’appliquent : une responsabilité par classe, des interfaces petites, et des services métier qui dépendent d’interfaces. La composition est préférée à l’héritage.
Données principales : Dahira, Utilisateur, Rôle, Permission, Configuration Sass, Paiement, Collecte, Don, Écriture de caisse, Événement, Présence, Leçon, Progression, Journal. Chaque donnée métier est rattachée à une dahira.
## 11. Planning et recette
Le planning initial de 10 jours ne convient plus à ce périmètre. Estimation indicative pour un développeur à plein temps, à ajuster selon ta disponibilité.

| Lot | Contenu | Durée |
| --- | --- | --- |
| 0 | Maquettes, modèle de données, mise en place | 1 semaine |
| 1 | Authentification, gestion des dahiras, membres et rôles | 2 semaines |
| 2 | Sass mensuel, caisse et import CSV des membres | 2 semaines |
| 3 | Collectes, Diayante, rapports, cartes | 2 semaines |
| 4 | Événements et paramètres | 1 semaine |
| 5 | Apprentissage | 1 semaine |
| 6 | Tests, PWA, pilote avec une dahira | 1 semaine |

La v1 est acceptée quand les fonctions P1 et P2 passent leurs tests, qu’un membre ne peut accéder à aucune action interdite, que les totaux de caisse sont exacts et qu’une restauration de sauvegarde a réussi. Des données de démonstration et un guide utilisateur simple sont livrés.
## 12. Risques

| Risque | Réponse |
| --- | --- |
| Réseau faible | Pages légères et coquille de l'application disponible hors ligne |
| Serveur endormi sur une offre gratuite | Prévoir un plan payant pour l’API |
| Membres peu à l’aise avec l’application | Parcours courts, pilote, guide simple |
| Conflits sur l’argent | Journal, annulations tracées, rapport mensuel |
| Périmètre trop large | Livrer d’abord les P1 |

## 13. Questions à trancher
- Quelle règle de confidentialité définir avant le lot qui permettra la consultation hors ligne des données ?
- Que voient les membres de la caisse : rien, le solde ou le rapport mensuel ?
- Le Sass est-il le même montant pour tous ?
- Vercel est retenu ici par défaut : préfères-tu Netlify ?
## 14. Règles métier et cas invalides
Chaque règle doit avoir au moins un test valide et un test invalide. L’ordre de priorité des contrôles est : `429` (limitation de débit), puis `401` (non connecté, mauvais identifiants ou compte désactivé), puis `403` (interdit : dahira suspendue, changement de mot de passe obligatoire ou permission insuffisante), puis les autres erreurs. Chaque `403` bloquant renvoie un code d’erreur applicatif distinct.

| Règle | Énoncé | Cas invalide | Réponse |
| --- | --- | --- | --- |
| RM-01 | Seul un compte actif avec le bon mot de passe se connecte | Mauvais mot de passe ou compte désactivé | 401 |
| RM-02 | Cinq échecs en 15 minutes pour un même numéro déclenchent un blocage de 15 minutes | Nouvelle tentative pendant le blocage | 429 avec le délai d’attente |
| RM-03 | Le mot de passe par défaut doit être changé | Agir avant de l’avoir changé | 403 |
| RM-04 | Chaque action exige la permission correspondante | Un membre fait une action de trésorier | 403 |
| RM-05 | Un membre ne voit que ses données personnelles | Lire la fiche d’un autre membre | 403 |
| RM-06 | Le téléphone est unique | Numéro déjà utilisé | 409 |
| RM-07 | Un montant est un entier strictement positif | Nul, négatif, décimal ou texte | 400 |
| RM-08 | La référence de reçu est unique | Même référence envoyée deux fois | 409 |
| RM-09 | Une écriture de caisse ne se supprime pas et ne se modifie pas | Supprimer ou modifier une écriture | 405 |
| RM-10 | Une annulation exige un motif et ne se fait qu’une fois | Sans motif, ou déjà annulée | 400 ou 409 |
| RM-11 | Une dépense ne dépasse pas le solde (à confirmer) | Dépense supérieure au solde | 409 |
| RM-12 | Une collecte clôturée est fermée | Payer une collecte clôturée | 409 |
| RM-13 | Un membre désactivé ne reçoit plus de paiement | Enregistrer un paiement pour lui | 400 |
| RM-14 | Seul le Dieuwrigne gère les rôles | Un adjoint attribue un rôle | 403 |
| RM-19 | Une adresse IP peut inscrire au maximum 5 dahiras dans une fenêtre glissante de 60 minutes | 6e inscription depuis la même adresse IP dans cette fenêtre | 429 avec `Retry-After` (délai d’attente en secondes) |

## 15. Décisions confirmées et propositions en attente

| Sujet | Statut | Réponse |
| --- | --- | --- |
| Hors ligne au Lot 1 | Décision confirmée | Seule la coquille de l'application est mise en cache ; aucune donnée personnelle ou financière ; cache vidé à la déconnexion. Consultation hors ligne des données reportée à un lot ultérieur, avec règle de confidentialité à définir avant ce lot. |
| Caisse vue par les membres | Proposition à confirmer | Résumé mensuel publié par le Dieuwrigne : entrées, dépenses, solde |
| Montant du Sass | Proposition à confirmer | Un montant unique, avec exonération |
| Membre en retard de cotisation | Proposition à confirmer | Retour automatique au statut à jour après régularisation (distinct de « désactivé » pour un compte) |
| Mot de passe temporaire | Décision confirmée | Aléatoire, affiché une seule fois, changement obligatoire ; le Dieuwrigne réinitialise les membres et le super admin seulement le Dieuwrigne. Les anciennes sessions du compte sont fermées. |
| Limitation des connexions | Décision confirmée | 5 échecs en 15 minutes pour un même numéro ; blocage de 15 minutes ; réponse 429 avec délai d'attente. |
| Limite d’inscriptions | Décision confirmée | 5 inscriptions par adresse IP dans une fenêtre glissante de 60 minutes ; au-delà, réponse 429 avec `Retry-After` (délai d’attente en secondes). |
| Conformité CDP | Décision confirmée | Obligatoire avant la production ; pas un prérequis de G1. |
| Front | Proposition à confirmer | Vercel |
| Cache | Proposition à confirmer | Pas de Redis en v1 |

## 16. Lots de réalisation
Lot 0 — Maquettes, modèle de données et mise en place.
Lot 1 — Authentification, gestion des dahiras, membres et rôles ; espace super admin sans validation des inscriptions.
Lot 2 — Sass mensuel, caisse et import CSV des membres.
Lot 3 — Collectes, Diayante, rapports et cartes.
Lot 4 — Événements et paramètres.
Lot 5 — Apprentissage.
Lot 6 — Tests, PWA et pilote avec une dahira.
Chaque lot a sa branche, ses tests, sa revue et sa validation avant fusion.
## 17. Plateforme multi-dahiras et super admin
La plateforme sert plusieurs dahiras, dès la v1. Chaque dahira a ses propres membres, rôles, réglages et caisse, totalement séparés.

| Le super admin peut | Le super admin ne peut pas |
| --- | --- |
| Se connecter, consulter son profil, changer son mot de passe et se déconnecter dans son espace séparé | Voir les membres ou les cotisations d’une dahira |
| Suspendre ou réactiver une dahira | Toucher à une caisse |
| Réinitialiser l’accès d’un Dieuwrigne | Voir l’identité d’un membre ou attribuer des rôles dans une dahira |
| Consulter la liste des dahiras avec nom, ville, statut, date de création, nom et téléphone du Dieuwrigne, nombre de membres actifs (Dieuwrigne inclus) et nombre de membres désactivés | Voir une caisse ou des données financières d’une dahira |

| ID | Qui | Besoin | Priorité |
| --- | --- | --- | --- |
| US-71 | Super admin | Se connecter à un espace séparé, voir son profil et se déconnecter | P1 |
| US-72 | Super admin | Reporté hors v1 : valider ou refuser les inscriptions | Hors v1 |
| US-73 | Super admin | Suspendre et réactiver une dahira, avec historique enregistré en base (sans écran de consultation au Lot 1) | P1 |
| US-74 | Super admin | Réinitialiser l’accès d’un Dieuwrigne | P2 |
| US-75 | Super admin | Voir les statistiques globales | P3 |

| Règle | Énoncé | Cas invalide | Réponse |
| --- | --- | --- | --- |
| RM-15 | Une dahira n’accède qu’à ses données | Demander un membre ou une écriture d’une autre dahira | 404 |
| RM-16 | Une dahira suspendue est bloquée (à la connexion comme sur les sessions ouvertes) | Un de ses comptes se connecte ou tente d’agir | 403 (`DAHIRA_SUSPENDED`) |
| RM-17 | Seul le super admin gère les dahiras | Un Dieuwrigne suspend une dahira | 403 |
| RM-18 | Le super admin n’accède à aucune identité de membre ni donnée de caisse ; seuls les champs de liste autorisés sont exposés | Il demande une fiche de membre, la caisse ou toute route métier d’une dahira | 403 |

Le compte super admin est créé à l’installation, jamais par le formulaire public. L’espace super admin fait partie du lot 1. Le compte du Dieuwrigne est actif immédiatement après l’inscription, une fiche membre est créée pour lui (il est compté parmi les membres actifs et n’est pas désactivable) et une session est ouverte automatiquement ; aucune validation d’inscription n’a lieu en v1. Le super admin peut suspendre ou réactiver une dahira ; chaque changement est historisé en base avec son auteur et sa date (testé au Lot 1, sans écran de consultation de l’historique au Lot 1). L’unicité du téléphone (RM-06) vaut pour toute la plateforme : un numéro appartient à une seule dahira. Une adresse IP peut inscrire au maximum 5 dahiras dans une fenêtre glissante de 60 minutes ; une inscription supplémentaire reçoit 429 avec `Retry-After` (RM-19). Les compteurs de membres actifs (Dieuwrigne inclus) et désactivés ne révèlent aucune identité.
## 18. Inscription et import des membres
Seul le Dieuwrigne s’inscrit par le formulaire public. Un seul formulaire crée la dahira (nom, ville ; le logo de la dahira et la photo de membre sont reportés à un lot ultérieur), son compte (nom complet, téléphone, mot de passe) et sa fiche membre (numéro de membre généré, date d’adhésion). La dahira est active immédiatement et le Dieuwrigne reçoit automatiquement une session. Le super admin peut la suspendre ou la réactiver et ces actions sont historisées en base. Aucune validation d’inscription n’est requise en v1. Une adresse IP peut inscrire au maximum 5 dahiras dans une fenêtre glissante de 60 minutes ; la 6e inscription dans cette fenêtre reçoit 429 avec `Retry-After` (RM-19). Les membres sont créés ensuite, à la main ou par import CSV. L’import CSV est prévu au lot 2.
### Parcours d’import
1. Télécharger le modèle CSV, avec les colonnes nom_complet et telephone.
2. Importer le fichier rempli.
3. Vérifier l’aperçu : lignes valides, et erreurs ligne par ligne.
4. Confirmer : seuls les comptes valides sont créés.
### Remise des mots de passe
- Chaque mot de passe temporaire est généré côté serveur par un générateur aléatoire sécurisé, seul son hash est conservé, et il est affiché une seule fois. La réponse de création ou de réinitialisation qui le contient porte `Cache-Control: no-store` ; le secret n'est jamais journalisé et ne peut pas être relu ensuite. Le mot de passe doit être changé à la première connexion. Après l'import (Lot 2), la liste des mots de passe temporaires ne pourra être affichée qu'une seule fois.
- Ensuite (P2), un bouton WhatsApp par membre ouvre un message déjà écrit.
- Le Dieuwrigne réinitialise le mot de passe de ses membres ; seul le super admin réinitialise celui du Dieuwrigne. Toute réinitialisation ferme les anciennes sessions du compte concerné.

| Cas invalide | Résultat attendu |
| --- | --- |
| Fichier qui n’est pas un CSV ou colonnes manquantes | Import refusé (400) |
| Nom vide ou téléphone mal écrit | Ligne signalée, non créée |
| Téléphone en double dans le fichier ou déjà utilisé | Ligne signalée, non créée |
| Import par un compte sans la permission | 403 |
