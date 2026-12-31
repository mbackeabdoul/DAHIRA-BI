# Architecture — Lot 1 / G2 validé

## 1. Statut et principes

Ce document fixe l'architecture validée pour le Lot 1 (jalon G2 validé), fondée sur le cahier des charges et le backlog G1. Le développement ne démarre qu'après validation humaine de G2b et feu vert explicite. Les choix explicitement marqués « à confirmer » ne sont pas des décisions produit.

Principes retenus :

- monolithe modulaire React/Vite/TypeScript, Node.js/Express/TypeScript, PostgreSQL/Prisma, conformément au cahier ;
- toutes les permissions et l'isolation par dahira sont vérifiées côté serveur à chaque requête ;
- les Dahiras sont actives dès leur inscription ; aucun processus d'approbation n'est exposé ; le Dieuwrigne reçoit automatiquement un compte et une fiche membre (comptée dans les membres actifs et non désactivable) ;
- les membres peuvent être désactivés et réactivés, jamais supprimés en Lot 1 ; le logo de la dahira et la photo de membre sont reportés à un lot ultérieur ;
- le super admin dispose d'un espace séparé (connexion, profil, changement obligatoire de mot de passe, déconnexion, liste aux champs autorisés, suspension/réactivation) ; il n'accède à aucune identité de membre ni donnée de caisse et reçoit `403` (`FORBIDDEN`) sur toute route métier ;
- le Lot 1 définit quatre permissions fonctionnelles fixes (`members:manage`, `finances:manage`, `events:manage`, `lessons:manage`), même sans les écrans des lots ultérieurs ; un rôle personnalisé choisit uniquement parmi ces quatre permissions et ne peut pas gérer les rôles, les paramètres ou les sauvegardes, ni réinitialiser le mot de passe d'un membre ;
- les mots de passe temporaires sont générés côté serveur avec un générateur aléatoire sécurisé, stockés uniquement sous forme de hash et remis une fois à l'utilisateur autorisé ;
- l'historique des statuts de dahira (`DahiraStatusEvent`) est enregistré en base et vérifié par tests d'intégration, sans écran ni route de lecture en Lot 1 ; l'architecture ne crée pas non plus de parcours de paiement, d'import CSV ni de statistiques globales en Lot 1.

## 2. Architecture en couches par module

Chaque module respecte les quatre couches indiquées dans le cahier. Le domaine ne dépend ni d'Express ni de Prisma.

| Module Lot 1 | Présentation | Application | Domaine | Infrastructure |
|---|---|---|---|---|
| Authentification | Routes de création de compte, connexion, déconnexion et changement de mot de passe ; validation des entrées | Inscription active, initialisation du super admin, authentification, changement obligatoire, limitation des tentatives, révocation de sessions | Identifiants, compte actif, mot de passe temporaire, accès en attente de changement, session autorisée ou refusée | Dépôt PostgreSQL, script d'initialisation, hachage Argon2, stockage des sessions, cookie sécurisé, limiteur partagé |
| Dahira / espace super admin | Routes d'inscription, liste aux champs autorisés et changement de statut | Créer une dahira active ; suspendre/réactiver et enregistrer chaque transition | États actif/suspendu ; seul le super admin change l'état ; accès du super admin limité à la liste autorisée | Dépôts Dahira et événement de statut ; stockage partagé du limiteur d'inscription |
| Membres | Routes de liste, fiche, création, modification, désactivation/réactivation et réinitialisation | Appliquer les permissions, l'isolation, l'unicité globale du téléphone, l'impossibilité de désactiver le Dieuwrigne et la révocation des sessions lors d'une réinitialisation | Membre actif/désactivé (dont le Dieuwrigne, non désactivable) ; fiche personnelle (`fullName`, `phone`, `memberNumber`, `joinedAt`) ; mot de passe temporaire et changement obligatoire | Dépôts Account/Member/Session et contraintes uniques PostgreSQL |
| Rôles | Routes de lecture du catalogue fixe, création de rôles personnalisés, attribution et retrait | Vérifier le Dieuwrigne, valider la liste fixe des 4 permissions et appliquer les permissions à chaque requête | Quatre permissions fonctionnelles fixes (`members:manage`, `finances:manage`, `events:manage`, `lessons:manage`), sans permission d'administration de rôles, paramètres, sauvegardes ou réinitialisation de mot de passe pour un rôle personnalisé | Dépôts Role/Permission/RoleAssignment |

Un middleware d'authentification établit l'identité et la dahira du compte. Un middleware d'autorisation vérifie les permissions requises pour l'action. Les cas d'usage et requêtes de données imposent ensuite le `dahira_id` du contexte authentifié, jamais une valeur librement fournie par le client.

## 3. Modèle de données Lot 1

Les noms ci-dessous sont conceptuels ; ils ne préjugent pas des noms Prisma définitifs.

| Entité | Champs et relations principaux | Contraintes |
|---|---|---|
| `Dahira` | `id`, `name`, `city`, `status` (`active`/`suspended`), dates de création et modification | Créée active à l'inscription ; statut modifiable par le super admin seulement ; logo reporté hors Lot 1 |
| `Account` | `id`, `dahira_id` nullable pour le compte plateforme, `account_type` (`dieuwrigne`/`member`/`super_admin`), `full_name`, `phone`, `password_hash`, `must_change_password`, `is_active`, dates | Téléphone globalement unique ; le hash n'est jamais renvoyé ; le temporaire est remis une fois avec `Cache-Control: no-store` |
| `Member` | `id`, `dahira_id`, `account_id`, `member_number` (unique par dahira), `joined_at`, `status` (`active`/`disabled`), dates | Référence à une seule dahira ; créé aussi pour le Dieuwrigne à l'inscription ; désactivation et réactivation sans suppression ; le Dieuwrigne n'est pas désactivable ; photo reportée hors Lot 1 |
| `Role` | `id`, `dahira_id`, `name`, indicateur rôle système/personnalisé | Rôle personnalisé rattaché à une dahira ; aucune permission arbitraire |
| `Permission` | Identifiant stable et libellé : `members:manage` (membres), `finances:manage` (finances), `events:manage` (événements), `lessons:manage` (leçons) | Catalogue fixe de 4 permissions défini dès le Lot 1 (même sans les écrans finances/événements/leçons) ; aucune permission de rôles, paramètres, sauvegardes ou réinitialisation de mot de passe |
| `RolePermission` | `role_id`, `permission_id` | Association uniquement aux permissions du catalogue fixe |
| `RoleAssignment` | `role_id`, `member_id`, date et acteur d'attribution | Rôle et membre doivent appartenir à la même dahira ; un membre peut cumuler des rôles |
| `Session` | Identifiant, compte, empreinte du jeton opaque, dates de création/expiration/révocation | Révocable côté serveur ; les sessions d'un compte sont toutes révoquées lors d'une réinitialisation |
| `DahiraStatusEvent` | Dahira, ancien/nouvel état, acteur super admin, date | Créé à chaque suspension et réactivation et vérifié en test d'intégration ; aucun écran ni route de lecture d'historique en Lot 1 |
| `RegistrationRateRecord` | Clé d'adresse IP, horodatage de création d'une dahira | Limiteur partagé entre instances ; fenêtre glissante de 60 minutes, maximum cinq inscriptions par IP |
| `LoginAttempt` ou stockage équivalent | Clé du numéro normalisé, horodatage d'échec, éventuel `blocked_until` | Cinq échecs par numéro sur une fenêtre glissante de 15 minutes déclenchent un blocage de 15 minutes |

### Contraintes de persistance et de cloisonnement

- Une contrainte unique en base protège l'unicité globale de `Account.phone`, y compris entre dahiras et pour les comptes plateforme.
- Les clés étrangères et transactions empêchent d'attribuer un rôle d'une dahira à un membre d'une autre.
- Toute requête métier d'un compte de dahira est filtrée par la dahira authentifiée. Une ressource existante dans une autre dahira répond `404`, sans révéler son existence.
- Le super admin peut lire, dans sa liste de gestion, le nom, la ville, le statut, la date de création, le nom et le téléphone du Dieuwrigne, ainsi que deux compteurs agrégés : membres actifs (Dieuwrigne inclus) et membres désactivés. Il n'accède à aucune identité de membre ni donnée de caisse.
- Aucun endpoint ne supprime un membre en Lot 1. La désactivation conserve son enregistrement et son appartenance à la dahira, et un membre désactivé peut être réactivé ; le compte du Dieuwrigne ne peut pas être désactivé (`409` `CANNOT_DISABLE_DIEUWRIGNE`).

### Initialisation du compte super admin

Le compte super admin est créé par un script d'initialisation opérationnel exécuté une seule fois, jamais par une route publique. Le numéro de téléphone du super admin est son identifiant de connexion. Le script lit ce numéro et le mot de passe initial dans des variables d'environnement obligatoires, ne contient aucun mot de passe codé en dur, hache le mot de passe avec Argon2 et crée le compte avec `must_change_password = true`. Il n'écrit pas le secret dans les journaux. Avant toute création, il vérifie qu'aucun compte super admin n'existe ; si un compte existe déjà, il échoue sans créer ni modifier de compte. Le premier accès exige le changement du mot de passe avant toute autre action de l'espace super admin.

## 4. Contrat d'API proposé

Préfixe indicatif : `/api/v1`. Les exemples de corps sont des formes minimales à préciser au moment de la spécification détaillée. Conformément à la décision du demandeur, une création répond `201`, une lecture ou modification répond `200`, et une opération sans contenu répond `204`. Les statuts d'erreur indiqués dans RM restent applicables.

### Authentification des comptes de dahira

| Méthode et route | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|
| `POST /auth/registrations` | Nom de la dahira, ville, nom complet, téléphone, mot de passe du Dieuwrigne (logo reporté hors Lot 1) | `201` ; dahira `active`, compte et fiche `Member` du Dieuwrigne créés actifs (`memberNumber`, `joinedAt`), session Dieuwrigne automatiquement ouverte par cookie sécurisé, identifiants publics de la dahira et du compte | `429` plus de cinq inscriptions par IP dans la fenêtre glissante de 60 minutes avec `Retry-After` en secondes (RM-19) ; `400` entrée invalide ; `409` téléphone déjà utilisé (RM-06) |
| `POST /auth/sessions` | Téléphone, mot de passe | `200` ; cookie de session sécurisé et données de compte non sensibles, dont l'indicateur `mustChangePassword` | Priorité stricte `429` → `401` → `403` : `429` après cinq échecs pour le même numéro en 15 minutes, avec `Retry-After` en secondes (RM-02) ; `401` identifiants incorrects ou compte désactivé (RM-01) ; `403` (`DAHIRA_SUSPENDED`) si dahira suspendue (RM-16, aucune session créée) |
| `DELETE /auth/sessions/current` | Session courante | `204` ; session révoquée (autorisée même si dahira suspendue ou `mustChangePassword = true`) | `401` aucune session authentifiée |
| `GET /auth/me` | Session courante | `200` ; profil de compte non sensible et permissions effectives | `401` session absente/invalide ; `403` (`DAHIRA_SUSPENDED`) si dahira suspendue ; `403` (`PASSWORD_CHANGE_REQUIRED`) si mot de passe temporaire non changé ; `403` (`FORBIDDEN`) si session super admin |
| `POST /auth/password/change` | Mot de passe actuel et nouveau mot de passe (couvre à la fois le changement obligatoire RM-03 et le changement volontaire US-14) | `204` ; aucune valeur de mot de passe renvoyée | `401` session ou mot de passe actuel invalide ; `403` (`DAHIRA_SUSPENDED`) si dahira suspendue ou `FORBIDDEN` si super admin ; `400` entrée invalide |

La réponse de création `201` signifie que la dahira, le compte Dieuwrigne et sa fiche membre sont créés actifs et que la session du Dieuwrigne est automatiquement ouverte par cookie sécurisé.

### Membres et sessions de membre

| Méthode et route | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|
| `GET /members` | Paramètres facultatifs de recherche et filtre de statut (`active`/`disabled`) | `200` ; membres de la seule dahira du demandeur (Dieuwrigne inclus) disposant de la permission `members:manage` | `401` non authentifié ; `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED` ou `FORBIDDEN`) |
| `POST /members` | `fullName`, `phone` et `joinedAt` facultatif (défaut : date du jour) ; `memberNumber` généré côté serveur ; aucun mot de passe temporaire fourni par le client ; photo reportée hors Lot 1 | `201` ; fiche créée (`id`, `fullName`, `phone`, `memberNumber`, `joinedAt`, `status`) et corps contenant `temporaryPassword`, généré côté serveur et remis une seule fois avec `Cache-Control: no-store` | `401` non authentifié ; `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED` ou `FORBIDDEN`) ; `400` entrée invalide ; `409` téléphone déjà utilisé sur la plateforme (RM-06) |
| `GET /members/me` | Session courante | `200` ; fiche personnelle (`id`, `fullName`, `phone`, `memberNumber`, `joinedAt`, `status`, `roles`) | `401` non authentifié ; `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED` ou `FORBIDDEN` pour super admin) |
| `GET /members/{memberId}` | Identifiant de membre | `200` ; fiche (`id`, `fullName`, `phone`, `memberNumber`, `joinedAt`, `status`, `roles`) si le demandeur est autorisé et la ressource appartient à sa dahira | `401` non authentifié ; `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED` ou `FORBIDDEN` : lecture d'une fiche d'autrui sans permission ou tentative du super admin — RM-04, RM-05, RM-18) ; `404` ressource d'une autre dahira (RM-15) |
| `PATCH /members/{memberId}` | Champs modifiables de la fiche (`fullName`, `phone`, `joinedAt`) | `200` ; fiche modifiée | `401` non authentifié ; `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED` ou `FORBIDDEN`) ; `400` entrée invalide ; `404` autre dahira ; `409` téléphone déjà utilisé (RM-06) |
| `PATCH /members/{memberId}/status` | `{ "status": "disabled" }` ou `{ "status": "active" }` | `200` ; membre désactivé (sessions révoquées) ou réactivé | `401` non authentifié ; `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED` ou `FORBIDDEN`) ; `400` statut invalide ; `404` autre dahira ; `409` (`CANNOT_DISABLE_DIEUWRIGNE`) si la cible est le Dieuwrigne |
| `POST /members/{memberId}/password-reset` | Identifiant du membre ; aucun mot de passe temporaire fourni par le client | `200` ; corps contenant `temporaryPassword`, généré côté serveur et remis une seule fois avec `Cache-Control: no-store` ; sessions antérieures du membre révoquées | `401` non authentifié ; `403` (`DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED` ou `FORBIDDEN` : acteur différent du Dieuwrigne de la dahira) ; `404` autre dahira |

Le serveur génère chaque mot de passe temporaire avec un générateur aléatoire cryptographiquement sûr, en conserve seulement le hash Argon2 et remet le secret une seule fois dans la réponse de création/réinitialisation. Ces réponses portent `Cache-Control: no-store` ; l'interface l'affiche une fois ; le secret ne doit apparaître dans aucun journal applicatif, proxy ou télémétrie et aucune route ne permet de le relire ensuite. L'import CSV et la réinitialisation du compte Dieuwrigne (US-74) ne sont pas des routes du Lot 1.

### Rôles

| Méthode et route | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|
| `GET /roles` | Session courante | `200` ; rôles de la dahira | `401` non authentifié ; `403` acteur autre que le Dieuwrigne |
| `GET /roles/permissions` | Session courante | `200` ; catalogue fixe des 4 permissions fonctionnelles (`members:manage`, `finances:manage`, `events:manage`, `lessons:manage`) | `401` non authentifié ; `403` acteur autre que le Dieuwrigne |
| `POST /roles` | Nom et identifiants parmi les 4 permissions du catalogue fixe | `201` ; rôle personnalisé créé | `400` permission hors catalogue ou tentative d'ajouter rôles/paramètres/sauvegardes/réinitialisation de mot de passe ; `401` non authentifié ; `403` acteur autre que le Dieuwrigne |
| `PUT /roles/{roleId}/members/{memberId}` | Session courante | `204` ; rôle attribué | `401` non authentifié ; `403` acteur autre que le Dieuwrigne ou rôle interdit ; `404` ressource hors dahira |
| `DELETE /roles/{roleId}/members/{memberId}` | Session courante | `204` ; attribution retirée et permission recalculée dès la requête suivante | `401` non authentifié ; `403` acteur autre que le Dieuwrigne ; `404` ressource hors dahira |

Il n'existe pas de route de création de permissions ni de route conférant à un rôle personnalisé le pouvoir de gérer les rôles, les paramètres ou les sauvegardes, ni de réinitialiser le mot de passe d'un membre.

### Espace super admin

| Méthode et route | Entrée principale | Succès et sortie | Erreurs et contrôles |
|---|---|---|---|
| `POST /super-admin/auth/sessions` | Numéro de téléphone (identifiant) et mot de passe du super admin | `200` ; session dans l'espace super admin séparé et indicateur `mustChangePassword` | Priorité `429` → `401` : `429` après cinq échecs pour ce numéro en 15 minutes, avec `Retry-After` en secondes (RM-02) ; `401` identifiants invalides |
| `GET /super-admin/auth/me` | Session super admin courante | `200` ; profil super admin non sensible (`accountId`, `fullName`, `phone`, `mustChangePassword`) | `401` session absente/invalide ; `403` (`PASSWORD_CHANGE_REQUIRED`) si changement obligatoire non effectué ; `403` (`FORBIDDEN`) si acteur non super admin |
| `DELETE /super-admin/auth/sessions/current` | Session super admin courante | `204` ; session révoquée (autorisée même si `mustChangePassword = true`) | `401` aucune session authentifiée ; `403` (`FORBIDDEN`) si acteur non super admin |
| `POST /super-admin/auth/password/change` | Mot de passe actuel et nouveau mot de passe | `204` ; mot de passe changé, sans corps de réponse | `401` session ou mot de passe actuel invalide ; `403` (`FORBIDDEN`) si acteur non super admin ; `400` entrée invalide |
| `GET /super-admin/dahiras` | Session super admin après changement obligatoire | `200` ; pour chaque dahira : `dahiraId`, `name`, `city`, `status`, `createdAt`, `dieuwrigneName`, `dieuwrignePhone`, `activeMemberCount` (Dieuwrigne inclus), `disabledMemberCount` ; aucune identité de membre | `401` session absente/invalide ; `403` (`PASSWORD_CHANGE_REQUIRED` ou `FORBIDDEN`) |
| `PATCH /super-admin/dahiras/{dahiraId}/status` | `{ "status": "suspended" }` ou `{ "status": "active" }` | `200` ; statut modifié et transition inscrite dans `DahiraStatusEvent` | `401` non authentifié ; `403` (`PASSWORD_CHANGE_REQUIRED` ou `FORBIDDEN` — RM-17) ; `404` dahira inconnue |
| `GET /members/{memberId}` ou toute route métier | Identifiant de ressource | Aucun accès du super admin | `403` (`FORBIDDEN`), sans donnée métier, conformément à RM-18 |

La liste est limitée aux champs explicitement demandés et aux deux nombres agrégés (le Dieuwrigne est compté dans `activeMemberCount`) ; elle ne contient aucune identité de membre, donnée financière ou donnée de caisse et n'autorise pas les statistiques globales (US-75). L'historique est persisté et testé en intégration, sans écran ni route de lecture au Lot 1.

### Codes transverses et règles de réponse

Format standard d'erreur JSON : `{ "code": "<CODE_APPLICATIF>", "message": "..." }`.

Ordre strict de priorité des contrôles : **`429` → `401` → `403`** → autres erreurs (`400`, `404`, `409`).

- `429` couvre RM-02 (cinq échecs en 15 minutes pour le même numéro, blocage 15 minutes, `Retry-After` en secondes) et RM-19 (sixième inscription dans la fenêtre glissante de 60 minutes par IP, `Retry-After` en secondes).
- `401` vérifie la session ou les identifiants/compte actif avant toute décision d'autorisation (`403`).
- `403` signifie que l'identité est connue, mais que l'action est interdite, avec un code applicatif distinct par motif bloquant :
  - `DAHIRA_SUSPENDED` : dahira suspendue (connexion `POST /auth/sessions` et sessions déjà ouvertes, sauf déconnexion `DELETE /auth/sessions/current`) ;
  - `PASSWORD_CHANGE_REQUIRED` : mot de passe temporaire ou initial non encore changé (`RM-03` et premier accès super admin) ;
  - `FORBIDDEN` : absence de permission, fiche d'autrui, action réservée au Dieuwrigne ou au super admin, ou appel d'une route métier par le super admin (`RM-04`, `RM-05`, `RM-14`, `RM-17`, `RM-18`).
- `404` masque l'existence d'une ressource appartenant à une autre dahira (`RM-15`).
- `409` signale un conflit métier : téléphone déjà utilisé sur la plateforme (`RM-06`) ou tentative de désactiver le Dieuwrigne (`CANNOT_DISABLE_DIEUWRIGNE`).
- `400` couvre les entrées invalides et, dans un lot ultérieur, le paiement d'un membre désactivé (`RM-13`).
- Aucun hash n'est renvoyé. L'unique exception de secret dans une réponse est le mot de passe temporaire généré côté serveur lors d'une création/réinitialisation : il est remis une seule fois avec `Cache-Control: no-store`, jamais journalisé et jamais relisible ensuite, conformément à `AGENTS.md`.

## 5. Sessions et permissions

- Une session est opaque, conservée côté serveur et portée par un cookie `HttpOnly`, `Secure` et `SameSite` adapté au déploiement. L'identifiant de session n'est pas exposé dans le JSON.
- L'inscription ouvre automatiquement une session Dieuwrigne et pose le cookie sécurisé dans la réponse `201`.
- À chaque requête, le serveur valide la session, vérifie le changement obligatoire du mot de passe, vérifie le statut de la dahira et calcule les permissions effectives. Les permissions ne sont pas considérées fiables parce qu'elles auraient été chargées dans le navigateur.
- Le limiteur de connexion compte les échecs par numéro normalisé sur une fenêtre glissante de 15 minutes. Au cinquième échec, le numéro est bloqué pendant 15 minutes ; une requête pendant le blocage reçoit `429` et `Retry-After` indique les secondes restantes. Le compteur est partagé par les espaces de connexion utilisant ce numéro.
- Une session d'un membre ne peut viser que sa dahira. Les accès inter-dahiras retournent `404` sans données.
- Une réinitialisation révoque toutes les sessions antérieures du compte concerné. Le membre utilise le mot de passe temporaire, puis doit le changer avant toute autre action.
- Le compte super admin est initialisé par script, son premier mot de passe doit être changé avant toute autre action ; tant que le changement est obligatoire, seuls les endpoints d'authentification/changement de mot de passe sont permis.
- Le compte super admin et son espace sont séparés des comptes et routes métier des dahiras. Le cookie de session est porté sur `/api/v1` et lu par le middleware d'authentification commun afin qu'une session super admin appelant une route métier reçoive bien `403` (`FORBIDDEN`, conformément à `RM-18`) et non `401`, et inversement qu'une session de dahira appelant `/api/v1/super-admin/*` reçoive `403` (`FORBIDDEN`).
- Un changement de rôle prend effet à la requête suivante, y compris si le membre conserve une session ouverte.
- Lorsqu'une dahira est suspendue, la connexion (`POST /auth/sessions`) et toutes les actions métier sur sessions déjà ouvertes sont refusées avec `403` (`DAHIRA_SUSPENDED`), après vérification prioritaire de `429` puis `401`. La déconnexion (`DELETE /auth/sessions/current`) reste autorisée (`204`).
- La désactivation d'un membre révoque ses sessions actives ; sa réactivation lui permet de se reconnecter. Le compte du Dieuwrigne n'est pas désactivable (`409` `CANNOT_DISABLE_DIEUWRIGNE`).

## 6. Cache et comportement hors ligne

Décision Lot 1 : seule la coquille (ressources statiques nécessaires au démarrage de l'application) peut être mise en cache. Aucune donnée personnelle ou financière ni réponse d'API métier n'est persistée sur l'appareil. Le cache de l'application est vidé à la déconnexion.

- Les cookies et données de session sont gérés séparément du cache applicatif ; ils ne sont pas copiés dans Cache API, localStorage ou IndexedDB. La déconnexion invalide la session côté serveur et efface le cookie.
- Aucun écran métier ni contenu hors ligne n'est disponible après chargement de la coquille sans réseau.
- Le cache shell est géré par le service worker ; une liste explicite des seules ressources statiques autorisées évite la mise en cache accidentelle de réponses API.
- Redis reste reporté. Le limiteur doit toutefois être partagé entre les instances API ; un stockage PostgreSQL atomique est une proposition tant que l'hébergement n'a pas été confirmé.

La consultation hors ligne des données est reportée à un lot ultérieur ; une règle de confidentialité devra être écrite avant ce lot. Le cache de la coquille uniquement au Lot 1 est repris dans le cahier et le backlog.

## 7. Déploiement cible proposé

Le cahier propose un hébergement en Europe : frontend Vercel, API Node/Express sur Render, PostgreSQL sur Neon. Ces fournisseurs restent des propositions, le choix du frontend étant encore une question ouverte.

- Les secrets et clés de chiffrement restent dans la configuration d'environnement du service, jamais dans le dépôt.
- HTTPS est obligatoire ; la base n'est pas exposée publiquement aux clients.
- Les instances API doivent partager la base et le mécanisme de sessions/limites pour que révocation et limitation soient cohérentes.
- Aucun déploiement de production n'est décrit ou autorisé par ce document. La conformité CDP doit être établie avant la production ; elle ne bloque pas G1.

## 8. Vérification croisée scénarios / contrat d'API

| RM | Scénarios valides et codes | Scénarios invalides et codes | Cohérence du contrat |
|---|---|---|---|
| RM-01 | Connexion compte actif `200` | Mot de passe incorrect ou compte désactivé `401` | Conforme |
| RM-02 | Connexion avant le cinquième échec ou après le blocage `200` | Cinquième mot de passe incorrect `401`, tentative pendant le blocage `429` avec `Retry-After` | Conforme ; cinq échecs par numéro en 15 minutes, blocage 15 minutes |
| RM-03 | Changement obligatoire (`US-04`) et changement volontaire (`US-14`) `204` | Autre fonction avant changement `403` (`PASSWORD_CHANGE_REQUIRED`) ; mauvais mot de passe actuel `401` ; mot de passe invalide `400` | Conforme |
| RM-04 | Action autorisée `200` | Permission absente/révoquée `403` (`FORBIDDEN`), non authentifié `401` | Conforme ; priorité `429` → `401` → `403` conservée |
| RM-05 | Fiche propre `200` | Fiche d'autrui `403` (`FORBIDDEN`) | Conforme |
| RM-06 | Création avec téléphone libre `201` | Doublon global `409` | Conforme |
| RM-13 | Désactivation et réactivation au Lot 1 (`200`) ; scénario paiement conservé pour un lot ultérieur | Paiement d'un membre désactivé `400` (lot ultérieur) ; tentative de désactiver le Dieuwrigne `409` (`CANNOT_DISABLE_DIEUWRIGNE`) | Pas de route de paiement Lot 1 ; désactivation/réactivation couvertes |
| RM-14 | Création avec les 4 permissions fixes `201`, attribution `204` | Gestion par adjoint ou action interdite `403` (`FORBIDDEN`) | Conforme |
| RM-15 | `GET /members/{memberId}` de sa dahira `200` | `GET /members/{memberId}`, `PATCH /members/{memberId}`, `PATCH /members/{memberId}/status`, `POST /members/{memberId}/password-reset`, `PUT /roles/{roleId}/members/{memberId}` et `DELETE /roles/{roleId}/members/{memberId}` visant une ressource d'une autre dahira : chacun `404` sans aucune donnée de la ressource | Conforme ; scénario présent pour chacune des six routes avec 404 d'isolation |
| RM-16 | Action dans dahira active `200` ; déconnexion dahira suspendue `204` | Connexion et sessions ouvertes d'une dahira suspendue `403` (`DAHIRA_SUSPENDED`), après priorité `429` → `401` → `403` | Conforme |
| RM-17 | Suspension/réactivation par super admin `200` (historique testé, sans écran) ; profil `200` et déconnexion `204` | Action par Dieuwrigne `403` (`FORBIDDEN`) | Conforme |
| RM-18 | Liste avec nom, ville, statut, date, identité/téléphone du Dieuwrigne et deux compteurs agrégés (Dieuwrigne inclus) `200` | Toute route métier ou identité de membre/caisse refusée `403` (`FORBIDDEN`) | Conforme |
| RM-19 | Cinquième inscription dans la fenêtre glissante `201`, session ouverte automatiquement et fiche membre Dieuwrigne créée | Sixième dans les 60 minutes `429` avec `Retry-After` | Conforme |

## 9. Écarts et questions à trancher

1. **RM-13 :** les scénarios sont conservés et marqués lot ultérieur ; le parcours et le code de succès seront définis avec le lot paiements.
