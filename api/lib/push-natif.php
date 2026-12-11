<?php
// ------------------------------------------------------------
// NOTIFICATIONS NATIVES ANDROID (Firebase Cloud Messaging, API HTTP v1) : l'application Kaislo reçoit une vraie notification Android
// (son, vibration, application fermée), pour les gérants (nouvelles commandes, messages…), les clients qui suivent une commande, et plus tard les livreurs.
//
//   POST /api/push/natif/enregistrer      { jeton, appareil }   l'application (gérant connecté) donne le jeton Firebase de ce téléphone
//   POST /api/public/client/push-natif    { jeton, appareil }   idem pour un client connecté (suivi de ses commandes)
//   POST /api/push/natif/retirer          { jeton }             notifications coupées sur ce téléphone
//
// Réglage du .env : FirebaseCle=le-fichier-de-compte-de-service.json (téléchargé depuis la console Firebase, rangé juste AU-DESSUS de public_html, jamais dans le dossier public) ;
// un chemin complet est aussi accepté.
// Sans ce fichier, aucun envoi : l'application et le site continuent de marcher, seules ces notifications manquent.
// Mode d'essai (NotificationsMode=test) : rien n'est envoyé à Google, le message est noté dans la table notifications.
// ------------------------------------------------------------

/**
 * Chemin du fichier de compte de service. « FirebaseCle=/chemin/complet/fichier.json », ou plus simple : seulement le NOM du fichier
 * (« FirebaseCle=mon-fichier.json »), cherché dans le dossier situé juste AU-DESSUS de public_html (jamais dans le dossier public).
 */
function firebaseChemin(): string
{
    $v = trim((string) (lireFichierEnvCle('FirebaseCle') ?? ''));
    if ($v === '' || str_contains($v, '/') || str_contains($v, '\\')) return $v;
    return preg_match('/^[A-Za-z0-9._-]+\.json$/', $v) ? dirname(__DIR__, 3) . '/' . $v : '';
}

/** Compte de service Firebase : ['project_id', 'client_email', 'private_key'], ou null s'il n'est pas configuré. */
function firebaseCompte(): ?array
{
    $chemin = firebaseChemin();
    if ($chemin === '' || !is_file($chemin) || !is_readable($chemin)) return null;
    $j = json_decode((string) file_get_contents($chemin), true);
    return is_array($j) && !empty($j['project_id']) && !empty($j['client_email']) && !empty($j['private_key']) ? $j : null;
}

/** État du fichier Firebase, pour le diagnostic (GET /api/sante) : jamais son contenu ni son chemin. */
function firebaseEtat(): string
{
    if (trim((string) (lireFichierEnvCle('FirebaseCle') ?? '')) === '') return 'non configuré (ligne FirebaseCle absente du .env)';
    $chemin = firebaseChemin();
    if ($chemin === '' || !is_file($chemin)) return 'fichier introuvable : mettez seulement le NOM du fichier dans FirebaseCle, rangé juste au-dessus de public_html';
    if (!is_readable($chemin)) return 'fichier illisible : vérifiez les droits du fichier';
    return firebaseCompte() ? 'ok' : 'fichier invalide : ce n’est pas la clé de compte de service Firebase';
}

function firebaseConfigure(): bool
{
    return firebaseCompte() !== null || modeEssaiNotifications();
}

/** Jeton d'accès OAuth pour l'API Firebase (valable une heure, gardé 50 minutes). null si indisponible. */
function jetonAccesFirebase(array $compte): ?string
{
    $ligne = requete("SELECT valeur FROM reglages_amorac WHERE cle = 'fcm_acces'")->fetch();
    $v = $ligne ? json_decode($ligne['valeur'], true) : null;
    if (is_array($v) && ($v['expire'] ?? 0) > time() + 60) return (string) $v['jeton'];
    $maintenant = time();
    $entete = base64url(json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
    $charge = base64url(json_encode(['iss' => $compte['client_email'], 'scope' => 'https://www.googleapis.com/auth/firebase.messaging', 'aud' => 'https://oauth2.googleapis.com/token', 'iat' => $maintenant, 'exp' => $maintenant + 3600]));
    if (!openssl_sign("$entete.$charge", $signature, $compte['private_key'], OPENSSL_ALGO_SHA256)) return null;
    $ctx = stream_context_create(['http' => ['method' => 'POST', 'timeout' => 8, 'ignore_errors' => true, 'header' => "Content-Type: application/x-www-form-urlencoded\r\n",
        'content' => http_build_query(['grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion' => "$entete.$charge." . base64url($signature)])]]);
    $r = json_decode((string) @file_get_contents('https://oauth2.googleapis.com/token', false, $ctx), true);
    if (!is_array($r) || empty($r['access_token'])) return null;
    $valeur = json_encode(['jeton' => $r['access_token'], 'expire' => $maintenant + max(300, (int) ($r['expires_in'] ?? 3600) - 600)]);
    requete('DELETE FROM reglages_amorac WHERE cle = ?', ['fcm_acces']);
    requete('INSERT INTO reglages_amorac (cle, valeur, modifie_le) VALUES (?, ?, ?)', ['fcm_acces', $valeur, maintenant()]);
    return (string) $r['access_token'];
}

/** Corps de la demande Firebase pour un téléphone : notification Android à priorité haute, canal « commandes ». */
function chargeFcm(string $jeton, string $titre, string $texte, string $url, string $type, string $canal = 'commandes'): array
{
    return ['message' => [
        'token' => $jeton,
        'notification' => ['title' => mb_substr($titre, 0, 120), 'body' => mb_substr($texte, 0, 300)],
        'data' => ['url' => $url, 'type' => $type],
        'android' => ['priority' => 'HIGH', 'ttl' => '3600s', 'notification' => ['channel_id' => $canal, 'sound' => 'default', 'default_vibrate_timings' => true, 'tag' => $type]],
    ]];
}

/** Envoie une notification à un téléphone : [ok, détail, jetonInvalide]. */
function envoyerFcm(string $jeton, string $titre, string $texte, string $url, string $type, string $canal = 'commandes'): array
{
    $charge = chargeFcm($jeton, $titre, $texte, $url, $type, $canal);
    if (modeEssaiNotifications()) return [true, 'essai : ' . json_encode($charge['message']['notification'], JSON_UNESCAPED_UNICODE), false];
    $compte = firebaseCompte();
    if (!$compte) return [false, 'Firebase non configuré (FirebaseCle)', false];
    $acces = jetonAccesFirebase($compte);
    if (!$acces) return [false, 'jeton d’accès Firebase refusé', false];
    $ctx = stream_context_create(['http' => ['method' => 'POST', 'timeout' => 8, 'ignore_errors' => true,
        'header' => "Content-Type: application/json\r\nAuthorization: Bearer $acces\r\n", 'content' => json_encode($charge, JSON_UNESCAPED_UNICODE)]]);
    $reponse = @file_get_contents('https://fcm.googleapis.com/v1/projects/' . rawurlencode($compte['project_id']) . '/messages:send', false, $ctx);
    $statut = isset($http_response_header[0]) && preg_match('#\s(\d{3})\s#', $http_response_header[0], $m) ? (int) $m[1] : 0;
    if ($statut >= 200 && $statut < 300) return [true, "accepté ($statut)", false];
    $j = json_decode((string) $reponse, true);
    $code = (string) ($j['error']['status'] ?? '');
    return [false, 'refusé par Firebase (' . ($statut ?: 'sans réponse') . ' ' . $code . ')', $statut === 404 || $code === 'UNREGISTERED' || $code === 'NOT_FOUND'];
}

/** Téléphones d'un propriétaire : type 'gerant' (id d'utilisateur), 'client' (id de client) ou 'livreur'. */
function appareilsNatifs(string $type, string $proprietaireId): array
{
    return requete('SELECT * FROM appareils_natifs WHERE type = ? AND proprietaire_id = ?', [$type, $proprietaireId])->fetchAll();
}

/** Les gérants actifs d'un commerce ont-ils des téléphones enregistrés ? Renvoie leurs appareils. */
function appareilsNatifsCommerce(string $commerceId): array
{
    return requete("SELECT a.* FROM appareils_natifs a JOIN utilisateurs u ON u.id = a.proprietaire_id WHERE a.type = 'gerant' AND a.commerce_id = ? AND u.role = 'gerant' AND u.actif = 1", [$commerceId])->fetchAll();
}

/** Téléphones du gérant et des vendeurs actifs du commerce : ce sont eux qui traitent les commandes en ligne. */
function appareilsNatifsEquipe(string $commerceId): array
{
    return requete("SELECT a.* FROM appareils_natifs a JOIN utilisateurs u ON u.id = a.proprietaire_id WHERE a.commerce_id = ? AND u.role IN ('gerant', 'vendeur') AND u.actif = 1 AND a.type IN ('gerant', 'vendeur')", [$commerceId])->fetchAll();
}

/** Envoie à ces téléphones. Renvoie [joints, nombre de téléphones]. Les téléphones qui ne répondent plus sont oubliés. */
function envoyerPushNatif(array $appareils, string $commerceId, string $type, string $titre, string $texte, string $url = '/app/', string $canal = 'commandes'): array
{
    $joints = 0;
    foreach ($appareils as $a) {
        [$ok, $detail, $invalide] = envoyerFcm((string) $a['jeton'], $titre, $texte, $url, $type, $canal);
        if ($invalide) requete('DELETE FROM appareils_natifs WHERE id = ?', [$a['id']]);
        elseif (!$ok) requete('UPDATE appareils_natifs SET echecs = COALESCE(echecs, 0) + 1 WHERE id = ?', [$a['id']]);
        noterNotification($commerceId !== '' ? $commerceId : 'natif', $type, 'push-natif', $ok ? 'envoye' : 'echec', $detail . "\n" . $titre . ' — ' . $texte);
        if ($ok) $joints++;
    }
    return [$joints, count($appareils)];
}

function enregistrerAppareilNatif(string $type, string $proprietaireId, ?string $commerceId, array $e): void
{
    $jeton = trim((string) ($e['jeton'] ?? ''));
    if (!preg_match('/^[A-Za-z0-9_\-:.]{50,400}$/', $jeton)) throw new ErreurApi('Jeton de notification invalide');
    $hash = hash('sha256', $jeton);
    $appareil = mb_substr((string) ($e['appareil'] ?? ''), 0, 200);
    $existant = requete('SELECT id FROM appareils_natifs WHERE jeton_hash = ?', [$hash])->fetch();
    if ($existant) {
        requete('UPDATE appareils_natifs SET type = ?, proprietaire_id = ?, commerce_id = ?, appareil = ?, vu_le = ?, echecs = 0 WHERE id = ?', [$type, $proprietaireId, $commerceId, $appareil, maintenant(), $existant['id']]);
        return;
    }
    if ((int) requete('SELECT COUNT(*) AS n FROM appareils_natifs WHERE type = ? AND proprietaire_id = ?', [$type, $proprietaireId])->fetch()['n'] >= 8) {
        requete('DELETE FROM appareils_natifs WHERE id = (SELECT id FROM (SELECT id FROM appareils_natifs WHERE type = ? AND proprietaire_id = ? ORDER BY vu_le LIMIT 1) t)', [$type, $proprietaireId]); // le plus ancien cède la place
    }
    requete('INSERT INTO appareils_natifs (id, jeton_hash, jeton, type, proprietaire_id, commerce_id, appareil, cree_le, vu_le, echecs) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)',
        [nouvelId('an'), $hash, $jeton, $type, $proprietaireId, $commerceId, $appareil, maintenant(), maintenant()]);
}

// POST /api/push/natif/enregistrer
function routePushNatifEnregistrer(): never
{
    $u = utilisateurConnecte();
    $e = entree();
    // Les vendeurs reçoivent aussi (commandes à préparer) ; l'envoi aux gérants seulement est décidé à l'envoi
    enregistrerAppareilNatif($u['role'] === 'gerant' ? 'gerant' : 'vendeur', $u['id'], $u['commerce_id'], $e);
    repondre(['ok' => true, 'configure' => firebaseConfigure()]);
}

// POST /api/admin/push-natif : un membre de l'équipe Kaislo (alertes : inscriptions, paiements, messages…)
function routeAdminPushNatif(): never
{
    $admin = adminConnecte();
    enregistrerAppareilNatif('admin', $admin['id'], null, entree());
    repondre(['ok' => true, 'configure' => firebaseConfigure()]);
}

// POST /api/commercial/push-natif : un commercial (nouveau client avec son code, compte validé)
function routeCommercialPushNatif(): never
{
    $c = commercialConnecte();
    enregistrerAppareilNatif('commercial', $c['id'], null, entree());
    repondre(['ok' => true, 'configure' => firebaseConfigure()]);
}

/** Téléphones des comptes actifs de l'équipe Kaislo. */
function appareilsNatifsKaislo(): array
{
    return requete("SELECT a.* FROM appareils_natifs a JOIN admins d ON d.id = a.proprietaire_id WHERE a.type = 'admin' AND d.actif = 1")->fetchAll();
}

// POST /api/public/client/push-natif
function routeClientPushNatif(): never
{
    $c = clientConnecte();
    enregistrerAppareilNatif('client', $c['id'], null, entree());
    repondre(['ok' => true]);
}

// POST /api/push/natif/retirer
function routePushNatifRetirer(): never
{
    $e = entree();
    $jeton = trim((string) ($e['jeton'] ?? ''));
    if ($jeton !== '') requete('DELETE FROM appareils_natifs WHERE jeton_hash = ?', [hash('sha256', $jeton)]);
    repondre(['ok' => true]);
}
