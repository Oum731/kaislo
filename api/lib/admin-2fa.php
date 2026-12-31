<?php
// ------------------------------------------------------------
// DOUBLE AUTHENTIFICATION de l'espace Kaislo (code à 6 chiffres d'une application d'authentification : Google Authenticator, Microsoft Authenticator, Aegis, FreeOTP…).
// Facultative pour chaque compte : un administrateur ou un membre du support l'active lui-même dans Mon profil.
// Une fois active, le mot de passe ne suffit plus : la connexion demande aussi le code (ou un code de secours, utilisable une seule fois).
//
//   POST /api/admin/connexion/code     { defi, code }         deuxième étape de la connexion (le « défi » vient de /admin/connexion)
//   POST /api/admin/2fa/preparer       {}                     crée la clé secrète (pas encore active) : clé et adresse otpauth:// pour l'application
//   POST /api/admin/2fa/activer        { code, motDePasse }   vérifie le premier code, active, renvoie 8 codes de secours (montrés une seule fois)
//   POST /api/admin/2fa/desactiver     { code, motDePasse }   retire la double authentification
//   POST /api/admin/2fa/codes          { code, motDePasse }   remplace les codes de secours par 8 nouveaux
//
// Code perdu : un autre administrateur retire la double authentification du compte (Équipe → modifier → « Réinitialiser »), ou, si c'est le seul
// administrateur : phpMyAdmin → table admins → totp_actif = 0 pour son compte (voir docs/securite.md).
// Le code change toutes les 30 secondes ; on accepte la période d'avant et celle d'après (horloge du téléphone un peu décalée) ; un code déjà utilisé est refusé.
// ------------------------------------------------------------

const TOTP_PERIODE = 30;
const TOTP_CHIFFRES = 6;
const CODES_SECOURS_NB = 8;
const ALPHABET_BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encoder(string $octets): string
{
    $bits = '';
    foreach (str_split($octets) as $c) $bits .= str_pad(decbin(ord($c)), 8, '0', STR_PAD_LEFT);
    $sortie = '';
    foreach (str_split($bits, 5) as $morceau) $sortie .= ALPHABET_BASE32[bindec(str_pad($morceau, 5, '0'))];
    return $sortie;
}

function base32Decoder(string $texte): string
{
    $bits = '';
    foreach (str_split(strtoupper(preg_replace('/[^A-Z2-7]/i', '', $texte))) as $c) {
        $p = strpos(ALPHABET_BASE32, $c);
        if ($p !== false) $bits .= str_pad(decbin($p), 5, '0', STR_PAD_LEFT);
    }
    $sortie = '';
    foreach (str_split($bits, 8) as $octet) if (strlen($octet) === 8) $sortie .= chr(bindec($octet));
    return $sortie;
}

/** Code à 6 chiffres de la période $pas (RFC 6238, HMAC-SHA1). */
function totpCode(string $secretBase32, int $pas): string
{
    $cle = base32Decoder($secretBase32);
    $h = hash_hmac('sha1', pack('N*', 0, $pas), $cle, true);
    $o = ord($h[19]) & 0x0F;
    $n = ((ord($h[$o]) & 0x7F) << 24) | (ord($h[$o + 1]) << 16) | (ord($h[$o + 2]) << 8) | ord($h[$o + 3]);
    return str_pad((string) ($n % (10 ** TOTP_CHIFFRES)), TOTP_CHIFFRES, '0', STR_PAD_LEFT);
}

/** Le code est-il bon (période actuelle, précédente ou suivante) et pas déjà utilisé ? Renvoie la période acceptée, ou null. */
function totpVerifier(string $secretBase32, string $code, int $dernierPas = 0, ?int $maintenant = null): ?int
{
    $code = preg_replace('/\D/', '', $code);
    if (strlen($code) !== TOTP_CHIFFRES || $secretBase32 === '') return null;
    $pas = intdiv($maintenant ?? time(), TOTP_PERIODE);
    foreach ([0, -1, 1] as $decalage) {
        $p = $pas + $decalage;
        if ($p > $dernierPas && hash_equals(totpCode($secretBase32, $p), $code)) return $p;
    }
    return null;
}

function normaliserCodeSecours(string $code): string
{
    return strtolower(preg_replace('/[^a-z0-9]/i', '', $code));
}

/** 8 codes de secours « xxxxx-xxxxx » : [les codes à montrer, leurs empreintes à garder]. */
function genererCodesSecours(): array
{
    $codes = []; $empreintes = [];
    for ($i = 0; $i < CODES_SECOURS_NB; $i++) {
        $brut = strtolower(base32Encoder(random_bytes(7))); // 11 caractères tirés au hasard
        $brut = substr($brut, 0, 10);
        $codes[] = substr($brut, 0, 5) . '-' . substr($brut, 5);
        $empreintes[] = hash('sha256', $brut);
    }
    return [$codes, $empreintes];
}

function ligneAdmin2fa(array $a): array
{
    return requete('SELECT * FROM admins WHERE id = ?', [$a['id']])->fetch() ?: throw new ErreurApi('Compte introuvable', 404);
}

/** Vérifie le mot de passe de l'administrateur connecté (essais limités). */
function exigerMotDePasseAdmin(array $ligne, string $mdp): void
{
    $cle = 'admin-2fa|' . $ligne['id'];
    verifierBlocage($cle);
    if (!password_verify($mdp, (string) $ligne['mdp_hash'])) {
        noterEchec($cle, 8);
        throw new ErreurApi('Mot de passe incorrect', 403);
    }
}

/** Code de l'application ou code de secours (consommé) : vrai si bon. Met à jour la ligne. */
function codeAdminValide(array $ligne, string $code, bool $secoursPermis = true): bool
{
    $pas = totpVerifier((string) ($ligne['totp_secret'] ?? ''), $code, (int) ($ligne['totp_dernier'] ?? 0));
    if ($pas !== null) {
        requete('UPDATE admins SET totp_dernier = ? WHERE id = ?', [$pas, $ligne['id']]);
        return true;
    }
    if (!$secoursPermis) return false;
    $liste = json_decode((string) ($ligne['codes_secours'] ?? ''), true);
    $liste = is_array($liste) ? $liste : [];
    $emp = hash('sha256', normaliserCodeSecours($code));
    foreach ($liste as $i => $h) {
        if (is_string($h) && hash_equals($h, $emp)) {
            unset($liste[$i]);
            requete('UPDATE admins SET codes_secours = ? WHERE id = ?', [json_encode(array_values($liste)), $ligne['id']]);
            return true;
        }
    }
    return false;
}

// POST /api/admin/connexion/code
function routeAdminConnexionCode(): never
{
    $e = entree();
    $defi = (string) ($e['defi'] ?? '');
    $code = (string) ($e['code'] ?? '');
    $cleIp = 'ip-admin:' . adresseIp();
    verifierBlocage($cleIp);
    $d = preg_match('/^[a-f0-9]{48}$/', $defi) ? requete('SELECT * FROM defis_admin WHERE jeton_hash = ?', [hash('sha256', $defi)])->fetch() : false;
    if (!$d || $d['expire_le'] < maintenant()) throw new ErreurApi('La connexion a expiré : recommencez avec votre mot de passe.', 401);
    $a = requete('SELECT * FROM admins WHERE id = ?', [$d['admin_id']])->fetch();
    if (!$a || !$a['actif']) throw new ErreurApi('Compte désactivé', 403);
    $cleEmail = 'admin:' . hash('sha256', strtolower((string) $a['email']));
    verifierBlocage($cleEmail);
    if (codeAdminValide($a, $code)) {
        requete('DELETE FROM defis_admin WHERE admin_id = ?', [$a['id']]);
        effacerEchecs($cleEmail);
        journaliser(null, $a['id'], 'admin-connexion', ['deuxFacteurs' => true]);
        repondre(ouvrirSessionAdmin($a));
    }
    // Mauvais code : 5 essais par connexion, puis il faut reprendre avec le mot de passe ; blocage comme pour le mot de passe
    $essais = (int) $d['essais'] + 1;
    $bloque = noterEchec($cleEmail);
    $bloque = noterEchec($cleIp, 20) || $bloque;
    if ($essais >= 5) { requete('DELETE FROM defis_admin WHERE jeton_hash = ?', [$d['jeton_hash']]); throw new ErreurApi('Trop de codes faux : recommencez avec votre mot de passe.', 401); }
    requete('UPDATE defis_admin SET essais = ? WHERE jeton_hash = ?', [$essais, $d['jeton_hash']]);
    throw new ErreurApi($bloque ? 'Trop d’essais : réessayez dans ' . MINUTES_BLOCAGE . ' minutes.' : 'Code incorrect', $bloque ? 429 : 401);
}

// POST /api/admin/2fa/preparer
function routeAdmin2faPreparer(): never
{
    $a = adminConnecte();
    $l = ligneAdmin2fa($a);
    if (!empty($l['totp_actif'])) throw new ErreurApi('La double authentification est déjà activée', 409);
    $secret = base32Encoder(random_bytes(20));
    requete('UPDATE admins SET totp_secret = ?, totp_actif = 0, totp_dernier = NULL WHERE id = ?', [$secret, $a['id']]);
    $uri = 'otpauth://totp/' . rawurlencode('Kaislo:' . $l['email']) . '?secret=' . $secret . '&issuer=Kaislo&algorithm=SHA1&digits=' . TOTP_CHIFFRES . '&period=' . TOTP_PERIODE;
    repondre(['ok' => true, 'secret' => trim(chunk_split($secret, 4, ' ')), 'uri' => $uri]);
}

// POST /api/admin/2fa/activer { code, motDePasse }
function routeAdmin2faActiver(): never
{
    $a = adminConnecte();
    $e = entree();
    $l = ligneAdmin2fa($a);
    if (!empty($l['totp_actif'])) throw new ErreurApi('La double authentification est déjà activée', 409);
    if (empty($l['totp_secret'])) throw new ErreurApi('Commencez par « Activer » pour obtenir la clé', 400);
    exigerMotDePasseAdmin($l, (string) ($e['motDePasse'] ?? ''));
    $pas = totpVerifier((string) $l['totp_secret'], (string) ($e['code'] ?? ''));
    if ($pas === null) throw new ErreurApi('Code incorrect : vérifiez l’heure de votre téléphone et réessayez', 400);
    [$codes, $empreintes] = genererCodesSecours();
    requete('UPDATE admins SET totp_actif = 1, totp_dernier = ?, codes_secours = ? WHERE id = ?', [$pas, json_encode($empreintes), $a['id']]);
    requete('DELETE FROM jetons_admin WHERE admin_id = ? AND jeton_hash <> ?', [$a['id'], hash('sha256', (string) jetonRecu())]); // les autres appareils devront se reconnecter avec le code
    journaliser(null, $a['id'], 'admin-2fa-activee');
    repondre(['ok' => true, 'codesSecours' => $codes]);
}

// POST /api/admin/2fa/desactiver { code, motDePasse }
function routeAdmin2faDesactiver(): never
{
    $a = adminConnecte();
    $e = entree();
    $l = ligneAdmin2fa($a);
    if (empty($l['totp_actif'])) throw new ErreurApi('La double authentification n’est pas activée', 409);
    exigerMotDePasseAdmin($l, (string) ($e['motDePasse'] ?? ''));
    if (!codeAdminValide($l, (string) ($e['code'] ?? ''))) { noterEchec('admin-2fa|' . $a['id'], 8); throw new ErreurApi('Code incorrect', 403); }
    requete('UPDATE admins SET totp_secret = NULL, totp_actif = 0, totp_dernier = NULL, codes_secours = NULL WHERE id = ?', [$a['id']]);
    journaliser(null, $a['id'], 'admin-2fa-desactivee');
    repondre(['ok' => true]);
}

// POST /api/admin/2fa/codes { code, motDePasse } : nouveaux codes de secours (les anciens ne marchent plus)
function routeAdmin2faCodes(): never
{
    $a = adminConnecte();
    $e = entree();
    $l = ligneAdmin2fa($a);
    if (empty($l['totp_actif'])) throw new ErreurApi('La double authentification n’est pas activée', 409);
    exigerMotDePasseAdmin($l, (string) ($e['motDePasse'] ?? ''));
    if (!codeAdminValide($l, (string) ($e['code'] ?? ''), false)) { noterEchec('admin-2fa|' . $a['id'], 8); throw new ErreurApi('Code incorrect (celui de l’application, pas un code de secours)', 403); }
    [$codes, $empreintes] = genererCodesSecours();
    requete('UPDATE admins SET codes_secours = ? WHERE id = ?', [json_encode($empreintes), $a['id']]);
    journaliser(null, $a['id'], 'admin-2fa-codes');
    repondre(['ok' => true, 'codesSecours' => $codes]);
}
