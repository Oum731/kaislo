# Points d'invitation

Chaque client connecté a un **code** (`K` + 6 chiffres) et un **lien** `https://kaislo.com/?inv=K123456` (écran Compte → Mes points).

## Gagner des points (barème : `api/lib/points.php` et `src/lib/donnees/points.js`, un test vérifie qu'ils sont identiques)

| Événement | Points |
|---|---|
| Un ami crée son compte client avec le lien | +10 pour l'invitant |
| La 1re commande de cet ami est livrée ou retirée | +50 pour l'invitant, +20 de bienvenue pour l'ami |
| Un commerce s'inscrit avec le code (champ « code parrain ») | +100 pour l'invitant |

Garde-fous : pas d'auto-invitation (même numéro), une seule récompense par ami, 50 amis et 5 commerces récompensés au plus par client, création de comptes limitée par adresse (comme avant).
Le lien est retenu dans l'appareil (`localStorage`, clé `kaislo-invitation`) puis envoyé à la création du compte client ; pour un commerce, il pré-remplit le code parrain dans l'application.

## Dépenser
- 100 points = bon **livraison offerte** ; 150 points = bon **réduction de 20 %** sur les articles (plafonnée par devise : `PointsPlafondReduction=MAD:100,XOF:6000` dans le `.env`, valeurs par défaut dans `points.php`).
- Un bon dure 60 jours, sert pour une seule commande, se choisit dans le panier, et est rendu si la commande est annulée.

## Qui paie
**Kaislo.** Le commerçant est payé comme d'habitude : la commande garde `remise_points` et `frais_offerts`, le commerçant voit « Bon de points du client … pris en charge par Kaislo », et l'espace Kaislo → **Points** liste, par commerce, ce que Kaislo doit (commandes livrées avec un bon, non réglées) avec un bouton « Marquer réglé ». Le remboursement lui-même (déduction de la commission du mois, virement…) se fait à la main pour l'instant.

## Réglages
Les montants se changent dans les deux fichiers du barème. Les bons et les points déjà donnés ne sont pas recalculés.
