# Modèle « commission » (à la place de l'abonnement)

Un commerce a un **modèle de tarif** : `abonnement` (par défaut) ou `commission`. Avec la commission : pas d'essai ni d'échéance, la caisse, le stock et les rapports restent sans frais, et Kaislo prélève un pourcentage sur chaque commande **livrée ou retirée** qui passe par Kaislo, hors frais de livraison.

| Origine de la commande | Taux par défaut | Réglage |
|---|---|---|
| Client trouvé grâce à Kaislo (accueil par proximité) | 8 % | `CommissionKaislo=8` |
| Client direct du commerçant (lien `kaislo.com/?b=nom-du-commerce`) | 2,5 %, plafonné par mois | `CommissionDirecte=2.5`, `CommissionPlafond=MAD:500,XOF:30000,EUR:50` |
| Commande annulée, ou remboursée (paiement en ligne) | 0 | |

## Activer
- `.env` : `ModeleRestaurant=commission` → les **nouveaux** restaurants, maquis et bars prennent la commission ; les autres métiers restent à l'abonnement.
- Un commerce existant : espace Kaislo → fiche du commerce → **Modèle de tarif**. Le changement ne touche que les commandes livrées ensuite.
- Retour arrière : retirer la ligne (nouveaux commerces) ou remettre « Abonnement » sur la fiche. Les commissions déjà fixées restent dans le relevé.

## Comment ça marche
- La commission est fixée à la livraison (ou au retrait) : taux, montant et date sont gardés sur la commande.
- Le commerçant voit son **relevé du mois** dans Compte → Abonnement (lignes, total « Kaislo », total « directs » avec plafond, total dû).
- L'équipe voit, dans **Commissions**, le total du mois de chaque commerce à la commission et marque « Marquer réglé » quand l'argent est reçu. Kaislo ne touche pas l'argent des clients : le commerçant règle sa commission à Kaislo une fois par mois (mobile money, virement…).
- Le **lien direct** se trouve dans Compte → Boutique en ligne (copier ou envoyer par WhatsApp). Une commande passée par ce lien est comptée « direct ».

## Limites connues
- Le plafond est une valeur par devise écrite dans le `.env` ; une devise non listée n'a pas de plafond.
- Une commande payée en espèces ne peut pas être vérifiée par Kaislo : la commission repose sur le statut « livrée » donné par le commerçant (ou par le livreur). Le paiement en ligne règle ce risque.
- Le règlement est enregistré à la main (pas de paiement automatique de la commission).
- Aucune facture de commission n'est générée pour l'instant ; elle est à valider avec l'expert-comptable (TVA).
- À faire valider juridiquement : intermédiation et commission sur les ventes (objet social d'Amorac, conditions des boutiques).
