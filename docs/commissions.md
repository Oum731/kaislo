# Modèle « commission » (à la place de l'abonnement)

Un commerce a un **modèle de tarif** : `abonnement` (par défaut) ou `commission`. Avec la commission : pas d'essai ni d'échéance, la caisse, le stock et les rapports restent sans frais, et Kaislo prélève un pourcentage sur chaque commande **livrée ou retirée** qui passe par Kaislo, hors frais de livraison.

| Origine de la commande | Taux par défaut | Réglage |
|---|---|---|
| Client trouvé grâce à Kaislo (accueil par proximité) | 12 % | `CommissionKaislo=12` |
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

## Règlement unique (commission et bons de points)
Les bons de points utilisés par les clients (livraison offerte, réduction) sont pris en charge par Kaislo. Pour un commerce à la commission, ils se **déduisent de la commission du même mois** : le relevé montre commission, bons déduits, puis **net à régler**. « Marquer réglé » enregistre le net et marque aussi les bons du mois comme remboursés (écran Points) ; « Annuler le règlement » remet tout comme avant. Si le net est négatif, Kaislo doit la différence au commerce : l'équipe le règle à la main (pas de report automatique). Les commerces à l'abonnement gardent l'écran Points.

## Limites connues
- Le plafond est une valeur par devise écrite dans le `.env` ; une devise non listée n'a pas de plafond.
- Une commande payée en espèces ne peut pas être vérifiée par Kaislo : la commission repose sur le statut « livrée » donné par le commerçant (ou par le livreur). Le paiement en ligne règle ce risque.
- Le règlement est enregistré à la main (pas de paiement automatique de la commission).
- Aucune facture de commission n'est générée pour l'instant ; elle est à valider avec l'expert-comptable (TVA).
- À faire valider juridiquement : intermédiation et commission sur les ventes (objet social d'Amorac, conditions des boutiques).

## Part du commercial sur un restaurant à la commission
Un restaurant à la commission n'a pas d'abonnement : le commercial qui l'a apporté touche, **chaque mois terminé**, **20 %** de ce que Kaislo a gagné sur les commandes de ce restaurant ce mois-là (commission après plafond et remboursements), pendant **12 mois** à partir du mois d'inscription du restaurant. Exemple : le restaurant fait 1 000 000 FCFA de commandes trouvées grâce à Kaislo → Kaislo gagne 12 % = 120 000 FCFA → le commercial touche 20 % = 24 000 FCFA.
- Une ligne par mois dans les commissions du commercial (« commandes de AAAA-MM »). Elle est **en attente** tant que le restaurant n'a pas réglé son mois à Kaislo (« Marquer réglé » dans Commissions), puis **à payer** : l'équipe la verse comme les autres commissions.
- Réglages (espace Kaislo → programme commercial, clé `restaurant`) : `taux` (20) et `dureeMois` (12). L'abonnement des autres commerces garde sa règle (25 % pendant 12 mois).
- Ces lignes ne comptent pas dans la validation des clients abonnés (6 mois payés) ni dans les primes.


## Ce que chacun voit de ce qui est dû

- **Le restaurant** (accueil du gérant, carte « Ce que vous devez à Kaislo ») : le total dû (mois en cours + mois terminés pas encore réglés), le nombre de commandes du mois (trouvées grâce à Kaislo / de ses clients directs) et le montant. Un mois est « réglé » quand l'équipe le marque ainsi dans l'administration. Les commandes annulées ou remboursées ne comptent pas. Source : `GET /api/commissions` → `solde`.
- **Le commercial** (carte « Kaislo vous doit ») : à recevoir au prochain versement + en attente (validation du client, ou règlement du mois par le restaurant), le déjà reçu, et « à venir » : la part estimée du mois en cours sur ses restaurants (taux × ce que Kaislo a déjà gagné ce mois-ci). Cette part n'est qu'une estimation : la ligne n'existe qu'à la fin du mois.

## Moyens de paiement montrés aux clients (paiement direct au commerçant)
Chaque commerçant peut indiquer, dans Compte → Boutique en ligne → « Recevoir les paiements de vos clients », jusqu'à 5 moyens : numéro de mobile money (Wave, Orange Money, MTN MoMo…), lien de paiement (https seulement) ou compte bancaire. Après sa commande, le client voit ces moyens avec le montant et le numéro de commande, et peut payer tout de suite. **Kaislo n'encaisse rien** : l'argent va au commerçant, qui vérifie lui-même la réception avant de livrer ; Kaislo ne peut pas rembourser. Cela ne remplace pas le paiement en ligne par prestataire (Flutterwave), qui reste désactivé tant que l'équipe ne l'a pas branché.
