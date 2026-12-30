<?php
// ------------------------------------------------------------
// DIAGNOSTIC DES NOTIFICATIONS (espace Kaislo, administrateurs) : tout ce qui doit être en place pour que les e-mails, WhatsApp et notifications
// arrivent, et un envoi d'essai à l'équipe. Aucun secret n'est montré : seulement « présent » ou « absent ».
// Un envoi d'essai prouve que Kaislo a remis le message au service (Google, Meta, hébergeur), pas qu'il est arrivé sur le téléphone :
// c'est à la personne qui le reçoit de le confirmer.
//
//   GET  /api/admin/diagnostic-notifications           état des réglages, appareils de l'équipe, dernier passage du planificateur, envois des 7 derniers jours
//   POST /api/admin/diagnostic-notifications/tester    envoie une notification et un e-mail d'essai à l'équipe (jamais aux commerçants)
// ------------------------------------------------------------

/** Note le passage du planificateur (appelé à la fin de /api/cron/notifications). */
function noterPassageCron(array $bilan): void
{
    try {
        requete('DELETE FROM reglages_amorac WHERE cle = ?', ['cron_notifications']);
        requete('INSERT INTO reglages_amorac (cle, valeur, modifie_le) VALUES (?, ?, ?)', ['cron_notifications', json_encode($bilan + ['le' => maintenant()]), maintenant()]);
    } catch (Throwable) { /* jamais d'erreur visible */ }
}

function presentOuAbsent(string $cle): string
{
    return trim((string) (lireFichierEnvCle($cle) ?? '')) !== '' ? 'présent' : 'absent';
}

// GET /api/admin/diagnostic-notifications
function routeAdminDiagnosticNotifications(): never
{
    adminConnecte();
    $cron = requete("SELECT valeur FROM reglages_amorac WHERE cle = 'cron_notifications'")->fetch();
    $cron = $cron ? json_decode((string) $cron['valeur'], true) : null;
    $age = $cron && !empty($cron['le']) ? (int) round((time() - strtotime((string) $cron['le'])) / 60) : null;
    $depuis = maintenant(-7 * 86400);
    $envois = requete('SELECT canal, statut, COUNT(*) AS n FROM notifications WHERE cree_le >= ? GROUP BY canal, statut ORDER BY canal, statut', [$depuis])->fetchAll();
    $echecs = requete("SELECT canal, statut, detail, cree_le FROM notifications WHERE cree_le >= ? AND statut <> 'envoye' ORDER BY cree_le DESC LIMIT 5", [$depuis])->fetchAll();
    $web = (int) requete('SELECT COUNT(*) AS n FROM abonnements_push a JOIN admins d ON d.id = a.utilisateur_id WHERE a.commerce_id = ? AND d.actif = 1', [ABONNES_EQUIPE])->fetch()['n'];
    $natifs = count(appareilsNatifsKaislo());
    $problemes = [];
    if (firebaseEtat() !== 'ok') $problemes[] = 'Notifications Android : ' . firebaseEtat();
    if (presentOuAbsent('WhatsAppToken') === 'absent' || presentOuAbsent('WhatsAppNumeroId') === 'absent') $problemes[] = 'WhatsApp Business n’est pas configuré (WhatsAppToken, WhatsAppNumeroId) : aucun message WhatsApp ne part.';
    if (presentOuAbsent('CleCron') === 'absent') $problemes[] = 'CleCron absente du .env : le résumé du soir ne peut pas partir.';
    elseif ($age === null) $problemes[] = 'Le planificateur n’a encore jamais appelé le serveur : ajoutez le secret CLE_CRON dans GitHub (Settings → Secrets → Actions) ou une tâche Cron hPanel.';
    elseif ($age > 180) $problemes[] = 'Le planificateur n’est pas passé depuis ' . $age . ' minutes (il doit passer chaque heure).';
    if (modeEssaiNotifications()) $problemes[] = 'NotificationsMode=test : rien n’est réellement envoyé, les messages sont seulement notés.';
    if ($web + $natifs === 0) $problemes[] = 'Aucun appareil de l’équipe n’a activé les alertes (Accueil → « Alertes sur ce téléphone »).';
    // Paiement en ligne : ce qui est branché, et les boutiques qui l'ont coché sans sous-compte (le paiement ne leur est pas proposé)
    $choix = strtolower(trim((string) (lireFichierEnvCle('PaiementEnLigne') ?? '')));
    $passerelle = passerelle();
    $paiement = ['choix' => $choix === '' ? 'aucun' : $choix, 'actif' => $passerelle !== null, 'modeleReel' => $passerelle instanceof PasserelleFlutterwave,
        'secret' => presentOuAbsent('FlutterwaveSecret'), 'codeNotification' => presentOuAbsent('FlutterwaveHash'), 'commission' => (float) str_replace(',', '.', (string) (lireFichierEnvCle('PaiementCommission') ?? '0')),
        'adresseNotification' => 'https://' . (domaineSite() ?: 'kaislo.com') . '/api/paiement/flutterwave',
        'sansSousCompteAutorise' => strtolower(trim((string) (lireFichierEnvCle('FlutterwaveSansSousCompte') ?? ''))) === 'oui',
        'boutiquesAvecPaiement' => (int) requete('SELECT COUNT(*) AS n FROM boutiques WHERE paiement_en_ligne = 1')->fetch()['n'],
        'boutiquesSansSousCompte' => (int) requete("SELECT COUNT(*) AS n FROM boutiques b JOIN commerces c ON c.id = b.commerce_id WHERE b.paiement_en_ligne = 1 AND (c.paiement_sous_compte IS NULL OR c.paiement_sous_compte = '')")->fetch()['n']];
    if ($passerelle instanceof PasserelleFlutterwave && $paiement['boutiquesSansSousCompte'] > 0 && !$paiement['sansSousCompteAutorise']) $problemes[] = $paiement['boutiquesSansSousCompte'] . ' boutique(s) ont coché le paiement en ligne sans sous-compte Flutterwave : il ne leur est pas proposé (fiche du commerce → sous-compte).';
    if ($choix === 'flutterwave' && !$passerelle) $problemes[] = 'Paiement en ligne : PaiementEnLigne=flutterwave, mais FlutterwaveSecret, FlutterwaveHash ou LivraisonOptions=…paiement manque : le paiement reste coupé.';
    repondre(['ok' => true, 'paiement' => $paiement,
        'config' => ['firebase' => firebaseEtat(), 'whatsappToken' => presentOuAbsent('WhatsAppToken'), 'whatsappNumero' => presentOuAbsent('WhatsAppNumeroId'), 'modeleResume' => presentOuAbsent('WhatsAppModeleResume'),
            'modeleCommande' => presentOuAbsent('WhatsAppModeleCommande'), 'emailExpediteur' => presentOuAbsent('EmailExpediteur'), 'emailEquipe' => presentOuAbsent('EmailEquipe'), 'cleCron' => presentOuAbsent('CleCron'), 'modeEssai' => modeEssaiNotifications()],
        'appareilsEquipe' => ['web' => $web, 'android' => $natifs],
        'planificateur' => $cron ? ['le' => $cron['le'], 'ilYAMinutes' => $age, 'envoyes' => $cron['envoyes'] ?? null, 'echecs' => $cron['echecs'] ?? null] : null,
        'envois7Jours' => array_map(fn ($e) => ['canal' => $e['canal'], 'statut' => $e['statut'], 'nombre' => (int) $e['n']], $envois),
        'derniersEchecs' => array_map(fn ($e) => ['canal' => $e['canal'], 'statut' => $e['statut'], 'detail' => mb_substr((string) $e['detail'], 0, 200), 'le' => $e['cree_le']], $echecs),
        'problemes' => $problemes]);
}

// POST /api/admin/diagnostic-notifications/tester
function routeAdminDiagnosticTester(): never
{
    $admin = adminConnecte(true);
    $web = (int) requete('SELECT COUNT(*) AS n FROM abonnements_push a JOIN admins d ON d.id = a.utilisateur_id WHERE a.commerce_id = ? AND d.actif = 1', [ABONNES_EQUIPE])->fetch()['n'];
    $natifs = count(appareilsNatifsKaislo());
    $heure = gmdate('H:i') . ' UTC';
    $email = null;
    $destinataire = lireFichierEnvCle('EmailEquipe') ?? '';
    if ($destinataire !== '' && !modeEssaiNotifications()) $email = envoyerEmailMaintenant($destinataire, 'Kaislo : essai des notifications', "Essai demandé par {$admin['nom']} à $heure. Si vous lisez ceci, l'e-mail de l'équipe fonctionne.");
    if ($web + $natifs > 0) diffuserAlerteEquipe('essai', 'Essai des notifications', "Demandé par {$admin['nom']} à $heure : si vous lisez ceci, les alertes arrivent.", '/admin/');
    journaliser(null, $admin['id'], 'essai-notifications', ['web' => $web, 'android' => $natifs, 'email' => $email]);
    repondre(['ok' => true, 'appareilsWeb' => $web, 'appareilsAndroid' => $natifs, 'email' => $email === null ? 'non envoyé (pas d’EmailEquipe, ou mode essai)' : ($email ? 'remis à l’hébergeur' : 'refusé par l’hébergeur'),
        'note' => 'Remis aux services d’envoi. Confirmez vous-même la réception sur le téléphone et dans la boîte mail.']);
}
