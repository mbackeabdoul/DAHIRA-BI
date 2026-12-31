
# États et composants communs — Lot 1

## Chargement

- Utiliser un indicateur ou des blocs de chargement dans la zone concernée.
- Empêcher les doubles soumissions pendant une requête.
- Ne pas présenter une modification comme réussie avant la réponse positive du serveur.

## Erreurs API

| Code    | Message principal                                                             | Présentation                                                                                                                    |
| ------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `400` | « Vérifiez les informations saisies et réessayez. »                       | Associer les erreurs aux champs concernés lorsque possible.                                                                     |
| `401` | « Téléphone ou mot de passe incorrect. »                                  | Pour une session expirée : « Votre session a expiré. Reconnectez-vous. »                                                     |
| `403` | « Vous n'avez pas la permission d'effectuer cette action. »                 | Afficher un texte adapté à la dahira suspendue ou au changement obligatoire, sans révéler de données.                       |
| `404` | « Cet élément n'est pas disponible. »                                     | Ne jamais révéler l'existence ou le contenu d'une ressource d'une autre dahira.                                                |
| `409` | « Ce numéro est déjà associé à un compte. Utilisez un autre numéro. » | Garder les données saisies non conflictuelles.                                                                                  |
| `429` | « Trop de tentatives. Réessayez dans [délai] secondes. »                  | Utiliser le délai fourni par le serveur et afficher un compte à rebours ; empêcher une nouvelle soumission pendant l'attente. |

Pour la limite d'inscription, employer : « Trop d'inscriptions ont été effectuées depuis cette connexion Internet. Réessayez dans [délai] secondes. » Ne pas inventer la durée lorsqu'elle n'est pas fournie.

## Dahira suspendue

État bloquant pour les fonctions métier : titre « Dahira suspendue », message simple et action de déconnexion. Ne pas montrer de données de membre. La réactivation est réservée au super admin.

## Liste sans résultat

- Membres : « Aucun membre trouvé. »
- Dahiras : « Aucune dahira disponible. »
- Ne proposer que des actions autorisées par les permissions.

## Hors connexion

Afficher la bannière « Hors connexion ». Seule la coquille de l'application reste disponible. Aucune donnée personnelle ou financière n'est conservée ou montrée hors ligne. La déconnexion vide le cache. Ne pas afficher de bouton de synchronisation.

## Mot de passe temporaire

- Réponse de création ou de réinitialisation affichée immédiatement une fois.
- Mention visible que le secret ne pourra plus être consulté après la fermeture de l'écran.
- Aucun historique, journal, cache persistant ou fonction de relecture.
- Respecter `Cache-Control: no-store` côté réponse.

## Confirmations

Présenter « Annuler » et une action principale décrite par son effet. Confirmer au minimum les actions sensibles/irréversibles du périmètre : désactivation d'un membre, réinitialisation du mot de passe, retrait d'un rôle, suspension ou réactivation d'une dahira. Ne jamais présenter de suppression de membre.

## Navigation et permissions

La barre fixe affiche uniquement les entrées permises pour l'utilisateur courant. Les permissions sont calculées côté serveur ; cacher une entrée ne remplace jamais la réponse d'autorisation de l'API.

## Contraste et accessibilité

- Ne pas transmettre un statut par la couleur seule.
- Garder des libellés explicites, un ordre de lecture cohérent et des zones tactiles confortables.
- Utiliser le doré comme accent, pas comme seul moyen de distinguer une action.
