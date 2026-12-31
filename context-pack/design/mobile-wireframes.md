# Détails des wireframes mobiles — 360 px

Ce document précise les comportements des planches graphiques PNG. Les schémas ci-dessous sont des aides de lecture, pas du code. Les libellés entre crochets représentent des champs ou données autorisés, pas des valeurs réelles. Barre de navigation fixe en bas uniquement lorsque l'écran appartient à une session authentifiée.

## Structure commune

- En-tête avec titre et retour lorsqu'un écran parent existe.
- Contenu vertical, marges de 16 px.
- Actions principales larges et faciles à toucher.
- Contenu défilant au-dessus de la barre fixe ; aucun champ ni bouton ne passe sous la barre.
- Les actions absentes des permissions de l'utilisateur ne sont pas affichées.

## Inscription du Dieuwrigne

```text
┌──────────────────────────────┐
│ Inscrire ma dahira           │
├──────────────────────────────┤
│ Nom de la dahira             │
│ [________________________]   │
│ Ville                        │
│ [________________________]   │
│ Logo (facultatif)            │
│ [ Ajouter un logo ]          │
│                              │
│ Nom complet                  │
│ [________________________]   │
│ Téléphone                    │
│ [________________________]   │
│ Mot de passe                 │
│ [________________________]   │
│                              │
│ [   Créer ma dahira   ]      │
└──────────────────────────────┘
```

Le succès mène à la session du Dieuwrigne ; la dahira est active immédiatement. Erreurs `400`, `409` et `429` restent sur le formulaire et identifient le champ ou affichent le délai fourni.

## Connexion Dahira / super admin

Même composition, avec titres séparés « Connexion Dahira » et « Connexion super admin ». Pour les deux, l'identifiant est un numéro de téléphone.

```text
┌──────────────────────────────┐
│ Connexion [Dahira / admin]   │
├──────────────────────────────┤
│ Numéro de téléphone          │
│ [________________________]   │
│ Mot de passe                 │
│ [________________________]   │
│                              │
│ [      Se connecter     ]    │
└──────────────────────────────┘
```

## Changement obligatoire du mot de passe

```text
┌──────────────────────────────┐
│ Changer le mot de passe      │
├──────────────────────────────┤
│ Vous devez le changer avant  │
│ de continuer.                │
│ Mot de passe actuel          │
│ [________________________]   │
│ Nouveau mot de passe         │
│ [________________________]   │
│ Confirmer le nouveau         │
│ [________________________]   │
│ [          Valider       ]   │
└──────────────────────────────┘
```

## Liste des membres

```text
┌──────────────────────────────┐
│ Membres     [+ Ajouter]      │
├──────────────────────────────┤
│ [ Rechercher…           ]    │
│ [ Tous | Actifs | Désactivés]│
│                              │
│ [Nom du membre]      Actif › │
│ [Nom du membre]  Désactivé › │
│ [Nom du membre]      Actif › │
├──────────────────────────────┤
│ [Navigation autorisée]       │
└──────────────────────────────┘
```

La recherche et le filtre ne persistent pas de données métier hors ligne. La commande « Ajouter » n'apparaît qu'avec la permission nécessaire. L'action de désactivation est présentée dans le contexte du membre et demande confirmation.

## Fiche membre et actions autorisées

```text
┌──────────────────────────────┐
│ ‹ [Nom du membre]            │
├──────────────────────────────┤
│ Téléphone : [valeur]         │
│ Statut : [Actif/Désactivé]   │
│ Rôles : [rôles attribués]    │
│                              │
│ [ Modifier ]                 │
│ [ Désactiver ]               │
│ [ Réinitialiser le mot de… ] │
│ [ Gérer les rôles ]          │
├──────────────────────────────┤
│ [Navigation autorisée]       │
└──────────────────────────────┘
```

Chaque action est masquée sans permission. La gestion des rôles n'est disponible qu'au Dieuwrigne. Un membre n'accède qu'à sa propre fiche. Une réponse inter-dahiras `404` n'affiche aucun détail de la ressource.

## Ajout et modification d'un membre

```text
┌──────────────────────────────┐
│ [Ajouter/Modifier] un membre │
├──────────────────────────────┤
│ Nom complet                  │
│ [________________________]   │
│ Téléphone                    │
│ [________________________]   │
│                              │
│ [ Enregistrer ]              │
│ [ Annuler ]                  │
└──────────────────────────────┘
```

Ne pas ajouter d'autres champs tant qu'ils ne sont pas établis par le cahier et le contrat. Un conflit de téléphone affiche l'erreur `409` en français simple.

## Mot de passe temporaire à affichage unique

Écran commun au succès de création et de réinitialisation :

```text
┌──────────────────────────────┐
│ Mot de passe temporaire      │
├──────────────────────────────┤
│ ⚠ Affiché une seule fois     │
│ Ce mot de passe ne sera plus │
│ visible après la fermeture.  │
│                              │
│ [mot de passe temporaire]    │
│                              │
│ [ J'ai enregistré le mot de…]│
└──────────────────────────────┘
```

Ne pas ajouter d'historique ni d'action pour afficher à nouveau le secret. Ne pas conserver le mot de passe dans le cache applicatif ni dans les journaux.

## Réinitialisation du mot de passe d'un membre

Action visible au Dieuwrigne uniquement. Avant d'envoyer la requête, confirmer : « Réinitialiser le mot de passe de ce membre ? Toutes ses anciennes sessions seront fermées. » Après succès, ouvrir l'écran unique du mot de passe temporaire.

## Rôles : création, attribution et retrait

Écran de gestion réservé au Dieuwrigne. Présenter les rôles de la dahira et, dans le contexte d'un membre, ses rôles attribués et les rôles disponibles.

Pour créer un rôle personnalisé, la liste des permissions est alimentée par le catalogue fixe approuvé. Ne pas inscrire dans le wireframe de noms de permissions non établis par ce catalogue ni proposer rôles, paramètres ou sauvegardes.

```text
┌──────────────────────────────┐
│ Rôles — [Nom du membre]      │
├──────────────────────────────┤
│ Attribués                    │
│ [Rôle]             [Retirer] │
│                              │
│ Disponibles                  │
│ [Rôle]             [Attribuer]│
│                              │
│ [ Créer un rôle ]            │
└──────────────────────────────┘
```

Le retrait demande confirmation. Une tentative sur une ressource d'une autre dahira répond `404` sans donnée de la ressource.

## Liste des dahiras — super admin

```text
┌──────────────────────────────┐
│ Dahiras                      │
├──────────────────────────────┤
│ [Nom de la dahira]           │
│ Ville : [ville]              │
│ Statut : [Actif/Suspendu]    │
│ Créée le : [date]            │
│ Dieuwrigne : [nom]           │
│ Téléphone : [numéro]         │
│ Membres actifs : [nombre]    │
│ Membres désactivés : [nombre]│
│ [Suspendre/Réactiver]        │
├──────────────────────────────┤
│ [Dahiras]      [Déconnexion] │
└──────────────────────────────┘
```

Répéter exactement les champs autorisés pour chaque dahira. Aucun nom/téléphone de membre, détail de membre, rôle de membre, montant, paiement ou donnée de caisse. Le mot de passe du super admin doit être changé avant l'accès à cette liste.

## Confirmation, liste vide et hors ligne

La confirmation présente le nom de l'action, son effet établi, puis « Annuler » et le verbe précis de confirmation. Ne pas inventer une suppression.

Liste vide membre : « Aucun membre trouvé. » Les contrôles de recherche et filtre permettent d'ajuster la liste ; l'action d'ajout n'apparaît que si autorisée.

Hors ligne : afficher uniquement la coquille de l'application et la bannière « Hors connexion ». Aucune liste, fiche ou autre donnée personnelle/financière n'est montrée ni mise en cache. La déconnexion vide le cache.
