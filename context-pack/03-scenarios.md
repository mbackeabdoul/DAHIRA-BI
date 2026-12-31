# Scénarios Gherkin — Lot 1 / G2 validé

## Périmètre et conventions

Ces scénarios couvrent les règles RM du Lot 1 : RM-01 à RM-06 et RM-13 à RM-19, ainsi que les besoins transverses du Lot 1 (inscription avec fiche membre du Dieuwrigne, désactivation/réactivation des membres, changement volontaire de mot de passe, profil et déconnexion super admin, cache coquille). RM-07 à RM-12 portent sur les paiements, la caisse et les collectes, hors Lot 1.

Les codes d'erreur sont ceux du cahier des charges et les codes de succès suivent la décision du demandeur : `201` pour une création, `200` pour une lecture ou modification, `204` sans contenu. L'ordre de priorité des contrôles est : `429`, puis `401`, puis `403`, puis les autres erreurs. Chaque `403` bloquant renvoie un code d'erreur applicatif distinct : `DAHIRA_SUSPENDED`, `PASSWORD_CHANGE_REQUIRED` ou `FORBIDDEN`. RM-02 compte cinq échecs en 15 minutes pour un même numéro, puis bloque ce numéro 15 minutes ; la réponse pendant le blocage est `429` avec l'en-tête `Retry-After`. RM-19 applique une fenêtre glissante de 60 minutes par IP et renvoie `429` avec l'en-tête `Retry-After`. RM-13 est conservée mais reportée au lot paiements. La consultation hors ligne des données est également reportée ; une règle de confidentialité devra être écrite avant ce lot.

```gherkin
# language: fr

Fonctionnalité: Authentification et accès au compte

  @RM-01
  Scénario: Un compte actif se connecte avec son mot de passe correct
    Étant donné un compte actif avec un téléphone et un mot de passe valides
    Quand le titulaire se connecte avec ces identifiants
    Alors l'accès au compte est accordé
    Et le code HTTP est 200

  @RM-01
  Scénario: Un mot de passe incorrect ne permet pas de se connecter
    Étant donné un compte actif
    Quand une personne tente de se connecter avec son téléphone et un mot de passe incorrect
    Alors l'accès est refusé
    Et le code HTTP est 401

  @RM-01
  Scénario: Un compte désactivé ne permet pas de se connecter
    Étant donné un compte désactivé
    Quand une personne tente de se connecter avec le téléphone et le mot de passe de ce compte
    Alors l'accès est refusé
    Et le code HTTP est 401

  @RM-02
  Scénario: Une connexion correcte avant le cinquième échec est traitée normalement
    Étant donné un compte actif
    Et au plus quatre échecs de connexion avec son numéro pendant les 15 dernières minutes
    Quand le titulaire fournit ses identifiants valides
    Alors l'accès au compte est accordé
    Et le code HTTP est 200

  @RM-02
  Scénario: Le cinquième échec déclenche un blocage et les tentatives suivantes reçoivent le délai
    Étant donné un compte dont le numéro a déjà échoué quatre fois pendant les 15 dernières minutes
    Quand une cinquième tentative avec un mot de passe incorrect est effectuée
    Alors l'authentification échoue
    Et le code HTTP est 401
    Et le numéro est bloqué pendant 15 minutes
    Quand une nouvelle tentative de connexion est effectuée pendant le blocage
    Alors la tentative est refusée
    Et le code HTTP est 429
    Et l'en-tête Retry-After indique le nombre de secondes restant avant la fin du blocage

  @RM-02
  Scénario: Le compte peut se reconnecter après la fin du blocage
    Étant donné un numéro bloqué après cinq échecs
    Et que les 15 minutes de blocage sont écoulées
    Quand le titulaire fournit ses identifiants valides
    Alors l'accès au compte est accordé
    Et le code HTTP est 200

  @RM-03
  Scénario: Un membre change son mot de passe temporaire
    Étant donné un membre qui s'est connecté avec son mot de passe temporaire
    Quand il remplace ce mot de passe par un nouveau mot de passe
    Alors le changement est accepté
    Et le code HTTP est 204
    Et une requête ultérieure à une fonction autorisée reçoit le code HTTP 200

  @RM-03
  Scénario: Un membre ne peut pas accéder aux autres fonctions avant le changement obligatoire
    Étant donné un membre connecté avec son mot de passe temporaire
    Et qui ne l'a pas encore changé
    Quand il tente d'accéder à une autre fonction du compte
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est PASSWORD_CHANGE_REQUIRED

  @L1-07 @US-14
  Scénario: Un membre change volontairement son mot de passe depuis son espace personnel
    Étant donné un membre authentifié dont le mot de passe temporaire a déjà été changé
    Quand il envoie son mot de passe actuel valide et un nouveau mot de passe conforme sur POST /auth/password/change
    Alors le changement est accepté
    Et le code HTTP est 204
    Et le membre peut se connecter avec son nouveau mot de passe avec le code HTTP 200
    Et une connexion avec l'ancien mot de passe échoue avec le code HTTP 401

  @L1-07 @US-14
  Scénario: Le changement volontaire échoue si le mot de passe actuel est incorrect
    Étant donné un membre authentifié
    Quand il soumet un mot de passe actuel incorrect sur POST /auth/password/change
    Alors le changement est refusé
    Et le code HTTP est 401
    Et son mot de passe reste inchangé

  @L1-07 @US-14
  Scénario: Le changement volontaire échoue si le nouveau mot de passe est invalide
    Étant donné un membre authentifié
    Quand il soumet un nouveau mot de passe vide ou non conforme sur POST /auth/password/change
    Alors le changement est refusé
    Et le code HTTP est 400


Fonctionnalité: Génération et remise des mots de passe temporaires

  @L1-04
  Scénario: Le serveur génère le mot de passe temporaire lors de la création d'un membre
    Étant donné un Dieuwrigne autorisé à créer un membre
    Quand il crée ce membre sans fournir de mot de passe temporaire
    Alors le membre est créé
    Et le serveur génère le mot de passe avec un générateur aléatoire sécurisé
    Et le code HTTP est 201
    Et la réponse contient le mot de passe temporaire pour affichage unique
    Et la réponse porte l'en-tête Cache-Control: no-store
    Et seul son hash est conservé
    Et le mot de passe temporaire n'est jamais journalisé
    Et aucune requête ultérieure ne permet de relire ce mot de passe

  @L1-04
  Scénario: Le Dieuwrigne réinitialise le mot de passe temporaire d'un membre
    Étant donné un membre dont les anciennes sessions sont ouvertes
    Et un Dieuwrigne autorisé de sa dahira
    Quand le Dieuwrigne demande la réinitialisation du mot de passe
    Alors le serveur génère un nouveau mot de passe temporaire sécurisé
    Et le code HTTP est 200
    Et la réponse contient le mot de passe temporaire pour affichage unique
    Et la réponse porte l'en-tête Cache-Control: no-store
    Et toutes les anciennes sessions du membre sont fermées
    Et seul le hash du mot de passe est conservé
    Et le mot de passe temporaire n'est jamais journalisé
    Et aucune requête ultérieure ne permet de relire ce mot de passe

  @L1-04
  Scénario: Un adjoint ne peut pas réinitialiser le mot de passe d'un membre
    Étant donné un adjoint authentifié dans sa dahira
    Quand il demande la réinitialisation du mot de passe d'un membre
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN


Fonctionnalité: Fiche, désactivation et réactivation des membres

  @L1-01 @L1-05
  Scénario: L'inscription crée la fiche membre du Dieuwrigne avec les champs attendus
    Étant donné un Dieuwrigne qui inscrit une nouvelle dahira avec nom, ville, nom complet, téléphone et mot de passe
    Quand l'inscription aboutit avec le code HTTP 201
    Alors une fiche membre active est créée pour le Dieuwrigne avec son nom complet, son téléphone, son numéro de membre et sa date d'adhésion
    Et le Dieuwrigne peut consulter sa propre fiche via GET /members/me avec le code HTTP 200
    Et le compteur de membres actifs de la dahira est 1 et celui des membres désactivés est 0

  @L1-06
  Scénario: Un utilisateur autorisé désactive puis réactive un membre
    Étant donné un utilisateur autorisé dans sa dahira
    Et un membre actif autre que le Dieuwrigne dans cette dahira
    Quand l'utilisateur désactive ce membre via PATCH /members/{memberId}/status avec le statut disabled
    Alors le code HTTP est 200
    Et le membre ne peut plus se connecter (code HTTP 401)
    Quand l'utilisateur réactive ce membre via PATCH /members/{memberId}/status avec le statut active
    Alors le code HTTP est 200
    Et le membre peut de nouveau se connecter avec le code HTTP 200

  @L1-06
  Scénario: Le compte membre du Dieuwrigne ne peut pas être désactivé
    Étant donné un utilisateur authentifié dans sa dahira
    Et la fiche membre du Dieuwrigne de cette dahira
    Quand une tentative de désactivation est envoyée sur PATCH /members/{memberId}/status pour le Dieuwrigne
    Alors l'action est refusée
    Et le code HTTP est 409
    Et le code d'erreur applicatif est CANNOT_DISABLE_DIEUWRIGNE
    Et le Dieuwrigne reste actif


Fonctionnalité: Autorisation et données personnelles des membres

  @RM-04
  Scénario: Un utilisateur doté de la permission effectue l'action autorisée
    Étant donné un utilisateur authentifié dont le rôle autorise la gestion des membres
    Quand il demande la liste des membres de sa dahira
    Alors l'action est autorisée
    Et le code HTTP est 200

  @RM-04
  Scénario: Un utilisateur sans permission ne peut pas gérer les membres
    Étant donné un trésorier authentifié sans permission de gestion des membres
    Quand il tente d'ajouter ou de modifier un membre dans sa dahira
    Alors l'action est refusée
    Et le code HTTP est 403

  @RM-04
  Scénario: Une action non authentifiée est refusée comme absence d'authentification
    Étant donné une personne qui n'est pas connectée
    Quand elle tente une action protégée de gestion des membres
    Alors l'action est refusée
    Et le code HTTP est 401
    Et le code HTTP n'est pas 403

  @RM-04
  Scénario: Le retrait d'un rôle retire immédiatement les permissions associées
    Étant donné un utilisateur connecté dont le rôle autorisait une action protégée
    Et que le Dieuwrigne retire ce rôle
    Quand cet utilisateur demande de nouveau cette action avec sa session existante
    Alors l'action est refusée
    Et le code HTTP est 403

  @RM-04
  Scénario: Un rôle personnalisé ne confère pas les permissions réservées
    Étant donné un rôle personnalisé doté de permissions choisies dans la liste fixe des quatre permissions (membres, finances, événements, leçons)
    Quand ce rôle est utilisé pour demander la gestion des rôles, des paramètres, des sauvegardes ou la réinitialisation d'un mot de passe
    Alors ces permissions ne sont pas accordées
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN

  @RM-05
  Scénario: Un membre consulte ses propres données personnelles
    Étant donné un membre authentifié
    Quand il demande sa propre fiche
    Alors sa fiche personnelle est accessible
    Et le code HTTP est 200

  @RM-05
  Scénario: Un membre ne consulte pas la fiche d'un autre membre de sa dahira
    Étant donné un membre authentifié
    Et un autre membre de la même dahira
    Quand le premier membre demande la fiche personnelle de l'autre
    Alors l'accès est refusé
    Et le code HTTP est 403

  @RM-05
  Scénario: La révocation d'un rôle retire l'accès à la fiche d'autrui
    Étant donné un utilisateur dont le rôle lui permettait de consulter la fiche d'un autre membre
    Et que le Dieuwrigne retire ce rôle
    Quand l'utilisateur demande cette fiche avec sa session existante
    Alors l'accès est refusé
    Et le code HTTP est 403


Fonctionnalité: Unicité du téléphone

  @RM-06
  Scénario: Un téléphone encore inutilisé peut être associé à un compte
    Étant donné un numéro de téléphone qui n'est associé à aucun compte de la plateforme
    Quand ce numéro est fourni lors de la création d'un compte
    Alors le compte est créé
    Et le code HTTP est 201

  @RM-06
  Scénario: Un téléphone déjà utilisé dans une autre dahira est refusé
    Étant donné un numéro de téléphone déjà associé à un compte dans une dahira
    Quand ce numéro est fourni pour créer un autre compte dans une autre dahira
    Alors la création est refusée
    Et le code HTTP est 409


Fonctionnalité: Paiement d'un membre désactivé

  @RM-13 @lot-ultérieur-paiements
  Scénario: Un membre actif peut recevoir un paiement
    Étant donné un membre actif
    Et un parcours de paiement disponible dans le lot paiements
    Quand un paiement lui est enregistré
    Alors le paiement n'est pas refusé au titre de la désactivation
    Et le code de succès est à définir avec le contrat du lot paiements

  @RM-13 @lot-ultérieur-paiements
  Scénario: Un membre désactivé ne reçoit pas de paiement
    Étant donné un membre désactivé
    Et un parcours de paiement disponible dans le lot paiements
    Quand un paiement lui est enregistré
    Alors le paiement est refusé
    Et le code HTTP est 400


Fonctionnalité: Gestion des rôles

  @RM-14
  Scénario: Le Dieuwrigne crée un rôle personnalisé avec des permissions autorisées
    Étant donné un Dieuwrigne authentifié dans sa dahira
    Quand il crée un rôle avec une ou plusieurs des quatre permissions fixes du Lot 1 (membres, finances, événements, leçons)
    Alors le rôle est créé
    Et le code HTTP est 201

  @RM-14
  Scénario: Un adjoint ne peut pas attribuer ou retirer un rôle
    Étant donné un adjoint authentifié dans sa dahira
    Quand il tente d'attribuer ou de retirer un rôle
    Alors l'action est refusée
    Et le code HTTP est 403

  @RM-14
  Scénario: Le retrait d'un rôle prend effet immédiatement
    Étant donné un membre qui dispose d'un rôle attribué par le Dieuwrigne
    Et que le Dieuwrigne retire ce rôle
    Quand le membre demande, avec sa session existante, une action qui dépendait de ce rôle
    Alors l'action est refusée
    Et le code HTTP est 403

  @RM-14
  Scénario: Un rôle est attribué au membre par le Dieuwrigne
    Étant donné un Dieuwrigne authentifié et un rôle autorisé de sa dahira
    Quand il attribue ce rôle à un membre de sa dahira
    Alors l'attribution est effectuée
    Et le code HTTP est 204


Fonctionnalité: Isolation des données entre dahiras

  @RM-15
  Scénario: Un utilisateur accède aux membres de sa propre dahira
    Étant donné un utilisateur authentifié de la dahira A
    Et un membre appartenant à la dahira A
    Quand l'utilisateur demande la fiche de ce membre avec la permission requise
    Alors la fiche est accessible
    Et le code HTTP est 200

  @RM-15
  Scénario: Une dahira ne peut pas accéder à un membre d'une autre dahira
    Étant donné un utilisateur authentifié de la dahira A
    Et un membre appartenant à la dahira B
    Quand l'utilisateur exécute GET /members/{memberId} pour ce membre
    Alors la ressource est refusée
    Et le code HTTP est 404
    Et aucune donnée du membre de la dahira B n'est révélée

  @RM-15
  Scénario: Une dahira ne peut pas modifier la fiche d'un membre d'une autre dahira
    Étant donné un utilisateur autorisé de la dahira A
    Et un membre appartenant à la dahira B
    Quand l'utilisateur exécute PATCH /members/{memberId} pour ce membre
    Alors la modification est refusée
    Et le code HTTP est 404
    Et aucune donnée du membre de la dahira B n'est révélée

  @RM-15
  Scénario: Une dahira ne peut pas désactiver un membre d'une autre dahira
    Étant donné un utilisateur autorisé de la dahira A
    Et un membre appartenant à la dahira B
    Quand l'utilisateur exécute PATCH /members/{memberId}/status pour ce membre
    Alors la désactivation est refusée
    Et le code HTTP est 404
    Et aucune donnée du membre de la dahira B n'est révélée

  @RM-15
  Scénario: Une dahira ne peut pas réinitialiser le mot de passe d'un membre d'une autre dahira
    Étant donné un Dieuwrigne de la dahira A
    Et un membre appartenant à la dahira B
    Quand le Dieuwrigne exécute POST /members/{memberId}/password-reset pour ce membre
    Alors la réinitialisation est refusée
    Et le code HTTP est 404
    Et aucune donnée du membre de la dahira B n'est révélée
    Et aucun mot de passe temporaire n'est renvoyé

  @RM-15
  Scénario: Une dahira ne peut pas attribuer un rôle à un membre d'une autre dahira
    Étant donné un Dieuwrigne de la dahira A et un rôle de la dahira A
    Et un membre appartenant à la dahira B
    Quand le Dieuwrigne exécute PUT /roles/{roleId}/members/{memberId} pour ce membre
    Alors l'attribution est refusée
    Et le code HTTP est 404
    Et aucune donnée sur le rôle, le membre ou l'attribution n'est révélée

  @RM-15
  Scénario: Une dahira ne peut pas retirer un rôle d'un membre d'une autre dahira
    Étant donné un Dieuwrigne de la dahira A et un rôle de la dahira A
    Et un membre appartenant à la dahira B
    Quand le Dieuwrigne exécute DELETE /roles/{roleId}/members/{memberId} pour ce membre
    Alors le retrait est refusé
    Et le code HTTP est 404
    Et aucune donnée sur le rôle, le membre ou l'attribution n'est révélée


Fonctionnalité: Dahira suspendue

  @RM-16
  Scénario: Une dahira active n'est pas bloquée au titre de la suspension
    Étant donné un compte authentifié appartenant à une dahira active
    Et que ce compte possède la permission requise pour consulter sa fiche
    Quand il demande sa fiche personnelle
    Alors l'action n'est pas bloquée au titre de la suspension
    Et le code HTTP est 200

  @RM-16
  Scénario: Un compte d'une dahira suspendue ne peut pas effectuer d'action métier avec une session ouverte
    Étant donné une dahira suspendue
    Et un compte authentifié appartenant à cette dahira
    Quand ce compte tente d'effectuer une action métier
    Alors l'action est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est DAHIRA_SUSPENDED

  @RM-16
  Scénario: Un compte d'une dahira suspendue ne peut pas se connecter
    Étant donné une dahira suspendue
    Et un compte actif appartenant à cette dahira avec des identifiants valides
    Quand ce compte tente de se connecter via POST /auth/sessions
    Alors la connexion est refusée
    Et le code HTTP est 403
    Et le code d'erreur applicatif est DAHIRA_SUSPENDED
    Et aucune session n'est créée

  @RM-16 @RM-01 @RM-02
  Scénario: L'ordre de priorité 429, 401 puis 403 est respecté pour une dahira suspendue
    Étant donné une dahira suspendue et un compte appartenant à cette dahira
    Quand une tentative de connexion est effectuée avec un mot de passe incorrect avant blocage
    Alors le code HTTP est 401 et non 403
    Quand le numéro est bloqué après cinq échecs en 15 minutes et qu'une nouvelle tentative est effectuée
    Alors le code HTTP est 429 avec l'en-tête Retry-After, avant 401 et 403

  @RM-16
  Scénario: Un compte d'une dahira suspendue avec session ouverte peut se déconnecter
    Étant donné une dahira suspendue et une session encore ouverte d'un compte de cette dahira
    Quand ce compte appelle DELETE /auth/sessions/current
    Alors la session est révoquée
    Et le code HTTP est 204


Fonctionnalité: Gestion du statut des dahiras

  @RM-17
  Scénario: Le super admin suspend et réactive une dahira
    Étant donné un super admin authentifié dans son espace séparé
    Et une dahira dont le statut doit être changé
    Quand le super admin suspend cette dahira puis la réactive
    Alors chaque changement de statut est effectué
    Et chaque changement est historisé en base avec son ancien statut, son nouveau statut, son auteur et sa date (vérifié en test d'intégration, sans écran de consultation au Lot 1)
    Et le code HTTP de chaque changement est 200

  @RM-17
  Scénario: Un Dieuwrigne ne peut pas modifier le statut de sa dahira
    Étant donné un Dieuwrigne authentifié dans sa dahira
    Quand il tente de suspendre ou de réactiver cette dahira
    Alors l'action est refusée
    Et le code HTTP est 403


Fonctionnalité: Initialisation du compte super admin

  @L1-super-admin-init
  Scénario: Le script initialise le compte super admin depuis les variables d'environnement
    Étant donné qu'aucun compte super admin n'existe
    Et que les variables d'environnement requises contiennent son numéro de téléphone, utilisé comme identifiant, et son mot de passe initial
    Quand le script d'initialisation est exécuté pour la première fois
    Alors un seul compte super admin est créé
    Et son numéro de téléphone est son identifiant de connexion
    Et son mot de passe est haché avant persistance
    Et le changement de mot de passe est obligatoire à sa première connexion
    Et aucune route publique ne permet de créer ce compte
    Et aucun mot de passe n'est codé en dur dans le script

  @L1-super-admin-init
  Scénario: Le premier accès du super admin impose le changement de mot de passe
    Étant donné un compte super admin initialisé avec le changement obligatoire
    Quand le super admin se connecte
    Alors le code HTTP est 200
    Et la réponse indique que le changement de mot de passe est obligatoire
    Quand il tente de consulter son profil ou la liste des dahiras avant ce changement
    Alors l'accès est refusé avec le code HTTP 403
    Et le code d'erreur applicatif est PASSWORD_CHANGE_REQUIRED
    Quand il change son mot de passe
    Alors le code HTTP est 204
    Et il peut ensuite consulter son profil via GET /super-admin/auth/me avec le code HTTP 200
    Et il peut consulter la liste des dahiras avec le code HTTP 200

  @L1-super-admin-init
  Scénario: Le super admin consulte son profil et se déconnecte
    Étant donné un super admin authentifié dont le mot de passe initial a été changé
    Quand il appelle GET /super-admin/auth/me
    Alors son profil non sensible est retourné avec le code HTTP 200
    Quand il appelle DELETE /super-admin/auth/sessions/current
    Alors sa session est révoquée avec le code HTTP 204
    Et un appel ultérieur à GET /super-admin/auth/me échoue avec le code HTTP 401

  @L1-super-admin-init
  Scénario: Le script refuse de s'exécuter si un compte super admin existe déjà
    Étant donné qu'un compte super admin existe déjà
    Quand le script d'initialisation est exécuté de nouveau
    Alors le script échoue avec un statut de processus non nul
    Et aucun compte n'est créé ou modifié
    Et aucune valeur de mot de passe n'est journalisée


Fonctionnalité: Limites d'accès du super admin

  @RM-18
  Scénario: Le super admin accède à son espace de gestion séparé
    Étant donné un super admin authentifié
    Quand il consulte la liste des dahiras à gérer
    Alors chaque entrée contient le nom, la ville, le statut et la date de création de la dahira
    Et chaque entrée contient le nom et le téléphone du Dieuwrigne
    Et chaque entrée contient le nombre de membres actifs (Dieuwrigne inclus) et le nombre de membres désactivés
    Et le code HTTP est 200
    Et aucune identité de membre ni donnée de caisse n'est accessible

  @RM-18
  Scénario: Le super admin ne peut pas accéder aux routes métier des dahiras
    Étant donné un super admin authentifié
    Et un membre appartenant à une dahira
    Quand le super admin demande la fiche de ce membre via GET /members/{memberId} ou toute autre route métier
    Alors l'accès est refusé
    Et le code HTTP est 403
    Et le code d'erreur applicatif est FORBIDDEN
    Et aucune donnée de la fiche n'est révélée


Fonctionnalité: Limitation des inscriptions par adresse IP

  @RM-19
  Scénario: La cinquième inscription depuis une adresse IP dans la fenêtre glissante est permise
    Étant donné qu'une adresse IP a créé quatre dahiras dans les 60 dernières minutes
    Quand une cinquième inscription valide est effectuée depuis cette adresse IP
    Alors la dahira est créée active
    Et le code HTTP est 201
    Et une session du Dieuwrigne est ouverte automatiquement

  @RM-19
  Scénario: La sixième inscription dans la fenêtre glissante de 60 minutes est limitée
    Étant donné qu'une adresse IP a créé cinq dahiras dans les 60 dernières minutes
    Quand une sixième inscription est tentée depuis cette adresse IP
    Alors l'inscription est refusée
    Et le code HTTP est 429
    Et l'en-tête Retry-After indique le nombre de secondes restant avant la prochaine inscription autorisée

  @RM-19
  Scénario: Une inscription sortie de la fenêtre glissante ne compte plus dans la limite
    Étant donné qu'une adresse IP a créé une dahira il y a plus de 60 minutes
    Et qu'elle en a créé quatre autres dans les 60 dernières minutes
    Quand une nouvelle inscription valide est effectuée depuis cette adresse IP
    Alors la dahira est créée active
    Et le code HTTP est 201


Fonctionnalité: Cache hors ligne du Lot 1

  @L1-cache
  Scénario: Hors ligne, seule la coquille de l'application est mise en cache
    Étant donné que l'application a été installée sur l'appareil
    Quand l'appareil n'a plus de réseau
    Alors la coquille de l'application peut être chargée
    Et aucune donnée personnelle ou financière n'est conservée dans le cache de l'appareil

  @L1-cache
  Scénario: La déconnexion vide le cache de l'application
    Étant donné que la coquille de l'application est en cache
    Quand l'utilisateur se déconnecte
    Alors le cache de l'application est vidé
```

## Traçabilité des règles RM

| Règle | Scénarios | Réponse valide | Réponse invalide attendue |
|---|---|---:|---|
| RM-01 | Connexion compte actif ; mot de passe incorrect ; compte désactivé | 200 | 401 |
| RM-02 | Connexion correcte avant le cinquième échec ; reconnexion après le blocage | 200 | Cinquième mauvais mot de passe : 401 ; tentative suivante pendant 15 minutes : 429 avec `Retry-After` |
| RM-03 | Changement obligatoire du mot de passe temporaire (`US-04`) ; changement volontaire (`US-14`) | 204 | Accès avant changement obligatoire : `403` (`PASSWORD_CHANGE_REQUIRED`) ; mauvais mot de passe actuel : `401` ; nouveau mot de passe invalide : `400` |
| RM-04 | Permission présente ; permission absente ; non authentifié ; révocation ; rôle personnalisé restreint | 200 | `403` (`FORBIDDEN`) ; non authentifié : `401` |
| RM-05 | Fiche propre ; fiche d'autrui ; accès après révocation | 200 | `403` (`FORBIDDEN`) |
| RM-06 | Téléphone inutilisé ; téléphone déjà associé dans une autre dahira | 201 | 409 |
| RM-13 | Membre actif ; membre désactivé (lot ultérieur : paiements) ; désactivation/réactivation au Lot 1 (`200`) | À définir avec le lot paiements (Lot 1 statut : `200`) | Paiement membre désactivé : `400` ; tentative de désactiver le Dieuwrigne : `409` (`CANNOT_DISABLE_DIEUWRIGNE`) |
| RM-14 | Création avec les 4 permissions fixes (`201`) ; attribution (`204`) | 201 ou 204 | `403` (`FORBIDDEN`) |
| RM-15 | `GET /members/{memberId}` de sa dahira | `200` pour la fiche autorisée | `GET /members/{memberId}`, `PATCH /members/{memberId}`, `PATCH /members/{memberId}/status`, `POST /members/{memberId}/password-reset`, `PUT /roles/{roleId}/members/{memberId}` et `DELETE /roles/{roleId}/members/{memberId}` visant une ressource d'une autre dahira : `404`, sans aucune donnée de la ressource |
| RM-16 | Action autorisée dans une dahira active ; déconnexion d'une dahira suspendue (`204`) | 200 / 204 | Connexion et sessions ouvertes d'une dahira suspendue : `403` (`DAHIRA_SUSPENDED`), après priorité `429` puis `401` |
| RM-17 | Suspension/réactivation par super admin (historique en base testé, sans écran au Lot 1) ; profil (`200`) et déconnexion (`204`) | 200 / 204 | Action par Dieuwrigne : `403` (`FORBIDDEN`) |
| RM-18 | Liste avec les champs autorisés et compteurs agrégés (Dieuwrigne inclus) ; demande de fiche interne / route métier | 200 | `403` (`FORBIDDEN`), sans identité de membre ni donnée de caisse |
| RM-19 | Cinquième inscription par IP ; inscription après sortie de fenêtre | 201 | Sixième inscription dans la fenêtre glissante de 60 minutes : `429` avec `Retry-After` |

## Écarts et précisions encore nécessaires

- **RM-13 :** les scénarios sont conservés et marqués lot ultérieur ; le parcours et le code de succès seront définis avec le lot paiements.
