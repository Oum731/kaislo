# Restaurant : tables, cuisine, recettes, addition séparée, commandes en ligne

## Écran Cuisine (écran « Cuisine » du menu, pour les commerces qui ont des tables)
- Quand un serveur touche **Envoyer en cuisine**, un **billet** est créé (table, serveur, heure, plats avec leurs options) en plus du ticket imprimé. Il arrive sur l'écran Cuisine de tous les appareils du commerce.
- La cuisine touche **Prêt** ; le serveur touche **Servi**. Un billet attendu depuis 15 minutes passe en rouge. Les billets servis, ou vieux de plus de 24 heures, disparaissent.
- Chaque billet est un **élément synchronisé à part** (collection `ticketsCuisine`) : la cuisine et les serveurs peuvent travailler en même temps sur plusieurs téléphones sans s'écraser. Hors ligne, les billets restent sur l'appareil et partent dès que le réseau revient.
- **Son et vibration** : un nouveau billet venu d'un *autre* appareil fait deux bips et vibrer le téléphone ; un plat marqué « Prêt » prévient le serveur qui l'avait envoyé. Jamais pour ses propres envois, ni pour un billet de plus de 2 minutes (récupéré à la connexion). Réglable (case en haut de l'écran Cuisine). Un navigateur ne joue un son qu'après un premier toucher de l'écran ; sinon, seule la vibration.
- **Cuisine / bar** : Produits → Catégories → **Préparée à** (La cuisine ou Le bar). Un envoi qui mélange plats et boissons crée un billet par destination ; des onglets Tout / La cuisine / Le bar apparaissent sur l'écran Cuisine dès qu'une catégorie est au bar.
- **Commandes de la boutique en ligne** : quand le commerçant *accepte* une commande en ligne (Compte → Commandes en ligne), elle arrive à l'écran Cuisine comme une commande de table (« En ligne n° 12 · livraison » ou « à emporter »), une seule fois. L'écran Cuisine est aussi proposé aux restaurants sans table.
- Limites : le billet d'une commande en ligne n'est créé que sur l'appareil où elle est acceptée (puis synchronisé) ; pas de distinction de poste d'impression par destination.

## Recettes et ingrédients
- Fiche d'un article → **Recette (ingrédients)** : on choisit les ingrédients (des articles dont le stock est suivi : farine, poulet, huile…) et la quantité **par plat**, dans l'unité de l'ingrédient (kg, l, pièce).
- Quand le plat est vendu, le stock de chaque ingrédient baisse de « quantité par plat × plats vendus ». Comme le reste du stock, c'est un **calcul à partir des ventes** : deux appareils qui vendent hors ligne ne s'écrasent pas, une vente annulée rend les ingrédients, et l'alerte de stock bas fonctionne pour les ingrédients.
- La recette est **copiée sur la ligne de vente** : modifier la fiche plus tard ne change pas les ventes passées.
- Le **coût de revient** du plat est calculé avec le prix d'achat des ingrédients (si tous en ont un) ; il alimente les marges des rapports et s'affiche dans la fiche.
- Limites : un ingrédient ne peut pas avoir lui-même une recette (un seul niveau) ; les ingrédients des plats déjà vendus avant d'ajouter la recette ne sont pas retirés ; pas de perte ni de gaspillage automatique (utiliser la correction d'inventaire).

## Addition séparée
- Sur l'écran de vente d'une table : **Diviser l'addition** → on touche **+** sur les articles que cette personne paie, puis **Encaisser ces articles**. Le panier ne garde que ces articles, qu'on paie comme une vente normale (espèces, carte, mobile money, crédit).
- Le reste de la table **reste ouvert** avec ce qui n'est pas encore payé (bandeau « Paiement d'une partie de la table : X restent à payer ensuite »). On recommence pour la personne suivante ; la dernière paie le reste, et la table est libérée.
- **Remettre toute la table** annule la division avant le paiement.
- Chaque paiement est une vente à part (numéro, ticket, stock, rapports). Une remise n'est pas reprise sur un paiement partiel.
- Limites : pas de partage « en parts égales » d'un même plat ; pas d'envoi en cuisine pendant un paiement partiel.
