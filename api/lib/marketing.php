<?php
// ------------------------------------------------------------
// TABLEAU DE BORD MARKETING (équipe Kaislo)
//   GET /api/admin/marketing[?pays=MA]   par ville : commerces et restaurants actifs, boutiques en ligne, commandes, conversion des essais
// « Actif » = commerce en essai ou abonné (ni suspendu, ni supprimé). « Payé » = a une période payée (hors activation provisoire).
// Conversion des essais = commerces payés ÷ (commerces payés + essais terminés sans paiement) : on ne compte pas les essais encore en cours.
// ------------------------------------------------------------

/** Ville comparable : minuscules, sans accents ni espaces en trop (« Casablanca », « casablanca  » → « casablanca »). */
function cleVilleMarketing(string $ville): string
{
    $v = mb_strtolower(trim($ville));
    $v = strtr($v, ['é' => 'e', 'è' => 'e', 'ê' => 'e', 'ë' => 'e', 'à' => 'a', 'â' => 'a', 'ä' => 'a', 'î' => 'i', 'ï' => 'i', 'ô' => 'o', 'ö' => 'o', 'ù' => 'u', 'û' => 'u', 'ü' => 'u', 'ç' => 'c']);
    return preg_replace('/\s+/', ' ', $v) ?? $v;
}

/** Calcule les chiffres par ville à partir des lignes brutes (testable sans base). */
function chiffresMarketing(array $commerces, array $commandes30j, string $aujourdhui): array
{
    $villes = [];
    $vide = fn (string $pays, string $nom) => ['pays' => $pays, 'ville' => $nom, 'commerces' => 0, 'actifs' => 0, 'restaurants' => 0, 'restaurantsActifs' => 0, 'bars' => 0, 'barsActifs' => 0, 'boutiquesEnLigne' => 0, 'essaisEnCours' => 0, 'essaisTermines' => 0, 'payes' => 0, 'commandes30j' => 0, 'commandesLivrees30j' => 0, 'inscrits7j' => 0];
    $il7 = date('Y-m-d', strtotime($aujourdhui . ' -7 days'));
    $parId = [];
    foreach ($commerces as $c) {
        if (!empty($c['supprime_le'])) continue;
        $cle = strtoupper((string) $c['pays']) . '|' . (cleVilleMarketing((string) $c['ville']) ?: '?');
        $villes[$cle] ??= $vide(strtoupper((string) $c['pays']), trim((string) $c['ville']) !== '' ? trim((string) $c['ville']) : 'Ville non renseignée');
        $parId[$c['id']] = $cle;
        $v = &$villes[$cle];
        $bar = in_array($c['type'], TYPES_BARS, true);
        $resto = !$bar && in_array($c['type'], TYPES_RESTAURATION, true); // restaurants et cafés ; les bars et maquis sont comptés à part
        $statut = (string) $c['statut'];
        $actif = in_array($statut, ['essai', 'actif'], true);
        $paye = !empty($c['periode_fin']) && empty($c['periode_provisoire']);
        $v['commerces']++;
        if ($resto) $v['restaurants']++;
        if ($bar) $v['bars']++;
        if ($actif) { $v['actifs']++; if ($resto) $v['restaurantsActifs']++; if ($bar) $v['barsActifs']++; }
        if ($actif && (int) ($c['boutique_active'] ?? 0) === 1) $v['boutiquesEnLigne']++;
        if (substr((string) $c['cree_le'], 0, 10) >= $il7) $v['inscrits7j']++;
        if ($paye) $v['payes']++;
        elseif ($statut === 'essai' && substr((string) $c['essai_fin'], 0, 10) >= $aujourdhui) $v['essaisEnCours']++;
        elseif (!empty($c['essai_fin']) && substr((string) $c['essai_fin'], 0, 10) < $aujourdhui) $v['essaisTermines']++;
        unset($v);
    }
    foreach ($commandes30j as $o) {
        $cle = $parId[$o['commerce_id']] ?? null;
        if ($cle === null) continue;
        $villes[$cle]['commandes30j']++;
        if ($o['statut'] === 'livree') $villes[$cle]['commandesLivrees30j']++;
    }
    $liste = array_values($villes);
    foreach ($liste as &$v) {
        $base = $v['payes'] + $v['essaisTermines'];
        $v['conversion'] = $base > 0 ? round(100 * $v['payes'] / $base) : null; // null : pas encore d'essai terminé
    }
    unset($v);
    usort($liste, fn ($a, $b) => [$b['actifs'], $b['commerces']] <=> [$a['actifs'], $a['commerces']]);
    $total = $vide('', 'Total');
    foreach ($liste as $v) foreach (array_keys($total) as $k) if (is_int($total[$k])) $total[$k] += $v[$k];
    $base = $total['payes'] + $total['essaisTermines'];
    $total['conversion'] = $base > 0 ? round(100 * $total['payes'] / $base) : null;
    return ['villes' => $liste, 'total' => $total];
}

function routeAdminMarketing(): never
{
    adminConnecte();
    $pays = strtoupper(trim((string) ($_GET['pays'] ?? '')));
    $commerces = requete('SELECT c.id, c.type, c.pays, c.ville, c.statut, c.essai_fin, c.periode_fin, c.periode_provisoire, c.cree_le, c.supprime_le, COALESCE(b.actif, 0) AS boutique_active FROM commerces c LEFT JOIN boutiques b ON b.commerce_id = c.id')->fetchAll();
    if ($pays !== '') $commerces = array_values(array_filter($commerces, fn ($c) => strtoupper((string) $c['pays']) === $pays));
    $depuis = maintenant(-30 * 86400);
    $commandes = requete('SELECT commerce_id, statut FROM commandes_en_ligne WHERE cree_le >= ?', [$depuis])->fetchAll();
    header('Cache-Control: private, no-store');
    repondre(['ok' => true] + chiffresMarketing($commerces, $commandes, gmdate('Y-m-d')));
}
