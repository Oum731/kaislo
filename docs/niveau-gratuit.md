# Étude : un niveau d'entrée gratuit pour Kaislo (30 décembre 2026)

Décision à prendre par l'équipe. Rien n'est changé dans l'application.

## Pourquoi on en parle
- **Loyverse** : caisse gratuite sans limite de temps. **RestoLive** : 100 commandes par mois gratuites, 0 % de commission. **Square** : plan à 0 $. Voir `docs/etude-concurrents-prix.md`.
- Un commerçant qui compare trois logiciels essaie d'abord celui qui ne demande pas de carte ni de décision. Kaislo offre 15 jours, puis il faut payer.

## Ce qui existe déjà (à connaître avant de décider)
1. **Essai de 15 jours** (`DUREE_ESSAI_JOURS`), puis « Activer l'abonnement » donne quelques jours pour payer.
2. **Un commerce qui ne paie pas n'est jamais bloqué à la caisse** : `limiteSiImpaye` (`src/store/gestion.js`) bloque seulement l'ajout d'articles, de vendeurs et de postes, l'import et les rapports/exports. Kaislo a donc déjà, de fait, une caisse gratuite après l'essai, mais sans l'annoncer ni la cadrer.
3. **Le modèle à la commission** (restaurants) : pas d'abonnement du tout, 15 jours sans commission, ensuite 12 % ou 2,5 % sur les commandes passées par Kaislo. C'est déjà un niveau « gratuit tant que vous ne vendez pas en ligne ».
4. Un numéro de téléphone ne peut avoir qu'un compte : cela limite les comptes gratuits en double.

## Trois options
| | A. Cadrer l'existant | B. Niveau gratuit permanent | C. Essai plus long |
|---|---|---|---|
| Idée | Annoncer « la caisse reste gratuite, vous payez pour le reste » | Formule « Gratuit » : 1 poste, 1 gérant, 30 articles, caisse et crédit clients | 30 jours au lieu de 15, sans carte |
| Ce qui reste payant | Rapports, exports, articles et vendeurs en plus | Boutique en ligne, livraison, vendeurs, exports, rapports, alertes WhatsApp | Tout, après l'essai |
| Travail | Textes et page tarifs seulement | Nouvelle formule, limite d'articles côté serveur et app, écrans d'invitation à payer, tests | Une constante et les textes |
| Risque | Les commerçants ne paient jamais : « pourquoi payer ? » | Support et serveur pour des comptes qui ne rapportent rien ; abus | Peu de changement de comportement |
| Réponse à RestoLive / Loyverse | Moyenne | **Forte** | Faible |

## Recommandation
**Option B, en commençant par A.**
1. **Maintenant (aucun risque)** : dire clairement sur la page tarifs ce qui est déjà vrai : « Pas de contrat. Si vous ne payez pas, votre caisse continue de fonctionner. » C'est un argument face à Toast et son contrat de 2 ans.
2. **Ensuite (à valider)** : formule « Gratuit » avec des limites que le commerçant sent quand il grandit, pas avant :
   - 1 poste, 1 gérant, **50 articles**, ventes et crédit clients, fonctionnement hors ligne ;
   - historique des ventes limité (par exemple 31 jours, comme Loyverse) ;
   - **payant** : boutique en ligne et livraison, vendeurs supplémentaires, exports, rapports, stock avancé, WhatsApp, points d'invitation de la boutique.
   La boutique en ligne et la livraison restent le moteur de revenu : elles nourrissent déjà la commission (12 % et 2,5 %).
3. Garder le modèle à la commission pour les restaurants : il fait déjà office de niveau gratuit qui paie quand le restaurant gagne.

## Ce qu'il faut mesurer avant de se lancer (je ne l'ai pas)
- Combien de commerces passent de l'essai au payant aujourd'hui (le tableau de l'espace Kaislo donne les abonnements ; il faut aussi les essais terminés).
- Le coût du serveur par commerce actif (Hostinger est à prix fixe pour l'instant : le coût d'un compte gratuit est surtout du support).
- Combien de commerçants s'arrêtent à la limite de 50 articles : ceux-là sont les clients payants de demain.

## Points à décider
1. Option B ou seulement A ?
2. La limite : 30, 50 ou 100 articles ? Historique de 31 jours ou plus ?
3. La boutique en ligne : entièrement payante, ou quelques commandes gratuites par mois (comme RestoLive) ?
4. Faut-il toucher aux comptes existants ? Non : ils gardent leur formule.

## Si l'option B est retenue : chantier
Serveur (`api/lib/tarifs.php`, `activation.php`) : formule « gratuit » sans échéance. App (`src/store/gestion.js`, `src/lib/donnees/abonnement.js`) : limites et messages d'invitation. Page tarifs et traductions anglaises. Tests (API et limites). Environ une demi-journée de travail, sans migration de données.
