<?php
// ------------------------------------------------------------
// CATALOGUE QUI S'ENRICHIT TOUT SEUL : types de commerce, villes et pays saisis librement
//
// Quand un commerçant choisit « Autre commerce », il écrit lui-même son type ; une ville absente de la liste se saisit à la main ; « Autre pays »
// demande le nom du pays. Chaque saisie est normalisée (accents, majuscules, doublons proches) puis comptée : un même libellé saisi par
// `SuggestionsSeuil` commerces DIFFÉRENTS (3 par défaut, réglage du .env) devient un choix de la liste pour tout le monde (types et villes).
// L'équipe Kaislo peut aussi valider, corriger le libellé ou refuser une saisie (espace Kaislo → Catalogue). Le commerce est créé dans tous les cas :
// une saisie libre ne bloque jamais l'inscription.
// Les PAYS suivent la même règle, avec une limite : un pays validé devient un choix proposé sous « Autre pays » (il évite les fautes de frappe et
// les doublons), mais il garde les règles de « Autre pays » (tarifs en dollars, numéros libres) tant que l'équipe ne l'a pas ajouté à api/lib/pays.json
// avec sa devise, ses règles de numéros et ses moyens de paiement.
//
//   GET  /api/catalogue-ajoute?pays=MA   { types: [{ nom }], villes: [nom] }  (saisies devenues des choix)
//   GET  /api/admin/suggestions          toutes les saisies, avec leur nombre de commerces
//   POST /api/admin/suggestions          { id, action: 'valider' | 'refuser' | 'attente', libelle? }
// ------------------------------------------------------------

const GENRES_CATALOGUE = ['type', 'ville', 'pays'];

/** Clé de comparaison : sans accents ni ponctuation, minuscules, espaces simples. */
function cleCatalogue(string $t): string
{
    return normaliserVille($t);
}

/** Libellé propre d'une saisie libre, ou null si elle n'est pas acceptable (trop courte, chiffres, adresse web…). */
function libelleCatalogue(string $saisie): ?string
{
    $t = trim((string) preg_replace('/\s+/u', ' ', $saisie));
    $lg = mb_strlen($t);
    if ($lg < 3 || $lg > 60) return null;
    if (!preg_match('/^\p{L}[\p{L}\p{M}\s\'’\-\.&\/()]*$/u', $t) || preg_match('#https?|www\.|\.com#i', $t)) return null;
    if ($t === mb_strtoupper($t)) $t = mb_convert_case($t, MB_CASE_TITLE, 'UTF-8'); // « BOUTIQUE DE JOUETS » → « Boutique De Jouets »
    return mb_strtoupper(mb_substr($t, 0, 1)) . mb_substr($t, 1);
}

function seuilCatalogue(): int
{
    $v = (int) (lireFichierEnvCle('SuggestionsSeuil') ?? 3);
    return max(1, min(50, $v ?: 3));
}

/** Compte une saisie libre pour ce commerce (une seule fois par commerce) et la valide quand le seuil est atteint (types et villes). */
function noterSuggestion(string $genre, string $pays, string $saisie, string $commerceId): void
{
    if (!in_array($genre, GENRES_CATALOGUE, true)) return;
    $libelle = libelleCatalogue($saisie);
    $cle = $libelle !== null ? cleCatalogue($libelle) : '';
    if ($libelle === null || mb_strlen($cle) < 3) return;
    $pays = $genre === 'ville' ? strtoupper($pays) : '';
    if ($genre === 'ville') { // une ville déjà dans la liste prédéfinie du pays n'est pas une nouveauté
        foreach (LISTE_PAYS as $p) if ($p['id'] === $pays) foreach ($p['villes'] ?? [] as $x) if (cleCatalogue($x) === $cle) return;
    }
    $s = requete('SELECT * FROM suggestions_catalogue WHERE genre = ? AND pays = ? AND cle = ?', [$genre, $pays, $cle])->fetch();
    if (!$s) {
        $id = nouvelId('sg');
        requete('INSERT INTO suggestions_catalogue (id, genre, pays, cle, libelle, nb, statut, cree_le, modifie_le) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)', [$id, $genre, $pays, $cle, $libelle, 'attente', maintenant(), maintenant()]);
        $s = ['id' => $id, 'statut' => 'attente'];
    }
    if ($s['statut'] === 'refuse') return;
    if (!requete('SELECT 1 FROM suggestions_commerces WHERE suggestion_id = ? AND commerce_id = ?', [$s['id'], $commerceId])->fetch()) {
        requete('INSERT INTO suggestions_commerces (suggestion_id, commerce_id) VALUES (?, ?)', [$s['id'], $commerceId]);
    }
    $nb = (int) requete('SELECT COUNT(*) AS n FROM suggestions_commerces WHERE suggestion_id = ?', [$s['id']])->fetch()['n'];
    $statut = $s['statut'] === 'attente' && $nb >= seuilCatalogue() ? 'valide' : $s['statut'];
    requete('UPDATE suggestions_catalogue SET nb = ?, statut = ?, modifie_le = ? WHERE id = ?', [$nb, $statut, maintenant(), $s['id']]);
}

/** Enregistre les saisies libres d'un commerce qui vient d'être créé (type « autre », ville hors liste, « autre pays »). Ne bloque jamais la création. */
function enregistrerSaisiesLibres(string $commerceId, string $type, ?string $typePrecis, string $pays, ?string $paysPrecis, string $ville): void
{
    try {
        if ($type === 'autre' && $typePrecis) noterSuggestion('type', '', $typePrecis, $commerceId);
        if ($pays === 'XX' && $paysPrecis) noterSuggestion('pays', '', $paysPrecis, $commerceId);
        noterSuggestion('ville', $pays, $ville, $commerceId);
    } catch (Throwable $e) { /* le catalogue est un plus : jamais d'échec d'inscription à cause de lui */ }
}

/** Type précis (obligatoire pour « Autre commerce ») et nom du pays (obligatoire pour « Autre pays »), nettoyés. Renvoie [typePrecis|null, paysPrecis|null]. */
function saisiesLibresDuFormulaire(array $commerce, string $type, string $pays): array
{
    $tp = null; $pp = null;
    if ($type === 'autre') {
        $tp = libelleCatalogue((string) ($commerce['typePrecis'] ?? ''));
        if ($tp === null) throw new ErreurApi('Indiquez votre type de commerce (3 à 60 lettres)');
    }
    if ($pays === 'XX') {
        $pp = libelleCatalogue((string) ($commerce['paysPrecis'] ?? ''));
        if ($pp === null) throw new ErreurApi('Indiquez le nom de votre pays (3 à 60 lettres)');
    }
    return [$tp, $pp];
}

// GET /api/catalogue-ajoute?pays=MA
function routeCatalogueAjoute(): never
{
    header('Cache-Control: public, max-age=300');
    $pays = strtoupper(substr((string) ($_GET['pays'] ?? ''), 0, 2));
    $types = array_map(fn ($l) => ['nom' => $l['libelle']], requete("SELECT libelle FROM suggestions_catalogue WHERE genre = 'type' AND statut = 'valide' ORDER BY nb DESC, libelle LIMIT 60")->fetchAll());
    $villes = $pays === '' ? [] : array_column(requete("SELECT libelle FROM suggestions_catalogue WHERE genre = 'ville' AND pays = ? AND statut = 'valide' ORDER BY libelle LIMIT 200", [$pays])->fetchAll(), 'libelle');
    $paysAjoutes = array_column(requete("SELECT libelle FROM suggestions_catalogue WHERE genre = 'pays' AND statut = 'valide' ORDER BY libelle LIMIT 100")->fetchAll(), 'libelle');
    repondre(['ok' => true, 'types' => $types, 'villes' => $villes, 'pays' => $paysAjoutes]);
}

// GET /api/admin/suggestions
function routeAdminSuggestions(): never
{
    adminConnecte();
    $l = requete("SELECT id, genre, pays, libelle, nb, statut, cree_le, modifie_le FROM suggestions_catalogue ORDER BY CASE statut WHEN 'attente' THEN 0 WHEN 'valide' THEN 1 ELSE 2 END, nb DESC, libelle LIMIT 500")->fetchAll();
    repondre(['ok' => true, 'seuil' => seuilCatalogue(), 'suggestions' => array_map(fn ($s) => ['id' => $s['id'], 'genre' => $s['genre'], 'pays' => $s['pays'], 'libelle' => $s['libelle'], 'nb' => (int) $s['nb'], 'statut' => $s['statut'], 'creeLe' => $s['cree_le']], $l)]);
}

// POST /api/admin/suggestions
function routeAdminSuggestionsAgir(): never
{
    adminConnecte(true);
    $e = entree();
    $s = requete('SELECT * FROM suggestions_catalogue WHERE id = ?', [(string) ($e['id'] ?? '')])->fetch();
    if (!$s) throw new ErreurApi('Saisie introuvable', 404);
    $statut = ['valider' => 'valide', 'refuser' => 'refuse', 'attente' => 'attente'][(string) ($e['action'] ?? '')] ?? null;
    if (!$statut) throw new ErreurApi('Action inconnue');
    $libelle = array_key_exists('libelle', $e) ? libelleCatalogue((string) $e['libelle']) : $s['libelle'];
    if ($libelle === null) throw new ErreurApi('Libellé non valide (3 à 60 lettres)');
    requete('UPDATE suggestions_catalogue SET statut = ?, libelle = ?, modifie_le = ? WHERE id = ?', [$statut, $libelle, maintenant(), $s['id']]);
    repondre(['ok' => true]);
}
