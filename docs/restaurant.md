# Restaurant : tables, cuisine, (recettes et addition séparée à venir)

## Écran Cuisine (écran « Cuisine » du menu, pour les commerces qui ont des tables)
- Quand un serveur touche **Envoyer en cuisine**, un **billet** est créé (table, serveur, heure, plats avec leurs options) en plus du ticket imprimé. Il arrive sur l'écran Cuisine de tous les appareils du commerce.
- La cuisine touche **Prêt** ; le serveur touche **Servi**. Un billet attendu depuis 15 minutes passe en rouge. Les billets servis, ou vieux de plus de 24 heures, disparaissent.
- Chaque billet est un **élément synchronisé à part** (collection `ticketsCuisine`) : la cuisine et les serveurs peuvent travailler en même temps sur plusieurs téléphones sans s'écraser. Hors ligne, les billets restent sur l'appareil et partent dès que le réseau revient.
- Limites : pas encore de son à l'arrivée d'un billet, pas de filtre par poste (cuisine / bar), les commandes de la boutique en ligne n'arrivent pas encore dans l'écran Cuisine.
