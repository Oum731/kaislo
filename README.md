# Kaislo — Caisse et gestion de stock pour tous les commerces

Site public (pour Google) + application de caisse, en **Next.js**.
Démo prête à présenter : un restaurant et une épicerie, tous deux nommés **Amorac Kaislo** (comme leurs gérants, vendeurs et clients), dans la devise du pays choisi.

> En ligne (Hostinger), les données sont synchronisées avec le serveur PHP + MySQL et la caisse marche aussi sans internet.
> Sur GitHub Pages (version de test), il n'y a pas de serveur : les données restent dans le navigateur.
> Prochaine étape : application mobile (Capacitor).

## Lancer sur votre PC

```bash
npm install        # une seule fois
npm run dev        # puis ouvrir http://localhost:3000
```

- Site public : http://localhost:3000
- Application : http://localhost:3000/app
- Connexion : **numéro de téléphone + mot de passe** (chaque personne a son numéro ; gérant et vendeurs en ligne : mot de passe de 8 caractères au moins avec une lettre et un chiffre ; la démo garde les codes PIN ci-dessous ; un ancien vendeur peut entrer son PIN à 4 chiffres dans le champ mot de passe jusqu'à ce qu'il en change)
- Démo restaurant : gérant 06 00 00 00 01 / 1234 · vendeurs 06 00 00 00 02 / 0000 et 06 00 00 00 03 / 1111
- Démo épicerie : gérant 06 00 00 00 11 / 1234 · vendeurs 06 00 00 00 12 / 0000 et 06 00 00 00 13 / 1111
- Espace Amorac : /admin (mot de passe de démo dans src/config.js)

## Mettre en ligne sur Hostinger

1. Dans `src/config.js`, remplacer `SITE_URL` par l'adresse définitive du site
2. Arrêter `npm run dev` s'il tourne (Ctrl + C), puis `npm run build` → crée le dossier `out/`
   (les deux commandes utilisent le même dossier `.next` et se gênent)
3. hPanel → domaine ou sous-domaine → activer le **SSL** (gratuit, obligatoire pour le Bluetooth)
4. Gestionnaire de fichiers → `public_html` → envoyer **tout le contenu** de `out/` (y compris `.htaccess`)
5. À chaque mise à jour : refaire `npm run build`, renvoyer `out/` (la version du service worker change toute seule : `scripts/version-sw.mjs`)

## Ce que fait l'application

| Fonction | Où |
|---|---|
| Caisse avec options (accompagnements, tailles), recherche, code-barres | Caisse |
| Remises (% ou montant) et prix promo | Caisse / Produits |
| Vente à crédit, carnet clients, remboursements, rappel WhatsApp | Crédit |
| Tables, commandes en cours, ticket cuisine | Tables (restaurants) |
| Stock, entrées de marchandise, inventaire, valeur du stock | Stock (épiceries, boutiques) |
| Marge (prix d'achat), dépenses, solde, statistiques | Accueil (gérant) |
| Ouverture et fermeture de caisse chaque jour (fond compté, total vendu par article, écart), historique des journées | Ventes |
| Reçu envoyé par WhatsApp (client à distance) | Caisse / ticket |
| Espace équipe Amorac : commerces, abonnements, paiements, offres | /admin |
| Vendeurs, codes PIN, droits (produits, remises) | Réglages |
| Photos des articles, catégories (gérant et vendeurs autorisés) | Produits |
| Logo (aussi imprimé sur le ticket), téléphone, e-mail, adresse, position sur la carte | Réglages → Commerce |
| Impression Bluetooth (ventes, cuisine, clôture, remboursements) | Imprimante |

## Organisation du code

| Dossier | Rôle |
|---|---|
| `src/app/` | Les adresses du site : `(fr)/` pages françaises et `/app`, `(en)/en/` pages anglaises (le contenu est dans `src/components/site/pages/`) |
| `src/components/site/` | Éléments du site public |
| `src/components/app/` | L'application : `ecrans/` (un fichier par écran) et `feuilles/` (fenêtres) |
| `src/store/` | L'état de l'application et toutes les actions (caisse, gestion, impression) |
| `src/lib/donnees/` | Calculs (vente, statistiques, crédit, clôture), données de démo, **stockage** |
| `src/lib/impression/` | Tickets et imprimante Bluetooth |
| `src/app/globals.css` | Le design (couleurs, téléphone / tablette / ordinateur) |

Trois fichiers sont prévus pour être remplacés plus tard :

- `src/lib/donnees/stockage.js` → appels à l'API Laravel
- `src/lib/donnees/images.js` → envoi des photos et logos sur le serveur (aujourd'hui : base d'images de l'appareil)
- `src/lib/impression/bluetooth-web.js` → Bluetooth natif dans l'app mobile (iPhone + imprimantes Bluetooth « classique »)

## Imprimante

Imprimante thermique Bluetooth **BLE**, 58 ou 80 mm, ESC/POS.
Dans le navigateur : **Chrome** (Android ou ordinateur). Sur iPhone, l'aperçu du ticket s'affiche à l'écran.

## Version de test en ligne (GitHub Pages)

Lien à donner aux clients : https://oum731.github.io/kaislo/

Pour mettre à jour ce lien après des modifications (arrêtez `npm run dev` avant) :

```
npm run publier-github
```

Le site est alors construit pour le sous-dossier `/kaislo` et envoyé sur la branche `gh-pages`.
Ensuite, relancez `npm run build` avant tout envoi sur Hostinger (dossier `out/` normal).

## Pages légales

Conditions d'utilisation, confidentialité, cookies, sécurité, mentions légales : `src/app/<page>/page.js`.
Avant le lancement commercial :
- compléter `SOCIETE` et `HEBERGEUR` dans `src/config.js` (forme juridique, siège, immatriculation, responsable) ;
- changer `DATE_PAGES_LEGALES` à chaque modification ;
- faire relire les textes par un juriste du pays du siège d'Amorac.

## Captures d'écran du site

Les 9 images de `public/captures/` (vente, épicerie, fermeture de la journée, crédit, stock, tableau de bord, tables)
sont prises automatiquement dans la vraie démo (ordinateur 1440 × 900, téléphone 390 × 844 en double définition).

```
npm run build
npm run captures            # toutes les captures (environ 1 minute)
npm run captures -- stock   # une seule capture
```

Les scènes sont décrites dans `scripts/captures.mjs`.

**Sans PC :** GitHub → onglet Actions → « Captures et vidéos » → Run workflow (captures, vidéos, ou les deux). Le résultat est envoyé sur la branche `medias-auto` :
regardez les images et les vidéos, puis ouvrez une pull request de `medias-auto` vers `main`.

## Vidéos de démonstration

Les 5 vidéos de `public/videos/` (présentation, restaurant, épicerie, ajout d'articles, vendeurs)
sont tournées automatiquement dans la vraie démo, avec voix off (Vivienne) et musique composée par le script.

```
pip install edge-tts      # une seule fois : la voix
npm run build
npm run videos            # toutes les vidéos (environ 15 min la première fois)
npm run videos -- produits   # une seule vidéo
npm run videos -- --essai    # essai sans voix : vérifie la mise en scène, écrit dans outils/videos-essai/
```

Chrome est cherché automatiquement (Windows, Mac, Linux) ; sinon indiquer son chemin dans la variable `CHROME_PATH`.
Python : `python` sous Windows, `python3` ailleurs (ou variable `PYTHON`).
Après un changement de vocabulaire ou d'écran : refaire `npm run build`, puis `npm run captures` et `npm run videos`.

Textes dits et sous-titres : `scripts/videos-demo.mjs` (fonction `titre(p, sous-titre, phrase dite)`).
Les phrases déjà fabriquées sont gardées dans `outils/voix-cache/`.
Note : la voix passe par le service de lecture à voix haute de Microsoft Edge (outil edge-tts, non officiel).
Pour un usage commercial à grande échelle, prévoir les mêmes voix via Azure Speech (offre gratuite disponible).

## Hébergement Hostinger (site + API PHP)

Domaine : https://kaislo.com (adresse provisoire Hostinger : https://darkgrey-albatross-393608.hostingersite.com, renvoyée vers kaislo.com une fois le domaine actif)

L'API PHP (dossier `api/`, PHP simple sans framework) répond sur `/api/...` :
`GET /api/sante`, `POST /api/inscription`, `POST /api/connexion`, `GET /api/moi`, `POST /api/deconnexion`,
`GET|POST /api/donnees` (synchronisation des caisses), `POST /api/utilisateurs` (vendeurs),
`POST /api/verifier-gerant` (annulation), `POST /api/biometrie/defi|enregistrer|connexion` (empreinte / Face ID, norme WebAuthn),
`GET|POST /api/messages` (messagerie avec l'équipe), `/api/admin/...` (espace Amorac).

**Fonctionnement :** chaque caisse garde une copie des données et marche sans internet ; les modifications partent
dans une file d'attente envoyée dès que possible (la plus récente gagne en cas de conflit). Les codes PIN ne sont
jamais sur les appareils des vendeurs : le serveur les garde chiffrés. La version GitHub Pages (`npm run publier-github`)
n'a pas de serveur : les comptes y restent dans le navigateur.
Les tables MySQL sont créées automatiquement au premier appel.

**Publier :** automatique à chaque fusion dans `main` (GitHub Actions → « Publication sur Hostinger » : tests, construction, envoi sur la branche `hostinger`).
À la main, si besoin : `npm run publier-hostinger`, ou onglet Actions → « Publication sur Hostinger » → Run workflow.
Hostinger doit déployer la branche **`hostinger`** (pas `main`, qui ne contient que le code source). Pour que le déploiement soit aussi automatique :
hPanel → Avancé → GIT → activer le déploiement automatique et coller l'adresse du webhook dans GitHub → Settings → Webhooks.

**Anciennes adresses et caches :** `/caisse-restaurant/` (et les autres `/caisse-…/`) renvoient vers `/gestion-…/` par le `.htaccess` (301) et par une petite page de
redirection écrite à chaque publication (`scripts/anciennes-adresses.mjs`), qui remplace l'ancien fichier resté sur le serveur. Les pages ne sont plus gardées par le cache LiteSpeed de Hostinger ;
si une ancienne page s'affiche malgré tout : ouvrir `https://kaislo.com/purge-cache.txt?cle=VOTRE_CLE` (vide le cache du serveur ; la clé est la ligne `ClePurge=…` du `.env`, ou à défaut `CleCron=…`), ou hPanel → Gestionnaire de cache → tout purger.

**Surveillance :** le workflow « Surveillance du site » vérifie toutes les 30 minutes la page d'accueil et `/api/sante` (base de données comprise) ;
en cas d'échec, une **alerte « Panne détectée » s'ouvre sur GitHub** (e-mail au propriétaire, notification de l'appli GitHub), reçoit un commentaire tant que la panne dure et **se ferme toute seule** au retour du site. Si `/api/sante` affiche une erreur de base, le champ `diagnostic` dit quoi corriger.

**Réglages à faire une seule fois dans hPanel :**
1. Avancé → Configuration PHP : PHP 8.1 ou plus récent.
2. Gestionnaire de fichiers : vider `public_html` (supprimer la page par défaut).
3. Avancé → GIT : dépôt `https://github.com/Oum731/kaislo.git`, branche `hostinger`, dossier vide → Créer, puis « Déployer ».
   Facultatif : activer le déploiement automatique et coller l'adresse du webhook dans GitHub → Settings → Webhooks.
4. Gestionnaire de fichiers : créer le fichier `.env` dans le dossier **au-dessus** de `public_html`
   (`domains/<domaine>/.env`), avec `Db`, `User`, `Password` (base MySQL créée dans hPanel).
   Le serveur MySQL est `localhost` sur Hostinger (clé `DbHost` seulement s'il est différent).
   Ajouter aussi :
   - `CleAdmin=` une clé secrète de 12 caractères ou plus (sert une seule fois, pour créer le premier compte Amorac) ;
   - `EmailEquipe=` l'adresse qui reçoit les messages des commerces ;
   - `EmailExpediteur=` l'expéditeur des e-mails (ex : `no-reply@kaislo.com`, adresse créée dans hPanel → E-mails).
5. Vérifier : `https://<domaine>/api/sante` doit afficher `"ok":true`.
6. Ouvrir `https://<domaine>/admin/` : saisir la clé `CleAdmin`, son nom, son e-mail et un mot de passe
   (10 caractères minimum, avec lettres et chiffres). Les autres membres de l'équipe sont ajoutés ensuite
   dans l'onglet « Équipe » (rôle « admin » ou « support » ; le support ne peut ni encaisser ni suspendre).

## Référencement (Google)

- Chaque page publique : titre (≤ 62 caractères), description (≤ 155), adresse canonique et aperçu de partage à son **propre** adresse (`src/lib/seo.js`, fonction `metaPage`).
- Données structurées : logiciel (fonctions, essai gratuit, fourchette de prix), questions fréquentes, fil d'Ariane, vidéos (tutoriels).
- Plan du site `/sitemap.xml` sans fausses dates, servi explicitement en `application/xml` et sans cache serveur par le `.htaccess` (Search Console avait signalé « Le sitemap est un fichier HTML » : une page HTML servie à la place du XML) ; `robots.txt` ferme `/app/`, `/admin/`, `/commercial/` et `/api/`.
- **Pages par pays** (`/pays/cote-d-ivoire/`, `/pays/senegal/`… 15 pays) : devise, modes de paiement, numéros de téléphone et prix réels du pays (`src/lib/pays-seo.js`).
- **Ajouter un pays : un seul fichier**, `api/lib/pays.json` (lu par le site et par le serveur PHP) : nom, devise, indicatif, ville, modes de paiement, règles des numéros, fuseaux horaires, article (« en/au »), page SEO et nom anglais. Un test (`tests/pays.test.mjs`) vérifie que chaque pays est complet et que PHP et le site lisent la même liste. Une devise nouvelle demande en plus des prix dans `src/lib/donnees/tarifs.js` et `api/lib/tarifs.php`.
- Contrôle automatique après chaque construction : `npm run build && npm run seo` (lancé par la CI).
- **Historique des ventes et résumé du jour** (application, gérant) :
  - Ventes → Tickets : période (aujourd'hui, hier, 7 jours, ce mois, mois dernier, tout, ou du … au … libre), vendeur, mode de paiement, ventes valides/annulées, recherche (n° de ticket, client, table, vendeur, article), regroupement par jour avec le total de chaque jour, « Afficher plus » par 50 (plus de plafond à 200), et export CSV du résultat affiché. Un vendeur ne voit que ses ventes. Logique : `src/lib/donnees/historique-ventes.js` (`tests/historique-ventes.test.mjs`).
  - Accueil : carte « Résumé d'aujourd'hui » (hier tant qu'il n'y a pas de vente aujourd'hui) : chiffre, tickets, panier moyen, comparaison avec hier et avec le même jour la semaine dernière **au même moment de la journée**, article le plus vendu, heure de pointe (seulement avec assez de ventes), dépenses, marge (invite à saisir les prix d'achat sinon), ventes annulées, articles à racheter, et envoi par WhatsApp. Logique : `src/lib/donnees/resume-jour.js` (`tests/resume-jour.test.mjs`).
- **Vitesse du site public** (mesurée avec Lighthouse sur la page d'accueil, mobile) :
  - le texte des guides (près de 300 Ko) n'est plus envoyé avec chaque page : le site n'en garde que les adresses (français/anglais) dans `src/lib/guides-slugs.json`. **Après avoir ajouté ou renommé un guide : `npm run guides-slugs`** (le test `tests/guides-slugs.test.mjs` échoue si le fichier est périmé) ;
  - les liens vers l'application et ses démos ne préchargent plus en arrière-plan le programme de l'application (`prefetch={false}`, environ 550 Ko) : il se charge quand le visiteur touche le lien (ou le survole) ;
  - le bandeau des cookies et la barre « Installer Kaislo » sont écrits dans la page générée à l'avance (visibles dès le premier affichage, au lieu d'apparaître d'un coup au chargement du programme, ce que PageSpeed compte contre le Speed Index). Un petit script lancé avant l'affichage (`src/lib/garde-barres.js`, testé dans `tests/garde-barres.test.mjs`) les cache pour qui a déjà répondu, a installé Kaislo ou ne doit pas revoir la barre, et sur ordinateur. Ne pas écrire de balise `<style>` dans le corps de la page : l'outil de CSS critique la réécrit et fait échouer la reprise de la page par React.

- À faire une fois : `GOOGLE_VERIFICATION` dans `src/config.js` (Search Console → Ajouter une propriété → balise HTML), puis envoyer `https://kaislo.com/sitemap.xml` dans Search Console ;
  idem dans Bing Webmaster Tools. Image de partage et icônes : GitHub → Actions → « Captures et vidéos » → « images de partage ».

## Stock calculé à partir des mouvements

Le stock n'est plus un nombre réécrit à chaque vente (deux appareils hors ligne s'écrasaient). Il se calcule :
`stock = quantité de départ (stockBase) + entrées et corrections d'inventaire (mouvements) − articles vendus (ventes non annulées)`, comptés depuis `stockDepuis`.
Ventes et mouvements ne changent jamais une fois enregistrés : à la synchronisation, tout s'additionne sans conflit. La fiche du produit n'est plus renvoyée au serveur à chaque vente

**Variantes (tailles, pointures, couleurs)** : un groupe d'options à choix unique obligatoire peut avoir `stockParOption`. Chaque option a sa quantité de départ (`option.stockBase`), ses entrées (`mouvement.optionId`) et ses ventes (`ligne.options[].optionId`) ; le produit affiche la somme et garde le détail dans `stockOptions` (calculé sur l'appareil, jamais envoyé au serveur). Pas de migration. Limite : la boutique en ligne ne connaît pas encore le stock par option.
(le stock calculé, `stockActuel`, reste dans l'appareil). Code : `src/lib/donnees/stock.js`, tests : `tests/stock.test.mjs`.
Produits d'avant ce changement : l'ancien champ `stock` sert de départ, compté depuis le 5 octobre 2026 (`DEPUIS_ANCIENS`).

## Stockage sur l'appareil

Les données du commerce sont gardées dans l'appareil (IndexedDB, `src/lib/donnees/memoire.js`) : lecture instantanée, marche sans internet, et plus de limite de 5 Mo
comme avec `localStorage` (testé avec 40 000 ventes). Au premier lancement après la mise à jour, les anciennes données de `localStorage` sont reprises automatiquement,
puis retirées. Si l'enregistrement échoue (mémoire de l'appareil pleine), un message d'erreur s'affiche.

## Règles appliquées par le serveur

- **Ventes** : une vente enregistrée ne change plus. Un vendeur ne peut que l'annuler, et seulement si le code du gérant a été saisi sur son appareil
  (valable 6 heures, pour que l'annulation faite sans internet puisse partir ensuite) ; chaque annulation est notée dans le journal.
  Un vendeur ne crée des ventes qu'à son nom. Lignes et montants doivent être valides ; un total qui ne correspond pas aux lignes est accepté
  mais signalé dans le journal (`vente-incoherente`).
- **Abonnement expiré** (essai ou période payée terminés depuis plus de 7 jours) : la lecture reste possible, l'envoi de nouvelles données est refusé.
  Les ventes restent sur l'appareil et partent dès que l'équipe Amorac enregistre le paiement ou prolonge l'essai.
- Ces règles sont testées avec une vraie base : `npm test` (tests/api.test.mjs).

## Espace Amorac (/admin)

- **Tableau de bord** : commerces inscrits, en essai, abonnés, suspendus, chiffre d'affaires de l'abonnement.
- **Commerces** : fiche de chaque commerce (gérant, vendeurs, utilisation, journal), changement du numéro,
  notes internes, prolongation de l'essai, suspension / réactivation, enregistrement d'un paiement
  (espèces, mobile money, virement, carte) qui prolonge l'abonnement.
- **Messages** : conversation avec chaque commerce (écran « Aide » ou bulle « Discuter avec nous » de l'application)
  et messages des **visiteurs du site** (bulle sur toutes les pages : nom, WhatsApp ou e-mail, message ; réponse
  par WhatsApp ou e-mail, puis « Marquer comme traité »). Un e-mail prévient l'équipe à chaque nouveau message.
- **Paiements** : le montant proposé est calculé (formule du métier + postes supplémentaires, 12 mois = 2 offerts,
  tarif fondateur) ; on saisit le montant réellement reçu.
- **Commerciaux**, **Tarifs** et **Équipe** (administrateurs seulement).

## Direction visuelle du site public : « le cahier du commerçant »

Accueil : un vrai ticket de caisse (`TicketCaisse.jsx`, montants de la boutique de démonstration, total calculé) à la place des maquettes de
téléphone ; un titre concret ; des listes séparées par un filet à la place des cartes ; plus de pictogrammes emoji dans les rayons ; bandeau
de mesure réduit à une barre basse. Classes `.tk-*` (ne pas réutiliser `.ticket`, déjà pris par le reçu de l'application). Prochaine étape :
l'application. Page Tarifs : tableaux à filets, chiffres alignés à droite, règles communes sans cadre. Annuaire et vitrines : plus d'emoji, une initiale à la place d'une photo manquante. Le ticket affiche « Kaislo » (aucun nom propre).

## Bouton « Installer Kaislo » sur le téléphone

Presque personne ne sait qu'un site s'installe : `src/components/site/ProposerInstallation.jsx` (logique pure et testée dans `src/lib/installer-pwa.js`,
`tests/installer-pwa.test.mjs`) affiche **tout de suite** une barre avec un bouton « Installer » en bas de chaque page du site public, sur téléphone
seulement, tant que Kaislo n'est pas installé. Un toucher : Chrome/Edge Android ouvrent l'installation du navigateur (`beforeinstallprompt`) ; sinon
une fiche explique les 3 gestes un par un (iPhone : Partager → Sur l'écran d'accueil ; Android sans bouton : menu ⋮ → Installer l'application), ou
« Ouvrez Kaislo dans votre navigateur » avec « Copier le lien » dans les navigateurs intégrés (Facebook, Instagram, WhatsApp, TikTok : c'est là
qu'arrivent les clients des publicités). Si le visiteur annule l'installation, le bouton reste et explique les gestes. La croix masque la barre :
nouvelle apparition après 3 jours, puis 30 jours, puis plus jamais (`localStorage` : `kaislo_installation`). Le service worker est enregistré
à l'affichage (Chrome en a besoin pour proposer l'installation).

## Logo des boutiques

Le logo (ou la photo de profil) que le gérant choisit dans Réglages → Profil est envoyé au serveur avec le reste (élément `images`) et
`api/lib/boutique.php` l'expose : champ `logo` de `GET /api/public/boutique` et de l'annuaire `GET /api/public/boutiques`, téléchargeable
par `GET /api/public/boutique-image` (comme les photos des articles publiés ; aucune autre image n'est publique). Pas de logo ou image pas
encore arrivée : `null`, jamais un logo cassé. Il s'affiche dans l'en-tête de la vitrine, sur la carte de l'annuaire (l'initiale de la boutique
tant qu'il n'y a pas de logo), dans la page pour Google (`logo` des données structurées, image visible, et image de partage quand la
boutique n'a aucune photo d'article). Tests : `tests/api-boutique-logo.test.mjs`.

## Boutiques visibles dans la liste du site

Une boutique apparaît sur `kaislo.com/boutiques` quand elle est **activée**, **affichée** (case « Afficher ma boutique… »), non suspendue, avec un
abonnement valide et **au moins un article « Vendre en ligne »** (avec nom et prix). Chaque visiteur ne voit que les boutiques de son pays (choisi,
sinon deviné par l'adresse IP), mais tous les pays sont parcourus : un pays très actif ne cache pas les autres (plafond de 300 boutiques par pays).
`GET /api/boutique` renvoie `dansAnnuaire` et `raisonAnnuaire` (`aucunArticle`, `desactivee`, `privee`, `abonnement`, `suspendu`, `pasDeBoutique`) :
la fiche « Boutique en ligne » de l'application explique au gérant pourquoi sa boutique n'est pas dans la liste, et le bouton « Publier mes N articles
en ligne » coche « Vendre en ligne » sur tous les articles actifs qui ont un nom et un prix. Tests : `tests/api-boutique-annuaire.test.mjs`.

## Commande en ligne : les photos des articles

Le lien WhatsApp (`wa.me`) ne peut pas joindre d'image : la commande part donc en texte, avec un lien par photo (`/api/public/boutique-image`).
Pour que les photos arrivent en vraies images, l'écran de confirmation propose, sur les téléphones qui savent partager des fichiers, deux temps :
« 1. Envoyer la commande sur WhatsApp » (directement au numéro de la boutique), puis « 2. Joindre les photos des articles » (partage du téléphone :
la discussion avec la boutique est en haut de la liste puisqu'on vient de lui écrire). L'adresse d'image répond aussi aux requêtes `HEAD` (aperçus de
liens WhatsApp et réseaux sociaux), annonce sa taille et s'affiche directement (`Content-Disposition: inline`). Test : `tests/api-boutique-logo.test.mjs`.

## Alertes de l'équipe Kaislo (nouveau commerce, message reçu)

À chaque **nouveau commerce** (inscription ou commerce ajouté par un gérant), **message d'un commerce**, **question d'un visiteur**, **avis** ou **commercial à valider**, l'équipe reçoit un e-mail (`EmailEquipe` du `.env`) **et** une notification sur ses appareils.
- Activer : application « Kaislo Équipe » (/admin) → Accueil → « Alertes sur ce téléphone » → « Activer les alertes » (chaque membre, sur chaque appareil ; sur iPhone, ajouter d'abord Kaislo Équipe à l'écran d'accueil). Une fois activées, le cadre disparaît de l'Accueil ; « Désactiver les alertes » est dans le menu (Plus sur téléphone, bas du menu sur ordinateur).
- Technique : les appareils de l'équipe sont des abonnements push (`abonnements_push`) dont `commerce_id` vaut `amorac` ; `alerterEquipe()` (`api/lib/alertes-equipe.php`) envoie l'e-mail et la notification après la réponse, un échec ne gêne jamais l'action. Routes : `GET /api/admin/push`, `POST /api/admin/push/abonner` et `/desabonner`.
- Pour une nouvelle alerte : appeler `alerterEquipe('type', 'Titre', 'Texte court', 'Sujet e-mail', 'Corps e-mail')` (type : 20 caractères au plus). Test : `tests/api-alertes-equipe.test.mjs`.

## Paiement de l'abonnement : mobile money et virement

Le gérant d'un commerce en ligne ouvre Réglages → Profil → Abonnement → « Payer mon abonnement » :
- **Paiement mobile** (Orange Money, Wave, MTN MoMo…) : chaque moyen est montré aux commerces des **pays cochés** (par défaut, Côte d'Ivoire) ; un commerce d'un autre pays (Maroc, Congo, international…) ne voit **que le virement bancaire**. Pour chaque moyen : le numéro, un **code QR à scanner** (image rangée dans `public/paiement/` : `wave.png`, compte marchand Wave « Traoreservice » ; `orange-money.png`, code Orange Money « Payez avec OM » ; `mtn-momo.png`, code MTN MoMo Pay de Côte d'Ivoire), le prix dans la devise du commerce (mensuel, annuel), la référence `KAISLO-code`, un champ facultatif pour le numéro d'envoi et « J'ai payé » (message à l'équipe + alerte sur son téléphone). Un code QR statique n'a pas de montant : le gérant saisit celui de sa formule ; et sur téléphone on ne peut pas scanner son propre écran (l'écran le dit). **Montant rempli au scan (Wave)** : avec un **lien Wave** enregistré (réglé par défaut), l'application crée elle-même (`src/lib/qr.js`, sans service extérieur) un code QR du lien contenant le montant de la formule du commerce, au choix 1 mois ou 12 mois, avec un bouton « payer » d'un geste pour le téléphone ; le code fixe reste en secours. Les codes fixes d'Orange Money et de MTN MoMo ne peuvent pas porter de montant (il faudrait l'API marchand de l'opérateur ou un agrégateur). Le lien Wave (`https://pay.wave.com/…`, hôte vérifié côté serveur) : le montant de la formule y est ajouté tout seul (`?amount=…` ou `{montant}`, 1 mois et 12 mois) ; **à vérifier avec un vrai lien** (paramètre non confirmé par Wave). Ajouter un code QR : mettre l'image dans `public/paiement/`, puis saisir son nom dans l'Espace Kaislo → Tarifs → « Numéros de paiement mobile » (opérateur, pays, numéro, nom du fichier QR, lien, titulaire, note). Une liste vide enregistrée supprime tout moyen.
- **Virement bancaire** : comptes enregistrés dans Tarifs → « Comptes bancaires pour les virements », montant dans la devise du compte.
- L'équipe enregistre ensuite le paiement (moyen « Orange Money », « Virement »…) : la facture se crée toute seule et le gérant est prévenu. API : `GET /api/paiement-virement` (comptes + numéros mobiles du gérant), `GET/POST /api/admin/paiements-mobiles` (`api/lib/virement.php`). Test : `tests/api-paiement-mobile.test.mjs`.
- **À décider** (voir échanges avec le comptable) : devise de la facture quand l'argent arrive en dirhams sur un compte unique alors que le commerce est en FCFA ; TVA des prestations à l'étranger si l'encaissement n'est pas en devises.

## Défi anti-robot et cookies

- **Défi anti-robot** (`api/lib/defi.php`, `src/lib/defi.js`) : sans cookie ni service extérieur. L'application demande un défi (`GET /api/defi`), son navigateur cherche un nombre tel que `sha256(sel + nombre)` commence par N zéros binaires (une fraction de seconde), puis l'envoie avec le formulaire. Chaque défi ne sert qu'une fois (table `defis_utilises`) et expire en 10 minutes. Routes concernées : inscription, connexion (anti-devinette de PIN), contact, chat et commande de la boutique, avis, espace commerciaux et espace Kaislo. Réglages `.env` : `Defi=non` (désactive, utilisé par les tests), `DefiBits=16` (8 à 22). Il freine les robots et les envois en masse ; contre les injections, ce sont les requêtes préparées qui protègent.
- **Cookies** : lien « Gérer mes cookies » (pied de page et page Cookies) qui rouvre le bandeau pour accepter ou retirer son accord ; boutons Accepter / Refuser au même poids ; un refus efface aussi les cookies du domaine parent ; la page Cookies indique le type de chaque élément (cookie, stockage local, cache).

## Rappels d'abonnement

Le planificateur horaire de `GET /api/cron/notifications` (le même que le résumé du soir, clé `CleCron`) envoie aussi les rappels d'abonnement (`api/lib/rappels.php`), par e-mail et par notification sur l'appareil (pas WhatsApp : il faut des modèles approuvés par Meta) : essai à 7, 3 et 1 jours de la fin puis « terminé » (rien après 14 jours), délai de l'activation provisoire à 2 et 1 jours, abonnement payé à 5 et 1 jours de l'échéance. Un message par palier et par période (`commerces.rappel_abo`, base version 31) ; aucun rappel si le commerce est suspendu ou si le gérant a déjà signalé son paiement. Le gérant peut couper l'e-mail ou la notification dans Réglages → Notifications.

## Suppression du compte

Le gérant d'un commerce en ligne peut demander la suppression de son compte dans l'application (Réglages → Supprimer mon compte, code PIN redemandé) : exigé par Google Play et utile partout. L'effacement est définitif **30 jours plus tard** (`api/lib/suppression.php`) ; pendant ce délai, un bandeau sur l'accueil et Réglages permettent d'annuler. L'équipe est alertée (e-mail + notification). Le planificateur horaire (`/api/cron/notifications`, réponse : `supprimes`) efface alors toutes les données du commerce (articles, ventes, clients, personnes et PIN, appareils, messages, boutique, sauvegardes, journaux) ; sont conservés, comme l'exige la comptabilité : paiements, factures, avoirs et commissions, rattachés à la ligne du commerce rendue anonyme (« Commerce supprimé »). Plus de rappels ni de résumé du soir une fois la suppression demandée. La page web `/supprimer-mon-compte/` décrit le parcours et la demande par e-mail (lien exigé par Google). Base : version 32 (`commerces.suppression_demandee_le`, `supprime_le`). À noter : la branche de la double authentification mise en attente (PR #145) utilisait aussi la version 32 : son numéro de base est à décaler à sa reprise.

## Crédits notés à la main (sans vente)

Le carnet de crédit ne vivait que des ventes « à crédit ». Un vendeur peut maintenant noter ce qu'un client lui doit sans vente (ancien crédit du cahier, argent avancé) : fiche du client → « Noter un crédit » (montant, motif facultatif), ou « Il vous doit déjà » à la création d'un client. Stocké dans `d.dettes` (`{ id, date, clientId, montant, note, utilisateurNom, annulee? }`, synchronisé comme les remboursements) ; le solde = achats à crédit + crédits notés − remboursements (`src/lib/donnees/credit.js`). Chaque crédit porte le nom de la personne qui l'a noté et paraît dans l'historique du client et dans le journal d'activité ; seul le gérant peut l'annuler (il reste visible, barré, sans effet sur le solde). Le résumé du soir et le rapport « Ce que les clients doivent » en tiennent compte.

## Paiement signalé (« J'ai payé »)

Quand le gérant touche « J'ai payé » (mobile money ou virement), le serveur garde la date et le moyen (`commerces.paiement_declare_le` et `paiement_declare_moyen`, base version 30). L'application affiche « Paiement signalé : l'équipe le vérifie » à la place du bouton Payer ; l'espace Kaislo montre une section **« À vérifier »** en tête de l'écran Paiements, une pastille sur l'onglet Paiements et une mention dans la fiche du commerce. L'enregistrement du paiement par l'équipe efface le signalement, prolonge l'abonnement et envoie la facture.

## Activation provisoire de l'abonnement

Quand l'essai ou la période payée est terminé, le gérant touche **Activer l'abonnement** (Accueil) : l'abonnement est actif tout de suite pour **5 jours** (réglable : Espace Kaislo → Tarifs → « Jours pour payer »). L'écran de paiement (mobile money, virement) s'ouvre ; l'équipe reçoit une alerte (e-mail + notification).

- Sans paiement enregistré avant la fin, l'abonnement se désactive tout seul (la date de fin passe, aucune tâche planifiée).
- **Une seule fois, puis seulement après un paiement** : une deuxième activation est refusée tant qu'aucun paiement n'a eu lieu depuis la dernière. Pas d'activation pendant l'essai ni sur un commerce suspendu.
- Un paiement enregistré fait démarrer la période payée à cet instant (le provisoire déjà écoulé n'est pas déduit) et retire la marque « provisoire ».
- Délai passé sans paiement, sont suspendus : rapports et exports Excel/PDF/CSV (la sauvegarde complète reste permise), résumé du soir et notifications, nouveaux vendeurs / postes / articles / import, validation et modification des commandes en ligne (refuser reste possible), boutique en ligne fermée tout de suite. **La caisse reste utilisable** ; la synchronisation entre appareils se ferme 7 jours après (inchangé).
- Code : `api/lib/activation.php` (`POST /api/abonnement/activer`, `abonnementTermine`, `exigerAbonnementPaye`), `abonnementLimite` côté application. Base : version 28 (`periode_provisoire`, `activation_provisoire_le`).

## Factures d'abonnement (Amorac → ses abonnés)

Chaque paiement d'abonnement enregistré dans l'Espace Amorac donne une **facture acquittée** : numéro sans trou `FAC-2026-0001` (une suite par année, tous pays confondus), émetteur Amorac (forme « SARL AU » sans le capital, siège, RC, ICE, IF, TP), client (commerce, gérant, adresse, pays), désignation (formule, durée, postes), période couverte, HT / TVA / TTC, moyen et date de paiement.
- **Figée** : une facture ne se modifie ni ne se supprime ; émetteur et client sont copiés à la date de la facture (table `factures`, base v25, index uniques sur le numéro, le paiement et l'année + suite).
- **TVA par pays** (`regleTva`, `api/lib/facturation.php`) : au Maroc, le prix payé comprend 20 % de TVA (HT = TTC ÷ 1,2) ; dans les autres pays, prestation de services à un client établi hors du Maroc : pas de TVA, mention « exportation de services » sur la facture. **À faire valider par le comptable d'Amorac** (assujettissement, taux, mention).
- **Où** : le gérant les trouve dans Réglages → Profil → Abonnement → « Mes factures » (PDF, partage sur téléphone) ; l'équipe, dans la fiche du commerce → Historique des paiements (bouton « Facture FAC-… »). La facture se crée toute seule à l'enregistrement du paiement (simple ou groupé) ; les paiements enregistrés avant ce système n'ont pas de facture (rien n'est créé à la main).
- **Émetteur** : `EMETTEUR_FACTURE` (api/lib/facturation.php) doit rester identique à `SOCIETE` (src/config.js) : un test le vérifie. Si l'adresse ou le capital change, modifier les deux ; les anciennes factures gardent l'ancienne identité.
- PDF : `src/lib/export/facture-pdf.js` (français, police standard). Tests : `tests/api-factures.test.mjs`.
- **Facture d'avoir** (annulation ou remboursement, total ou partiel) : réservée aux administrateurs, depuis la fiche du commerce → Historique des paiements → « Faire un avoir » (montant TTC, vide = tout ce qui reste ; motif obligatoire). Numéro propre `AV-2026-0001` (suite par année), montants négatifs, TVA et mention de la facture d'origine, jamais plus que le total de la facture (cumul des avoirs), table `avoirs` (base v26). Le gérant les voit dans « Mes factures » (étiquette « avoir »). C'est un **document comptable** : il ne rembourse pas l'argent et ne change pas la date de fin d'abonnement, à faire à part.
- **Le gérant est prévenu** à chaque facture ou avoir émis : e-mail (adresse du commerce, Réglages → Profil) et notification sur ses appareils, selon ses réglages ; jamais de WhatsApp (pas de modèle approuvé). L'application affiche aussi « Votre facture est disponible » sur l'accueil (bandeau, jusqu'à ce qu'il l'ouvre ou le masque ; le serveur envoie `derniereFacture` avec les données, 30 jours) : même sans e-mail ni notification, il la voit. Voir `notifierDocumentFacture` et `derniereFactureDe` (`api/lib/facturation.php`), `FeuilleFactures.jsx`. Test : `tests/api-notification-facture.test.mjs`.
- Pas encore : devis, numéro fiscal du client (ICE, NIF) sur la facture.

## Achats et fournisseurs (Stock → Achats, gérant)

- **Fournisseurs** : nom, téléphone (lien WhatsApp), note ; la liste montre ce qu'on doit à chacun.
- **Nouvel achat** : un fournisseur, plusieurs articles (quantité, prix d'achat unitaire), ce qui est payé tout de suite, n° de facture. Chaque ligne fait entrer la marchandise dans le stock (entrée reliée à l'achat, visible dans l'historique) et met à jour le prix d'achat de l'article (donc les marges).
- **Dette** : achats − payé à l'achat − règlements. Fiche fournisseur : « Payer ce fournisseur » (jamais plus que la dette), « Tout solder », historique des achats et paiements.
- Les achats ne sont pas des dépenses : le stock acheté est une valeur, les charges (loyer, transport…) restent dans Dépenses.
- Données : collections synchronisées `fournisseurs`, `achats`, `reglementsFournisseurs` (comprises dans la sauvegarde). Réservées au gérant, aussi côté serveur (`droitManquant`).
- Code : `src/lib/donnees/achats.js`, `src/components/app/ecrans/Achats.jsx`, `src/components/app/feuilles/FeuillesAchats.jsx`, actions dans `src/store/gestion.js`. Tests : `achats.test.mjs`, `api-achats.test.mjs`.

## Retour d'un article (ticket → « Retour d'un article »)

Le client rapporte un ou plusieurs articles d'une vente : on choisit les quantités, le mode de remboursement (celui de la vente, un autre mode, ou « déduit de sa dette » pour une vente à crédit), le motif, et si l'article revient en stock (décocher s'il est abîmé). Code PIN du gérant obligatoire, comme une annulation.
- Un retour est une vente « en négatif » (`retourDe` = vente d'origine, quantités et montants négatifs, daté du jour du retour, numéro `R1`, `R2`…). Le chiffre d'affaires, les espèces attendues en caisse, le carnet de crédit, les marges et les ventes par article en tiennent compte tout seuls ; il ne compte pas comme un ticket (nombre de tickets, panier moyen). La vente d'origine ne change pas.
- Le montant rendu est le prix payé, remise comprise. On ne peut pas rendre plus que la vente (total cumulé), ni sur une vente annulée ; une vente qui a un retour ne peut plus être annulée.
- Serveur (`api/lib/donnees.php`, `controlerRetour`) : un retour n'est accepté que s'il est négatif et cohérent, avec le code du gérant, sur une vente existante non annulée, sans dépasser son total ; il ne se modifie pas après coup.
- Code : `src/lib/donnees/retours.js`, `FeuilleRetourArticle` (`FeuillesVente.jsx`), `retournerArticles` (`src/store/caisse.js`). Tests : `retour-article.test.mjs`, `api-retour-article.test.mjs`. Les retours apparaissent dans le journal d'activité.
- Pour compter autre chose que des tickets dans un nouveau calcul : ignorer les ventes avec `retourDe`.

## Sauvegarde et restauration (Réglages → Profil → Vos données)

- **Copie automatique** : une par jour, prise dans l'appareil avant la première modification de la journée (les 5 dernières sont gardées). Les commerces de démonstration n'en font pas.
- **Restaurer** une copie ou un fichier de sauvegarde (JSON, celui de « Sauvegarde complète ») : les listes du commerce (articles, ventes, clients, dépenses, stock, journées de caisse, journal…) reviennent comme dans la copie. L'abonnement, le code du commerce, les personnes autorisées et leurs PIN ne changent pas ; le numéro de ticket ne recule jamais ; une sauvegarde d'un autre commerce est refusée.
- Avant chaque restauration, l'état actuel est gardé de côté (« Avant la dernière restauration ») : on peut revenir en arrière. La restauration est notée dans le journal d'activité.
- **Copies sur le serveur** (commerces en ligne, `api/lib/sauvegardes.php`, table `sauvegardes`, base v27) : une copie automatique par jour de toutes les données (articles, ventes, clients, dépenses, stock, achats, réglages ; sans les photos), prise avant la première écriture de la journée, 14 jours gardés (sans cron : elle part de la synchronisation) ; « Sauvegarder maintenant » (une par minute, 5 gardées) ; une copie « avant restauration » à chaque restauration. Restaurer (Réglages → Profil → Vos données → Copies sur le serveur) redemande le **code PIN du gérant**, remet les données comme dans la copie (ce qui n'y était pas est supprimé), puis chaque appareil les reçoit à sa prochaine synchronisation. Elle ne touche ni à l'abonnement ni aux personnes. API : `GET/POST /api/sauvegardes`, `POST /api/sauvegardes/restaurer`. Test : `tests/api-sauvegardes.test.mjs`.
- Commerce en ligne : la restauration suit la synchronisation habituelle (ce qui n'est plus dans la copie est supprimé sur le serveur et sur les autres appareils).
- Code : `src/lib/donnees/sauvegarde.js` (testé dans `tests/sauvegarde.test.mjs`), `src/components/app/ecrans/Sauvegardes.jsx`, action `restaurerSauvegarde` (`src/store/gestion.js`).

## Journal d'activité (Réglages → Journal)

Le gérant voit en un fil qui a fait quoi et quand : ventes annulées (avec le motif), remises, dépenses, entrées et corrections de stock, ouvertures et fermetures de caisse (avec l'écart). Les gestes qui ne laissent aucune trace autrement (dépense, article ou client supprimé, prix changé) sont notés au moment du geste dans `d.journal` (collection synchronisée, ajouts seulement, 3 000 lignes au plus). Filtres : période, personne, type. Les gestes à surveiller sont marqués d'un « ! ».
- Code : `src/lib/donnees/journal.js` (calcul du fil, testé dans `tests/journal.test.mjs`), `src/components/app/ecrans/Journal.jsx`.
- Pour noter un nouveau geste : dans la recette de `majDonnees`, ajouter `journal: get().noterJournal(d, 'type', { … })` et prévoir son texte dans `Journal.jsx` + `TYPES_JOURNAL`.

## Carnet des retours utilisateurs (Espace Amorac → Retours)

L'équipe note ce que disent les commerçants (WhatsApp, appel, visite) : ce qui leur plaît, ce qui les bloque, la fonction qui leur manque. Un retour est lié à un commerce (ou à une personne qui n'est pas encore cliente), avec un statut : reçu, prévu, fait, refusé.
- Écran **Retours** : classement des *fonctions les plus demandées* (on compte les commerces différents, pas les messages ; accents et majuscules ignorés ; les refusées sortent du classement), puis la liste filtrable. Le statut se change d'un geste.
- La fiche d'un commerce montre ses propres retours et permet d'en noter un.
- API : `GET/POST /api/admin/retours` (`api/lib/retours.php`), table `retours` (base version 24). Le support note et suit ; seul un administrateur supprime.

## Avis des commerçants : arrivée au tableau de bord et invitation

Un gérant envoie son avis dans l'application (Compte → « Donner mon avis sur Kaislo », une fois par commerce, modifiable). L'avis arrive tout de suite
dans l'espace Amorac → **Avis** (pastille du nombre d'avis à relire, carte « N avis à relire » sur le tableau de bord, résumé avec la note moyenne),
et l'équipe reçoit un e-mail (`EmailEquipe`). Seuls les avis publiés apparaissent sur le site. **Invitation** : le gérant qui a utilisé Kaislo au moins
3 jours différents (un jour = un jour où il a ouvert son commerce, compté sur son téléphone) voit sur l'accueil une carte « Kaislo vous est utile ? Donnez votre
avis » (`InvitationAvis.jsx`, règles dans `lib/donnees/invitation-avis.js`) : « Plus tard » ne redemande qu'après 7 jours, puis 30 jours, puis plus jamais ;
« Ne plus me le demander » et l'envoi d'un avis arrêtent tout. Jamais en démo, jamais aux vendeurs. Tests : `tests/invitation-avis.test.mjs`, `tests/api-commerces.test.mjs`.

## Tarifs et postes

- Une **formule par métier** (`src/lib/donnees/tarifs.js` et `api/lib/tarifs.php`, à garder identiques ; modifiables
  ensuite dans `/admin` → Tarifs). Chaque formule comprend **1 poste avec 5 vendeurs au maximum**, plus le gérant.
- **Poste** = l'appareil relié à l'imprimante (Réglages → Postes). Chaque vendeur est affecté à un poste ; ses tickets
  (et ses envois en cuisine) s'impriment sur l'imprimante de ce poste. Sur l'appareil du poste : Réglages → Postes →
  « Cet appareil imprime les tickets du poste… » + imprimante Bluetooth connectée, application ouverte
  (synchronisation toutes les 5 secondes).
- Paiement annuel : 2 mois offerts. Tarif fondateur : −20 % à vie, 20 places (case dans la fiche du commerce).
- **Épicerie à part** (12 000 FCFA, 199 DH, 18 €…) ; les autres commerces de proximité restent à 9 000 FCFA.
- **Toutes les devises suivent le même taux** : `TAUX_CHANGE` (1 € = 655,957 FCFA, 10,8 DH, 1,5 CAD, 1,1 USD, 9 840 GNF), modifiable dans
  `/admin` → Tarifs → « Taux de change ». Changer un prix dans une devise recalcule toutes les autres (dirhams en …9, FCFA à 500, GNF à 5 000) ;
  deux boutons recalculent toute la grille depuis le FCFA ou l'euro. La migration 22 remplace une grille déjà enregistrée par la grille officielle.
- **Code parrain et prix catalogue** : les prix de la grille sont ceux des clients inscrits **avec un code parrain** (les tarifs
  actuels, inchangés). Les nouveaux clients **sans code** paient le **prix catalogue** = prix ÷ (1 − remise), arrondi au pas supérieur
  (FCFA 500, MAD 5, GNF 5 000, EUR/CAD/USD 1) : par défaut remise de 10 %, catalogue pour les inscriptions à partir du 06/10/2026
  (les commerces déjà inscrits gardent leur prix). Réglages dans `/admin` → Tarifs → « Code parrain et prix catalogue » ;
  « Non » = prix actuels pour tous (le code ne donne alors aucune remise).

## Programme des commerciaux

- **Le commercial crée lui-même son compte** sur `https://kaislo.com/commercial/` (bouton « Créer mon compte » ; lien direct
  `/commercial/?inscription=1`) : nom, numéro, e-mail facultatif, mot de passe (8 caractères, une lettre, un chiffre ; les anciens comptes gardent leur code à 6 chiffres). Son **code parrain est généré
  automatiquement** (ex. `AWA42`). La demande reste « en attente » : dans `/admin` → Commerciaux (pastille sur le menu), l'équipe
  la **valide** ou la **refuse**. Tant qu'elle n'est pas validée, il ne peut pas se connecter et son code n'est pas accepté.
  L'équipe peut aussi créer un commercial à la main (« + Commercial », code automatique si le champ est vide).
- Le commerçant saisit le code à l'inscription, ou s'inscrit avec le lien `https://kaislo.com/app/?inscription=1&ref=CODE`.
- Commission : 25 % de ce que paie le client pendant 12 mois (une ligne par mois payé). Rien n'est payable avant la
  **validation** (6 mois payés + des ventes chaque semaine, contrôlé par le système ; l'équipe peut passer outre).
  Ensuite : mois 1 à 6 « à payer » d'un coup, puis chaque mois. « Client arrêté » annule les commissions en attente.
- Versements : cocher les commissions → « Marquer comme versé ». Primes par palier (10 et 25 clients validés),
  montants à définir dans « Règles ».
- **Bonus hebdomadaire** : 10 000 FCFA la semaine (lundi → dimanche, selon la date d'inscription) où au moins 5 clients ont
  *démarré* (3 articles et 1 vente dans les 7 jours qui suivent l'inscription). Nombre et montants dans « Règles » ; le suivi
  des 8 dernières semaines est dans la fiche du commercial (bouton « Verser » une fois la semaine terminée) et dans son espace.
- Le commercial suit tout dans son espace : `https://kaislo.com/commercial/` (numéro + mot de passe).
- **Contrat** : après validation du compte, fiche du commercial → carte « Contrat » → « Mettre le contrat à disposition ». Le contrat
  (numéro `KC-AAAA-NNNN`, règles figées à cet instant : commission, bonus, primes) apparaît dans l'espace du commercial, qui le lit
  en PDF puis appuie sur « J'ai lu et j'accepte » (date enregistrée, visible dans sa fiche). Le PDF est fabriqué dans le navigateur
  (`src/lib/export/contrat-commercial.js`) ; la société (nom, adresse, immatriculation) vient de `SOCIETE` dans `src/config.js`.
  Le modèle de contrat est un point de départ : à faire relire par un juriste local avant usage.
- Page de recrutement : `/devenir-commercial/`.

## Boutique en ligne (vitrine par commerçant)

- Le gérant active sa boutique dans **Compte → Boutique en ligne** (adresse `kaislo.com/boutique/?b=nom`, WhatsApp qui reçoit les commandes,
  présentation, livraison) et coche **« Vendre en ligne »** dans la fiche des articles à publier.
- Le client choisit ses articles (options comprises), saisit son nom et son numéro, puis **WhatsApp s'ouvre avec la commande déjà écrite**
  à envoyer au commerçant. Kaislo n'encaisse rien : le client paie le commerçant comme d'habitude.
- La commande est aussi enregistrée (table `commandes_en_ligne`) : **Compte → Commandes en ligne** (statuts, WhatsApp au client,
  « Ouvrir dans la caisse » qui reprend les articles dans le panier pour que ventes et stock restent justes).
- Le serveur recalcule les prix (jamais ceux du navigateur) ; seuls les articles cochés sont visibles, sans prix d'achat ni stock ;
  limite d'envois par adresse IP et champ piège contre les robots. La page n'a ni suivi publicitaire ni référencement Google.
- **Démo** : la boutique est activée dans les deux commerces de démo (`/boutique/?demo=chez-sentinelle`, articles cochés « Vendre en ligne »).
  La commande du visiteur reste dans l'appareil et apparaît dans Compte → Commandes en ligne de la démo (avec deux commandes d'exemple) ;
  le message WhatsApp s'ouvre sans destinataire. Code : `src/lib/donnees/boutique-demo.js`.
- **Annuaire pour les clients** : `kaislo.com/boutiques/` (lien dans le menu, le pied de page et un bandeau de l'accueil français) liste les
  boutiques actives, rangées par rayon (restauration, alimentation, mode et beauté, téléphonie, maison, papeterie), avec 4 articles en
  exemple, une recherche (boutique, article, ville) et un filtre par pays. Un clic ouvre la boutique : la commande part ensuite
  directement sur le WhatsApp de CETTE boutique. **Seules les boutiques du pays du visiteur sont affichées** (et envoyées par l'API) : pays
  choisi (cookie `kaislo_pays`), sinon fuseau horaire puis adresse IP (même détection que les tarifs, `api/lib/pays.php`) ; liste de pays et
  « Utiliser ma position » pour changer ; sans pays connu, la page demande de choisir. Le gérant choisit d'y figurer (case dans Compte → Boutique en ligne, cochée par défaut) ;
  le numéro WhatsApp n'apparaît pas dans la liste. API : `GET /api/public/boutiques?pays=CI`. La page est dans le sitemap.
- Code : `api/lib/boutique.php`, `src/components/site/Boutique.jsx`, `src/components/app/feuilles/FeuillesBoutique.jsx`,
  `src/lib/donnees/boutique.js` ; tests `tests/api-boutique.test.mjs` et `tests/boutique.test.mjs`.

## Numéros de téléphone

Chaque commerce et chaque utilisateur est identifié par son numéro, enregistré au **format international**
(ex : `+225 07 12 34 56 78`) selon les règles du pays (`src/lib/donnees/telephone.js` et `api/lib/telephone.php`,
à garder identiques). Un numéro ne peut appartenir qu'à un seul commerce. Pour ajouter un pays : compléter les deux fichiers.

## Contacts du téléphone

Bouton « Choisir dans mes contacts » à côté des numéros de clients (client à distance et reçu WhatsApp à la caisse, nouveau client, client du crédit). Il utilise le **sélecteur de contacts du navigateur** (`src/lib/contacts.js`, `BoutonContacts.jsx`) : disponible sur **Chrome pour Android** (et l'application installée), absent sur iPhone/Safari et sur ordinateur, où le bouton n'apparaît pas et la saisie reste comme avant. Kaislo ne lit jamais tout le répertoire : le téléphone affiche sa propre fenêtre, la vendeuse touche un contact, et seuls son nom et ses numéros arrivent dans la fiche en cours (un contact avec plusieurs numéros : elle choisit le bon). Rien n'est copié ailleurs.

## Demi-carton et virement à la caisse

- **Demi-carton** : dans la fiche article (Vendre aussi en gros → « Vendre aussi au demi-carton »), prix propre ou moitié du carton par défaut. En mode Gros, un bouton « ½ » apparaît sur la tuile ; la ligne s'appelle « Coca (demi-carton de 12) », garde son prix, sort la moitié du contenu du stock, et n'a jamais de minimum. Sur le lien privé des grossistes, c'est un article de plus (identifiant `…:demi`). « Ouvrir dans la caisse » reprend les demi-cartons d'une commande.
- **Virement à la caisse** (un client paie la vendeuse par virement bancaire) : Réglages → Profil → « Accepter les virements bancaires » ajoute le moyen « Virement » (icône banque). La vendeuse peut noter le nom ou la référence (affichée dans l'historique) ; les virements sont comptés à part dans les comptes du soir, jamais avec les espèces. Distinct du virement d'abonnement (client → Kaislo), voir plus bas.

## Mode illustré (utiliser Kaislo sans lire)

Pour les vendeuses qui lisent peu : **Compte → Mode illustré** (réglage de ce téléphone). La caisse montre de grandes photos (ou une grande icône) avec le prix en gros chiffres, des photos dans le panier avec de gros boutons + et −, des moyens de paiement plus grands, et le bouton de validation plus haut. La **voix** (synthèse vocale du téléphone, `src/lib/voix.js`, rien n'est envoyé nulle part) dit l'article touché (« Attiéké, 3000 francs CFA »), le total sur demande (bouton haut-parleur), la monnaie à rendre et « Vente enregistrée ». Photos des articles : plus elles sont présentes, plus c'est simple (fiche article → photo, ou import).

## Paiement par virement et prix en euros

La page Tarifs propose « Prix en euros (€) » (colonne EUR de la grille). Dans l'application, Compte → Abonnement affiche « ou 20 € en euros (virement) » et le bouton **Payer par virement bancaire** : comptes de l'équipe (Espace Amorac → Tarifs → Comptes bancaires pour les virements), montant exact dans la devise du compte, référence `KAISLO-code` à écrire dans le motif, « J'ai fait le virement » (message à l'équipe). L'équipe enregistre ensuite le paiement avec le moyen « Virement » (`api/lib/virement.php`).

## Une page par boutique pour Google

Chaque boutique ouverte, publique (case « Afficher ma boutique sur kaislo.com/boutiques ») et avec au moins un article a une vraie page : `kaislo.com/boutique/nom-du-commerce/`. Le site est un export statique, donc le serveur écrit cette page à la demande (`api/lib/boutique-page.php`) : il prend la vitrine `boutique/index.html` et y met le titre, la description, l'adresse canonique, l'aperçu de partage, des données structurées (commerce local, fil d'Ariane, liste d'articles avec prix en XOF/XAF/MAD/EUR…) et le même contenu en HTML simple, que la vitrine retire dès qu'elle démarre. Réécritures dans `public/.htaccess` ; plan du site `kaislo.com/sitemap-boutiques.xml` (écrit par l'API, annoncé dans `robots.txt` ; les photos des articles restent lisibles par Google malgré `Disallow: /api/`).
- Boutique cachée de l'annuaire ou sans article : la page sert la vitrine en `noindex`. Boutique inconnue, fermée ou suspendue : vraie erreur 404.
- L'ancienne forme `/boutique/?b=nom` (liens déjà partagés) continue de marcher, en `noindex` ; le numéro WhatsApp du commerçant n'est jamais dans la page pour Google.
- Si un commerçant change l'adresse de sa boutique, l'ancienne adresse devient une 404 (pas de redirection).
- Le dossier du site se trouve tout seul (`dirname(api)`) ; la clé facultative `DossierSite=` du `.env` le force (utilisée par les tests).
- Après le déploiement : renvoyer `sitemap-boutiques.xml` dans la Search Console.

## Discussions en direct (clients ↔ commerçants)

La vitrine d'une boutique (`/boutique/?b=…`) a une bulle « Discuter » (`src/components/site/ChatBoutique.jsx`). Le visiteur n'a pas de compte : son navigateur garde un identifiant aléatoire, dont seule l'empreinte est stockée (`chats_clients`, `chats_messages`, voir `api/lib/chat.php`). Le gérant répond dans l'écran **Discussions** de l'application ; un nouveau message déclenche une notification push (au plus une toutes les 5 minutes par conversation) et une pastille dans le menu. « En direct » = relève toutes les 4 s tant que la fenêtre est ouverte (30 s fermée, 8 s pour la liste du gérant), rien en arrière-plan (`src/lib/sondage.js`) : pas de WebSocket, donc rien de plus à installer sur l'hébergement mutualisé. Désactivable par le commerçant (Compte → Boutique en ligne), blocage d'un visiteur possible, limites : 20 messages / 10 min par visiteur, 15 nouvelles conversations par adresse IP. La messagerie commerçant ↔ équipe Kaislo (écran Aide) relève maintenant toutes les 6 s.

## Notifications : résumé du soir et nouvelles commandes

Le serveur prévient chaque gérant par **e-mail** et/ou **WhatsApp** (code : `api/lib/notifications.php`, écran : Compte → Notifications, gérant seulement) :
- **Résumé du soir** (heure au choix, 19 h à 23 h, 21 h par défaut, heure locale du pays du commerce) : ventes du jour, panier moyen, marge, modes de paiement,
  plus vendus, dépenses, crédits à récupérer, commandes en ligne à traiter, stock bas. Pas de message pour un commerce sans aucune vente depuis 7 jours.
- **Nouvelle commande en ligne** : message tout de suite, avec le client, l'adresse et les articles.
- **Selon ce que le compte permet** : l'e-mail part si le commerce a une adresse (Réglages → Commerce) ; WhatsApp part seulement si le gérant l'a activé (son accord)
  et si le commerce a un numéro et que Kaislo a configuré l'API WhatsApp (sinon l'écran affiche « Bientôt disponible »). Un bouton envoie un essai.
- Réglages du gérant : `d.commerce.notifications` (`resume`, `heure`, `email`, `whatsapp`, `commandes`), envoyés au serveur par la synchronisation. Historique : table `notifications`.

**Notifications push (téléphone, même application fermée)** : gratuites, sans compte à ouvrir. Le gérant les autorise appareil par appareil (Compte → Notifications → « Sur cet appareil » ; sur iPhone, d'abord ajouter Kaislo à l'écran d'accueil). Le serveur envoie un signal vide signé (clé VAPID créée toute seule au premier usage et gardée dans `reglages_amorac`, clé « vapid ») aux services des navigateurs (Google, Mozilla, Apple, Microsoft) ; le texte de la notification reste chez Kaislo et c'est l'appareil qui vient le lire (`public/sw.js`, `api/lib/push.php`) : aucune donnée du commerce ne passe par ces services. Reçus par le gérant : résumé du soir, nouvelles commandes en ligne. Rien à configurer côté serveur (l'extension PHP OpenSSL suffit) ; le résumé du soir part en push dès qu'un appareil est abonné, même sans adresse e-mail, grâce à la tâche horaire ci-dessous.

**À faire une seule fois (serveur) :**
1. `.env` : ajouter `CleCron=` suivie d'une clé secrète de 12 caractères ou plus.
2. Déclencher chaque heure `POST https://kaislo.com/api/cron/notifications` avec l'en-tête `X-Cle-Cron: <la clé>` (ou `?cle=<la clé>` dans l'adresse). Deux façons :
   - hPanel → Avancé → **Tâches Cron** → toutes les heures : `curl -s -X POST -H "X-Cle-Cron: LA_CLE" https://kaislo.com/api/cron/notifications > /dev/null` ;
   - ou le workflow GitHub « Résumés du soir » : créer le secret `CLE_CRON` (Settings → Secrets and variables → Actions) avec la même clé.
3. Un commerce n'est jamais servi deux fois le même jour (colonne `commerces.resume_envoye_le`).

**WhatsApp (API WhatsApp Business de Meta, à activer quand vous êtes prêt) :**
1. Créer l'application et le numéro d'envoi dans Meta Business (WhatsApp Cloud API), et garder le **jeton permanent** et l'**identifiant du numéro**.
2. `.env` : `WhatsAppToken=` (jeton) et `WhatsAppNumeroId=` (identifiant du numéro). Facultatif : `WhatsAppModeleResume=` et `WhatsAppModeleCommande=`
   (par défaut `kaislo_resume_soir` et `kaislo_nouvelle_commande` ; la version anglaise ajoute `_en`).
3. Faire approuver par Meta (catégorie « Utilitaire ») les modèles, en français (`fr`) et en anglais (`en`) :
   - `kaislo_resume_soir` : « Bonjour, voici le résumé de {{1}} pour le {{2}} : ventes {{3}}, dépenses {{4}}, crédits à récupérer {{5}}, stock : {{6}}. Détails dans votre e-mail ou dans Kaislo. »
   - `kaislo_nouvelle_commande` : « Nouvelle commande n° {{1}} de {{2}} pour {{3}}. Livraison : {{4}}. Ouvrez Kaislo → Compte → Commandes en ligne. »
4. Sans ces lignes, WhatsApp n'est simplement pas proposé : rien ne casse. Les messages WhatsApp d'une entreprise sont facturés par Meta à la conversation : voir sa grille de prix.

**Essayer sans rien envoyer :** `NotificationsMode=test` dans le `.env` (tests, `npm test`) : chaque message est seulement noté dans la table `notifications`.

## Avant l'ouverture au public (production)

- [ ] Acheter `kaislo.com`, le relier à Hostinger (hPanel → Domaines) et activer le certificat SSL.
- [ ] `.env` du serveur complet (`Db`, `User`, `Password`, `CleAdmin`, `EmailEquipe`, `EmailExpediteur`) et **jamais** dans Git.
- [ ] Premier compte Amorac créé dans `/admin`, puis changer ou retirer `CleAdmin` du `.env`.
- [x] `src/config.js` : numéro WhatsApp définitif (`CONTACT_WHATSAPP`, +212 649 31 84 08) renseigné.
- [ ] Tarifs en EUR, CAD, USD et GNF : conversions provisoires à confirmer dans `/admin` → Tarifs.
- [ ] Montants des primes des commerciaux : `/admin` → Commerciaux → Règles.
- [ ] Sauvegardes : hPanel → Sauvegardes (copies automatiques de Hostinger) vérifiées ; exporter la base avant chaque grosse mise à jour (espace Kaislo ou `GET /api/admin/export-base`). Procédure : [docs/sauvegardes.md](docs/sauvegardes.md).
- [ ] Après chaque publication : ouvrir `/api/sante` (`versionBase` à jour) et tester une connexion.
- Sécurité déjà en place : HTTPS forcé, en-têtes de sécurité (`public/.htaccess`), PIN et mots de passe chiffrés,
  limitation des tentatives de connexion, API jamais mise en cache par l'application.

**Tester l'API sur l'ordinateur :** PHP 8.1+ avec une base SQLite de test :
`.env` de test avec `DbDriver=sqlite`, puis `php -S 127.0.0.1:4320 api/index.php`.

## Rapport d'activité (Excel et PDF)

Réglages → « Vos données » → « Rapport d'activité », ou le bouton « Exporter » du tableau de bord (gérant). Période au choix : jour, semaine (lundi → dimanche), mois, année, avec navigation vers les périodes passées.
- **Excel (.xlsx)** : un vrai classeur (exceljs) avec un onglet Résumé (chiffre d'affaires, tickets, panier moyen, remises, reçu, crédit, dépenses, solde, marge, annulations, paiements) puis ventes, articles, évolution, vendeurs, dépenses, crédits remboursés et dus, journées de vente, stock. Montants et dates sont de vrais nombres/dates, en-tête figé, filtres, totaux, mise en page A4 paysage.
- **PDF** (jsPDF) : synthèse, graphique, tableaux ; détail des tickets pour le jour et la semaine.
- Les chiffres sont calculés par `src/lib/donnees/rapport.js`, avec les mêmes règles que le tableau de bord et la fermeture de la journée (ventes annulées exclues, crédit ≠ argent reçu) ; `tests/rapport.test.mjs` et `tests/export-rapport.test.mjs` le vérifient. Sur téléphone, le fichier passe par la feuille de partage (WhatsApp, e-mail, Fichiers).

## Référencement : guides et modèles Excel

- `src/lib/guides.js` : les guides pratiques (FR + EN), un par entrée. Ajouter une entrée crée la page (`/guides/<slug>/`, `/en/guides/<slug>/`), le plan du site, les liens hreflang et les données structurées (Article, FAQ, fil d'Ariane).
- `scripts/modeles.mjs` : régénère les modèles Excel gratuits de `public/modeles/` (inventaire, suivi des ventes), liés depuis les guides.
- Après chaque changement : `npm run build && npm run seo` (titres ≤ 65 caractères avec « | Kaislo », descriptions 50–160, un seul h1, canonique, sitemap).

## Session et verrouillage (téléphone)

- La session reste ouverte (jeton valable 90 jours, renouvelé à chaque utilisation) ; l'application demande le stockage persistant au navigateur pour que ses données ne soient pas effacées.
- Après la première connexion par code PIN, Kaislo propose d'activer l'empreinte / Face ID (redemandé à chaque ouverture tant qu'il n'est pas activé). Une fois activé, l'application se verrouille à chaque réouverture et après 2 minutes en arrière-plan : empreinte / Face ID (vérifiés dans le téléphone, sans internet), ou code PIN en secours. Voir `src/components/app/VerrouApp.jsx` et `src/store/session.js`.
- Les lectures (GET) de l'API sont retentées une fois en cas de coupure réseau brève.

## Applications installées (PWA) : commerces, équipe Amorac, commerciaux

Trois manifestes, un par espace : `public/manifest.webmanifest` (`/app/`), `manifest-admin.webmanifest` (`/admin/`) et `manifest-commercial.webmanifest` (`/commercial/`), chacun avec son `id`, son `start_url` et son `scope`. Installer depuis `/admin/` ou `/commercial/` ouvre donc cette page, et non l'application des commerces. L'accueil du site (`/`, `/en/`), ouvert en mode application, renvoie vers le dernier espace utilisé (sinon `/app/`). La session de l'espace Amorac reste limitée à l'onglet/à l'ouverture (sécurité) : l'application affiche alors la connexion de l'équipe ; l'espace commercial garde la connexion 30 jours.

`src/lib/guides-pays.js` génère un guide par pays (15) à partir des données réelles du pays (devise, moyens de paiement, ville, commerces courants, prix), en français et en anglais : `/guides/gerer-son-commerce-<pays>/`, `/en/guides/running-a-business-in-<country>/`. Pas d'information juridique : ils renvoient vers les autorités locales.

## Métiers réglementés

Les métiers soumis à une réglementation propre (pharmacie…) ne sont plus proposés : ni à l'inscription (`TYPES_COMMERCE` dans `src/lib/donnees/modeles.js`, `TYPES_COMMERCE_OFFERTS` dans `api/lib/outils.php`), ni sur le site (pages, guides, textes). Les commerces déjà inscrits sous ce type (`TYPES_ANCIENS`) continuent de fonctionner avec la même formule de prix. Les anciennes adresses du site sont redirigées vers l'accueil ou les guides (`scripts/anciennes-adresses.mjs`, `.htaccess`).

## Vidéos marketing humoristiques (TikTok, Facebook Reels, WhatsApp)

`npm run build`, puis `npm run videos -- promo` : quatre vidéos verticales « le commerçant à l'ancienne contre le commerçant Kaislo » (le carnet de crédit qui disparaît, la caisse comptée pendant 2 heures, la photo floue pour le comptable, le face à face) avec la vraie application et le message clé « Kaislo fait les calculs à votre place. Votre entreprise tient dans votre poche. ». Ces vidéos sont destinées à la PUBLICITÉ, pas au site : elles ne vont jamais dans `public/videos/` (dossier publié avec le site) mais dans `outils/videos-pub/` (avec la voix, edge-tts : voir l'en-tête de `scripts/videos-demo.mjs`) ou `outils/videos-essai/` avec `--essai` (sans voix, musique et sous-titres seulement). Le dossier `outils/` n'est pas versionné. Les répliques sont dans `scripts/videos-demo.mjs`, section « VIDÉOS MARKETING ». Chaque vidéo existe en français (`promo-carnet-credit`, `promo-caisse-2h`, `promo-comptable`, `promo-face-a-face`) et en anglais (`promo-lost-notebook`, `promo-till-2h`, `promo-accountant`, `promo-head-to-head`) : l'application est alors tournée en anglais et la voix est britannique (`en-GB-SoniaNeural`). Les textes des deux langues sont dans l'objet `PROMO`.

## Va-et-vient entre le site et les tableaux de bord

Les espaces Amorac (`/admin/`) et commercial (`/commercial/`) ont un bouton « Voir le site » (menu « Plus » sur téléphone, bas du menu sur ordinateur, en-tête de l'espace commercial) qui ouvre l'accueil public (`/?site=1`) sans être renvoyé aussitôt dans son espace ; le souvenir dure le temps de l'onglet. Sur le site, « Mon espace » (en-tête) ramène au tableau de bord et remet la redirection automatique. Fonctionne aussi dans l'application installée. Logique : `src/lib/espace.js`.

## Suivi des inscriptions Google Ads

Pour savoir quelles publicités amènent de vrais commerces. **Tant que `GOOGLE_ADS_ID` est vide (`src/config.js`), rien n'est chargé et aucun bandeau n'apparaît.**

1. Google Ads → Outils → Mesure → Conversions → Nouvelle action de conversion → Site web. Catégorie « Inscription » ; saisissez une valeur de 0 ou une valeur estimée. Google affiche un identifiant `AW-1234567890` et une **étiquette de conversion** (par exemple `AbC-D_efG-h12345`).
2. Copiez-les dans `src/config.js` : `GOOGLE_ADS_ID` et `GOOGLE_ADS_INSCRIPTION` (ou donnez-les au build : `NEXT_PUBLIC_GOOGLE_ADS_ID`, `NEXT_PUBLIC_GOOGLE_ADS_INSCRIPTION`). Rebâtissez et déployez.
3. Un bandeau « Accepter / Refuser » apparaît alors aux visiteurs (jamais dans `/admin/` ni `/commercial/`). La balise Google (`gtag.js`) ne se charge **qu'après l'accord**, au repos, après le chargement de la page (pas d'effet sur la vitesse). Un refus est gardé (`kaislo-mesure`).
4. Quand quelqu'un crée son commerce (`inscrire()` dans `src/store/session.js`), `suivreInscription()` envoie la conversion et un événement `sign_up`. Aucune donnée de vente, de client ou de commerce n'est envoyée.
5. Vérifiez avec Google Tag Assistant (tagassistant.google.com) : visitez le site, acceptez, créez un commerce de test, et contrôlez que la conversion apparaît.

### Pixel Meta (Facebook et Instagram)

Le pixel Meta `2023668061621044` est branché sur **le même bandeau et le même accord** que Google Ads (`FACEBOOK_PIXEL_ID` dans `src/config.js`, ou `NEXT_PUBLIC_FACEBOOK_PIXEL_ID` au build ; vide = désactivé). Il n'est donc **pas collé tel quel dans le HTML** : le code de Facebook collé dans la page se chargerait avant l'accord du visiteur, ce que la page Confidentialité promet de ne pas faire.

- Le script `connect.facebook.net/en_US/fbevents.js` se charge au repos, **après l'accord**, jamais dans `/admin/` ni `/commercial/`.
- Événements envoyés : `PageView` (page vue) et `CompleteRegistration` (inscription d'un commerce). La détection automatique des boutons et des formulaires est coupée (`autoConfig` à `false`) : aucune donnée de commerce, de client ou de formulaire n'est transmise.
- La partie `<noscript>` du code Facebook (image de suivi pour les visiteurs sans JavaScript) n'est pas reprise : elle enverrait des données sans accord.
- La politique de sécurité (`public/.htaccess`) autorise `connect.facebook.net` et `www.facebook.com`.
- Dans Meta Events Manager, vérifiez avec l'extension « Meta Pixel Helper » : acceptez le bandeau, puis créez un commerce de test.

Fichiers : `src/lib/mesure.js` (logique), `src/components/site/BandeauMesure.jsx` (bandeau), `public/.htaccess` (la politique de sécurité autorise `googletagmanager.com` et les domaines de conversion Google), pages Cookies et Confidentialité (mises à jour automatiquement quand l'identifiant est rempli). Tests : `tests/mesure*.test.mjs`.

## Vitesse : images et cache

- **Images à la bonne taille** : `npm run images` (`scripts/images.mjs`) fabrique, pour chaque capture de `public/captures/` et chaque affiche de `public/videos/`, des versions réduites (`…-480`, `-800`, `-1200` ; `…-390`, `-600` pour les téléphones). Le site choisit la bonne selon l'écran (`srcset`, `src/lib/images-site.js`) : un téléphone télécharge environ 200 Ko d'images sur l'accueil au lieu d'environ 550 Ko. **À relancer après `npm run captures` ou `npm run videos`** (le test `tests/images-site.test.mjs` échoue s'il manque une version réduite).
- **Cache long** : les images et vidéos de `captures/`, `videos/`, `icons/` et `logo/` portent le numéro de la publication dans leur adresse (`?v=…`, `src/config.js` et `next.config.mjs`) ; `public/.htaccess` les fait garder 1 an par le navigateur. Une nouvelle image s'affiche tout de suite après une publication, puisque son adresse change. Les autres images (photos de la démo, image de partage, icônes du manifeste) sont gardées 30 jours ; les pages restent toujours à jour (`no-cache`).

## Vitesse : CSS et JavaScript

- **CSS bloquant** : après le build, `scripts/css-critique.mjs` (étape `postbuild`) place dans chaque page le CSS utile au premier écran et charge le fichier complet sans bloquer l'affichage.
- **JavaScript inutile** : le dictionnaire anglais (140 Ko) n'est plus téléchargé par les pages françaises. Il est livré par les pages `/en/` (`src/lib/i18n/charge-en.js`, importé par chaque page anglaise) et chargé à la demande dans l'application quand la langue est l'anglais. Une nouvelle page anglaise doit donc commencer par `import '@/lib/i18n/charge-en';`.

## Logo pour Google Ads

`npm run build` puis `npm run logos-ads` : crée dans `outils/logos-ads/` le logo carré 1200×1200 et paysage 1200×300 (PNG, fond blanc et transparent).

## Captures dans la devise du visiteur

Les captures du site existent en six devises : `nom.webp` (FCFA, par défaut), `nom-mad.webp`, `-gnf`, `-eur`, `-cad`, `-usd`. Le composant `ImageCapture` choisit la bonne version selon le pays du visiteur (même détection que les tarifs : pays choisi, puis adresse IP, fuseau horaire, langue). La page est écrite avec la version FCFA, remplacée sur l'appareil du visiteur.
`npm run build` puis `npm run captures` refait les 54 captures (chaque devise via `?pays=`), puis `npm run images` fabrique les versions réduites. Les vidéos de démonstration suivent la même règle (`demo-restaurant-eur.mp4`, affiches comprises) : `npm run videos -- --devise=EUR` (ou MAD, GNF, CAD, USD) refait les cinq vidéos du site dans cette devise, avec les montants saisis convertis et, hors FCFA, un paiement par carte à la place de Wave. Sans accès à la voix de Microsoft, `VOIX_MOTEUR=piper PIPER_MODELE=/chemin/fr_FR-siwis-medium.onnx` utilise la voix Piper (pip install piper-tts) ; les vidéos en FCFA d'origine gardent la voix Vivienne.

## Pages « avec redirection » dans Search Console

Ce motif est normal pour une ancienne adresse : Google n'indexe pas une page qui redirige, il indexe sa destination. À surveiller seulement si une adresse du **plan du site** ou d'un lien interne y figure (`npm run seo` vérifie que le plan du site ne contient aucune redirection).
- Anciennes adresses d'activité (`/caisse-restaurant/`… vers `/gestion-restaurant/`), `http://` vers `https://`, `www.` vers `kaislo.com`, `…hostingersite.com` vers `kaislo.com` : redirections 301 voulues (`public/.htaccess`).
- Pages retirées (pharmacie) : réponse « 410 Gone », sans redirection vers l'accueil (Google la rangerait parmi les pages avec redirection ou les soft 404) ; le fichier de secours `scripts/anciennes-adresses.mjs` est une page `noindex` sans redirection.
- Ancienne adresse `/videos/` : 301 vers `/tutoriels/`.

### Avis traduits
Chaque avis publié est traduit automatiquement en anglais par DeepL (ligne `CleDeepL=` dans le `.env` du serveur ; clé gratuite finissant par `:fx`), colonne `avis.texte_en` (base v33). L'équipe peut corriger la traduction dans Espace Kaislo → Avis. Le site l'affiche aux visiteurs en anglais ; sans traduction, le texte d'origine reste affiché. Un avis modifié par le gérant perd sa traduction (il repart en relecture).

### Boutiques par proximité (base v34)
Chaque boutique garde sa position (`boutiques.lat/lng`, envoyée par l'application avec le réglage de la boutique, issue de Compte → Informations → Localisation). `GET /api/public/boutiques?pays=XX&lat=..&lng=..` classe les boutiques de la plus proche à la plus lointaine et renvoie `distanceKm` (arrondi à 0,1 km) ; la position du visiteur sert au classement et n'est pas gardée ; la position exacte d'une boutique n'est jamais envoyée. Les boutiques sans position viennent après. Le lien public propre à chaque boutique n'est plus proposé dans l'application.
### Accueil par proximité
L'accueil (`/`, `/en/`) montre les produits et boutiques autour du client (`src/components/site/Decouverte.jsx`) : bouton « Autour de moi » (position arrondie, gardée dans l'appareil, envoyée en POST à `/api/public/boutiques`, non conservée), boutiques de la plus proche à la plus lointaine, une boutique s'ouvre dans la page (aucun lien propre). Deux boutons en haut : Vendeur (`/vendeurs/`, ancienne page d'accueil, avec tutoriels et guides) et Livreur (`/livreurs/`, intérêt par WhatsApp). Les anciens liens `/boutique/nom/`, `/boutique/?b=nom` et `/boutiques/` renvoient à l'accueil (`public/.htaccess`) ; restent le lien privé des grossistes (`?pro=`) et la démo. `sitemap-boutiques.xml` n'existe plus.

### Commande et livraison (préparé, non activé)
Le plan par lots, les données à ajouter, les règles à cadrer et la check-list d'activation sont dans `docs/chantier-livraison.md`. Interrupteur : ligne `LivraisonActive=oui` dans le `.env` du serveur (absente = coupé) ; `GET /api/livraison/etat` renvoie `{ actif }`, `src/lib/livraison.js` le lit côté application et site, et les routes du chantier appellent `exigerLivraison()` (404 tant que coupé). Rien de visible tant qu'il est coupé.

### Commande dans Kaislo, lot L1 (base v35, derrière `LivraisonActive`)
Retrait ou livraison, frais et minimum réglés par la boutique, total calculé par le serveur, suivi par clé au hasard gardée dans l'appareil du client (`GET /api/public/commande-suivi`). Détail dans `docs/chantier-livraison.md`.

### Saisie sécurisée
- **Majuscules et minuscules** (`api/lib/saisie.php`, `src/lib/donnees/saisie.js`, mêmes règles vérifiées ensemble par `tests/saisie.test.mjs`) : les noms de personnes deviennent « Prénom Nom » (particules en minuscules), les noms de commerce, de ville et de quartier ne sont corrigés que s'ils sont tout en minuscules, tout en majuscules ou mêlent un mot criard de 4 lettres ou plus (« épicerie AL BARAKA ») ; « iPhone Store » ou « SOS Dépannage » restent tels quels. Appliqué par le serveur à chaque enregistrement et dans l'application (clients, fournisseurs, formulaire d'inscription).
- **Numéros** : en plus du pays et de la longueur, refus des numéros visiblement faux (deux chiffres différents au plus, cinq fois le même chiffre de suite, suite de sept chiffres croissants ou décroissants, petit groupe répété) et, pour le Maroc, le Sénégal et la Côte d'Ivoire, des débuts de numéro qui n'existent pas (`debuts` dans `api/lib/pays.json`). Les autres pays ne contrôlent pas encore le début du numéro. Numéros de clients et de fournisseurs de l'application contrôlés aussi.
- **Villes** : liste déroulante des villes du pays (`villes` dans `pays.json`) et option « Autre ville… » avec saisie libre, partout où la ville se saisit.

**Compte client obligatoire** : pour commander dans Kaislo, le client a un compte (numéro + code à 6 chiffres), créé au moment de valider avec le panier conservé ; sans compte, `POST /api/public/commande` répond 401. Désactivation : `CompteClientObligatoire=non` dans le `.env` (les commandes par lien de gros et les démos ne sont pas concernées). Vérification du numéro par code (WhatsApp/SMS) : pas encore en place.

**Vérification du numéro par WhatsApp** (base v46) : à la création d'un compte client, un code à 6 chiffres part sur le WhatsApp du client (valable 10 minutes, 5 essais, 3 envois par numéro). Même mécanisme pour « Code oublié ». Mise en place :
1. WhatsApp Business (Meta) : les lignes `WhatsAppToken` et `WhatsAppNumeroId` du `.env` (déjà utilisées par les notifications aux commerçants) suffisent à l'activer ; `VerificationNumero=non` pour la couper. Sans ces lignes, aucune vérification n'est demandée.
2. Dans Meta Business → WhatsApp Manager → Modèles de message : créer un modèle de catégorie **Authentification**, langue **français**, nommé `kaislo_code` (ou un autre nom, alors `WhatsAppModeleCode=…` dans le `.env`), avec le bouton « Copier le code ». Le message n'est envoyé qu'une fois le modèle **approuvé** par Meta ; chaque envoi est facturé par Meta (catégorie authentification).
3. Test : `NotificationsMode=test` n'envoie rien et note le message dans la table `notifications`.

**Comptes livreurs du restaurant** (base v48) : le gérant donne un accès (numéro + mot de passe, mêmes règles que celui d'un gérant) à ses livreurs : application → Compte → **Mes livreurs**. Le livreur se connecte par l'écran unique de Kaislo (`POST /api/connexion` le reconnaît : `role: 'livreur'`) et arrive dans `/livreur/` : en service / hors service, courses à prendre (le premier qui accepte la reçoit : mise à jour atomique), courses en cours (la suite, récupérée / position / livrée avec le code du client, passe par la page de course existante `/livraison/?c=…`). Règle d'envoi au choix du restaurant (`boutiques.dispatch`) : `tous` (défaut : à l'acceptation de la commande, tous les livreurs en service sont alertés par notification Android native, canal « Courses à livrer ») ou `manuel` (aucune alerte automatique ; le livreur choisi par le restaurant est prévenu). Une commande « prête » alerte seulement le livreur désigné, ou tous s'il n'y en a pas. Retirer l'accès coupe la connexion, les sessions et les alertes. Code : `api/lib/livreurs-compte.php`, `src/components/site/EspaceLivreurCompte.jsx`, `src/components/app/feuilles/FeuillesLivreurs.jsx`.

**Passage automatique au réseau Kaislo et minutes restantes** (base v49) : si le restaurant renseigne un prix et un délai (Mes livreurs → « Si aucun de mes livreurs ne répond », `boutiques.reseau_prix` / `reseau_delai`, option `independants` requise), une commande alertée depuis plus de ce délai, toujours sans livreur, est proposée aux livreurs indépendants de Kaislo à ce prix (`escaladerVersReseau()` ; le gérant est prévenu). Pas de tâche planifiée : la vérification a lieu quand l'application du gérant, un livreur ou le client actualise son écran, une offre sans preneur au bout de 30 minutes est reproposée (trois propositions au plus par commande, base v50, `offre_n`), chaque passage étant une mise à jour atomique. Suivi (option `carte`) : carte OpenStreetMap (Leaflet, `CarteSuivi.jsx`) avec le livreur et le point de livraison ; l'adresse du client est localisée une seule fois par Nominatim (`Geocodage=non` pour l'éteindre ; un résultat à plus de 60 km de la boutique est écarté) ; minutes restantes = distance en ligne droite × 1,35 à `VitesseLivraisonKmh` (22 par défaut), donc une estimation, pas un itinéraire. Sans position fraîche (10 min) ou sans adresse localisée, la carte ou les minutes sont simplement absentes. La position en arrière-plan du livreur reste celle de la page de course (écran ouvert).
Pas encore : renvoi automatique de l'offre au réseau de livreurs Kaislo après un délai sans réponse ; suivi en direct sur carte avec temps restant (la position existante s'affiche déjà).

### Livraison par le commerçant, lot L2 (base v37, derrière `LivraisonActive`)
Livreurs (fiches), course à lien propre, code de remise donné par le client, statut « en route » : voir `docs/chantier-livraison.md`.

### Suivi du livreur sur carte, lot L3 (base v38, option `carte`)
Position du livreur envoyée pendant la course seulement, vue par le client sur une carte, effacée à la livraison : voir `docs/chantier-livraison.md`.

### Paiement en ligne, lot L4 (base v39, option `paiement`)
Prestataire de simulation « essai » pour tester sans argent ; interface `InterfacePasserelle` pour un vrai prestataire ; Kaislo ne touche jamais l'argent : voir `docs/chantier-livraison.md`.

### Livreurs indépendants, lot L5 (base v40, option `independants`)
Inscription sur `/livreurs/`, validation par l'équipe (espace Kaislo → Livreurs), espace personnel `/espace-livreur/?k=…`, offre de course du commerçant, acceptation par le premier livreur, commission fixée à la livraison (`CommissionLivreur`) : voir `docs/chantier-livraison.md`.

## Vente au poids et numéros de série / IMEI

- **Au poids** (`src/lib/donnees/poids.js`) : article en kg, g, litre ou mètre avec « Vendu au poids ». À la caisse : saisie du poids, lecture d'une balance USB/série (Web Serial, navigateurs compatibles) ou scan de l'étiquette EAN-13 de la balance (`2 PPPPP VVVVV C`, poids en grammes, « code balance » de l'article). La ligne garde `quantite = 1`, `poids`, `prixUnitaire = prix × poids` ; le stock retire `quantite × poids`. Pas de vente au poids en boutique en ligne.
- **Numéro de série / IMEI** (`src/lib/donnees/series.js`) : une ligne par appareil (`ligne.series`), numéro écrit sur le ticket, IMEI contrôlé (Luhn), numéro déjà vendu refusé, numéros reçus enregistrés à l'entrée de stock (`mouvement.series`), recherche par IMEI dans l'historique des ventes.

## Comptabilité, réapprovisionnement, planning, multi-boutiques

- **Comptabilité et TVA** (`src/lib/donnees/compta.js`, Réglages → Vos données) : TVA activable (`commerce.tva`), taux par défaut et par article ; prix TTC → HT/TVA par taux ; journaux des ventes, des achats et des dépenses, récapitulatif TVA collectée/déductible, export Excel et CSV. Les prix d'achat sont considérés TTC. Ce n'est pas une déclaration fiscale.
- **Réapprovisionnement** (`reappro.js`, Stock → Achats) : articles sous leur seuil, groupés par fournisseur (habituel ou dernier achat), bon de commande par WhatsApp ou copie, mémoire des commandes (`commandesFournisseurs`) jusqu'à l'arrivée de la marchandise. L'envoi n'est jamais automatique : le commerçant valide.
- **Planning** (`planning.js`, Mon compte → Planning) : créneaux par personne et par jour (`plannings`), écrits par le gérant, lus par l'équipe ; chevauchements refusés, services de nuit.
- **Multi-boutiques** : `GET /api/commerces/resume` (vue d'ensemble des commerces d'un gérant), affichée dans « Mes commerces ».

## Mot de passe du gérant, code PIN des vendeurs

Le gérant se connecte avec son numéro et un **mot de passe** (8 caractères au moins, une lettre et un chiffre ; règles communes `src/lib/mot-de-passe.js` et `erreurMotDePasseGerant()` dans `api/lib/outils.php`, comparées par un test). Les vendeurs gardent un **code PIN à 4 chiffres**. Le secret est haché (bcrypt) dans la même colonne `pin_hash` : aucune migration. Les gérants inscrits avant ce changement gardent leur PIN tant qu'ils n'ont pas choisi de mot de passe (Réglages → Équipe → leur nom) : la connexion et les confirmations (annulation, restauration, suppression, nouveau commerce) acceptent l'un ou l'autre. L'inscription accepte encore l'ancien champ `pin` (4 chiffres) pour les anciennes versions de l'application. Écran de connexion : « Gérant · mot de passe » / « Vendeur · code PIN ».

Changer son secret : Mon compte → « Changer mon mot de passe » (gérant) ou « Changer mon code PIN » (vendeur) → `POST /api/mon-secret { actuel, nouveau }` ; l'ancien est redemandé, les autres appareils de la personne sont déconnectés.


**Vendeurs avec mot de passe, pays au catalogue, soldes** : en ligne, un vendeur a un mot de passe (mêmes règles que le gérant, différent du sien) à la création (`POST /api/utilisateurs`, champ `motDePasse` ; un `pin` est refusé) et au changement (`POST /api/mon-secret`). Un pays saisi sous « Autre pays » par 3 commerces différents devient un choix proposé sous « Autre pays » (`GET /api/catalogue-ajoute` renvoie `pays`) ; il garde les règles d'« Autre pays » tant qu'il n'est pas ajouté à `api/lib/pays.json`. Restaurant à la commission : `GET /api/commissions` renvoie aussi `solde` (mois en cours : nombre de commandes accueil / direct et montant ; mois terminés non réglés) affiché sur l'accueil du gérant (`CarteDueKaislo.jsx`). Commercial : `totaux.encours` (part estimée du mois en cours, non encore due) à côté de « en attente » et « à payer » ; carte « Kaislo vous doit ».

**Mot de passe pour tout le monde** : le compte client (commande dans Kaislo) utilise lui aussi un mot de passe (8 caractères au moins, une lettre et un chiffre) à la création, à la connexion, au « mot de passe oublié » (code reçu sur WhatsApp) et à la suppression ; les champs de l'API sont `motDePasse` (l'ancien `code` est lu pour les anciennes versions de l'application). Les anciens comptes gardent leur code à 6 chiffres, qui se connecte toujours ; un nouveau compte ne peut plus en créer un. Gérant, vendeur (créé par le gérant), commercial et livreur : mot de passe ; le code PIN ne reste que pour les démonstrations et pour les anciens vendeurs, jusqu'à ce qu'ils choisissent un mot de passe.

**Prix de la livraison automatique** (base v52) : plus personne ne saisit de prix de livraison. Le prix est calculé comme chez Glovo : base + prix au km × distance (boutique → adresse du client, à vol d'oiseau × 1,35), entre un minimum et un maximum, avec un barème par devise (départ : 10 MAD + 1 MAD/km ; équivalents 600 FCFA + 60/km, 9 000 GNF + 900/km, 0,90 EUR + 0,09/km, 1,10 USD + 0,11/km, 1,50 CAD + 0,15/km), réglable dans l'espace Kaislo → **Livraison** (`GET/POST /api/admin/tarifs-livraison`). Le client voit le prix dès qu'il a saisi son adresse (`POST /api/public/livraison/devis`), et la commande donne exactement le même prix. Les adresses sont localisées par OpenStreetMap (Nominatim) une seule fois (table `geocodes`) ; sans adresse localisable, le prix est celui d'une course de 3 km ; une adresse à plus de 60 km de la boutique est ignorée. La course proposée au réseau Kaislo (à la main ou après le délai réglé dans Mes livreurs) est au prix de la livraison. L'ancien champ « frais de livraison » du commerçant et le « prix de la course » ne sont plus utilisés. Code : `api/lib/livraison-tarif.php`.