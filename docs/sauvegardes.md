# Sauvegardes et pannes

Trois niveaux de copie, du plus petit au plus grand. Aucun ne remplace les autres.

| Niveau | Contenu | Qui / quand | Où |
|---|---|---|---|
| 1. Sauvegardes d'un commerce | articles, ventes, clients, dépenses, stock (sans les images) | automatique chaque jour (14 jours gardés), 5 copies manuelles, 1 « avant restauration » | dans l'app : Réglages → Sauvegardes ; code `api/lib/sauvegardes.php` |
| 2. Export complet de la base | **toutes** les tables : comptes, commandes en ligne, points, paiements, journal (sans les jetons de session) | l'équipe Kaislo, **avant chaque grosse mise à jour** et une fois par semaine | espace Kaislo → Mon profil → « Télécharger la copie » (`GET /api/admin/export-base`) → `kaislo-base-AAAA-MM-JJ.json.gz` |
| 3. Copies de Hostinger | fichiers et bases du compte entier | automatiques côté hébergeur | hPanel → Sauvegardes |

## À vérifier une fois dans hPanel
1. hPanel → **Sauvegardes** : la date de la dernière copie des fichiers **et** de la base est récente (moins de 7 jours).
2. Si la sauvegarde automatique est désactivée ou absente de l'offre : télécharger l'export complet (niveau 2) chaque semaine et le ranger hors du serveur (disque personnel, pas dans le dépôt Git : le fichier contient des données de clients).
3. Cocher la ligne « Sauvegardes » de la liste de mise en production du README.

## Faire l'export complet
- Se connecter à l'espace Kaislo (`/admin/`) en tant qu'**administrateur** (les autres rôles sont refusés) → **Mon profil** → « Télécharger la copie (.json.gz) ». (Le même fichier s'obtient avec `GET /api/admin/export-base` et l'en-tête `Authorization: Bearer <jeton de session>`.)
- Le fichier est un JSON compressé : `{ format, date, versionBase, tables: { nom: [lignes] } }`. Lisible avec `gunzip -c kaislo-base-….json.gz | less`.
- Chaque export est noté dans le journal (`export-base`, qui, combien de lignes).
- Les jetons de connexion ne sont pas copiés : après une restauration, tout le monde se reconnecte.

## Restaurer
1. **Un commerce a perdu des données** : app → Réglages → Sauvegardes → choisir une copie → Restaurer (code PIN demandé). Une copie « avant restauration » est faite automatiquement.
2. **Toute la base est abîmée** : d'abord essayer hPanel → Sauvegardes → restaurer la base (choisir la date la plus proche **avant** l'incident). Hostinger remplace la base entière : prévenir les commerçants que les opérations faites depuis cette date sont à refaire (leur téléphone les renvoie au serveur à la prochaine synchronisation, car l'app enregistre d'abord sur l'appareil).
3. **Hostinger n'a rien de bon** : recréer les tables en ouvrant `/api/sante` (elles se créent seules), puis réinjecter le dernier export (niveau 2) table par table. Demander de l'aide avant de le faire : un mauvais import écrase des comptes.
4. Après toute restauration : ouvrir `/api/sante` (`ok`, `versionBase` à jour), se connecter, passer une commande de test.

## Que faire en cas de panne
La surveillance (workflow « Surveillance du site », toutes les 30 minutes) ouvre une alerte **« Panne détectée sur kaislo.com »** dans l'onglet *Issues* du dépôt et envoie un e-mail. Elle se ferme toute seule quand le site répond.
1. Ouvrir le lien « Détail » de l'alerte : quelle étape a échoué (page d'accueil, `/api/sante`, intégrité).
2. Ouvrir `https://kaislo.com/api/sante` : si la base est en cause, le champ `diagnostic` dit quoi corriger (fichier `.env`, nom de la base, MySQL injoignable).
3. hPanel : état du serveur, version de PHP (8.1 ou plus), espace disque, journal d'erreurs PHP (lignes « [Kaislo API] »).
4. Si un fichier PHP inconnu est signalé (intégrité) : ne rien ouvrir, changer les mots de passe de l'hébergement et du `.env`, puis redéployer la branche `hostinger`.
5. Si besoin, restaurer comme ci-dessus.

Pour recevoir l'e-mail et la notification : GitHub → Settings → Notifications → activer « Issues » et « Actions » ; installer l'appli GitHub sur le téléphone.

## Vérifier les notifications
Espace Kaislo → **Mon profil** → « Diagnostic des notifications » (administrateurs) :
- liste ce qui manque : Firebase (Android), WhatsApp Business (`WhatsAppToken`, `WhatsAppNumeroId`, modèles), `CleCron` et passage du planificateur, appareils de l'équipe ayant activé les alertes, `NotificationsMode=test` oublié ;
- montre les envois des 7 derniers jours par canal et les derniers échecs (sans aucun secret) ;
- « Envoyer un essai à l'équipe » : notification + e-mail à l'équipe seulement, jamais aux commerçants. L'essai prouve que Kaislo a remis le message au service d'envoi ; **c'est vous qui confirmez la réception** sur le téléphone et dans la boîte mail.
- WhatsApp : tant que `WhatsAppToken` et `WhatsAppNumeroId` sont absents, aucun message WhatsApp ne part ; un vrai test demande un modèle approuvé par Meta et un numéro volontaire.
