<?php
// ------------------------------------------------------------
// API KAISLO (PHP simple, sans framework) — point d'entrée unique.
// Toutes les adresses /api/... arrivent ici (voir api/.htaccess).
//
//   GET  /api/sante         l'API et la base répondent-elles ?
//   POST /api/inscription   créer un commerce et son gérant
//   POST /api/connexion     se connecter avec téléphone + code PIN
//   GET  /api/moi           utilisateur et commerce connectés
//   POST /api/deconnexion   déconnecter cet appareil
//   GET  /api/mes-commerces · POST /api/changer-commerce · POST /api/ajouter-commerce   plusieurs commerces pour un gérant (voir lib/commerces.php)
//   GET|POST /api/donnees   synchronisation des caisses (voir lib/donnees.php)
//   POST /api/utilisateurs  vendeurs (gérant) · POST /api/verifier-gerant (annulation)
//   POST /api/biometrie/... empreinte / Face ID (voir lib/biometrie.php)
//   GET|POST /api/messages  messagerie avec l'équipe Kaislo (voir lib/messages.php)
//   GET|POST /api/public/chat, /api/chats…  discussion client ↔ commerçant (voir lib/chat.php)
//   POST /api/contact       message d'un visiteur du site (voir lib/contact.php)
//   GET /api/public/client/points, POST …/points/convertir   points d'invitation des clients (voir lib/points.php)
//   GET /api/parrainage     parrainage entre commerçants : code, filleuls, mois gagnés (voir lib/parrainage.php)
//   GET/POST /api/avis      avis des gérants sur Kaislo, publiés après validation (voir lib/avis.php)
//   POST /api/abonnement/activer   activation provisoire de l'abonnement, à payer sous quelques jours (voir lib/activation.php)
//   GET/POST /api/sauvegardes[/restaurer]   copies datées des données d'un commerce en ligne (voir lib/sauvegardes.php)
//   GET/POST /api/admin/push[/abonner|/desabonner]   alertes de l'équipe sur ses appareils (voir lib/alertes-equipe.php)
//   GET /api/factures, GET /api/admin/factures, POST /api/admin/avoir   factures et factures d'avoir d'abonnement émises par Amorac (voir lib/facturation.php)
//   GET /api/admin/activite   journal d'activité de l'équipe : inscriptions, premières commandes, avis… (voir lib/alertes-equipe.php)
//   GET /api/admin/marketing   tableau de bord marketing : commerces actifs par ville, commandes, conversion des essais (voir lib/marketing.php)
//   GET/POST /api/admin/retours   carnet des retours utilisateurs de l'équipe Kaislo (voir lib/retours.php)
//   GET  /api/tarifs        formules et règles en vigueur (voir lib/tarifs.php)
//   GET  /api/pays          pays du visiteur d'après son adresse IP (voir lib/pays.php)
//   /api/notifications      notifications au commerçant : résumé du soir, nouvelles commandes (voir lib/notifications.php)
//   /api/commercial/...     espace des commerciaux Kaislo (voir lib/commerciaux.php)
//   GET  /api/admin/export-base   copie complète de la base, gzip (voir lib/export-base.php)
//   /api/admin/...          espace Kaislo : commerces, abonnements, offres, équipe (voir lib/admin.php)
//
// Réponses en JSON : { ok: true, ... } ou { ok: false, erreur: "message" }.
// PHP 8.1 minimum (à choisir dans hPanel → Avancé → Configuration PHP).
// ------------------------------------------------------------
declare(strict_types=1);

require __DIR__ . '/lib/config.php';
require __DIR__ . '/lib/base.php';
require __DIR__ . '/lib/outils.php';
require __DIR__ . '/lib/telephone.php';
require __DIR__ . '/lib/donnees.php';
require __DIR__ . '/lib/equipe.php';
require __DIR__ . '/lib/biometrie.php';
require __DIR__ . '/lib/messages.php';
require __DIR__ . '/lib/admin.php';
require __DIR__ . '/lib/assistant.php';
require __DIR__ . '/lib/contact.php';
require __DIR__ . '/lib/avis.php';
require __DIR__ . '/lib/retours.php';
require __DIR__ . '/lib/facturation.php';
require __DIR__ . '/lib/alertes-equipe.php';
require __DIR__ . '/lib/integrite.php';
require __DIR__ . '/lib/visites.php';
require __DIR__ . '/lib/a-la-une.php';
require __DIR__ . '/lib/profil.php';
require __DIR__ . '/lib/sauvegardes.php';
require __DIR__ . '/lib/activation.php';
require __DIR__ . '/lib/rappels.php';
require __DIR__ . '/lib/suppression.php';
require __DIR__ . '/lib/defi.php';
require __DIR__ . '/lib/parrainage.php';
require __DIR__ . '/lib/points.php';
require __DIR__ . '/lib/export-base.php';
require __DIR__ . '/lib/admin-2fa.php';
require __DIR__ . '/lib/diagnostic-notifications.php';
require __DIR__ . '/lib/tarifs.php';
require __DIR__ . '/lib/pays.php';
require __DIR__ . '/lib/android.php';
require __DIR__ . '/lib/catalogue.php';
require __DIR__ . '/lib/verification-telephone.php';
require __DIR__ . '/lib/push-natif.php';
require __DIR__ . '/lib/livreurs-compte.php';
require __DIR__ . '/lib/commerciaux.php';
require __DIR__ . '/lib/commerces.php';
require __DIR__ . '/lib/boutique.php';
require __DIR__ . '/lib/notifications.php';
require __DIR__ . '/lib/push.php';
require __DIR__ . '/lib/chat.php';
require __DIR__ . '/lib/boutique-page.php';
require __DIR__ . '/lib/virement.php';
require __DIR__ . '/lib/livraison.php';
require __DIR__ . '/lib/livraison-tarif.php';
require __DIR__ . '/lib/admin-utilisateurs.php';
require __DIR__ . '/lib/stories.php';
require __DIR__ . '/lib/avis-kaislo.php';
require __DIR__ . '/lib/marketing.php';
require __DIR__ . '/lib/livreurs-independants.php';
require __DIR__ . '/lib/evaluations.php';
require __DIR__ . '/lib/commissions.php';
require __DIR__ . '/lib/compte-client.php';
require __DIR__ . '/lib/decouvrir.php';
require __DIR__ . '/lib/coupons.php';
require __DIR__ . '/lib/mcp.php';
require __DIR__ . '/lib/paiement-ligne.php';
require __DIR__ . '/lib/paiement-flutterwave.php';

ini_set('display_errors', '0'); // jamais de détail technique affiché au visiteur
header_remove('X-Powered-By'); // ne dit pas aux curieux quelle version de PHP tourne
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');

// Chemin demandé, sans le préfixe /api (fonctionne aussi dans un sous-dossier)
$chemin = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$chemin = '/' . trim((string) preg_replace('#^.*?/api(?=/|$)#', '', $chemin), '/');
$methode = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($methode === 'HEAD') $methode = 'GET'; // les aperçus de liens (WhatsApp, réseaux sociaux) testent souvent avec HEAD : même réponse que GET, sans le corps (le serveur le retire)
// Pages réécrites par .htaccess (/boutique/nom/, /sitemap-boutiques.xml) : l'adresse demandée reste celle du visiteur, la page est choisie ici
$chemin = ['accueil' => '/page-accueil', 'boutique' => '/page-boutique', 'plan-boutiques' => '/plan-boutiques', 'decouvrir' => '/page-decouvrir', 'plan-decouvrir' => '/plan-decouvrir', 'purge-cache' => '/purge-cache'][(string) ($_GET['kaislo-page'] ?? '')] ?? $chemin;

try {
    $route = "$methode $chemin";
    if (in_array($route, DEFI_ROUTES, true)) verifierDefi(entree()); // défi anti-robot résolu par l'application (lib/defi.php)
    match ($route) {
        'GET /page-accueil' => routePageAccueil(),
        'GET /sante', 'GET /' => routeSante(),
        'GET /defi' => routeDefi(),
        'POST /inscription' => routeInscription(),
        'POST /connexion' => routeConnexion(),
        'GET /moi' => routeMoi(),
        'POST /moi/profil' => routeMoiProfil(),
        'POST /deconnexion' => routeDeconnexion(),
        'GET /mes-commerces' => routeMesCommerces(),
        'GET /factures' => routeFacturesCommerce(),
        'POST /abonnement/activer' => routeActiverAbonnement(),
        'POST /compte/supprimer' => routeCompteSupprimer(),
        'POST /compte/supprimer/annuler' => routeCompteSupprimerAnnuler(),
        'GET /sauvegardes' => routeSauvegardesLire(),
        'POST /sauvegardes' => routeSauvegardesCreer(),
        'POST /sauvegardes/restaurer' => routeSauvegardesRestaurer(),
        'GET /commerces/resume' => routeCommercesResume(),
        'POST /changer-commerce' => routeChangerCommerce(),
        'POST /ajouter-commerce' => routeAjouterCommerce(),
        'GET /admin/catalogue' => routeAdminCatalogue(),
        'GET /donnees' => routeDonneesLire(),
        'POST /donnees' => routeDonneesEcrire(),
        'POST /utilisateurs' => routeUtilisateur(),
        'POST /verifier-gerant' => routeVerifierGerant(),
        'POST /mon-secret' => routeMonSecret(),
        'POST /biometrie/defi' => routeBiometrieDefi(),
        'POST /biometrie/enregistrer' => routeBiometrieEnregistrer(),
        'POST /biometrie/connexion' => routeBiometrieConnexion(),
        'GET /messages' => routeMessagesLire(),
        'POST /messages' => routeMessagesEcrire(),
        'POST /contact' => routeContact(),
        'GET /parrainage' => routeParrainage(),
        'GET /livraison/etat' => routeLivraisonEtat(),
        'POST /mcp' => routeMcp(),
        'GET /mcp', 'OPTIONS /mcp' => routeMcpAutres(),
        'GET /coupons' => routeCouponsLire(),
        'POST /coupons' => routeCouponsEcrire(),
        'GET /boutique' => routeBoutiqueLire(),
        'POST /boutique' => routeBoutiqueEnregistrer(),
        'GET /commandes-en-ligne' => routeCommandesEnLigneLire(),
        'POST /commandes-en-ligne' => routeCommandesEnLigneStatut(),
        'POST /commandes-en-ligne/assigner' => routeCommandeAssigner(),
        'GET /livreurs' => routeLivreursLire(),
        'POST /commandes-en-ligne/rembourser' => routeCommandeRembourser(),
        'GET /paiements-en-ligne' => routePaiementsEnLigne(),
        'POST /livreurs' => routeLivreursEcrire(),
        'GET /commissions' => routeCommissions(),
        'POST /public/visite' => routeVisiteEnregistrer(),
        'POST /public/client/inscription' => routeClientInscription(),
        'POST /public/client/connexion' => routeClientConnexion(),
        'POST /public/client/verifier' => routeClientVerifier(),
        'POST /public/client/reinitialiser' => routeClientReinitialiser(),
        'GET /public/client/moi' => routeClientMoi(),
        'GET /public/client/points' => routeClientPoints(),
        'POST /public/client/points/convertir' => routeClientPointsConvertir(),
        'POST /public/client/profil' => routeClientProfil(),
        'POST /public/client/role' => routeClientRole(),
        'POST /public/livraison/devis' => routeLivraisonDevis(),
        'GET /admin/tarifs-livraison' => routeAdminTarifsLivraison(),
        'POST /admin/tarifs-livraison' => routeAdminTarifsLivraisonEcrire(),
        'POST /public/client/rattacher' => routeClientRattacher(),
        'GET /public/client/commandes' => routeClientCommandes(),
        'POST /public/client/deconnexion' => routeClientDeconnexion(),
        'POST /public/client/supprimer' => routeClientSupprimer(),
        'POST /commandes-en-ligne/offrir' => routeCommandeOffrir(),
        'POST /public/livreur/inscription' => routeLivreurInscription(),
        'GET /public/livreur' => routeLivreurLire(),
        'POST /public/livreur/etat' => routeLivreurEtat(),
        'POST /public/livreur/accepter' => routeLivreurAccepter(),
        'GET /android' => routeAndroid(),
        'GET /catalogue-ajoute' => routeCatalogueAjoute(),
        'GET /public/boutique' => routeBoutiquePublique(),
        'GET /page-boutique' => routePageBoutique(),
        'GET /plan-boutiques' => routePlanBoutiques(),
        'GET /page-decouvrir' => routePageDecouvrir(),
        'GET /plan-decouvrir' => routePlanDecouvrir(),
        'GET /public/chat' => routeChatPublicLire(),
        'POST /public/chat' => routeChatPublicEcrire(),
        'GET /chats' => routeChatsListe(),
        'GET /chats/messages' => routeChatsLire(),
        'POST /chats/messages' => routeChatsEcrire(),
        'POST /chats/bloquer' => routeChatsBloquer(),
        'GET /public/boutiques' => routeBoutiquesAnnuaire(),
        'POST /public/boutiques' => routeBoutiquesAnnuaire(), // même liste ; la position du visiteur voyage dans le corps (pas dans l'adresse, donc pas dans les journaux du serveur)
        'GET /public/boutique-image' => routeBoutiqueImage(),
        'GET /public/story-media' => routeStoryMedia(),
        'POST /public/story-vue' => routeStoryVue(),
        'GET /avis-kaislo' => routeAvisKaisloLire(),
        'POST /avis-kaislo' => routeAvisKaisloEcrire(),
        'GET /admin/avis-kaislo' => routeAdminAvisKaislo(),
        'GET /admin/marketing' => routeAdminMarketing(),
        'GET /admin/activite' => routeAdminActivite(),
        'GET /admin/integrite' => routeAdminIntegrite(),
        'GET /admin/export-base' => routeAdminExportBase(),
        'GET /admin/diagnostic-notifications' => routeAdminDiagnosticNotifications(),
        'POST /admin/diagnostic-notifications/tester' => routeAdminDiagnosticTester(),
        'GET /admin/visites' => routeAdminVisites(),
        'GET /admin/a-la-une' => routeAdminUneLire(),
        'POST /admin/a-la-une' => routeAdminUneAgir(),
        'POST /admin/visites/reglage' => routeAdminVisitesReglage(),
        'GET /stories' => routeStoriesLire(),
        'POST /stories' => routeStoriesEcrire(),
        'POST /public/commande' => routeCommandePublique(),
        'GET /public/coupon' => routeCouponVerifier(),
        'GET /public/commande-suivi' => routeCommandeSuivi(),
        'GET /public/commande-suivi/recommander' => routeCommandeRecommander(),
        'GET /public/course' => routeCourseLire(),
        'POST /public/course/statut' => routeCourseStatut(),
        'POST /public/course/position' => routeCoursePosition(),
        'POST /public/commande-suivi/notifier' => routeSuiviNotifier(),
        'POST /public/commande-suivi/evaluer-articles' => routeSuiviEvaluerArticles(),
        'POST /public/commande-suivi/evaluer' => routeSuiviEvaluer(),
        'POST /public/commande-suivi/payer' => routeSuiviPayer(),
        'POST /paiement/notification' => routePaiementNotification(),
        'POST /paiement/flutterwave' => routePaiementFlutterwave(),
        'GET /public/paiement-essai' => routePaiementEssai(),
        'GET /notifications' => routeNotificationsEtat(),
        'POST /push/abonner' => routePushAbonner(),
        'POST /push/natif/enregistrer' => routePushNatifEnregistrer(),
        'POST /livreurs/reglage' => routeLivreursReglage(),
        'GET /livreur/moi' => routeCompteLivreurMoi(),
        'POST /livreur/profil' => routeLivreurProfil(),
        'POST /livreur/service' => routeCompteLivreurService(),
        'POST /livreur/accepter' => routeCompteLivreurAccepter(),
        'POST /livreur/push-natif' => routeCompteLivreurPushNatif(),
        'POST /admin/push-natif' => routeAdminPushNatif(),
        'POST /commercial/push-natif' => routeCommercialPushNatif(),
        'POST /livreur/deconnexion' => routeCompteLivreurDeconnexion(),
        'POST /push/natif/retirer' => routePushNatifRetirer(),
        'POST /public/client/push-natif' => routeClientPushNatif(),
        'POST /push/desabonner' => routePushDesabonner(),
        'POST /push/message' => routePushMessage(),
        'POST /notifications/tester' => routeNotificationsTester(),
        'POST /notifications/stock-bas' => routeNotificationsStockBas(),
        'GET /cron/notifications', 'POST /cron/notifications' => routeCronNotifications(),
        'GET /purge-cache' => routePurgeCache(),
        'GET /a-la-une' => routeUneLire(),
        'POST /a-la-une/activer' => routeUneActiver(),
        'GET /avis' => routeAvisPublics(),
        'GET /mon-avis' => routeMonAvis(),
        'POST /avis' => routeAvisEnvoyer(),
        'GET /admin/points' => routeAdminPoints(),
        'POST /admin/points/regler' => routeAdminPointsRegler(),
        'GET /admin/commissions-commandes' => routeAdminCommissionsCommandes(),
        'POST /admin/commissions-commandes' => routeAdminCommissionsCommandesAgir(),
        'GET /admin/clients' => routeAdminClients(),
        'POST /admin/clients' => routeAdminClientSupprimer(),
        'GET /admin/livreurs' => routeAdminLivreurs(),
        'POST /admin/livreurs' => routeAdminLivreurAgir(),
        'GET /admin/avis' => routeAdminAvis(),
        'POST /admin/avis' => routeAdminAvisModerer(),
        'GET /admin/factures' => routeAdminFactures(),
        'POST /admin/avoir' => routeAdminCreerAvoir(),
        'GET /admin/push' => routeAdminPushEtat(),
        'POST /admin/push/abonner' => routeAdminPushAbonner(),
        'POST /admin/push/desabonner' => routeAdminPushDesabonner(),
        'GET /admin/retours' => routeAdminRetoursLire(),
        'POST /admin/retours' => routeAdminRetoursEcrire(),
        'GET /admin/contacts' => routeAdminContacts(),
        'POST /admin/contact' => routeAdminContact(),
        'GET /admin/etat' => routeAdminEtat(),
        'POST /admin/installer' => routeAdminInstaller(),
        'POST /admin/connexion' => routeAdminConnexion(),
        'POST /admin/connexion/code' => routeAdminConnexionCode(),
        'POST /admin/2fa/preparer' => routeAdmin2faPreparer(),
        'POST /admin/2fa/activer' => routeAdmin2faActiver(),
        'POST /admin/2fa/desactiver' => routeAdmin2faDesactiver(),
        'POST /admin/2fa/codes' => routeAdmin2faCodes(),
        'GET /admin/utilisateurs' => routeAdminUtilisateurs(),
        'POST /admin/utilisateurs' => routeAdminUtilisateursAgir(),
        'GET /admin/demandes-role' => routeAdminDemandesRole(),
        'POST /admin/demandes-role' => routeAdminDemandesRoleAgir(),
        'GET /admin/suggestions' => routeAdminSuggestions(),
        'POST /admin/suggestions' => routeAdminSuggestionsAgir(),
        'POST /admin/deconnexion' => routeAdminDeconnexion(),
        'GET /admin/moi' => routeAdminMoi(),
        'POST /admin/profil' => routeAdminProfil(),
        'GET /admin/commerces' => routeAdminCommerces(),
        'GET /admin/commerce' => routeAdminCommerce(),
        'POST /admin/commerce' => routeAdminActionCommerce(),
        'POST /admin/paiement' => routeAdminPaiement(),
        'POST /admin/paiement-groupe' => routeAdminPaiementGroupe(),
        'POST /admin/tarifs' => routeAdminTarifs(),
        'GET /admin/paiements-mobiles' => routeAdminMoyensMobilesLire(),
        'POST /admin/paiements-mobiles' => routeAdminMoyensMobilesEnregistrer(),
        'GET /admin/virement' => routeAdminVirementLire(),
        'POST /admin/virement' => routeAdminVirementEnregistrer(),
        'GET /paiement-virement' => routePaiementVirement(),
        'GET /admin/commerciaux' => routeAdminCommerciaux(),
        'GET /admin/commercial' => routeAdminCommercial(),
        'POST /admin/commercial' => routeAdminCommercialEnregistrer(),
        'POST /admin/commissions' => routeAdminCommissions(),
        'POST /admin/programme' => routeAdminProgramme(),
        'GET /tarifs' => routeTarifs(),
        'GET /pays' => routePays(),
        'POST /commercial/inscription' => routeCommercialInscription(),
        'POST /admin/commercial-validation' => routeAdminCommercialValidation(),
        'POST /admin/commercial-contrat' => routeAdminCommercialContrat(),
        'POST /commercial/contrat-accepter' => routeCommercialContratAccepter(),
        'POST /commercial/connexion' => routeCommercialConnexion(),
        'GET /commercial/moi' => routeCommercialMoi(),
        'POST /commercial/profil' => routeCommercialProfil(),
        'POST /commercial/pin' => routeCommercialPin(),
        'POST /commercial/deconnexion' => routeCommercialDeconnexion(),
        'GET /admin/equipe' => routeAdminEquipe(),
        'POST /admin/equipe' => routeAdminEquipeEnregistrer(),
        'GET /admin/conversations' => routeAdminConversations(),
        'GET /admin/messages' => routeAdminMessagesLire(),
        'POST /admin/messages' => routeAdminMessagesEcrire(),
        default => throw new ErreurApi('Adresse inconnue', 404),
    };
} catch (ErreurApi $e) {
    repondre(['ok' => false, 'erreur' => $e->getMessage()], $e->statut);
} catch (Throwable $e) {
    // Détail dans le journal d'erreurs du serveur seulement
    error_log('[Kaislo API] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    // Numéro d'erreur MySQL (sans aucun détail de connexion) : permet de savoir si c'est la connexion (1045, 1049, 2002…), une table ou une colonne
    // manquante (1146, 1054 : migration incomplète) ou une saturation (1040, 1203) sans ouvrir le journal d'erreurs du serveur
    $codeMysql = $e instanceof PDOException ? (int) ($e->errorInfo[1] ?? 0) : 0;
    $message = $e instanceof PDOException ? 'Base de données indisponible, réessayez dans un instant' . ($codeMysql ? ' (code ' . $codeMysql . ')' : '') : 'Erreur du serveur, réessayez dans un instant';
    repondre(['ok' => false, 'erreur' => $message] + ($codeMysql ? ['codeMysql' => $codeMysql] : []), 500);
}

// Explique pourquoi la base ne répond (sans jamais montrer d'identifiant ni de mot de passe) : aide à la mise en route
function diagnostiquerBase(array $c, PDOException $e): never
{
    error_log('[Kaislo API] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    $code = (int) ($e->errorInfo[1] ?? 0);
    $manquantes = [];
    if ($c['driver'] === 'mysql') {
        foreach (['base' => 'Db', 'utilisateur' => 'User', 'motDePasse' => 'Password'] as $cle => $nom) if ($c[$cle] === '') $manquantes[] = $nom;
    }
    if ($manquantes) {
        $diagnostic = 'Clé(s) vide(s) ou absente(s) dans le .env : ' . implode(', ', $manquantes);
    } elseif (str_contains($e->getMessage(), 'could not find driver')) {
        $diagnostic = 'L’extension PHP MySQL (pdo_mysql) n’est pas activée : hPanel → Avancé → Configuration PHP → Extensions';
    } else {
        $diagnostic = match ($code) {
            1045 => 'Utilisateur ou mot de passe MySQL refusé : vérifiez User et Password du .env (noms exacts, avec le préfixe de Hostinger)',
            1044 => 'Cet utilisateur n’a pas accès à cette base : dans hPanel, rattachez l’utilisateur à la base',
            1049 => 'Base de données inconnue : vérifiez la clé Db du .env (nom exact, avec le préfixe de Hostinger)',
            2002, 2006 => 'Serveur MySQL injoignable : essayez DbHost=127.0.0.1 dans le .env, ou l’hôte indiqué dans hPanel → Bases de données',
            default => 'Connexion à la base impossible : détail dans le journal d’erreurs PHP (ligne « [Kaislo API] »)',
        };
    }
    repondre(['ok' => false, 'erreur' => 'Base de données indisponible', 'diagnostic' => $diagnostic, 'codeMysql' => $code ?: null], 500);
}

// ---------- GET /api/sante ----------
function routeSante(): never
{
    $c = config();
    if (!$c['trouve']) throw new ErreurApi('Fichier .env introuvable sur le serveur', 500);
    try {
        base(); // connexion + création des tables si besoin
    } catch (PDOException $e) {
        diagnostiquerBase($c, $e);
    }
    $version = (int) requete('SELECT MAX(version) AS v FROM kaislo_version')->fetch()['v'];
    $repere = @json_decode((string) @file_get_contents(dirname(__DIR__) . '/version.json'), true); // écrit à chaque publication du site
    repondre(['ok' => true, 'service' => 'Kaislo API', 'base' => $c['driver'], 'versionBase' => $version, 'versionSite' => $repere['version'] ?? null, 'firebase' => firebaseEtat(), 'integrite' => etatIntegrite()['etat'], 'heure' => maintenant()]);
}

// ---------- POST /api/inscription ----------
// { commerce: { nom, type, pays, ville, quartier, telephone }, gerant: { nom, telephone, pin }, codeParrain, conditionsAcceptees: true, appareil }
function routeInscription(): never
{
    $e = entree();
    $commerce = is_array($e['commerce'] ?? null) ? $e['commerce'] : [];
    $gerant = is_array($e['gerant'] ?? null) ? $e['gerant'] : [];

    // Limite les inscriptions en série depuis une même adresse
    $cleIp = 'inscription:' . adresseIp();
    verifierBlocage($cleIp);

    $nom = texte($commerce, 'nom', 'le nom du commerce', true, 120, 'commerce');
    $type = (string) ($commerce['type'] ?? '');
    if (!in_array($type, TYPES_COMMERCE_OFFERTS, true)) throw new ErreurApi('Type de commerce inconnu');
    $pays = strtoupper((string) ($commerce['pays'] ?? ''));
    if (!isset(PAYS[$pays])) throw new ErreurApi('Pays non pris en charge');
    [$typePrecis, $paysPrecis] = saisiesLibresDuFormulaire($commerce, $type, $pays); // « Autre commerce » / « Autre pays » : saisie libre
    $ville = texte($commerce, 'ville', 'la ville', true, 120, 'lieu');
    controlerVillePays($ville, $pays); // pas « Abidjan » pour le Maroc
    $quartier = texte($commerce, 'quartier', 'le quartier', true, 120, 'lieu');
    // Numéros obligatoires, au format international du pays, uniques dans tout Kaislo
    $numCommerce = telephoneValide(texte($commerce, 'telephone', 'le téléphone du commerce', true, 40), $pays, 'téléphone du commerce');
    $nomGerant = texte($gerant, 'nom', 'votre nom', true, 120, 'personne');
    $numGerant = telephoneValide(texte($gerant, 'telephone', 'votre numéro de téléphone', true, 40), $pays, 'votre numéro');
    $cle = $numGerant['cle'];
    $telGerant = $numGerant['affichage'];
    // Le gérant choisit un mot de passe. Ancien champ « pin » (4 chiffres) : encore accepté pour les anciennes versions de l'application.
    $pin = (string) ($gerant['motDePasse'] ?? '');
    if ($pin !== '') {
        if ($err = erreurMotDePasseGerant($pin)) throw new ErreurApi($err);
    } else {
        $pin = (string) ($gerant['pin'] ?? '');
        if (!preg_match('/^\d{4}$/', $pin)) throw new ErreurApi('Choisissez un mot de passe d’au moins 8 caractères (une lettre et un chiffre au moins)');
    }
    if (($e['conditionsAcceptees'] ?? false) !== true) throw new ErreurApi('Merci d’accepter les conditions d’utilisation');
    $avisRestaurationLe = controlerRestauration($pays, $type, $e); // pays aux règles particulières pour les restaurants : confirmation obligatoire
    // Code parrain (facultatif) : celui d'un commercial Kaislo, ou le code de parrainage d'un autre commerçant (« P » + 6 chiffres)
    $codeSaisi = codeParrainPropre((string) ($e['codeParrain'] ?? ''));
    $inviteurClient = estCodeInvitationClient($codeSaisi) ? clientInviteurDeCommerce($codeSaisi, $cle) : null; // code d'invitation d'un client (« K » + 6 chiffres) : points pour lui
    $parrainCommerce = !$inviteurClient && estCodeParrainageCommerce($codeSaisi) ? commerceParCodeParrainage($codeSaisi) : null;
    $commercial = $parrainCommerce || $inviteurClient ? null : commercialParCode($codeSaisi);
    if ($parrainCommerce && in_array($cle, clesGerantsDuCommerce($parrainCommerce['id']), true)) {
        throw new ErreurApi('Ce code est celui de votre propre commerce : il est fait pour parrainer un autre commerçant.');
    }

    if (numeroPrisAilleurs($cle, null)) {
        noterEchec($cleIp, 20);
        throw new ErreurApi('Votre numéro est déjà utilisé par un compte Kaislo. Connectez-vous plutôt.', 409);
    }
    // Le numéro du commerce peut être celui du gérant, mais pas celui d'un autre compte ou commerce
    if ($numCommerce['cle'] !== $cle && numeroPrisAilleurs($numCommerce['cle'], null)) {
        noterEchec($cleIp, 20);
        throw new ErreurApi('Le numéro du commerce est déjà utilisé par un autre compte Kaislo.', 409);
    }

    $pdo = base();
    $pdo->beginTransaction();
    try {
        // Code du commerce : 6 chiffres, unique
        do { $code = (string) random_int(100000, 999999); } while (requete('SELECT 1 FROM commerces WHERE code = ?', [$code])->fetch());
        $idCommerce = nouvelId('com');
        // Le filleul d'un commerçant reçoit des jours d'essai en plus
        $joursEssai = DUREE_ESSAI_JOURS + ($parrainCommerce ? JOURS_BONUS_FILLEUL : 0);
        requete('INSERT INTO commerces (id, code, nom, type, pays, devise, ville, quartier, telephone, cle_telephone, offre, statut, essai_fin, periode_fin, conditions_acceptees_le, cree_le, modifie_le, commercial_id, fondateur, parrain_commerce_id, jours_offerts)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)', [
            $idCommerce, $code, $nom, $type, $pays, PAYS[$pays], $ville, $quartier, $numCommerce['affichage'], $numCommerce['cle'],
            'essai', 'essai', maintenant($joursEssai * 86400), null, maintenant(), maintenant(), maintenant(), $commercial['id'] ?? null, $parrainCommerce['id'] ?? null, $parrainCommerce ? JOURS_BONUS_FILLEUL : 0,
        ]);
        requete('UPDATE commerces SET modele_tarif = ? WHERE id = ?', [modeleNouveauCommerce($type), $idCommerce]);
        if ($inviteurClient) requete('UPDATE commerces SET invite_client_id = ? WHERE id = ?', [$inviteurClient['id'], $idCommerce]);
        $origine = origineInscription($e['origine'] ?? null); // d'où venait le visiteur (publicité, réseau…), mesure anonyme
        if ($origine) requete('UPDATE commerces SET origine_source = ?, origine_pub = ?, origine_campagne = ? WHERE id = ?', [$origine[0], $origine[1] ? 1 : 0, $origine[2], $idCommerce]);
        if ($avisRestaurationLe) requete('UPDATE commerces SET avis_restauration_le = ? WHERE id = ?', [$avisRestaurationLe, $idCommerce]);
        $utilisateur = [
            'id' => nouvelId('u'), 'commerce_id' => $idCommerce, 'nom' => $nomGerant, 'telephone' => $telGerant,
            'cle_telephone' => $cle, 'role' => 'gerant', 'actif' => 1, 'peut_gerer_produits' => 1, 'peut_faire_remises' => 1,
        ];
        requete('INSERT INTO utilisateurs (id, commerce_id, nom, telephone, cle_telephone, pin_hash, role, actif, peut_gerer_produits, peut_faire_remises, cree_le, modifie_le)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 1, ?, ?)', [
            $utilisateur['id'], $idCommerce, $nomGerant, $telGerant, $cle, password_hash($pin, PASSWORD_DEFAULT), 'gerant', maintenant(), maintenant(),
        ]);
        $jeton = creerJeton($utilisateur, (string) ($e['appareil'] ?? ''));
        journaliser($idCommerce, $utilisateur['id'], 'inscription', ['commerce' => $nom, 'pays' => $pays, 'parrain' => $commercial['code'] ?? null, 'parrainCommerce' => $parrainCommerce['code'] ?? null]);
        $pdo->commit();
        noterEchec($cleIp, 10); // au-delà de 10 inscriptions d'affilée depuis la même adresse : pause de 15 min
    } catch (Throwable $err) {
        $pdo->rollBack();
        throw $err;
    }
    if ($inviteurClient) recompenserCommerceInvite($inviteurClient, $idCommerce); // +100 points pour le client qui a invité ce commerce
    if ($typePrecis || $paysPrecis) requete('UPDATE commerces SET type_precis = ?, pays_precis = ? WHERE id = ?', [$typePrecis, $paysPrecis, $idCommerce]);
    enregistrerSaisiesLibres($idCommerce, $type, $typePrecis, $pays, $paysPrecis, $ville);
    $ligneCommerce = requete('SELECT * FROM commerces WHERE id = ?', [$idCommerce])->fetch();
    if ($commercial) { // le commercial qui a apporté ce commerce est prévenu sur son téléphone
        $tel = appareilsNatifs('commercial', (string) $commercial['id']);
        if ($tel) apresReponse(fn () => envoyerPushNatif($tel, '', 'commercial', 'Nouveau client : ' . $nom, "$type · $ville", '/commercial/', 'commandes'));
    }
    $libelleType = in_array($type, TYPES_BARS, true) ? 'Nouveau bar : ' : ($type === 'cafe' ? 'Nouveau café : ' : (in_array($type, TYPES_RESTAURATION, true) ? 'Nouveau restaurant : ' : 'Nouveau commerce : '));
    alerterEquipe('inscription', $libelleType . $nom, "$type · $ville ($pays)",
        'Kaislo — nouveau commerce : ' . $nom,
        "Un commerce vient de s'inscrire.\n\nCommerce : $nom (code $code)\nActivité : $type\nLieu : $quartier, $ville ($pays)\nGérant : $nomGerant ($telGerant)\nTéléphone du commerce : {$numCommerce['affichage']}\n"
            . (!empty($origine) ? 'Origine : ' . $origine[0] . ($origine[1] ? ' (pub)' : '') . ($origine[2] !== '' ? ' · campagne ' . $origine[2] : '') . "\n" : '')
            . ($commercial ? "Apporté par le commercial : {$commercial['code']}\n" : '') . ($parrainCommerce ? "Parrainé par le commerce : {$parrainCommerce['code']}\n" : '')
            . "\nFiche : " . lienAdmin());
    repondre(['ok' => true, 'jeton' => $jeton, 'utilisateur' => versUtilisateur($utilisateur), 'commerce' => versCommerce($ligneCommerce)], 201);
}

// ---------- POST /api/connexion ----------
// { telephone, pays, pin, appareil } — pays : celui choisi sur l'écran de connexion
function routeConnexion(): never
{
    $e = entree();
    $cle = cleConnexion((string) ($e['telephone'] ?? ''), strtoupper((string) ($e['pays'] ?? '')));
    $pin = (string) ($e['motDePasse'] ?? $e['pin'] ?? ''); // mot de passe du gérant, ou code PIN (vendeur, ancien gérant)
    if (!$cle) throw new ErreurApi('Numéro de téléphone incomplet : vérifiez le pays et le numéro');
    if (!secretFournisPlausible($pin)) throw new ErreurApi('Entrez votre mot de passe ou votre code PIN');

    // Blocage par numéro (5 codes faux) et par adresse (30 codes faux, tous numéros confondus)
    $cleTel = 'tel:' . $cle;
    $cleIp = 'ip:' . adresseIp();
    verifierBlocage($cleTel);
    verifierBlocage($cleIp);

    // Un gérant qui a plusieurs commerces a une ligne par commerce (même numéro, même code PIN)
    $lignes = requete('SELECT * FROM utilisateurs WHERE cle_telephone = ? ORDER BY cree_le', [$cle])->fetchAll();
    $valides = array_values(array_filter($lignes, fn ($l) => password_verify($pin, $l['pin_hash'])));
    // Même temps de calcul que le numéro existe ou non (ne révèle pas les numéros inscrits)
    if (!$lignes) password_verify($pin, password_hash('leurre', PASSWORD_DEFAULT));
    if (!$valides) {
        // Un commercial Kaislo passe par la même porte : même numéro, son mot de passe (l'essai raté n'est compté qu'une fois, ci-dessous)
        if ($commercial = connexionCommercialParLaPorteUnique($cle, $pin)) repondre($commercial);
        if ($livreur = connexionLivreurParLaPorteUnique($cle, $pin)) repondre($livreur); // livreur du restaurant
        $bloque = noterEchec($cleTel);
        $bloque = noterEchec($cleIp, 30) || $bloque;
        if ($bloque) throw new ErreurApi('Code incorrect. Trop d’essais : réessayez dans ' . MINUTES_BLOCAGE . ' minutes.', 429);
        throw new ErreurApi('Numéro, mot de passe ou code PIN incorrect', 401);
    }
    // Le commerce ouvert est celui utilisé en dernier (parmi ceux qui sont actifs et non suspendus)
    $dernierUsage = fn (array $l) => (string) (requete('SELECT MAX(vu_le) AS v FROM jetons WHERE utilisateur_id = ?', [$l['id']])->fetch()['v'] ?? '');
    usort($valides, fn ($a, $b) => $dernierUsage($b) <=> $dernierUsage($a));
    $u = null; $commerce = null; $refus = null;
    foreach ($valides as $l) {
        $c = requete('SELECT * FROM commerces WHERE id = ?', [$l['commerce_id']])->fetch();
        if (!$l['actif']) { $refus ??= ['Ce compte a été désactivé par le gérant', 403]; continue; }
        if (!$c) { $refus ??= ['Commerce introuvable', 404]; continue; }
        if ($c['statut'] === 'suspendu') { $refus ??= ['Ce commerce est suspendu. Contactez Kaislo.', 403]; continue; }
        $u = $l; $commerce = $c; break;
    }
    if (!$u) throw new ErreurApi($refus[0], $refus[1]);

    effacerEchecs($cleTel);
    // Le hachage du PIN est mis à jour si PHP recommande un réglage plus fort
    if (password_needs_rehash($u['pin_hash'], PASSWORD_DEFAULT)) {
        requete('UPDATE utilisateurs SET pin_hash = ? WHERE id = ?', [password_hash($pin, PASSWORD_DEFAULT), $u['id']]);
    }
    $jeton = creerJeton($u, (string) ($e['appareil'] ?? ''));
    journaliser($u['commerce_id'], $u['id'], 'connexion');
    repondre(['ok' => true, 'jeton' => $jeton, 'utilisateur' => versUtilisateur($u), 'commerce' => versCommerce($commerce), 'commerces' => listeCommercesGerant($u)]);
}

// ---------- GET /api/moi ----------
function routeMoi(): never
{
    $u = utilisateurConnecte();
    $commerce = requete('SELECT * FROM commerces WHERE id = ?', [$u['commerce_id']])->fetch();
    repondre(['ok' => true, 'utilisateur' => versUtilisateur($u), 'commerce' => versCommerce($commerce), 'commerces' => listeCommercesGerant($u)]);
}

// ---------- POST /api/deconnexion ----------
function routeDeconnexion(): never
{
    $jeton = jetonRecu();
    if ($jeton) requete('DELETE FROM jetons WHERE jeton_hash = ?', [hash('sha256', $jeton)]);
    repondre(['ok' => true]);
}
