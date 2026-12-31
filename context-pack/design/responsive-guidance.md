# Adaptation responsive — Lot 1

La référence de conception est le mobile à 360 px. Les variantes tablette et ordinateur réorganisent le même contenu ; elles n'ajoutent ni fonction ni donnée. Les seuils de rupture restent à établir lors de la réalisation visuelle.

## Tablette

- Conserver la barre de navigation fixe en bas, adaptée aux permissions.
- Centrer les formulaires et limiter leur largeur pour préserver la lisibilité.
- Réorganiser recherche et filtre sur une même ligne lorsque l'espace le permet.
- Présenter les membres en cartes ou en liste compacte selon la largeur utile.
- Garder fiche, actions et confirmations dans le même ordre fonctionnel que sur mobile.
- Présenter la liste super admin avec les mêmes champs autorisés et les deux compteurs.

## Ordinateur (Desktop)

- Utiliser une mise en page web classique à trois zones : **Sidebar fixe à gauche** (navigation filtrée selon les permissions effectives, prête à accueillir Sass, Caisse, Diayante, Événements et Apprentissage dans les lots suivants sans les afficher au Lot 1) + **Navbar en haut** (nom de la dahira, titre de page, utilisateur/profil) + **zone de contenu principale**. Ne pas afficher de barre de navigation en bas sur ordinateur (réservée au mobile).
- Utiliser la largeur supplémentaire pour afficher liste et détail côte à côte (ex. tableau des membres + panneau fiche membre avec attribution/retrait rapide des rôles), sans ajouter de champs ni d'actions hors Lot 1.
- La page « Rôles » reste une page unique et simple réservée au Dieuwrigne (liste des rôles + création d'un rôle personnalisé parmi les 4 permissions fixes).
- Les listes et formulaires super admin n'affichent que les données autorisées au Lot 1.

## Adaptation par écran

| Écran | Mobile 360 px | Tablette et ordinateur |
|---|---|---|
| Inscription | Formulaire en colonne | Formulaire centré ; champs regroupés seulement si la lecture reste claire |
| Connexion | Formulaire compact | Formulaire centré, mêmes champs et messages |
| Changement obligatoire | Champs empilés, aucune navigation métier | Même ordre ; garder le blocage avant succès |
| Liste des membres | Cartes, recherche puis filtre | Liste compacte ou tableau, recherche et filtre réorganisés |
| Fiche membre | Sections empilées | Sections côte à côte si lisibles |
| Ajout/modification | Formulaire en colonne | Formulaire centré, mêmes champs |
| Mot de passe temporaire | Secret lisible et avertissement visible | Secret lisible et avertissement tout aussi visible |
| Rôles | Rôles et actions empilés | Liste et détail côte à côte si utile, mêmes limites de permissions |
| Liste super admin | Cartes, tous champs autorisés | Tableau ou cartes, sans donnée supplémentaire |
| Suspension/réactivation | Confirmation en feuille ou dialogue | Dialogue, même texte et mêmes choix |

La barre fixe doit toujours respecter les droits effectifs : aucune entrée vers une fonction interdite, aucun écran métier hors ligne.
