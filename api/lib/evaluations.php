<?php
// ------------------------------------------------------------
// NOTES DES CLIENTS (après la livraison) : une note de 1 à 5 pour la boutique et, s'il y en a un, une note pour le livreur.
// Pas de compte : la clé de suivi de la commande suffit (la commande doit être livrée ou retirée). Une note par commande,
// modifiable pendant 48 heures. Le public voit seulement la moyenne et le nombre de notes de la boutique ; les commentaires
// ne sont lus que par le commerçant (et l'équipe Kaislo) ; la note d'un livreur n'est lue que par lui et l'équipe.
//
//   POST /api/public/commande-suivi/evaluer   { cle, boutique: { note, texte? }, livreur?: { note } }
// ------------------------------------------------------------

const EVALUATION_MODIFIABLE_SECONDES = 2592000; // 30 jours : on peut changer sa note de la boutique après avoir goûté les articles
const EVAL_ARTICLES_DELAI = 86400;               // les articles se notent 24 heures après la livraison (le temps de les essayer)
const EVAL_ARTICLES_FENETRE = 2592000;           // et jusqu'à 30 jours après

/** Moyenne et nombre de notes d'une boutique : ['moyenne' => 4.5, 'nombre' => 12] ou null s'il n'y en a pas encore. */
function noteBoutique(string $commerceId): ?array
{
    $r = requete('SELECT COUNT(*) AS n, AVG(note_boutique) AS m FROM evaluations WHERE commerce_id = ?', [$commerceId])->fetch();
    return (int) $r['n'] > 0 ? ['moyenne' => round((float) $r['m'], 1), 'nombre' => (int) $r['n']] : null;
}

/** Moyenne et nombre de notes d'un livreur (les siens seulement). */
function noteLivreur(string $livreurId): ?array
{
    $r = requete('SELECT COUNT(*) AS n, AVG(note_livreur) AS m FROM evaluations WHERE livreur_id = ? AND note_livreur IS NOT NULL', [$livreurId])->fetch();
    return (int) $r['n'] > 0 ? ['moyenne' => round((float) $r['m'], 1), 'nombre' => (int) $r['n']] : null;
}

/** Note donnée à une commande, pour l'écran de suivi du client et pour le commerçant. */
function evaluationDeCommande(string $commandeId, bool $avecTexte = true): ?array
{
    $e = requete('SELECT * FROM evaluations WHERE commande_id = ?', [$commandeId])->fetch();
    if (!$e) return null;
    return [
        'boutique' => ['note' => (int) $e['note_boutique'], 'texte' => $avecTexte ? (string) ($e['texte_boutique'] ?? '') : ''],
        'livreur' => $e['note_livreur'] !== null ? ['note' => (int) $e['note_livreur']] : null,
        'modifiable' => time() - strtotime((string) $e['cree_le']) < EVALUATION_MODIFIABLE_SECONDES,
    ];
}

/** Fenêtre pendant laquelle les articles d'une commande livrée peuvent être notés (null tant que la commande n'est pas livrée). */
function fenetreNotationArticles(array $c): ?array
{
    if (($c['statut'] ?? '') !== 'livree') return null;
    $livreeLe = strtotime((string) ($c['modifie_le'] ?? $c['cree_le']));
    $ouvre = $livreeLe + EVAL_ARTICLES_DELAI;
    return ['livreeLe' => gmdate('c', $livreeLe), 'ouvreLe' => gmdate('c', $ouvre), 'ouvert' => time() >= $ouvre && time() <= $livreeLe + EVAL_ARTICLES_FENETRE, 'ferme' => time() > $livreeLe + EVAL_ARTICLES_FENETRE];
}

/** Notes déjà données aux articles d'une commande : [produitId => ['note' => 4, 'texte' => '…']]. */
function notesArticlesDeCommande(string $commandeId): array
{
    $sortie = [];
    foreach (requete('SELECT produit_id, note, texte FROM evaluations_produits WHERE commande_id = ?', [$commandeId])->fetchAll() as $r) $sortie[$r['produit_id']] = ['note' => (int) $r['note'], 'texte' => (string) ($r['texte'] ?? '')];
    return $sortie;
}

/** Moyenne et nombre de notes de chaque article d'une boutique : [produitId => ['moyenne' => 4.6, 'nombre' => 12]]. */
function notesArticlesBoutique(string $commerceId): array
{
    $sortie = [];
    foreach (requete('SELECT produit_id, COUNT(*) AS n, AVG(note) AS m FROM evaluations_produits WHERE commerce_id = ? GROUP BY produit_id', [$commerceId])->fetchAll() as $r) $sortie[$r['produit_id']] = ['moyenne' => round((float) $r['m'], 1), 'nombre' => (int) $r['n']];
    return $sortie;
}

// POST /api/public/commande-suivi/evaluer-articles { cle, articles: [{ produitId, note, texte? }] }
function routeSuiviEvaluerArticles(): never
{
    exigerLivraison();
    $e = entree();
    $cle = (string) ($e['cle'] ?? '');
    $cleIp = 'evaluation-articles:' . adresseIp();
    verifierBlocage($cleIp);
    $c = preg_match('/^[a-f0-9]{20}$/', $cle) ? requete('SELECT * FROM commandes_en_ligne WHERE suivi_cle = ?', [$cle])->fetch() : false;
    if (!$c) { noterEchec($cleIp, 30); throw new ErreurApi('Commande introuvable', 404); }
    $f = fenetreNotationArticles($c);
    if (!$f) throw new ErreurApi('Vous pourrez noter vos articles 24 heures après la livraison', 400);
    if (!$f['ouvert']) throw new ErreurApi($f['ferme'] ? 'Le délai pour noter ces articles est dépassé' : 'Vous pourrez noter vos articles 24 heures après la livraison', 400);
    $commandes = [];
    foreach (json_decode((string) $c['lignes'], true) ?: [] as $l) $commandes[preg_replace('/:demi$/', '', (string) ($l['produitId'] ?? ''))] = (string) ($l['nom'] ?? '');
    $envoyes = 0;
    foreach ((array) ($e['articles'] ?? []) as $a) {
        $pid = (string) ($a['produitId'] ?? '');
        if (!isset($commandes[$pid])) throw new ErreurApi('Article inconnu dans cette commande', 400);
        $note = noteValide($a['note'] ?? null, $commandes[$pid] ?: 'cet article');
        $texte = mb_substr(trim((string) ($a['texte'] ?? '')), 0, 300);
        $avant = requete('SELECT 1 FROM evaluations_produits WHERE commande_id = ? AND produit_id = ?', [$c['id'], $pid])->fetch();
        if ($avant) requete('UPDATE evaluations_produits SET note = ?, texte = ?, modifie_le = ? WHERE commande_id = ? AND produit_id = ?', [$note, $texte, maintenant(), $c['id'], $pid]);
        else requete('INSERT INTO evaluations_produits (commande_id, produit_id, commerce_id, nom, note, texte, cree_le, modifie_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [$c['id'], $pid, $c['commerce_id'], mb_substr($commandes[$pid], 0, 200), $note, $texte, maintenant(), maintenant()]);
        $envoyes++;
    }
    if (!$envoyes) throw new ErreurApi('Choisissez une note pour au moins un article', 400);
    repondre(['ok' => true, 'notes' => notesArticlesDeCommande($c['id'])]);
}

function noteValide(mixed $v, string $libelle): int
{
    if (!is_numeric($v) || (int) $v != $v || (int) $v < 1 || (int) $v > 5) throw new ErreurApi("Choisissez une note de 1 à 5 : $libelle");
    return (int) $v;
}

// POST /api/public/commande-suivi/evaluer
function routeSuiviEvaluer(): never
{
    exigerLivraison();
    $e = entree();
    $cle = (string) ($e['cle'] ?? '');
    $cleIp = 'evaluation:' . adresseIp();
    verifierBlocage($cleIp);
    $c = preg_match('/^[a-f0-9]{20}$/', $cle) ? requete('SELECT * FROM commandes_en_ligne WHERE suivi_cle = ?', [$cle])->fetch() : false;
    if (!$c) { noterEchec($cleIp, 30); throw new ErreurApi('Commande introuvable', 404); }
    if ($c['statut'] !== 'livree') throw new ErreurApi('Vous pourrez noter la commande une fois qu’elle est livrée ou retirée', 400);
    $boutique = is_array($e['boutique'] ?? null) ? $e['boutique'] : [];
    $noteBoutique = noteValide($boutique['note'] ?? null, 'la boutique');
    $texte = texte($boutique, 'texte', 'le commentaire', false, 500, 'phrases');
    $livreur = is_array($e['livreur'] ?? null) ? $e['livreur'] : null;
    $noteLivreur = $livreur !== null && !empty($c['livreur_id']) ? noteValide($livreur['note'] ?? null, 'le livreur') : null;
    $existante = requete('SELECT cree_le FROM evaluations WHERE commande_id = ?', [$c['id']])->fetch();
    if ($existante && time() - strtotime((string) $existante['cree_le']) >= EVALUATION_MODIFIABLE_SECONDES) throw new ErreurApi('Cette note ne peut plus être modifiée', 400);
    if ($existante) {
        requete('UPDATE evaluations SET note_boutique = ?, texte_boutique = ?, note_livreur = ?, modifie_le = ? WHERE commande_id = ?', [$noteBoutique, $texte, $noteLivreur, maintenant(), $c['id']]);
    } else {
        requete('INSERT INTO evaluations (commande_id, commerce_id, livreur_id, note_boutique, texte_boutique, note_livreur, cree_le, modifie_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [$c['id'], $c['commerce_id'], $c['livreur_id'] ?: null, $noteBoutique, $texte, $noteLivreur, maintenant(), maintenant()]);
        try { envoyerPush($c['commerce_id'], 'avis', 'Nouvelle note', 'Commande n° ' . $c['numero'] . ' : ' . $noteBoutique . '/5.', '/app/'); } catch (Throwable) { /* le gérant la verra dans la commande */ }
    }
    repondre(['ok' => true, 'evaluation' => evaluationDeCommande($c['id'])]);
}
