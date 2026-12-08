<?php
// ------------------------------------------------------------
// VÉRIFICATION DU NUMÉRO PAR WHATSAPP (comptes clients) : un code à 6 chiffres est envoyé au numéro, valable 10 minutes, 5 essais.
//
// Actif quand WhatsApp Business est configuré (WhatsAppToken et WhatsAppNumeroId dans le .env, voir notifications.php), sauf « VerificationNumero=non ».
// Sans WhatsApp configuré, la vérification est coupée (aucun blocage de l'inscription) ; « VerificationNumero=oui » sans WhatsApp configuré la rend impossible.
// Modèle WhatsApp : catégorie « Authentification » (code + bouton « Copier le code »), nom dans WhatsAppModeleCode (défaut : kaislo_code).
// Sert à l'inscription d'un client, et à retrouver son compte quand le code est oublié.
//
//   POST /api/public/client/verifier      { telephone, pays }                      envoie le code → { ok, verification: true|false }
//   POST /api/public/client/reinitialiser { telephone, pays, codeVerif, code }     nouveau code de compte (le client a prouvé son numéro)
// ------------------------------------------------------------

const VERIF_VALIDITE_SECONDES = 600;
const VERIF_ESSAIS_MAX = 5;
const VERIF_ENVOIS_MAX = 3; // par numéro, dans la fenêtre de blocage

function verificationNumeroActive(): bool
{
    $v = strtolower((string) (lireFichierEnvCle('VerificationNumero') ?? ''));
    if ($v === 'non') return false;
    return whatsappConfigure() || $v === 'oui';
}

/** Envoie un nouveau code au numéro (chiffres avec l'indicatif). Lève une erreur claire si l'envoi échoue. */
function envoyerCodeVerification(string $cle, string $numeroWhatsApp): void
{
    $cles = ['verif-envoi:' . $cle, 'verif-ip:' . adresseIp()];
    foreach ($cles as $k) { // déjà bloqué : on ne compte plus
        $l = requete('SELECT bloque_jusqua FROM tentatives WHERE cle = ?', [$k])->fetch();
        if ($l && $l['bloque_jusqua'] && $l['bloque_jusqua'] > maintenant()) throw new ErreurApi('Trop de codes demandés : réessayez dans ' . MINUTES_BLOCAGE . ' minutes.', 429);
    }
    // noterEchec bloque à la limite atteinte : VERIF_ENVOIS_MAX envois permis par numéro, le suivant est refusé
    if (noterEchec($cles[0], VERIF_ENVOIS_MAX + 1) || noterEchec($cles[1], 12)) throw new ErreurApi('Trop de codes demandés : réessayez dans ' . MINUTES_BLOCAGE . ' minutes.', 429);
    $code = (string) random_int(100000, 999999);
    requete('DELETE FROM verifications_telephone WHERE cle = ?', [$cle]);
    requete('INSERT INTO verifications_telephone (cle, code_hash, expire_le, essais, envoye_le) VALUES (?, ?, ?, 0, ?)',
        [$cle, password_hash($code, PASSWORD_DEFAULT), maintenant(VERIF_VALIDITE_SECONDES), maintenant()]);
    $modele = (string) (lireFichierEnvCle('WhatsAppModeleCode') ?? 'kaislo_code');
    [$ok, $detail] = envoyerWhatsAppModele($numeroWhatsApp, $modele, 'fr', [$code], $code);
    noterNotification('verification', 'verification', 'whatsapp', $ok ? 'envoye' : 'echec', modeEssaiNotifications() ? $detail : 'code envoyé à ' . substr($cle, 0, 3) . '…' . substr($cle, -2));
    if (!$ok) throw new ErreurApi('Le code n’a pas pu être envoyé sur WhatsApp : vérifiez votre numéro (il doit avoir WhatsApp) et réessayez.', 502);
}

/** Vérifie le code reçu pour ce numéro. Le code ne sert qu'une fois. */
function verifierCodeTelephone(string $cle, string $code): void
{
    $l = requete('SELECT * FROM verifications_telephone WHERE cle = ?', [$cle])->fetch();
    if (!$l || $l['expire_le'] < maintenant()) throw new ErreurApi('Code expiré ou absent : demandez un nouveau code.', 400);
    if ((int) $l['essais'] >= VERIF_ESSAIS_MAX) {
        requete('DELETE FROM verifications_telephone WHERE cle = ?', [$cle]);
        throw new ErreurApi('Trop d’essais : demandez un nouveau code.', 429);
    }
    if (!preg_match('/^\d{6}$/', $code) || !password_verify($code, $l['code_hash'])) {
        requete('UPDATE verifications_telephone SET essais = essais + 1 WHERE cle = ?', [$cle]);
        throw new ErreurApi('Code de vérification incorrect', 400);
    }
    requete('DELETE FROM verifications_telephone WHERE cle = ?', [$cle]);
}

// POST /api/public/client/verifier
function routeClientVerifier(): never
{
    exigerLivraison();
    $e = entree();
    if (!verificationNumeroActive()) repondre(['ok' => true, 'verification' => false]);
    $pays = codePaysValide($e['pays'] ?? null) ?? throw new ErreurApi('Choisissez votre pays');
    $tel = telephoneValide(texte($e, 'telephone', 'votre numéro', true, 40), $pays, 'votre numéro');
    envoyerCodeVerification($tel['cle'], preg_replace('/\D/', '', $tel['e164'] ?? $tel['affichage']));
    repondre(['ok' => true, 'verification' => true, 'numero' => $tel['affichage']]);
}

// POST /api/public/client/reinitialiser : code de compte oublié
function routeClientReinitialiser(): never
{
    exigerLivraison();
    $e = entree();
    if (!verificationNumeroActive()) throw new ErreurApi('Mot de passe oublié ? Écrivez-nous sur WhatsApp : nous vous aiderons à retrouver votre compte.', 409);
    $pays = codePaysValide($e['pays'] ?? null) ?? throw new ErreurApi('Choisissez votre pays');
    $tel = telephoneValide(texte($e, 'telephone', 'votre numéro', true, 40), $pays, 'votre numéro');
    $code = motDePasseClientValide(secretClientRecu($e));
    $c = requete('SELECT * FROM clients WHERE cle_telephone = ?', [$tel['cle']])->fetch();
    verifierCodeTelephone($tel['cle'], (string) ($e['codeVerif'] ?? ''));
    if (!$c) throw new ErreurApi('Aucun compte avec ce numéro : créez-en un.', 404);
    requete('UPDATE clients SET code_hash = ? WHERE id = ?', [password_hash($code, PASSWORD_DEFAULT), $c['id']]);
    requete('DELETE FROM jetons_client WHERE client_id = ?', [$c['id']]); // les autres appareils doivent se reconnecter avec le nouveau code
    repondre(ouvrirSessionClient($c));
}
