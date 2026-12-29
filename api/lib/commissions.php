<?php
// ------------------------------------------------------------
// COMMISSION SUR LES COMMANDES (à la place de l'abonnement, pour les restaurants qui le choisissent)
//
// Un commerce a un « modèle de tarif » : 'abonnement' (par défaut) ou 'commission'. Avec la commission, pas d'essai ni d'échéance :
// Kaislo prélève un pourcentage sur chaque commande LIVRÉE ou RETIRÉE qui passe par Kaislo (hors frais de livraison) ;
// la caisse, le stock et les rapports restent sans frais.
//   - commande trouvée grâce à Kaislo (accueil par proximité)       : CommissionKaislo   (12 % par défaut)
//   - commande d'un client du commerçant (lien direct, QR)           : CommissionDirecte  (2,5 % par défaut), plafonnée par mois
//   - plafond mensuel de la commission directe, par devise            : CommissionPlafond=MAD:500,XOF:30000,EUR:50  (sans plafond si la devise n'est pas listée)
//   - commande remboursée (paiement en ligne) : aucune commission
// Le commercial qui a apporté un restaurant à la commission touche une part (20 % par défaut) de ce que Kaislo gagne sur ses commandes :
// voir synchroniserCommissionsRestaurants() dans commerciaux.php.
// Réglages du .env : ModeleRestaurant=abonnement pour revenir à l'abonnement (par défaut, les restaurants, cafés, bars et maquis prennent la commission, sans commission les 15 premiers jours), CommissionKaislo, CommissionDirecte, CommissionPlafond.
// L'équipe peut changer le modèle d'un commerce à la main (espace Kaislo). La commission est réglée par le commerçant à Kaislo, une fois par mois :
// relevé dans l'application, suivi et « réglé » dans l'espace Kaislo. Kaislo ne touche pas l'argent des clients.
//
//   GET  /api/commissions?mois=AAAA-MM        relevé du commerçant (lignes, totaux, plafond)
//   GET  /api/admin/commissions-commandes?mois=AAAA-MM  tous les commerces : total dû et réglé
//   POST /api/admin/commissions-commandes               { commerceId, mois, action: 'regler' | 'annuler-reglement' }
// ------------------------------------------------------------

const ORIGINES_COMMANDE = ['accueil', 'direct'];

function nombreEnv(string $cle, float $defaut): float
{
    $v = lireFichierEnvCle($cle);
    return $v === null || $v === '' ? $defaut : max(0.0, min(50.0, (float) str_replace(',', '.', $v)));
}

function tauxCommission(string $origine): float
{
    return $origine === 'direct' ? nombreEnv('CommissionDirecte', 2.5) : nombreEnv('CommissionKaislo', 12.0);
}

/** Plafond mensuel de la commission directe dans cette devise, ou null. */
function plafondCommission(string $devise): ?float
{
    foreach (explode(',', (string) (lireFichierEnvCle('CommissionPlafond') ?? '')) as $x) {
        $p = explode(':', trim($x));
        if (count($p) === 2 && strtoupper(trim($p[0])) === strtoupper($devise) && is_numeric($p[1]) && (float) $p[1] > 0) return (float) $p[1];
    }
    return null;
}

function modeleTarif(array $commerce): string
{
    return ($commerce['modele_tarif'] ?? '') === 'commission' ? 'commission' : 'abonnement';
}

/** Modèle donné à un NOUVEAU commerce : la commission pour les restaurants, cafés, bars et maquis (« ModeleRestaurant=abonnement » dans le .env pour revenir à l'abonnement), l'abonnement pour les autres. */
function modeleNouveauCommerce(string $type): string
{
    return strtolower((string) (lireFichierEnvCle('ModeleRestaurant') ?? 'commission')) !== 'abonnement' && in_array($type, TYPES_RESTAURATION, true) ? 'commission' : 'abonnement';
}

/** Fixe la commission d'une commande qui vient d'être livrée ou retirée (une seule fois). */
function fixerCommissionCommande(array $c): void
{
    if (!empty($c['commission_plateforme_le'])) return;
    $commerce = requete('SELECT modele_tarif, cree_le FROM commerces WHERE id = ?', [$c['commerce_id']])->fetch();
    if (!$commerce || modeleTarif($commerce) !== 'commission') return;
    $origine = in_array($c['origine'] ?? '', ORIGINES_COMMANDE, true) ? $c['origine'] : 'accueil';
    $taux = tauxCommission($origine);
    // Les 15 premiers jours qui suivent l'inscription (la période d'essai), le restaurant ne paie aucune commission
    if (!empty($commerce['cree_le']) && strtotime((string) ($c['cree_le'] ?? maintenant())) < strtotime((string) $commerce['cree_le']) + DUREE_ESSAI_JOURS * 86400) $taux = 0.0;
    $base = max(0.0, (float) $c['total'] - (float) ($c['frais'] ?? 0)); // les frais de livraison ne portent pas de commission
    requete('UPDATE commandes_en_ligne SET commission_plateforme = ?, commission_taux = ?, commission_plateforme_le = ? WHERE id = ? AND commission_plateforme_le IS NULL',
        [arrondirMontant($base * $taux / 100, $c['devise']), $taux, maintenant(), $c['id']]);
}

function moisValide(string $mois): string
{
    return preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $mois) ? $mois : gmdate('Y-m');
}

/** Relevé d'un mois : lignes, total « Kaislo », total « direct » avant et après plafond, total dû. */
function releveCommissions(string $commerceId, string $mois): array
{
    $lignes = requete("SELECT numero, total, frais, devise, origine, commission_plateforme, commission_taux, commission_plateforme_le, paiement_statut, statut
        FROM commandes_en_ligne WHERE commerce_id = ? AND commission_plateforme_le IS NOT NULL AND SUBSTR(commission_plateforme_le, 1, 7) = ? ORDER BY commission_plateforme_le", [$commerceId, $mois])->fetchAll();
    $devise = (string) (requete('SELECT devise FROM commerces WHERE id = ?', [$commerceId])->fetch()['devise'] ?? '');
    $sortie = []; $accueil = 0.0; $direct = 0.0;
    foreach ($lignes as $l) {
        $remboursee = in_array((string) $l['paiement_statut'], ['rembourse', 'a_rembourser'], true) || (string) ($l['statut'] ?? '') === 'annulee'; // payée en ligne puis remboursée, ou annulée après coup : aucune commission
        $m = $remboursee ? 0.0 : (float) $l['commission_plateforme'];
        if (($l['origine'] ?? 'accueil') === 'direct') $direct += $m; else $accueil += $m;
        $sortie[] = ['numero' => (int) $l['numero'], 'le' => $l['commission_plateforme_le'], 'total' => (float) $l['total'], 'origine' => $l['origine'] === 'direct' ? 'direct' : 'accueil', 'taux' => (float) $l['commission_taux'], 'commission' => $m, 'remboursee' => $remboursee];
    }
    $plafond = plafondCommission($devise);
    $directApres = $plafond !== null ? min($direct, $plafond) : $direct;
    $regle = requete('SELECT regle_le, montant FROM commissions_reglees WHERE commerce_id = ? AND mois = ?', [$commerceId, $mois])->fetch();
    $total = $accueil + $directApres;
    // Règlement unique : les bons de points pris en charge par Kaislo (lib/points.php) se déduisent de la commission du même mois
    $points = pointsAdeduire($commerceId, $mois, $regle['regle_le'] ?? null);
    return ['mois' => $mois, 'devise' => $devise, 'lignes' => $sortie, 'accueil' => $accueil, 'direct' => $direct, 'plafond' => $plafond, 'directApresPlafond' => $directApres,
        'total' => $total, 'pointsDeduits' => $points, 'net' => $total - $points, 'regleLe' => $regle['regle_le'] ?? null];
}

/**
 * Bons de points (livraison offerte, réduction) utilisés sur les commandes livrées du mois et pris en charge par Kaislo : ils se déduisent de la commission.
 * On ne compte pas ceux déjà remboursés à part (écran Points) ; ceux réglés avec ce mois ($regleLe) restent comptés pour garder le relevé stable.
 */
function pointsAdeduire(string $commerceId, string $mois, ?string $regleLe): float
{
    $r = requete("SELECT COALESCE(SUM(remise_points + frais_offerts), 0) AS s FROM commandes_en_ligne
        WHERE commerce_id = ? AND bon_points_id IS NOT NULL AND statut = 'livree' AND commission_plateforme_le IS NOT NULL AND SUBSTR(commission_plateforme_le, 1, 7) = ?
        AND (points_regle_le IS NULL OR points_regle_le = ?)", [$commerceId, $mois, $regleLe ?? ''])->fetch();
    return (float) $r['s'];
}

/**
 * Ce que le restaurant doit à Kaislo : le mois en cours (nombre de commandes, trouvées par Kaislo ou directes, et montant) et les mois terminés
 * pas encore réglés. Un mois est réglé quand l'équipe Kaislo l'a marqué « réglé » (commissions_reglees).
 */
function soldeCommissions(string $commerceId): array
{
    $courant = gmdate('Y-m');
    $mois = array_column(requete("SELECT DISTINCT SUBSTR(commission_plateforme_le, 1, 7) AS m FROM commandes_en_ligne WHERE commerce_id = ? AND commission_plateforme_le IS NOT NULL ORDER BY m", [$commerceId])->fetchAll(), 'm');
    if (!in_array($courant, $mois, true)) $mois[] = $courant;
    $du = 0.0; $anterieurs = []; $moisCourant = null;
    foreach ($mois as $m) {
        $r = releveCommissions($commerceId, $m);
        $comptees = array_values(array_filter($r['lignes'], fn ($l) => !$l['remboursee']));
        if ($m === $courant) {
            $moisCourant = ['mois' => $m, 'nbCommandes' => count($comptees), 'nbAccueil' => count(array_filter($comptees, fn ($l) => $l['origine'] === 'accueil')),
                'nbDirect' => count(array_filter($comptees, fn ($l) => $l['origine'] === 'direct')), 'total' => $r['total'], 'pointsDeduits' => $r['pointsDeduits'], 'net' => $r['net'], 'regleLe' => $r['regleLe']];
        }
        if (!$r['regleLe'] && $r['net'] > 0) {
            $du += $r['net'];
            if ($m < $courant) $anterieurs[] = ['mois' => $m, 'nbCommandes' => count($comptees), 'total' => $r['net'], 'pointsDeduits' => $r['pointsDeduits']];
        }
    }
    return ['devise' => $moisCourant ? releveCommissions($commerceId, $courant)['devise'] : '', 'du' => $du, 'moisCourant' => $moisCourant, 'anterieursNonRegles' => $anterieurs];
}

// GET /api/commissions
function routeCommissions(): never
{
    $u = utilisateurConnecte();
    $c = requete('SELECT * FROM commerces WHERE id = ?', [$u['commerce_id']])->fetch();
    $mois = moisValide((string) ($_GET['mois'] ?? ''));
    repondre(['ok' => true, 'modele' => modeleTarif($c), 'taux' => ['accueil' => tauxCommission('accueil'), 'direct' => tauxCommission('direct')], 'releve' => releveCommissions($u['commerce_id'], $mois), 'solde' => soldeCommissions($u['commerce_id'])]);
}

// GET /api/admin/commissions
function routeAdminCommissionsCommandes(): never
{
    adminConnecte();
    $mois = moisValide((string) ($_GET['mois'] ?? ''));
    $commerces = requete("SELECT id, nom, ville, pays, devise FROM commerces WHERE modele_tarif = 'commission' ORDER BY nom")->fetchAll();
    $liste = [];
    foreach ($commerces as $c) {
        $r = releveCommissions($c['id'], $mois);
        $liste[] = ['commerceId' => $c['id'], 'nom' => $c['nom'], 'ville' => $c['ville'], 'pays' => $c['pays'], 'devise' => $c['devise'], 'commandes' => count($r['lignes']), 'accueil' => $r['accueil'], 'direct' => $r['directApresPlafond'], 'total' => $r['total'], 'pointsDeduits' => $r['pointsDeduits'], 'net' => $r['net'], 'regleLe' => $r['regleLe']];
    }
    repondre(['ok' => true, 'mois' => $mois, 'commerces' => $liste]);
}

// POST /api/admin/commissions
function routeAdminCommissionsCommandesAgir(): never
{
    $admin = adminConnecte(true);
    $e = entree();
    $mois = moisValide((string) ($e['mois'] ?? ''));
    $c = requete('SELECT id FROM commerces WHERE id = ? AND modele_tarif = ?', [(string) ($e['commerceId'] ?? ''), 'commission'])->fetch();
    if (!$c) throw new ErreurApi('Commerce introuvable', 404);
    $action = (string) ($e['action'] ?? '');
    if ($action === 'regler') {
        // Règlement unique : le montant gardé est le net (commission moins bons de points) et les bons du mois sont marqués remboursés avec lui
        $ancien = requete('SELECT regle_le FROM commissions_reglees WHERE commerce_id = ? AND mois = ?', [$c['id'], $mois])->fetch();
        if ($ancien) requete('UPDATE commandes_en_ligne SET points_regle_le = NULL WHERE commerce_id = ? AND points_regle_le = ?', [$c['id'], $ancien['regle_le']]);
        requete('DELETE FROM commissions_reglees WHERE commerce_id = ? AND mois = ?', [$c['id'], $mois]);
        $r = releveCommissions($c['id'], $mois);
        $quand = maintenant();
        requete('INSERT INTO commissions_reglees (commerce_id, mois, montant, regle_le, par) VALUES (?, ?, ?, ?, ?)', [$c['id'], $mois, $r['net'], $quand, $admin['nom']]);
        requete("UPDATE commandes_en_ligne SET points_regle_le = ? WHERE commerce_id = ? AND bon_points_id IS NOT NULL AND statut = 'livree' AND points_regle_le IS NULL AND commission_plateforme_le IS NOT NULL AND SUBSTR(commission_plateforme_le, 1, 7) = ?", [$quand, $c['id'], $mois]);
    } elseif ($action === 'annuler-reglement') {
        $ancien = requete('SELECT regle_le FROM commissions_reglees WHERE commerce_id = ? AND mois = ?', [$c['id'], $mois])->fetch();
        if ($ancien) requete('UPDATE commandes_en_ligne SET points_regle_le = NULL WHERE commerce_id = ? AND points_regle_le = ?', [$c['id'], $ancien['regle_le']]);
        requete('DELETE FROM commissions_reglees WHERE commerce_id = ? AND mois = ?', [$c['id'], $mois]);
    } else {
        throw new ErreurApi('Action inconnue');
    }
    journaliser($c['id'], null, 'commission-' . $action, ['mois' => $mois, 'par' => $admin['nom']]);
    synchroniserCommissionsRestaurants(); // la part du commercial devient « à payer » quand le restaurant a réglé son mois
    repondre(['ok' => true]);
}
