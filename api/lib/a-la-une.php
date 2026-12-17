<?php
declare(strict_types=1);

// ------------------------------------------------------------
// JOURNÉE « À LA UNE » : pendant 24 heures, un commerce passe en tête de sa ville sur l'accueil de Kaislo (avant les boutiques plus proches),
// avec un badge « À la une » et une place dans les bannières. C'est une récompense, sans argent :
//   - 3 filleuls récompensés (parrainage entre commerçants) = 1 journée ;
//   - 5 commandes livrées ou retirées sur sa boutique = 1 journée (une seule fois) ;
//   - l'équipe Kaislo peut aussi en offrir.
// Le commerçant garde ses journées en « crédits » et en active une quand il veut (boutique ouverte, abonnement à jour).
// Au plus UNE_MAX_PAR_VILLE commerces à la une en même temps dans une ville : cela garde de la valeur à la récompense.
//
//   GET  /api/a-la-une            gérant : crédits, journée en cours, progression vers la prochaine, historique
//   POST /api/a-la-une/activer    gérant : utilise un crédit, 24 h à partir de maintenant
//   GET  /api/admin/a-la-une      équipe : commerces à la une en ce moment, par ville
//   POST /api/admin/a-la-une      équipe : { commerceId, action: 'credit' | 'activer', nombre? }
// ------------------------------------------------------------

const UNE_HEURES = 24;
const UNE_MAX_PAR_VILLE = 3;
const UNE_FILLEULS_PAR_CREDIT = 3;
const UNE_COMMANDES_PAR_CREDIT = 5;

/** Commerces à la une en ce moment : ['id du commerce' => 'fin de la journée']. */
function uneActives(): array
{
    $maintenant = maintenant();
    return array_column(requete('SELECT commerce_id, MAX(fin) AS fin FROM a_la_une WHERE debut <= ? AND fin > ? GROUP BY commerce_id', [$maintenant, $maintenant])->fetchAll(), 'fin', 'commerce_id');
}

function uneVilleComplete(array $commerce): bool
{
    $maintenant = maintenant();
    $n = (int) requete('SELECT COUNT(DISTINCT a.commerce_id) AS n FROM a_la_une a JOIN commerces c ON c.id = a.commerce_id WHERE a.debut <= ? AND a.fin > ? AND c.pays = ? AND lower(c.ville) = lower(?)',
        [$maintenant, $maintenant, $commerce['pays'], (string) $commerce['ville']])->fetch()['n'];
    return $n >= UNE_MAX_PAR_VILLE;
}

/** Mode « automatique » : une journée gagnée est lancée tout de suite (si les règles le permettent). Par défaut : manuel, l'équipe est prévenue et lance. */
function uneModeAuto(): bool { return (reglageAmorac('une_mode', ['mode' => 'manuel'])['mode'] ?? 'manuel') === 'auto'; }

/** Ajoute des journées au compte d'un commerce et le prévient (la notification ne bloque jamais). */
function crediterUne(string $commerceId, int $nombre, string $raison): void
{
    if ($nombre < 1) return;
    requete('UPDATE commerces SET credits_une = COALESCE(credits_une, 0) + ?, modifie_le = ? WHERE id = ?', [$nombre, maintenant(), $commerceId]);
    journaliser($commerceId, null, 'une-credit-' . $raison, ['nombre' => $nombre]);
    $c = requete('SELECT * FROM commerces WHERE id = ?', [$commerceId])->fetch();
    $auto = uneModeAuto();
    $lancee = false;
    if ($auto && $c) { try { activerUne($c, $raison, true); $lancee = true; } catch (Throwable) { /* règles non remplies ou ville pleine : la journée reste en attente */ } }
    if ($c && $raison !== 'equipe') { // l'équipe est prévenue : lancement automatique, ou journée à lancer à la main
        diffuserAlerteEquipe('une', $lancee ? 'À la une lancé : ' . $c['nom'] : 'À lancer à la une : ' . $c['nom'],
            $c['nom'] . ' (' . $c['ville'] . ') a gagné une journée à la une (' . ($raison === 'parrainage' ? '3 filleuls' : '5 commandes livrées') . ').' . ($lancee ? ' Elle est lancée automatiquement.' : ' Elle attend votre lancement dans Admin > À la une.'), '/admin/');
    }
    if ($lancee) return;
    try {
        envoyerPush($commerceId, 'une', 'Une journée à la une vous est offerte', 'Activez-la dans le menu « À la une » : votre commerce passera en tête de votre ville pendant 24 heures.', '/app/');
    } catch (Throwable) { /* la récompense est déjà enregistrée */ }
}

/** 5 commandes livrées ou retirées : une journée, une seule fois par commerce. Appelée à chaque livraison ; jamais d'erreur visible. */
function verifierCreditUneCommandes(string $commerceId): void
{
    try {
        $livrees = (int) requete("SELECT COUNT(*) AS n FROM commandes_en_ligne WHERE commerce_id = ? AND statut = 'livree'", [$commerceId])->fetch()['n'];
        if ($livrees < UNE_COMMANDES_PAR_CREDIT) return;
        if (requete("SELECT 1 FROM journal WHERE commerce_id = ? AND action = 'une-credit-commandes'", [$commerceId])->fetch()) return;
        crediterUne($commerceId, 1, 'commandes');
    } catch (Throwable) { /* un problème ici ne doit pas gêner la livraison */ }
}

/** Parrainage : tous les UNE_FILLEULS_PAR_CREDIT filleuls récompensés, une journée de plus. */
function verifierCreditUneParrainage(string $parrainId, int $recompensesGagnees): void
{
    try {
        if ($recompensesGagnees > 0 && $recompensesGagnees % UNE_FILLEULS_PAR_CREDIT === 0) crediterUne($parrainId, 1, 'parrainage');
    } catch (Throwable) { /* idem */ }
}

/** Lance une journée à la une pour ce commerce. $creditUtilise : retire un crédit (false pour un cadeau direct de l'équipe). */
function activerUne(array $commerce, string $source, bool $creditUtilise): array
{
    $maintenant = maintenant();
    if (requete('SELECT 1 FROM a_la_une WHERE commerce_id = ? AND debut <= ? AND fin > ?', [$commerce['id'], $maintenant, $maintenant])->fetch()) throw new ErreurApi('Votre commerce est déjà à la une en ce moment', 409);
    if ($commerce['statut'] === 'suspendu') throw new ErreurApi('Ce commerce est suspendu', 403);
    if (abonnementTermine($commerce)) throw new ErreurApi('Abonnement non payé : activez-le pour passer à la une.', 403);
    $b = requete('SELECT actif, publique FROM boutiques WHERE commerce_id = ?', [$commerce['id']])->fetch();
    if (!$b || !(int) $b['actif'] || ($b['publique'] !== null && !(int) $b['publique'])) throw new ErreurApi('Ouvrez d’abord votre boutique en ligne (et gardez-la visible) : c’est elle que les clients voient à la une.');
    if (uneVilleComplete($commerce)) throw new ErreurApi('Trois commerces sont déjà à la une dans votre ville en ce moment : réessayez plus tard. Votre crédit est conservé.', 409);
    if ($creditUtilise) {
        $q = requete('UPDATE commerces SET credits_une = credits_une - 1, modifie_le = ? WHERE id = ? AND credits_une > 0', [$maintenant, $commerce['id']]);
        if ($q->rowCount() !== 1) throw new ErreurApi('Vous n’avez pas de journée à la une à utiliser', 403);
    }
    $fin = maintenant(UNE_HEURES * 3600);
    requete('INSERT INTO a_la_une (id, commerce_id, debut, fin, source, cree_le) VALUES (?, ?, ?, ?, ?, ?)', [nouvelId('un'), $commerce['id'], $maintenant, $fin, $source, $maintenant]);
    journaliser($commerce['id'], null, 'une-activee', ['source' => $source, 'fin' => $fin]);
    return ['debut' => $maintenant, 'fin' => $fin];
}

function gerantUne(): array
{
    $u = utilisateurConnecte();
    if ($u['role'] !== 'gerant') throw new ErreurApi('Réservé au gérant', 403);
    return $u;
}

// GET /api/a-la-une
function routeUneLire(): never
{
    $u = gerantUne();
    $c = requete('SELECT * FROM commerces WHERE id = ?', [$u['commerce_id']])->fetch();
    $maintenant = maintenant();
    $encours = requete('SELECT debut, fin FROM a_la_une WHERE commerce_id = ? AND debut <= ? AND fin > ? ORDER BY fin DESC LIMIT 1', [$c['id'], $maintenant, $maintenant])->fetch();
    $b = requete('SELECT actif, publique FROM boutiques WHERE commerce_id = ?', [$c['id']])->fetch();
    $gagnes = (int) requete('SELECT COUNT(*) AS n FROM commerces WHERE parrain_commerce_id = ? AND parrain_recompense_le IS NOT NULL', [$c['id']])->fetch()['n'];
    $livrees = (int) requete("SELECT COUNT(*) AS n FROM commandes_en_ligne WHERE commerce_id = ? AND statut = 'livree'", [$c['id']])->fetch()['n'];
    $dejaCommandes = (bool) requete("SELECT 1 FROM journal WHERE commerce_id = ? AND action = 'une-credit-commandes'", [$c['id']])->fetch();
    $historique = requete('SELECT debut, fin, source FROM a_la_une WHERE commerce_id = ? ORDER BY debut DESC LIMIT 10', [$c['id']])->fetchAll();
    repondre([
        'ok' => true, 'credits' => (int) ($c['credits_une'] ?? 0), 'enCours' => $encours ? ['debut' => $encours['debut'], 'fin' => $encours['fin']] : null,
        'boutiqueActive' => $b && (int) $b['actif'] === 1 && ($b['publique'] === null || (int) $b['publique'] === 1),
        'heures' => UNE_HEURES, 'maxParVille' => UNE_MAX_PAR_VILLE, 'villeComplete' => uneVilleComplete($c),
        'parrainage' => ['gagnes' => $gagnes, 'parCredit' => UNE_FILLEULS_PAR_CREDIT, 'versProchain' => $gagnes % UNE_FILLEULS_PAR_CREDIT],
        'commandes' => ['livrees' => $livrees, 'objectif' => UNE_COMMANDES_PAR_CREDIT, 'obtenu' => $dejaCommandes],
        'historique' => array_map(fn ($h) => ['debut' => $h['debut'], 'fin' => $h['fin'], 'source' => $h['source']], $historique),
    ]);
}

// POST /api/a-la-une/activer
function routeUneActiver(): never
{
    $u = gerantUne();
    $c = requete('SELECT * FROM commerces WHERE id = ?', [$u['commerce_id']])->fetch();
    $r = activerUne($c, 'credit', true);
    repondre(['ok' => true, 'enCours' => $r]);
}

// GET /api/admin/a-la-une
function routeAdminUneLire(): never
{
    adminConnecte();
    $maintenant = maintenant();
    $l = requete('SELECT a.commerce_id, a.debut, a.fin, a.source, c.nom, c.ville, c.pays FROM a_la_une a JOIN commerces c ON c.id = a.commerce_id WHERE a.fin > ? ORDER BY a.fin', [$maintenant])->fetchAll();
    $credits = requete('SELECT id, nom, ville, pays, credits_une FROM commerces WHERE credits_une > 0 ORDER BY credits_une DESC LIMIT 100')->fetchAll();
    repondre(['ok' => true, 'auto' => uneModeAuto(), 'maxParVille' => UNE_MAX_PAR_VILLE, 'heures' => UNE_HEURES,
        'enCours' => array_map(fn ($x) => ['commerceId' => $x['commerce_id'], 'nom' => $x['nom'], 'ville' => $x['ville'], 'pays' => $x['pays'], 'debut' => $x['debut'], 'fin' => $x['fin'], 'source' => $x['source'], 'actuelle' => $x['debut'] <= $maintenant], $l),
        'avecCredits' => array_map(fn ($x) => ['commerceId' => $x['id'], 'nom' => $x['nom'], 'ville' => $x['ville'], 'pays' => $x['pays'], 'credits' => (int) $x['credits_une']], $credits)]);
}

// POST /api/admin/a-la-une { commerceId, action: 'credit' | 'activer', nombre? }
function routeAdminUneAgir(): never
{
    adminConnecte();
    $e = entree();
    if (($e['action'] ?? '') === 'mode') {
        enregistrerReglageAmorac('une_mode', ['mode' => ($e['mode'] ?? '') === 'auto' ? 'auto' : 'manuel']);
        repondre(['ok' => true, 'auto' => uneModeAuto()]);
    }
    $c = requete('SELECT * FROM commerces WHERE id = ?', [(string) ($e['commerceId'] ?? '')])->fetch();
    if (!$c) throw new ErreurApi('Commerce introuvable', 404);
    $action = (string) ($e['action'] ?? '');
    if ($action === 'credit') {
        $n = max(1, min(10, (int) ($e['nombre'] ?? 1)));
        crediterUne($c['id'], $n, 'equipe');
        repondre(['ok' => true, 'credits' => (int) requete('SELECT credits_une FROM commerces WHERE id = ?', [$c['id']])->fetch()['credits_une']]);
    }
    if ($action === 'activer' || $action === 'lancer') {
        $r = activerUne($c, $action === 'lancer' ? 'credit' : 'equipe', $action === 'lancer'); // « lancer » : utilise la journée gagnée par le commerce
        repondre(['ok' => true, 'enCours' => $r]);
    }
    throw new ErreurApi('Action inconnue');
}
