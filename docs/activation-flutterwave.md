# Activer le paiement en ligne par carte et mobile money (Flutterwave)

Le code est prêt et éteint (`api/lib/paiement-flutterwave.php`). Ce guide dit quoi faire, dans l'ordre, pour l'allumer sans risque. Rien ici ne se fait dans le dépôt : les clés vont **uniquement** dans le fichier `.env` du serveur (au-dessus de `public_html`), jamais dans GitHub, jamais dans une discussion.

## Principe
- Le client paie sur la page sécurisée de Flutterwave (carte Visa ou Mastercard, mobile money selon le pays et ce que Flutterwave active sur votre compte). Kaislo ne voit jamais le numéro de carte.
- Flutterwave encaisse, retient ses frais, partage selon le **sous-compte du commerce** (la part de Kaislo = `PaiementCommission` %) et reverse au commerçant.
- **Règle de sécurité du code :** la boutique n'est proposée au paiement en ligne que si son commerce a un sous-compte. Sans lui, l'argent resterait sur le compte de Kaislo, ce qui n'est pas voulu.

## À préparer avant (côté entreprise, pas côté code)
1. **Compte Flutterwave au nom d'Amorac**, validé (documents de la société, compte bancaire). C'est la partie la plus longue : prévoir plusieurs jours.
2. **Pays et monnaies :** le code accepte MAD, XOF (FCFA UEMOA), XAF, EUR, USD, GHS, NGN, KES, UGX, RWF, TZS, ZAR, GBP. **Pas le GNF (Guinée) ni le CAD** : ces boutiques n'auront pas le paiement en ligne. Vérifiez chez Flutterwave quels moyens (cartes, Wave, Orange Money, MTN…) sont ouverts dans chacun de vos pays avant de les promettre aux commerçants.
3. **Avis d'un juriste ou d'un comptable** sur le partage des paiements : Kaislo reçoit une commission sur des ventes de tiers, et les règles sur les intermédiaires de paiement diffèrent selon le pays (Maroc, Côte d'Ivoire, Sénégal…). À valider avant la mise en service réelle.
4. Un mot dans les conditions de vente des boutiques sur le paiement en ligne (qui rembourse, délais). À faire relire.

## Étape 1 : essai avec les clés de test de Flutterwave
Flutterwave fournit des clés de **test** (aucun argent réel) dans son tableau de bord. Dans le `.env` du serveur, ajouter :
```
LivraisonActive=oui
LivraisonOptions=paiement          # ajouter « paiement » à la liste existante, séparée par des virgules
PaiementEnLigne=flutterwave
PaiementCommission=5               # % retenu par Kaislo ; 0 pour les essais
FlutterwaveSecret=<clé secrète de TEST>
FlutterwaveHash=<mot secret de votre choix, 12 caractères ou plus : le même dans le tableau de bord Flutterwave>
FlutterwaveEmailClient=paiements@kaislo.com     # facultatif : adresse transmise à Flutterwave pour les reçus
FlutterwaveSansSousCompte=oui      # ESSAIS SEULEMENT : retirer avant la mise en service
```
Dans le tableau de bord Flutterwave : renseigner l'adresse de notification (webhook) `https://kaislo.com/api/paiement/flutterwave` et le même mot secret (« secret hash »).

Puis dans l'espace Kaislo → Mon profil → **Diagnostic** : la ligne « Paiement en ligne » doit dire « Flutterwave actif », clé secrète et code de notification « présent », avec l'adresse de notification à saisir chez Flutterwave.

## Étape 2 : scénarios à jouer (avec une boutique test)
1. Le commerçant test coche « Accepter le paiement en ligne » et indique où il reçoit l'argent.
2. Un client commande et paie avec une carte de test : la commande passe à « payée » et le commerçant est prévenu **seulement après** la confirmation.
3. Paiement refusé (carte de test qui échoue) : la commande reste « à payer » / « échouée », le client peut réessayer.
4. Commande payée puis annulée par le commerçant : elle passe « à rembourser » ; faire le remboursement depuis l'application et vérifier chez Flutterwave.
5. Montant ou devise modifiés : la notification est refusée (déjà couvert par les tests automatiques).
6. Une notification avec un mauvais code : refusée (déjà testé).

## Étape 3 : sous-compte de chaque commerce
1. Le commerçant fournit son numéro de mobile money ou son compte bancaire, et ses pièces d'identité si Flutterwave les demande.
2. Vous créez son **sous-compte** chez Flutterwave et notez son identifiant (ex. `RS_…`).
3. Espace Kaislo → fiche du commerce → **sous-compte** : saisir l'identifiant. Le diagnostic indique les boutiques qui ont coché le paiement sans sous-compte (le paiement ne leur est pas proposé).
4. Vérifier avec une petite commande que la part du commerce et la commission arrivent comme prévu.

## Étape 4 : mise en service réelle
1. Remplacer `FlutterwaveSecret` par la clé **réelle**, mettre le vrai mot secret côté Flutterwave si besoin, **supprimer** `FlutterwaveSansSousCompte=oui`, régler `PaiementCommission`.
2. Commencer avec **un seul commerçant pilote**, de petites sommes, une semaine.
3. Surveiller : Diagnostic (échecs), notifications, rapprochement avec le tableau de bord Flutterwave chaque semaine.
4. Ouvrir ensuite aux autres commerces, un par un.

## Retour arrière
Enlever la ligne `PaiementEnLigne=` (ou `paiement` de `LivraisonOptions`) : le paiement en ligne disparaît des boutiques tout de suite. Les commandes déjà payées restent enregistrées ; les remboursements en cours se font depuis le tableau de bord Flutterwave. Les moyens de paiement directs du commerçant (numéros, liens) continuent de fonctionner.

## Ce que le code ne fait pas (à savoir)
- Pas de facture de commission ni de TVA automatique (à voir avec le comptable).
- E-mail du client : Kaislo ne le demande pas, il envoie une adresse générique (réglable) à Flutterwave. Le client ne reçoit donc pas de reçu de Flutterwave par e-mail.
- Pas de rapprochement automatique avec le relevé Flutterwave : à faire chaque semaine à la main.
- Frais de carte et de mobile money : ils dépendent de votre contrat Flutterwave et réduisent la part du commerçant ; à lui expliquer clairement avant l'activation.
