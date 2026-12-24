<?php
// ------------------------------------------------------------
// COMPTE CLIENT (derrière « LivraisonActive ») : un numéro de téléphone et un code à 6 chiffres choisi par le client.
// Sert à retrouver, sur tous ses appareils : ses adresses enregistrées, ses boutiques favorites et l'historique de ses commandes.
// Le numéro n'est pas vérifié par SMS (pas de service d'envoi) : c'est pourquoi un compte ne montre QUE les commandes passées une fois connecté
// ou rattachées avec leur clé de suivi (preuve de possession), jamais celles « du même numéro ».
// Code oublié : le client écrit à Kaislo, qui supprime le compte pour qu'il en crée un nouveau (aucune commande n'est perdue).
//
//   POST /api/public/client/inscription   { telephone, pays, nom, code }          (défi anti-robot)
//   POST /api/public/client/connexion     { telephone, pays, code }               (défi anti-robot)
//   GET  /api/public/client/moi           profil, adresses, favoris
//   POST /api/public/client/profil        { nom?, adresses?: [{ libelle, adresse }], favoris?: [slug], favorisProduits?: [{ slug, produitId, nom }], recherches?: [{ q }], vus?: [{ slug, nom, produit? }] }
//   POST /api/public/client/rattacher     { cles: [clé de suivi, …] }             rattache des commandes déjà passées sur cet appareil
//   GET  /api/public/client/commandes     les 50 dernières commandes
//   POST /api/public/client/deconnexion
//   POST /api/public/client/supprimer     { code }                                suppression du compte (loi 09-08)
// ------------------------------------------------------------

const SESSION_CLIENT_SECONDES = 7776000; // 90 jours
const ADRESSES_CLIENT_MAX = 10;
const FAVORIS_CLIENT_MAX = 50;
const FAVORIS_PRODUITS_CLIENT_MAX = 200;
const HISTORIQUE_CLIENT_MAX = 30;

function versClient(array $c): array
{
    return ['nom' => $c['nom'], 'telephone' => $c['telephone'], 'pays' => $c['pays'],
        'role' => ['souhaite' => $c['role_souhaite'] ?: null, 'traite' => !empty($c['role_traite_le'])],
        'adresses' => json_decode((string) ($c['adresses'] ?? '[]'), true) ?: [], 'favoris' => json_decode((string) ($c['favoris'] ?? '[]'), true) ?: [],
        'favorisProduits' => json_decode((string) ($c['favoris_produits'] ?? '[]'), true) ?: [],
        'historique' => (json_decode((string) ($c['historique'] ?? ''), true) ?: []) + ['recherches' => [], 'vus' => []]];
}

function ouvrirSessionClient(array $c): array
{
    $jeton = bin2hex(random_bytes(32));
    requete('INSERT INTO jetons_client (jeton_hash, client_id, cree_le, expire_le) VALUES (?, ?, ?, ?)', [hash('sha256', $jeton), $c['id'], maintenant(), maintenant(SESSION_CLIENT_SECONDES)]);
    requete('UPDATE clients SET derniere_le = ? WHERE id = ?', [maintenant(), $c['id']]);
    requete('DELETE FROM jetons_client WHERE expire_le < ?', [maintenant()]);
    return ['ok' => true, 'jeton' => $jeton, 'client' => versClient($c)];
}

/** Client connecté d'après le jeton reçu, ou null (jamais d'erreur : sert aussi à rattacher une commande). */
function clientOptionnel(): ?array
{
    $jeton = jetonRecu();
    if (!$jeton) return null;
    $c = requete('SELECT c.*, j.expire_le FROM jetons_client j JOIN clients c ON c.id = j.client_id WHERE j.jeton_hash = ?', [hash('sha256', $jeton)])->fetch();
    if (!$c || $c['expire_le'] < maintenant()) return null;
    prolongerJeton('jetons_client', hash('sha256', $jeton), (string) $c['expire_le'], SESSION_CLIENT_SECONDES);
    return $c;
}

function clientConnecte(): array
{
    exigerLivraison();
    return clientOptionnel() ?? throw new ErreurApi('Connectez-vous à votre compte', 401);
}

/** Mot de passe d'un compte client : mêmes règles que le gérant (8 caractères au moins, une lettre et un chiffre). Les anciens codes à 6 chiffres se connectent toujours. */
function motDePasseClientValide(mixed $v): string
{
    $mdp = (string) $v;
    if ($err = erreurMotDePasseGerant($mdp)) throw new ErreurApi($err);
    return $mdp;
}

/** Secret envoyé par l'application : « motDePasse » (ou « code », ancienne version de l'application). */
function secretClientRecu(array $e): string
{
    return (string) ($e['motDePasse'] ?? $e['code'] ?? '');
}

// POST /api/public/client/inscription
function routeClientInscription(): never
{
    exigerLivraison();
    $e = entree();
    $cleIp = 'inscription-client:' . adresseIp();
    verifierBlocage($cleIp);
    $pays = codePaysValide($e['pays'] ?? null) ?? throw new ErreurApi('Choisissez votre pays');
    $nom = texte($e, 'nom', 'votre nom', true, 60, 'personne');
    $tel = telephoneValide(texte($e, 'telephone', 'votre numéro', true, 40), $pays, 'votre numéro');
    $code = motDePasseClientValide(secretClientRecu($e));
    if (noterEchec($cleIp, 10)) throw new ErreurApi('Trop de créations de compte depuis cet appareil : réessayez plus tard.', 429);
    if (requete('SELECT 1 FROM clients WHERE cle_telephone = ?', [$tel['cle']])->fetch()) throw new ErreurApi('Ce numéro a déjà un compte : connectez-vous. Mot de passe oublié ? Utilisez « Mot de passe oublié ».', 409);
    // Le numéro doit être celui du client : code reçu sur son WhatsApp (quand WhatsApp Business est configuré)
    if (verificationNumeroActive()) verifierCodeTelephone($tel['cle'], (string) ($e['codeVerif'] ?? ''));
    $id = nouvelId('cc');
    requete('INSERT INTO clients (id, telephone, cle_telephone, pays, nom, code_hash, adresses, favoris, cree_le, derniere_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$id, $tel['affichage'], $tel['cle'], $pays, $nom, password_hash($code, PASSWORD_DEFAULT), '[]', '[]', maintenant(), maintenant()]);
    if (trim((string) ($e['invitation'] ?? '')) !== '') enregistrerInvitationClient($id, (string) $e['invitation']); // lien d'invitation d'un autre client : points pour lui
    $role = roleSouhaiteValide($e['roleSouhaite'] ?? null); // facultatif : « je veux aussi être vendeur, livreur ou commercial »
    if ($role) demanderRole($id, $role);
    alerterEquipe('client', 'Nouveau client : ' . $nom, strtoupper($pays) . ($role ? ' · souhaite devenir ' . $role : ''));
    repondre(ouvrirSessionClient(requete('SELECT * FROM clients WHERE id = ?', [$id])->fetch()), 201);
}

// ---------- Demande de rôle : vendeur, livreur ou commercial ----------
// Le client le demande à la création de son compte ou plus tard depuis son profil. L'équipe Kaislo est prévenue, le contacte et lui donne le lien
// pour compléter son profil selon son rôle (vendeur : son commerce ; livreur : son profil de livreur ; commercial : son compte commercial).
const ROLES_DEMANDABLES = ['vendeur', 'livreur', 'commercial'];

function roleSouhaiteValide(mixed $r): ?string
{
    $r = strtolower(trim((string) $r));
    return in_array($r, ROLES_DEMANDABLES, true) ? $r : null;
}

function demanderRole(string $clientId, string $role): void
{
    $c = requete('SELECT * FROM clients WHERE id = ?', [$clientId])->fetch();
    if (!$c) return;
    requete('UPDATE clients SET role_souhaite = ?, role_demande_le = ?, role_traite_le = NULL WHERE id = ?', [$role, maintenant(), $clientId]);
    try { alerterEquipe('role', 'Demande de rôle : ' . $role, $c['nom'] . ' (' . $c['telephone'] . ') souhaite devenir ' . $role . '.', 'Demande de rôle ' . $role . ' : ' . $c['nom'], $c['nom'] . ' (' . $c['telephone'] . ', ' . $c['pays'] . ") souhaite devenir $role.\nContactez-le puis donnez-lui le lien pour compléter son profil : " . lienAdmin()); } catch (Throwable) { /* l'équipe la verra dans l'espace Kaislo */ }
}

// POST /api/public/client/role { role } : { role: '' } annule la demande
function routeClientRole(): never
{
    $c = clientConnecte();
    $role = roleSouhaiteValide(entree()['role'] ?? null);
    if ($role) demanderRole($c['id'], $role);
    else requete('UPDATE clients SET role_souhaite = NULL, role_demande_le = NULL, role_traite_le = NULL WHERE id = ?', [$c['id']]);
    repondre(['ok' => true, 'client' => versClient(requete('SELECT * FROM clients WHERE id = ?', [$c['id']])->fetch())]);
}

// GET /api/admin/demandes-role : les demandes en attente d'abord, puis les dernières traitées
function routeAdminDemandesRole(): never
{
    adminConnecte();
    $l = requete("SELECT id, nom, telephone, pays, role_souhaite, role_demande_le, role_traite_le FROM clients WHERE role_souhaite IS NOT NULL AND role_souhaite <> ''
        ORDER BY CASE WHEN role_traite_le IS NULL THEN 0 ELSE 1 END, role_demande_le DESC LIMIT 100")->fetchAll();
    repondre(['ok' => true, 'demandes' => array_map(fn ($c) => ['id' => $c['id'], 'nom' => $c['nom'], 'telephone' => $c['telephone'], 'pays' => $c['pays'], 'role' => $c['role_souhaite'], 'demandeLe' => $c['role_demande_le'], 'traiteLe' => $c['role_traite_le']], $l)]);
}

// POST /api/admin/demandes-role { id, action: 'traite' | 'rouvrir' | 'annuler' }
function routeAdminDemandesRoleAgir(): never
{
    $admin = adminConnecte(true);
    $e = entree();
    $c = requete("SELECT * FROM clients WHERE id = ? AND role_souhaite IS NOT NULL AND role_souhaite <> ''", [(string) ($e['id'] ?? '')])->fetch();
    if (!$c) throw new ErreurApi('Demande introuvable', 404);
    $action = (string) ($e['action'] ?? '');
    if (!in_array($action, ['traite', 'rouvrir', 'annuler'], true)) throw new ErreurApi('Action inconnue');
    if ($action === 'annuler') { // la demande disparaît ; le client peut en refaire une
        requete('UPDATE clients SET role_souhaite = NULL, role_demande_le = NULL, role_traite_le = NULL WHERE id = ?', [$c['id']]);
        journaliser(null, $admin['id'], 'role-annule', ['client' => $c['id'], 'role' => $c['role_souhaite']]);
        repondre(['ok' => true]);
    }
    requete('UPDATE clients SET role_traite_le = ? WHERE id = ?', [$action === 'traite' ? maintenant() : null, $c['id']]);
    journaliser(null, $admin['id'], 'role-' . $action, ['client' => $c['id'], 'role' => $c['role_souhaite']]);
    repondre(['ok' => true]);
}

// POST /api/public/client/connexion
function routeClientConnexion(): never
{
    exigerLivraison();
    $e = entree();
    $pays = codePaysValide($e['pays'] ?? null) ?? throw new ErreurApi('Choisissez votre pays');
    $tel = telephoneValide(texte($e, 'telephone', 'votre numéro', true, 40), $pays, 'votre numéro');
    $cleTel = 'client:' . $tel['cle'];
    $cleIp = 'ip-client:' . adresseIp();
    verifierBlocage($cleTel);
    verifierBlocage($cleIp);
    $c = requete('SELECT * FROM clients WHERE cle_telephone = ?', [$tel['cle']])->fetch();
    $valide = password_verify(secretClientRecu($e), $c ? $c['code_hash'] : password_hash('leurre', PASSWORD_DEFAULT));
    if (!$c || !$valide) {
        $bloque = noterEchec($cleTel, 5);
        $bloque = noterEchec($cleIp, 30) || $bloque;
        throw new ErreurApi($bloque ? 'Trop d’essais : réessayez dans ' . MINUTES_BLOCAGE . ' minutes.' : 'Numéro ou mot de passe incorrect', $bloque ? 429 : 401);
    }
    effacerEchecs($cleTel);
    repondre(ouvrirSessionClient($c));
}

// GET /api/public/client/moi
function routeClientMoi(): never
{
    $c = clientConnecte();
    header('Cache-Control: private, no-store');
    repondre(['ok' => true, 'client' => versClient($c)]);
}

// POST /api/public/client/profil
function routeClientProfil(): never
{
    $c = clientConnecte();
    $e = entree();
    $nom = array_key_exists('nom', $e) ? texte($e, 'nom', 'votre nom', true, 60, 'personne') : $c['nom'];
    $adresses = json_decode((string) $c['adresses'], true) ?: [];
    if (is_array($e['adresses'] ?? null)) {
        if (count($e['adresses']) > ADRESSES_CLIENT_MAX) throw new ErreurApi('Vous pouvez enregistrer ' . ADRESSES_CLIENT_MAX . ' adresses au plus');
        $adresses = [];
        foreach ($e['adresses'] as $a) {
            if (!is_array($a)) continue;
            $adresse = texte($a, 'adresse', 'l’adresse', true, 200);
            $libelle = texte($a, 'libelle', 'le nom de l’adresse', false, 40, 'lieu') ?: 'Adresse';
            if (!array_filter($adresses, fn ($x) => mb_strtolower($x['adresse']) === mb_strtolower($adresse))) $adresses[] = ['libelle' => $libelle, 'adresse' => $adresse];
        }
    }
    $favoris = json_decode((string) $c['favoris'], true) ?: [];
    if (is_array($e['favoris'] ?? null)) {
        $favoris = array_values(array_unique(array_filter(array_map('strval', $e['favoris']), fn ($s) => preg_match('/^[a-z0-9-]{3,60}$/', $s))));
        if (count($favoris) > FAVORIS_CLIENT_MAX) throw new ErreurApi('Vous pouvez avoir ' . FAVORIS_CLIENT_MAX . ' boutiques favorites au plus');
    }
    // Produits favoris : indépendants des boutiques favorites (on peut aimer un produit sans sa boutique, et l'inverse)
    $produitsFavoris = json_decode((string) ($c['favoris_produits'] ?? ''), true) ?: [];
    if (is_array($e['favorisProduits'] ?? null)) {
        $produitsFavoris = [];
        foreach ($e['favorisProduits'] as $p) {
            if (!is_array($p) || !preg_match('/^[a-z0-9-]{3,60}$/', (string) ($p['slug'] ?? '')) || !preg_match('/^[A-Za-z0-9_:.-]{1,40}$/', (string) ($p['produitId'] ?? ''))) continue;
            $produitsFavoris[$p['slug'] . '|' . $p['produitId']] = ['slug' => $p['slug'], 'produitId' => (string) $p['produitId'], 'nom' => mb_substr(trim((string) ($p['nom'] ?? '')), 0, 80), 'boutique' => mb_substr(trim((string) ($p['boutique'] ?? '')), 0, 80)];
        }
        $produitsFavoris = array_values($produitsFavoris);
        if (count($produitsFavoris) > FAVORIS_PRODUITS_CLIENT_MAX) throw new ErreurApi('Vous pouvez avoir ' . FAVORIS_PRODUITS_CLIENT_MAX . ' produits favoris au plus');
    }
    // Historique (recherches, pages consultées) : les plus récentes d'abord, quelques dizaines au plus
    $historique = (json_decode((string) ($c['historique'] ?? ''), true) ?: []) + ['recherches' => [], 'vus' => []];
    if (is_array($e['recherches'] ?? null)) {
        $historique['recherches'] = array_slice(array_values(array_filter(array_map(fn ($r) => is_array($r) && trim((string) ($r['q'] ?? '')) !== '' ? ['q' => mb_substr(trim((string) $r['q']), 0, 80), 'le' => (string) ($r['le'] ?? gmdate('c'))] : null, $e['recherches']))), 0, HISTORIQUE_CLIENT_MAX);
    }
    if (is_array($e['vus'] ?? null)) {
        $historique['vus'] = array_slice(array_values(array_filter(array_map(fn ($v) => is_array($v) && preg_match('/^[a-z0-9-]{3,60}$/', (string) ($v['slug'] ?? '')) ? ['slug' => $v['slug'], 'nom' => mb_substr(trim((string) ($v['nom'] ?? '')), 0, 80), 'produit' => mb_substr(trim((string) ($v['produit'] ?? '')), 0, 80), 'le' => (string) ($v['le'] ?? gmdate('c'))] : null, $e['vus']))), 0, HISTORIQUE_CLIENT_MAX);
    }
    requete('UPDATE clients SET nom = ?, adresses = ?, favoris = ?, favoris_produits = ?, historique = ? WHERE id = ?', [$nom, json_encode($adresses, JSON_UNESCAPED_UNICODE), json_encode($favoris), json_encode($produitsFavoris, JSON_UNESCAPED_UNICODE), json_encode($historique, JSON_UNESCAPED_UNICODE), $c['id']]);
    repondre(['ok' => true, 'client' => versClient(requete('SELECT * FROM clients WHERE id = ?', [$c['id']])->fetch())]);
}

// POST /api/public/client/rattacher : les commandes déjà passées depuis cet appareil rejoignent le compte (la clé de suivi prouve qu'elles sont à lui)
function routeClientRattacher(): never
{
    $c = clientConnecte();
    $e = entree();
    $n = 0;
    foreach (array_slice(is_array($e['cles'] ?? null) ? $e['cles'] : [], 0, 50) as $cle) {
        if (!is_string($cle) || !preg_match('/^[a-f0-9]{20}$/', $cle)) continue;
        $n += requete('UPDATE commandes_en_ligne SET client_id = ? WHERE suivi_cle = ? AND (client_id IS NULL OR client_id = ?)', [$c['id'], $cle, $c['id']])->rowCount();
    }
    repondre(['ok' => true, 'rattachees' => $n]);
}

// GET /api/public/client/commandes
function routeClientCommandes(): never
{
    $c = clientConnecte();
    $l = requete('SELECT o.numero, o.statut, o.total, o.frais, o.devise, o.mode, o.suivi_cle, o.cree_le, o.modifie_le, o.id, o.lignes, m.nom AS boutique, b.slug FROM commandes_en_ligne o JOIN commerces m ON m.id = o.commerce_id
        LEFT JOIN boutiques b ON b.commerce_id = o.commerce_id WHERE o.client_id = ? ORDER BY o.cree_le DESC LIMIT 50', [$c['id']])->fetchAll();
    header('Cache-Control: private, no-store');
    repondre(['ok' => true, 'commandes' => array_map(fn ($x) => ['numero' => (int) $x['numero'], 'statut' => $x['statut'], 'total' => (float) $x['total'], 'devise' => $x['devise'], 'mode' => $x['mode'] ?: 'livraison',
        'boutique' => $x['boutique'], 'slug' => (string) ($x['slug'] ?? ''), 'cle' => $x['suivi_cle'], 'creeLe' => $x['cree_le'], 'articles' => articlesDeCommande((string) $x['lignes']),
        'notation' => fenetreNotationArticles(['statut' => $x['statut'], 'modifie_le' => $x['modifie_le'], 'cree_le' => $x['cree_le']]), 'aNote' => (bool) requete('SELECT 1 FROM evaluations_produits WHERE commande_id = ?', [$x['id']])->fetch()], $l)]);
}

/** Articles d'une commande pour l'affichage du client : nom, quantité, photo (adresse complète quand elle existe). */
function articlesDeCommande(string $lignesJson): array
{
    return array_map(fn ($x) => ['produitId' => preg_replace('/:demi$/', '', (string) ($x['produitId'] ?? '')), 'nom' => (string) ($x['nom'] ?? ''), 'quantite' => (int) ($x['quantite'] ?? 0), 'photo' => !empty($x['photo']) && is_string($x['photo']) ? $x['photo'] : null], json_decode($lignesJson, true) ?: []);
}

// POST /api/public/client/deconnexion
function routeClientDeconnexion(): never
{
    $jeton = jetonRecu();
    if ($jeton) requete('DELETE FROM jetons_client WHERE jeton_hash = ?', [hash('sha256', $jeton)]);
    repondre(['ok' => true]);
}

// POST /api/public/client/supprimer { code } : le compte et ses données disparaissent ; les commandes restent chez les boutiques sans lien avec le compte
function routeClientSupprimer(): never
{
    $c = clientConnecte();
    $e = entree();
    $cleTel = 'client:' . $c['cle_telephone'];
    verifierBlocage($cleTel);
    if (!password_verify(secretClientRecu($e), $c['code_hash'])) {
        if (noterEchec($cleTel, 5)) throw new ErreurApi('Trop d’essais : réessayez plus tard.', 429);
        throw new ErreurApi('Mot de passe incorrect', 401);
    }
    requete('UPDATE commandes_en_ligne SET client_id = NULL WHERE client_id = ?', [$c['id']]);
    requete('DELETE FROM jetons_client WHERE client_id = ?', [$c['id']]);
    requete('DELETE FROM clients WHERE id = ?', [$c['id']]);
    repondre(['ok' => true]);
}

// ---------- Espace Kaislo : retrouver un client et supprimer son compte (code oublié) ----------
// GET  /api/admin/clients?q=…          recherche par nom ou numéro (20 résultats au plus)
// POST /api/admin/clients { id }       supprime le compte (le client en crée un nouveau) ; ses commandes restent chez les boutiques
function routeAdminClients(): never
{
    adminConnecte();
    $q = trim((string) ($_GET['q'] ?? ''));
    if (mb_strlen($q) < 3) repondre(['ok' => true, 'clients' => []]);
    $chiffres = ltrim((string) preg_replace('/\D+/', '', $q), '0'); // 0661… et +212661… se retrouvent par 661…
    $l = requete('SELECT c.id, c.nom, c.telephone, c.pays, c.cree_le, c.derniere_le, (SELECT COUNT(*) FROM commandes_en_ligne o WHERE o.client_id = c.id) AS commandes
        FROM clients c WHERE c.nom LIKE ? OR (? <> \'\' AND c.cle_telephone LIKE ?) ORDER BY c.cree_le DESC LIMIT 20', ['%' . $q . '%', $chiffres, '%' . $chiffres . '%'])->fetchAll();
    repondre(['ok' => true, 'clients' => array_map(fn ($c) => ['id' => $c['id'], 'nom' => $c['nom'], 'telephone' => $c['telephone'], 'pays' => $c['pays'], 'creeLe' => $c['cree_le'], 'derniereLe' => $c['derniere_le'], 'commandes' => (int) $c['commandes']], $l)]);
}

function routeAdminClientSupprimer(): never
{
    $admin = adminConnecte();
    $e = entree();
    $c = requete('SELECT id FROM clients WHERE id = ?', [(string) ($e['id'] ?? '')])->fetch();
    if (!$c) throw new ErreurApi('Compte introuvable', 404);
    requete('UPDATE commandes_en_ligne SET client_id = NULL WHERE client_id = ?', [$c['id']]);
    requete('DELETE FROM jetons_client WHERE client_id = ?', [$c['id']]);
    requete('DELETE FROM clients WHERE id = ?', [$c['id']]);
    journaliser('amorac', null, 'client-supprime', ['par' => $admin['nom']]);
    repondre(['ok' => true]);
}
