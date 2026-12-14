<?php
// ------------------------------------------------------------
// PRIX DE LA LIVRAISON : calculé automatiquement, comme chez Glovo. Ni le commerçant ni le client ne saisissent un prix.
//   prix = base + prix au kilomètre × distance (boutique → adresse du client), borné par un minimum et un maximum, un barème PAR DEVISE.
// La distance est celle à vol d'oiseau × 1,35 (les routes ne sont pas droites), calculée avec la position de la boutique et l'adresse du client
// localisée par OpenStreetMap (Nominatim, résultat gardé dans la table « geocodes » : une adresse n'est cherchée qu'une fois).
// Sans position connue (adresse introuvable), le prix est celui d'une course de DISTANCE_PAR_DEFAUT_KM kilomètres.
// Le barème se règle dans l'espace Kaislo (Livraison) ; il est gardé dans reglages_amorac (clé « tarifs_livraison »).
//
//   POST /api/public/livraison/devis  { b, adresse }    → { ok, frais, devise, distanceKm }   (le client voit le prix avant de commander)
//   GET  /api/admin/tarifs-livraison                    → { ok, tarifs: { FCFA: { base, parKm, minimum, maximum }, … } }
//   POST /api/admin/tarifs-livraison { tarifs }         (administrateur)
// ------------------------------------------------------------

const DISTANCE_PAR_DEFAUT_KM = 3.0;
const COEFFICIENT_ROUTE = 1.35;

/** Barème de départ par devise. MAD, GNF, USD, CAD : 10 MAD de base + 1 MAD par km et équivalents (1 MAD ≈ 880 GNF ; 1 USD ≈ 9,3 MAD ; 1 CAD ≈ 6,7 MAD).
 *  FCFA et EUR : calés sur les prix relevés sur le terrain (décembre 2026) : Abidjan 1 000 à 1 500 FCFA sous 5 km, Dakar 1 000 à 2 000, Douala 1 000 à 2 500 ; France 1,5 à 6 € côté client, livreur ≈ 4,5 à 5,65 € par course.
 *  À ajuster dans l'espace Kaislo. */
const TARIFS_LIVRAISON_DEFAUT = [
    'MAD' => ['base' => 10, 'parKm' => 1, 'minimum' => 10, 'maximum' => 50],
    'FCFA' => ['base' => 500, 'parKm' => 150, 'minimum' => 800, 'maximum' => 3500],
    'GNF' => ['base' => 9000, 'parKm' => 900, 'minimum' => 9000, 'maximum' => 45000],
    'EUR' => ['base' => 2, 'parKm' => 0.5, 'minimum' => 2.5, 'maximum' => 8],
    'USD' => ['base' => 1.1, 'parKm' => 0.11, 'minimum' => 1.1, 'maximum' => 5.5],
    'CAD' => ['base' => 1.5, 'parKm' => 0.15, 'minimum' => 1.5, 'maximum' => 7.5],
];

/** Barème en vigueur : celui de l'équipe Kaislo, complété par les valeurs de départ. */
function tarifsLivraison(): array
{
    $ligne = requete("SELECT valeur FROM reglages_amorac WHERE cle = 'tarifs_livraison'")->fetch();
    $saisis = $ligne ? (json_decode((string) $ligne['valeur'], true) ?: []) : [];
    $t = [];
    foreach (TARIFS_LIVRAISON_DEFAUT as $devise => $d) $t[$devise] = array_merge($d, array_intersect_key((array) ($saisis[$devise] ?? []), $d));
    return $t;
}

/** Adresse → ['lat', 'lng'] ou null. Une adresse trouvée est gardée pour toujours dans « geocodes » ; une adresse introuvable n'est pas re-cherchée pendant 6 heures (un réseau en panne ne doit pas la condamner). */
function localiserAdresse(string $adresse, string $ville, string $pays): ?array
{
    if (strtolower((string) lireFichierEnvCle('Geocodage')) === 'non') return null;
    $cle = sha1(mb_strtolower(trim($adresse) . '|' . trim($ville) . '|' . strtoupper($pays)));
    $g = requete('SELECT lat, lng, cree_le FROM geocodes WHERE cle = ?', [$cle])->fetch();
    if ($g) {
        if ($g['lat'] !== null) return ['lat' => (float) $g['lat'], 'lng' => (float) $g['lng']];
        if ($g['cree_le'] >= maintenant(-6 * 3600)) return null;
        requete('DELETE FROM geocodes WHERE cle = ?', [$cle]);
    }
    $p = geocoderAdresse($adresse, $ville, $pays);
    requete('INSERT INTO geocodes (cle, lat, lng, cree_le) VALUES (?, ?, ?, ?)', [$cle, $p['lat'] ?? null, $p['lng'] ?? null, maintenant()]);
    return $p;
}

/** Point de la boutique : sa position enregistrée, sinon son quartier et sa ville. */
function pointBoutique(array $b, array $c): ?array
{
    if ($b['lat'] !== null && $b['lng'] !== null) return ['lat' => (float) $b['lat'], 'lng' => (float) $b['lng']];
    return localiserAdresse(trim((string) ($c['quartier'] ?? '')), (string) $c['ville'], (string) $c['pays']);
}

/** Prix de la livraison d'une commande : ['frais' => float, 'devise', 'distanceKm' => ?float (à vol d'oiseau × 1,35), 'estime' => bool (distance par défaut)]. */
function fraisLivraisonAuto(array $b, array $c, string $adresse): array
{
    $devise = (string) $c['devise'];
    $t = tarifsLivraison()[$devise] ?? null;
    if ($t === null) return ['frais' => 0.0, 'devise' => $devise, 'distanceKm' => null, 'estime' => true]; // devise sans barème : livraison offerte plutôt qu'un prix inventé
    $km = null;
    $depart = pointBoutique($b, $c);
    $dest = $depart && trim($adresse) !== '' ? localiserAdresse($adresse, (string) $c['ville'], (string) $c['pays']) : null;
    // Une adresse localisée à plus de 60 km de la boutique est une homonyme d'une autre ville : on l'écarte
    if ($depart && $dest) {
        $vol = distanceKm($depart['lat'], $depart['lng'], $dest['lat'], $dest['lng']);
        if ($vol <= 60) $km = $vol * COEFFICIENT_ROUTE;
    }
    $parcours = $km ?? DISTANCE_PAR_DEFAUT_KM;
    $prix = (float) $t['base'] + (float) $t['parKm'] * $parcours;
    $prix = max($prix, (float) $t['minimum']);
    if ((float) $t['maximum'] > 0) $prix = min($prix, (float) $t['maximum']);
    return ['frais' => arrondirMontant($prix, $devise), 'devise' => $devise, 'distanceKm' => $km === null ? null : round($km, 1), 'estime' => $km === null];
}

// POST /api/public/livraison/devis { b, adresse }
function routeLivraisonDevis(): never
{
    exigerLivraison();
    $e = entree();
    $cleIp = 'devis-livraison:' . adresseIp();
    verifierBlocage($cleIp);
    if (noterEchec($cleIp, 120)) throw new ErreurApi('Trop de demandes : réessayez dans un instant.', 429);
    [$b, $c] = boutiqueParSlug(strtolower((string) ($e['b'] ?? '')));
    $adresse = mb_substr(trim((string) ($e['adresse'] ?? '')), 0, 200);
    $r = fraisLivraisonAuto($b, $c, $adresse);
    header('Cache-Control: private, no-store');
    repondre(['ok' => true, 'frais' => $r['frais'], 'devise' => $r['devise'], 'distanceKm' => $r['distanceKm']]);
}

// GET /api/admin/tarifs-livraison
function routeAdminTarifsLivraison(): never
{
    adminConnecte();
    repondre(['ok' => true, 'tarifs' => tarifsLivraison(), 'defaut' => TARIFS_LIVRAISON_DEFAUT]);
}

// POST /api/admin/tarifs-livraison { tarifs: { FCFA: { base, parKm, minimum, maximum }, … } }
function routeAdminTarifsLivraisonEcrire(): never
{
    $admin = adminConnecte(true);
    $entrant = entree()['tarifs'] ?? null;
    if (!is_array($entrant)) throw new ErreurApi('Barème manquant');
    $t = tarifsLivraison();
    foreach ($entrant as $devise => $d) {
        if (!isset(TARIFS_LIVRAISON_DEFAUT[$devise]) || !is_array($d)) continue;
        foreach (['base', 'parKm', 'minimum', 'maximum'] as $champ) {
            if (!array_key_exists($champ, $d)) continue;
            if (!is_numeric($d[$champ]) || (float) $d[$champ] < 0 || (float) $d[$champ] > 10000000) throw new ErreurApi('Montant invalide pour ' . $devise . ' (' . $champ . ')');
            $t[$devise][$champ] = round((float) $d[$champ], 2);
        }
        if ($t[$devise]['maximum'] > 0 && $t[$devise]['maximum'] < $t[$devise]['minimum']) throw new ErreurApi('Le maximum de ' . $devise . ' doit être au moins égal au minimum');
    }
    requete('DELETE FROM reglages_amorac WHERE cle = ?', ['tarifs_livraison']);
    requete('INSERT INTO reglages_amorac (cle, valeur, modifie_le) VALUES (?, ?, ?)', ['tarifs_livraison', json_encode($t), maintenant()]);
    journaliser(null, $admin['id'], 'tarifs-livraison', ['par' => $admin['email']]);
    repondre(['ok' => true, 'tarifs' => $t]);
}
