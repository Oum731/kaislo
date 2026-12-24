<?php
// ------------------------------------------------------------
// POINTS D'INVITATION
// Chaque client a un code d'invitation (« K » + 6 chiffres) et un lien (https://kaislo.com/?inv=K123456). Quand il invite :
//   - un ami qui crée son compte client                          : +10 points pour lui
//   - cet ami reçoit sa 1re commande (livrée ou retirée)          : +50 points pour lui, +20 points de bienvenue pour l'ami
//   - un commerce qui s'inscrit avec son code (code parrain)      : +100 points pour lui
// Les points se convertissent en bons : 100 points = une livraison offerte, 150 points = 20 % de réduction (plafonnée) sur les articles d'une commande.
// Un bon dure 60 jours, s'utilise sur une seule commande, et se rend si la commande est annulée.
// La réduction et la livraison offerte sont PRISES EN CHARGE PAR KAISLO : le commerçant est payé comme d'habitude. Chaque commande avec un bon garde
// le montant dû (remise_points, frais_offerts) ; l'espace Kaislo (Points) liste ce que Kaislo doit à chaque commerce et le marque « réglé ».
// Règles contre les abus : on ne s'invite pas soi-même (même numéro), une seule récompense par ami, 50 amis et 5 commerces récompensés au plus par client.
// Le barème est ici ET dans src/lib/donnees/points.js (un test vérifie qu'il est identique).
//
//   GET  /api/public/client/points                solde, code, lien, historique, bons, amis, barème
//   POST /api/public/client/points/convertir      { type: 'livraison' | 'reduction' }   → un bon
//   GET  /api/admin/points                        points en circulation et ce que Kaislo doit aux commerces
//   POST /api/admin/points/regler                 { commerceId }  marque réglées les commandes à bon de ce commerce
// ------------------------------------------------------------

const POINTS_AMI_INSCRIT = 10;
const POINTS_AMI_COMMANDE = 50;
const POINTS_BIENVENUE = 20;
const POINTS_COMMERCE = 100;
const POINTS_COUT_LIVRAISON = 100;
const POINTS_COUT_REDUCTION = 150;
const REDUCTION_BON_POURCENT = 20;
const POINTS_AMIS_MAX = 50;
const POINTS_COMMERCES_MAX = 5;
const BON_POINTS_JOURS = 60;
const TYPES_BON_POINTS = ['livraison', 'reduction'];
// Plafond de la réduction d'un bon, par devise (modifiable dans le .env : PointsPlafondReduction=MAD:100,XOF:6000). Devise absente : 20 % sans plafond.
const PLAFOND_REDUCTION_DEFAUT = 'USD:10,EUR:10,CAD:14,GBP:8,CHF:10,MAD:100,DZD:1300,TND:30,XOF:6000,XAF:6000,GNF:85000,NGN:15000,GHS:120,KES:1300,ZAR:180';

function bareme(): array
{
    return ['amiInscrit' => POINTS_AMI_INSCRIT, 'amiCommande' => POINTS_AMI_COMMANDE, 'bienvenue' => POINTS_BIENVENUE, 'commerce' => POINTS_COMMERCE,
        'coutLivraison' => POINTS_COUT_LIVRAISON, 'coutReduction' => POINTS_COUT_REDUCTION, 'reductionPourcent' => REDUCTION_BON_POURCENT, 'bonJours' => BON_POINTS_JOURS,
        'amisMax' => POINTS_AMIS_MAX, 'commercesMax' => POINTS_COMMERCES_MAX];
}

function estCodeInvitationClient(string $code): bool
{
    return (bool) preg_match('/^K\d{6}$/', $code);
}

/** Code d'invitation du client : créé la première fois qu'on le demande (« K » + 6 chiffres, unique). */
function codeInvitationDe(array $client): string
{
    if (!empty($client['code_invitation'])) return (string) $client['code_invitation'];
    for ($i = 0; $i < 20; $i++) {
        $code = 'K' . str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        if (requete('SELECT 1 FROM clients WHERE code_invitation = ?', [$code])->fetch()) continue;
        requete('UPDATE clients SET code_invitation = ? WHERE id = ? AND code_invitation IS NULL', [$code, $client['id']]);
        $lu = requete('SELECT code_invitation FROM clients WHERE id = ?', [$client['id']])->fetch();
        return (string) ($lu['code_invitation'] ?? $code);
    }
    throw new ErreurApi('Code d’invitation indisponible : réessayez');
}

function clientParCodeInvitation(string $code): ?array
{
    $code = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $code));
    if (!estCodeInvitationClient($code)) return null;
    return requete('SELECT * FROM clients WHERE code_invitation = ?', [$code])->fetch() ?: null;
}

function soldePoints(string $clientId): int
{
    return (int) (requete('SELECT COALESCE(SUM(points), 0) AS s FROM points_mouvements WHERE client_id = ?', [$clientId])->fetch()['s'] ?? 0);
}

/** Ajoute des points (une seule fois par client, motif et référence). Renvoie vrai si c'est nouveau. */
function crediterPoints(string $clientId, int $points, string $motif, string $reference): bool
{
    if (requete('SELECT 1 FROM points_mouvements WHERE client_id = ? AND motif = ? AND reference = ?', [$clientId, $motif, $reference])->fetch()) return false;
    try {
        requete('INSERT INTO points_mouvements (id, client_id, points, motif, reference, cree_le) VALUES (?, ?, ?, ?, ?, ?)', [nouvelId('pt'), $clientId, $points, $motif, $reference, maintenant()]);
    } catch (Throwable) {
        return false; // deux demandes en même temps : l'autre a gagné
    }
    return true;
}

/** Nombre d'amis (ou de commerces) déjà récompensés pour ce client. */
function recompensesDeja(string $clientId, string $motif): int
{
    return (int) requete('SELECT COUNT(*) AS n FROM points_mouvements WHERE client_id = ? AND motif = ?', [$clientId, $motif])->fetch()['n'];
}

/** À la création d'un compte client avec un code d'invitation : relie l'ami à son invitant et récompense l'invitant. Ne bloque jamais l'inscription. */
function enregistrerInvitationClient(string $amiId, string $codeSaisi): void
{
    try {
        $inviteur = clientParCodeInvitation($codeSaisi);
        $ami = requete('SELECT * FROM clients WHERE id = ?', [$amiId])->fetch();
        if (!$inviteur || !$ami || $inviteur['id'] === $ami['id'] || $inviteur['cle_telephone'] === $ami['cle_telephone']) return;
        requete('UPDATE clients SET invite_par_id = ? WHERE id = ? AND invite_par_id IS NULL', [$inviteur['id'], $amiId]);
        if (recompensesDeja($inviteur['id'], 'ami-inscrit') >= POINTS_AMIS_MAX) return;
        crediterPoints($inviteur['id'], POINTS_AMI_INSCRIT, 'ami-inscrit', $amiId);
    } catch (Throwable $e) {
        error_log('points invitation : ' . $e->getMessage());
    }
}

/** Quand une commande est livrée ou retirée : 1re commande d'un ami invité → points pour l'invitant et points de bienvenue pour l'ami. */
function recompenserPremiereCommande(array $commande): void
{
    try {
        if (empty($commande['client_id']) || (float) ($commande['total'] ?? 0) <= 0) return;
        $ami = requete('SELECT * FROM clients WHERE id = ?', [$commande['client_id']])->fetch();
        if (!$ami || empty($ami['invite_par_id']) || !empty($ami['invite_commande_le'])) return;
        $n = requete('UPDATE clients SET invite_commande_le = ? WHERE id = ? AND invite_commande_le IS NULL', [maintenant(), $ami['id']])->rowCount();
        if ($n < 1) return;
        $inviteur = requete('SELECT * FROM clients WHERE id = ?', [$ami['invite_par_id']])->fetch();
        if (!$inviteur) return;
        if (recompensesDeja($inviteur['id'], 'ami-commande') < POINTS_AMIS_MAX) crediterPoints($inviteur['id'], POINTS_AMI_COMMANDE, 'ami-commande', $ami['id']);
        crediterPoints($ami['id'], POINTS_BIENVENUE, 'bienvenue', $ami['id']);
    } catch (Throwable $e) {
        error_log('points première commande : ' . $e->getMessage());
    }
}

/** À l'inscription d'un commerce avec un code d'invitation client (code parrain « K… ») : points pour l'invitant. Renvoie l'id du client invitant ou null. */
function clientInviteurDeCommerce(string $codeSaisi, string $cleGerant): ?array
{
    $inviteur = clientParCodeInvitation($codeSaisi);
    if (!$inviteur) throw new ErreurApi('Code d’invitation inconnu : vérifiez-le, ou laissez la case vide');
    if ($inviteur['cle_telephone'] === $cleGerant) throw new ErreurApi('Ce code est le vôtre : il sert à inviter d’autres personnes.');
    return $inviteur;
}

function recompenserCommerceInvite(array $inviteur, string $commerceId): void
{
    try {
        if (recompensesDeja($inviteur['id'], 'commerce-inscrit') >= POINTS_COMMERCES_MAX) return;
        crediterPoints($inviteur['id'], POINTS_COMMERCE, 'commerce-inscrit', $commerceId);
    } catch (Throwable $e) {
        error_log('points commerce : ' . $e->getMessage());
    }
}

/** Plafond de la réduction d'un bon dans cette devise, ou null. */
function plafondReductionBon(string $devise): ?float
{
    $liste = (string) (lireFichierEnvCle('PointsPlafondReduction') ?: PLAFOND_REDUCTION_DEFAUT);
    foreach (explode(',', $liste) as $x) {
        $p = explode(':', trim($x));
        if (count($p) === 2 && strtoupper(trim($p[0])) === strtoupper($devise) && is_numeric($p[1]) && (float) $p[1] > 0) return (float) $p[1];
    }
    return null;
}

function bonVersApi(array $b): array
{
    return ['id' => $b['id'], 'type' => $b['type'], 'expire' => $b['expire_le'], 'creeLe' => $b['cree_le'], 'utilise' => !empty($b['commande_id'])];
}

/** Bons du client encore utilisables (pas utilisés, pas expirés). */
function bonsUtilisables(string $clientId): array
{
    return requete('SELECT * FROM points_bons WHERE client_id = ? AND commande_id IS NULL AND expire_le > ? ORDER BY expire_le', [$clientId, maintenant()])->fetchAll();
}

/**
 * Calcule l'effet d'un bon sur une commande, sans le consommer : [bon, remiseArticles, fraisOfferts].
 * $totalArticles : total des articles (après code promo) ; $frais : frais de livraison calculés ; $mode : 'livraison' | 'retrait' | null.
 */
function effetBonPoints(array $client, string $bonId, float $totalArticles, float $frais, ?string $mode, string $devise): array
{
    $bon = requete('SELECT * FROM points_bons WHERE id = ? AND client_id = ?', [$bonId, $client['id']])->fetch();
    if (!$bon) throw new ErreurApi('Bon introuvable', 404);
    if (!empty($bon['commande_id'])) throw new ErreurApi('Ce bon a déjà servi', 409);
    if ($bon['expire_le'] <= maintenant()) throw new ErreurApi('Ce bon a expiré', 410);
    if ($bon['type'] === 'livraison') {
        if ($mode !== 'livraison') throw new ErreurApi('Ce bon offre la livraison : choisissez « Livraison » pour l’utiliser');
        return [$bon, 0.0, $frais];
    }
    $remise = $totalArticles * REDUCTION_BON_POURCENT / 100;
    $plafond = plafondReductionBon($devise);
    if ($plafond !== null) $remise = min($remise, $plafond);
    return [$bon, arrondirMontant($remise, $devise), 0.0];
}

/** Consomme le bon pour la commande (une seule fois). */
function consommerBonPoints(string $bonId, string $commandeId): void
{
    $n = requete('UPDATE points_bons SET commande_id = ?, utilise_le = ? WHERE id = ? AND commande_id IS NULL', [$commandeId, maintenant(), $bonId])->rowCount();
    if ($n < 1) throw new ErreurApi('Ce bon a déjà servi', 409);
}

/** Commande annulée : le bon est rendu (s'il n'a pas expiré) et la commande n'est plus à la charge de Kaislo. */
function restituerBonCommande(array $commande): void
{
    if (empty($commande['bon_points_id'])) return;
    try {
        requete('UPDATE points_bons SET commande_id = NULL, utilise_le = NULL WHERE id = ? AND commande_id = ?', [$commande['bon_points_id'], $commande['id']]);
        requete('UPDATE commandes_en_ligne SET remise_points = 0, frais_offerts = 0 WHERE id = ?', [$commande['id']]);
    } catch (Throwable $e) {
        error_log('points bon rendu : ' . $e->getMessage());
    }
}

/** À appeler quand une commande passe à « livrée » (livraison ou retrait). */
function apresCommandeLivree(array $commande): void
{
    recompenserPremiereCommande($commande);
}

// ---------- Routes client ----------

function lignesHistoriquePoints(string $clientId): array
{
    return array_map(fn ($m) => ['points' => (int) $m['points'], 'motif' => $m['motif'], 'le' => $m['cree_le']],
        requete('SELECT points, motif, cree_le FROM points_mouvements WHERE client_id = ? ORDER BY cree_le DESC LIMIT 30', [$clientId])->fetchAll());
}

function reponsePoints(array $client): array
{
    $code = codeInvitationDe($client);
    $amis = (int) requete('SELECT COUNT(*) AS n FROM clients WHERE invite_par_id = ?', [$client['id']])->fetch()['n'];
    $amisCommande = (int) requete('SELECT COUNT(*) AS n FROM clients WHERE invite_par_id = ? AND invite_commande_le IS NOT NULL', [$client['id']])->fetch()['n'];
    $commerces = (int) requete('SELECT COUNT(*) AS n FROM commerces WHERE invite_client_id = ?', [$client['id']])->fetch()['n'];
    return ['ok' => true, 'solde' => soldePoints($client['id']), 'code' => $code, 'lien' => 'https://' . (domaineSite() ?: 'kaislo.com') . '/?inv=' . $code,
        'historique' => lignesHistoriquePoints($client['id']), 'bons' => array_map('bonVersApi', bonsUtilisables($client['id'])),
        'amis' => ['inscrits' => $amis, 'commandes' => $amisCommande, 'commerces' => $commerces], 'bareme' => bareme()];
}

// GET /api/public/client/points
function routeClientPoints(): never
{
    exigerLivraison();
    repondre(reponsePoints(clientConnecte()));
}

// POST /api/public/client/points/convertir { type }
function routeClientPointsConvertir(): never
{
    exigerLivraison();
    $client = clientConnecte();
    $e = entree();
    $type = (string) ($e['type'] ?? '');
    if (!in_array($type, TYPES_BON_POINTS, true)) throw new ErreurApi('Choisissez une livraison offerte ou une réduction');
    $cout = $type === 'livraison' ? POINTS_COUT_LIVRAISON : POINTS_COUT_REDUCTION;
    $pdo = base();
    $pdo->beginTransaction();
    try {
        if (soldePoints($client['id']) < $cout) throw new ErreurApi('Il vous manque ' . ($cout - soldePoints($client['id'])) . ' points pour ce bon', 409);
        $id = nouvelId('bp');
        requete('INSERT INTO points_mouvements (id, client_id, points, motif, reference, cree_le) VALUES (?, ?, ?, ?, ?, ?)', [nouvelId('pt'), $client['id'], -$cout, 'conversion', $id, maintenant()]);
        requete('INSERT INTO points_bons (id, client_id, type, points, cree_le, expire_le) VALUES (?, ?, ?, ?, ?, ?)', [$id, $client['id'], $type, $cout, maintenant(), maintenant(BON_POINTS_JOURS * 86400)]);
        $pdo->commit();
    } catch (Throwable $err) {
        $pdo->rollBack();
        throw $err;
    }
    repondre(reponsePoints($client) + ['nouveauBon' => $id], 201);
}

// ---------- Espace Kaislo ----------

// GET /api/admin/points
function routeAdminPoints(): never
{
    adminConnecte();
    $emis = (int) requete('SELECT COALESCE(SUM(points), 0) AS s FROM points_mouvements WHERE points > 0')->fetch()['s'];
    $solde = (int) requete('SELECT COALESCE(SUM(points), 0) AS s FROM points_mouvements')->fetch()['s'];
    $bons = (int) requete('SELECT COUNT(*) AS n FROM points_bons WHERE commande_id IS NULL AND expire_le > ?', [maintenant()])->fetch()['n'];
    $dus = requete("SELECT o.commerce_id, c.nom, c.devise, COUNT(*) AS commandes, COALESCE(SUM(o.remise_points), 0) AS remises, COALESCE(SUM(o.frais_offerts), 0) AS frais
        FROM commandes_en_ligne o JOIN commerces c ON c.id = o.commerce_id
        WHERE o.bon_points_id IS NOT NULL AND o.statut = 'livree' AND o.points_regle_le IS NULL GROUP BY o.commerce_id, c.nom, c.devise ORDER BY c.nom")->fetchAll();
    repondre(['ok' => true, 'pointsEmis' => $emis, 'pointsEnCirculation' => $solde, 'bonsEnAttente' => $bons, 'bareme' => bareme(),
        'aRegler' => array_map(fn ($d) => ['commerceId' => $d['commerce_id'], 'nom' => $d['nom'], 'devise' => $d['devise'], 'commandes' => (int) $d['commandes'], 'remises' => (float) $d['remises'], 'fraisOfferts' => (float) $d['frais']], $dus)]);
}

// POST /api/admin/points/regler { commerceId }
function routeAdminPointsRegler(): never
{
    $admin = adminConnecte();
    $e = entree();
    $id = (string) ($e['commerceId'] ?? '');
    $n = requete("UPDATE commandes_en_ligne SET points_regle_le = ? WHERE commerce_id = ? AND bon_points_id IS NOT NULL AND statut = 'livree' AND points_regle_le IS NULL", [maintenant(), $id])->rowCount();
    journaliser($id, null, 'points-regles', ['par' => $admin['nom'], 'commandes' => $n]);
    repondre(['ok' => true, 'commandes' => $n]);
}
