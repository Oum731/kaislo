<?php
// ------------------------------------------------------------
// CODES PROMO des boutiques : le commerçant crée des codes, le client en saisit un dans son panier.
//   GET  /api/coupons                     liste des codes du commerçant (gérant)
//   POST /api/coupons                     crée / modifie un code, ou le supprime { supprimer: true } (gérant)
//   GET  /api/public/coupon?b=&code=&total=   vérifie un code pour un panier (sans le consommer)
// La remise est calculée par le serveur, sur le prix des articles (jamais sur la livraison), et payée par le commerçant.
// Elle est enregistrée sur la commande (remise, coupon_code) ; la commission Kaislo se calcule sur ce que le client paie.
// ------------------------------------------------------------

function couponVersApi(array $r): array
{
    return ['id' => $r['id'], 'code' => $r['code'], 'type' => $r['type'], 'valeur' => (float) $r['valeur'], 'minimum' => (float) ($r['minimum'] ?? 0),
        'expire' => $r['expire_le'] ?: null, 'max' => $r['max_utilisations'] !== null ? (int) $r['max_utilisations'] : null,
        'utilisations' => (int) ($r['utilisations'] ?? 0), 'actif' => (int) $r['actif'] === 1];
}

function codeCouponNormalise(string $code): string
{
    return strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $code));
}

function routeCouponsLire(): never
{
    $u = utilisateurConnecte();
    if ($u['role'] !== 'gerant') throw new ErreurApi('Réservé au gérant', 403);
    $l = requete('SELECT * FROM coupons WHERE commerce_id = ? ORDER BY cree_le DESC', [$u['commerce_id']])->fetchAll();
    repondre(['ok' => true, 'coupons' => array_map('couponVersApi', $l)]);
}

function routeCouponsEcrire(): never
{
    $u = utilisateurConnecte();
    if ($u['role'] !== 'gerant') throw new ErreurApi('Réservé au gérant', 403);
    $e = entree();
    $id = (string) ($e['id'] ?? '');
    if ($id !== '') {
        $ancien = requete('SELECT * FROM coupons WHERE id = ? AND commerce_id = ?', [$id, $u['commerce_id']])->fetch();
        if (!$ancien) throw new ErreurApi('Code introuvable', 404);
        if (!empty($e['supprimer'])) { requete('DELETE FROM coupons WHERE id = ?', [$id]); repondre(['ok' => true]); }
    } else {
        $ancien = null;
        if ((int) requete('SELECT COUNT(*) AS n FROM coupons WHERE commerce_id = ?', [$u['commerce_id']])->fetch()['n'] >= 50) throw new ErreurApi('50 codes au maximum : supprimez les anciens');
    }
    $code = codeCouponNormalise((string) ($e['code'] ?? ($ancien['code'] ?? '')));
    if (strlen($code) < 3 || strlen($code) > 20) throw new ErreurApi('Le code : 3 à 20 lettres ou chiffres (ex : BIENVENUE10)');
    $type = ($e['type'] ?? ($ancien['type'] ?? '')) === 'montant' ? 'montant' : 'pourcentage';
    $valeur = (float) ($e['valeur'] ?? ($ancien['valeur'] ?? 0));
    if ($valeur <= 0) throw new ErreurApi('Indiquez la remise');
    if ($type === 'pourcentage' && $valeur > 100) throw new ErreurApi('Un pourcentage ne peut pas dépasser 100');
    $minimum = max(0.0, (float) ($e['minimum'] ?? ($ancien['minimum'] ?? 0)));
    $expire = (string) ($e['expire'] ?? ($ancien['expire_le'] ?? ''));
    if ($expire !== '' && !preg_match('/^\d{4}-\d\d-\d\d$/', $expire)) throw new ErreurApi('Date de fin invalide');
    $max = array_key_exists('max', $e) ? ($e['max'] === null || $e['max'] === '' ? null : max(1, (int) $e['max'])) : ($ancien ? $ancien['max_utilisations'] : null);
    $actif = array_key_exists('actif', $e) ? (!empty($e['actif']) ? 1 : 0) : ($ancien ? (int) $ancien['actif'] : 1);
    $doublon = requete('SELECT id FROM coupons WHERE commerce_id = ? AND code = ?', [$u['commerce_id'], $code])->fetch();
    if ($doublon && $doublon['id'] !== $id) throw new ErreurApi('Ce code existe déjà', 409);
    if ($ancien) {
        requete('UPDATE coupons SET code = ?, type = ?, valeur = ?, minimum = ?, expire_le = ?, max_utilisations = ?, actif = ? WHERE id = ?', [$code, $type, $valeur, $minimum, $expire ?: null, $max, $actif, $id]);
    } else {
        $id = nouvelId('cp');
        requete('INSERT INTO coupons (id, commerce_id, code, type, valeur, minimum, expire_le, max_utilisations, utilisations, actif, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)', [$id, $u['commerce_id'], $code, $type, $valeur, $minimum, $expire ?: null, $max, $actif, maintenant()]);
    }
    repondre(['ok' => true, 'coupon' => couponVersApi(requete('SELECT * FROM coupons WHERE id = ?', [$id])->fetch())]);
}

/** Code valable pour ce panier ? Renvoie [ligne du code, remise] ou lève une erreur claire. $total = prix des articles, sans livraison. */
function appliquerCoupon(string $commerceId, string $code, float $total, string $devise): array
{
    $code = codeCouponNormalise($code);
    $r = $code === '' ? false : requete('SELECT * FROM coupons WHERE commerce_id = ? AND code = ?', [$commerceId, $code])->fetch();
    if (!$r || (int) $r['actif'] !== 1) throw new ErreurApi('Ce code promo n’existe pas ou n’est plus valable');
    if (!empty($r['expire_le']) && $r['expire_le'] < gmdate('Y-m-d')) throw new ErreurApi('Ce code promo est expiré');
    if ($r['max_utilisations'] !== null && (int) $r['utilisations'] >= (int) $r['max_utilisations']) throw new ErreurApi('Ce code promo a déjà été utilisé le nombre de fois autorisé');
    $minimum = (float) ($r['minimum'] ?? 0);
    if ($minimum > 0 && $total < $minimum) throw new ErreurApi('Ce code demande une commande d’au moins ' . rtrim(rtrim(number_format($minimum, 2, ',', ' '), '0'), ',') . ' ' . $devise);
    $remise = $r['type'] === 'montant' ? (float) $r['valeur'] : $total * (float) $r['valeur'] / 100;
    $remise = arrondirMontant(min($remise, $total), $devise);
    return [$r, $remise];
}

function routeCouponVerifier(): never
{
    [$b, $c] = boutiqueParSlug(strtolower((string) ($_GET['b'] ?? '')));
    $cleIp = 'coupon:' . adresseIp();
    verifierBlocage($cleIp);
    try {
        [$r, $remise] = appliquerCoupon($c['id'], (string) ($_GET['code'] ?? ''), (float) ($_GET['total'] ?? 0), $c['devise']);
    } catch (ErreurApi $err) {
        noterEchec($cleIp, 30); // empêche de deviner les codes
        throw $err;
    }
    header('Cache-Control: private, no-store');
    repondre(['ok' => true, 'code' => $r['code'], 'remise' => $remise]);
}
