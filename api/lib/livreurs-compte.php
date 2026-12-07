<?php
// ------------------------------------------------------------
// COMPTES LIVREURS DU RESTAURANT : le restaurant donne un accès (numéro + mot de passe) à ses livreurs. Le livreur installe Kaislo, se connecte
// par la porte unique (même écran que les gérants et les commerciaux) et arrive dans son espace : il passe « en service », il est alerté de chaque
// commande à livrer (notification Android native avec son), la prend (le premier qui accepte la reçoit, les autres le voient), puis suit la course
// avec les écrans existants (récupérée, position, livrée avec le code du client).
//
// Règle d'envoi, au choix du restaurant (boutiques.dispatch) :
//   « tous »   : à l'acceptation de la commande par le restaurant, tous les livreurs en service sont alertés, le premier qui accepte la prend
//   « manuel » : aucune alerte automatique ; le restaurant choisit un livreur (qui est alors prévenu)
//
//   POST /api/livreurs { id?, nom, telephone, actif?, motDePasse?, retirerAcces? }   (gérant) crée ou modifie ; motDePasse = donne ou change l'accès
//   POST /api/livreurs/reglage { dispatch: 'tous' | 'manuel' }                       (gérant)
//   GET  /api/livreur/moi                    espace du livreur : offres à prendre, courses en cours
//   POST /api/livreur/service { actif }      en service / hors service
//   POST /api/livreur/accepter { id }        prend une commande à livrer (une seule personne l'obtient)
//   POST /api/livreur/push-natif { jeton, appareil }   téléphone du livreur pour les alertes
//   POST /api/livreur/deconnexion
// ------------------------------------------------------------

const DUREE_SESSION_LIVREUR = 90 * 86400; // glissante : chaque utilisation la prolonge
const PROPOSITIONS_RESEAU_MAX = 3; // une course est proposée au réseau Kaislo trois fois au plus (30 minutes chacune)
const DISPATCH_VALIDES = ['tous', 'manuel'];

function dispatchCommerce(string $commerceId): string
{
    $d = requete('SELECT dispatch FROM boutiques WHERE commerce_id = ?', [$commerceId])->fetch()['dispatch'] ?? null;
    return in_array($d, DISPATCH_VALIDES, true) ? $d : 'tous';
}

/** Livreur connecté d'après le jeton reçu. */
function livreurConnecte(): array
{
    exigerLivraison();
    $jeton = jetonRecu();
    if (!$jeton) throw new ErreurApi('Connexion nécessaire', 401);
    $l = requete('SELECT l.*, j.expire_le AS jeton_expire FROM jetons_livreurs j JOIN livreurs l ON l.id = j.livreur_id WHERE j.jeton_hash = ?', [hash('sha256', $jeton)])->fetch();
    if (!$l || $l['jeton_expire'] < maintenant()) throw new ErreurApi('Session expirée : reconnectez-vous', 401);
    if (!$l['actif'] || empty($l['mdp_hash'])) throw new ErreurApi('Votre accès a été retiré par le restaurant', 403);
    prolongerJeton('jetons_livreurs', hash('sha256', $jeton), (string) $l['jeton_expire'], DUREE_SESSION_LIVREUR);
    return $l;
}

/**
 * Appelé par POST /api/connexion quand le numéro et le mot de passe ne sont ni ceux d'un commerce ni ceux d'un commercial.
 * Renvoie { ok, role: 'livreur', jeton, livreur } ou null si ce n'est pas un livreur.
 */
function connexionLivreurParLaPorteUnique(string $cleTelephone, string $secret): ?array
{
    if (!livraisonActive()) return null;
    $lignes = requete("SELECT * FROM livreurs WHERE cle_telephone = ? AND mdp_hash IS NOT NULL AND mdp_hash <> ''", [$cleTelephone])->fetchAll();
    $valides = array_values(array_filter($lignes, fn ($l) => password_verify($secret, $l['mdp_hash'])));
    if (!$valides) return null;
    $actifs = array_values(array_filter($valides, fn ($l) => $l['actif']));
    if (!$actifs) throw new ErreurApi('Votre accès livreur a été retiré par le restaurant', 403);
    usort($actifs, fn ($a, $b) => strcmp((string) ($b['vu_le'] ?? ''), (string) ($a['vu_le'] ?? ''))); // le restaurant utilisé en dernier d'abord
    $l = $actifs[0];
    $jeton = bin2hex(random_bytes(32));
    requete('INSERT INTO jetons_livreurs (jeton_hash, livreur_id, cree_le, expire_le) VALUES (?, ?, ?, ?)', [hash('sha256', $jeton), $l['id'], maintenant(), maintenant(DUREE_SESSION_LIVREUR)]);
    requete('DELETE FROM jetons_livreurs WHERE expire_le < ?', [maintenant()]);
    requete('UPDATE livreurs SET vu_le = ? WHERE id = ?', [maintenant(), $l['id']]);
    return ['ok' => true, 'role' => 'livreur', 'jeton' => $jeton, 'livreur' => $l['nom']];
}

function versOffreLivreur(array $c): array
{
    $lignes = json_decode((string) $c['lignes'], true) ?: [];
    return ['id' => $c['id'], 'numero' => (int) $c['numero'], 'statut' => $c['statut'], 'adresse' => (string) $c['adresse'], 'total' => (float) $c['total'], 'devise' => $c['devise'],
        'articles' => array_sum(array_map(fn ($x) => (int) ($x['quantite'] ?? 0), $lignes)), 'creeLe' => $c['cree_le']];
}

// GET /api/livreur/moi
function routeCompteLivreurMoi(): never
{
    $l = livreurConnecte();
    escaladerVersReseau();
    $commerce = requete('SELECT nom, quartier, ville, devise FROM commerces WHERE id = ?', [$l['commerce_id']])->fetch() ?: [];
    $offres = [];
    if ($l['en_service']) {
        $offres = array_map('versOffreLivreur', requete("SELECT * FROM commandes_en_ligne WHERE commerce_id = ? AND mode = 'livraison' AND (livreur_id IS NULL OR livreur_id = '') AND statut IN ('confirmee', 'prete') ORDER BY cree_le LIMIT 20", [$l['commerce_id']])->fetchAll());
    }
    $courses = array_map(fn ($c) => versOffreLivreur($c) + ['cle' => $c['course_cle'], 'client' => ['nom' => $c['client_nom'], 'telephone' => $c['client_telephone']], 'note' => (string) $c['note']],
        requete("SELECT * FROM commandes_en_ligne WHERE livreur_id = ? AND statut IN ('confirmee', 'prete', 'en_route') ORDER BY cree_le", [$l['id']])->fetchAll());
    header('Cache-Control: private, no-store');
    repondre(['ok' => true, 'livreur' => ['id' => $l['id'], 'nom' => $l['nom'], 'telephone' => $l['telephone'], 'enService' => (bool) $l['en_service']],
        'commerce' => ['nom' => $commerce['nom'] ?? '', 'lieu' => trim(($commerce['quartier'] ?? '') . ', ' . ($commerce['ville'] ?? ''), ', ')], 'offres' => $offres, 'courses' => $courses, 'carte' => optionLivraison('carte')]);
}

// POST /api/livreur/service { actif }
function routeCompteLivreurService(): never
{
    $l = livreurConnecte();
    $e = entree();
    requete('UPDATE livreurs SET en_service = ? WHERE id = ?', [!empty($e['actif']) ? 1 : 0, $l['id']]);
    repondre(['ok' => true, 'enService' => !empty($e['actif'])]);
}

// POST /api/livreur/accepter { id } : la commande va au premier livreur qui accepte (mise à jour atomique : un seul gagne)
function routeCompteLivreurAccepter(): never
{
    $l = livreurConnecte();
    $e = entree();
    if (!$l['en_service']) throw new ErreurApi('Passez « en service » pour prendre une course', 400);
    $c = requete('SELECT * FROM commandes_en_ligne WHERE id = ? AND commerce_id = ?', [(string) ($e['id'] ?? ''), $l['commerce_id']])->fetch();
    if (!$c || ($c['mode'] ?: 'livraison') !== 'livraison') throw new ErreurApi('Commande introuvable', 404);
    $cle = bin2hex(random_bytes(10));
    $code = $c['code_livraison'] ?: (string) random_int(1000, 9999);
    $n = requete("UPDATE commandes_en_ligne SET livreur_id = ?, livreur_nom = ?, course_cle = ?, code_livraison = ?, offre_le = NULL, modifie_le = ?
        WHERE id = ? AND (livreur_id IS NULL OR livreur_id = '') AND statut IN ('confirmee', 'prete')", [$l['id'], $l['nom'], $cle, $code, maintenant(), $c['id']])->rowCount();
    if ($n !== 1) throw new ErreurApi('Cette course a déjà été prise par un autre livreur', 409);
    journaliser($l['commerce_id'], null, 'course-acceptee', ['numero' => (int) $c['numero'], 'livreur' => $l['id']]);
    try { envoyerPush($l['commerce_id'], 'commande', 'Livreur trouvé', $l['nom'] . ' prend la commande n° ' . $c['numero'] . '.', '/app/'); } catch (Throwable) { /* le restaurant le verra dans l'application */ }
    repondre(['ok' => true, 'cle' => $cle]);
}

// POST /api/livreur/push-natif
function routeCompteLivreurPushNatif(): never
{
    $l = livreurConnecte();
    enregistrerAppareilNatif('livreur', $l['id'], $l['commerce_id'], entree());
    repondre(['ok' => true]);
}

// POST /api/livreur/deconnexion
function routeCompteLivreurDeconnexion(): never
{
    $jeton = jetonRecu();
    if ($jeton) requete('DELETE FROM jetons_livreurs WHERE jeton_hash = ?', [hash('sha256', $jeton)]);
    repondre(['ok' => true]);
}

// POST /api/livreurs/reglage { dispatch } (gérant)
function routeLivreursReglage(): never
{
    exigerLivraison();
    $u = utilisateurConnecte();
    if ($u['role'] !== 'gerant') throw new ErreurApi('Réservé au gérant', 403);
    $e = entree();
    if (!requete('SELECT 1 FROM boutiques WHERE commerce_id = ?', [$u['commerce_id']])->fetch()) throw new ErreurApi('Activez d’abord votre boutique en ligne', 400);
    if (array_key_exists('dispatch', $e)) {
        $d = (string) $e['dispatch'];
        if (!in_array($d, DISPATCH_VALIDES, true)) throw new ErreurApi('Règle d’envoi inconnue');
        requete('UPDATE boutiques SET dispatch = ?, modifie_le = ? WHERE commerce_id = ?', [$d, maintenant(), $u['commerce_id']]);
    }
    // Passage automatique au réseau Kaislo : prix proposé et délai sans livreur du restaurant (prix vide ou 0 = désactivé)
    if (array_key_exists('reseauPrix', $e)) {
        $prix = is_numeric($e['reseauPrix'] ?? null) ? (float) $e['reseauPrix'] : 0.0;
        $delai = is_numeric($e['reseauDelai'] ?? null) ? (int) $e['reseauDelai'] : 5;
        if ($prix < 0 || $prix > 1000000) throw new ErreurApi('Prix de course invalide');
        if ($prix > 0 && ($delai < 1 || $delai > 60)) throw new ErreurApi('Le délai doit être de 1 à 60 minutes');
        $devise = (string) (requete('SELECT devise FROM commerces WHERE id = ?', [$u['commerce_id']])->fetch()['devise'] ?? '');
        requete('UPDATE boutiques SET reseau_prix = ?, reseau_delai = ?, modifie_le = ? WHERE commerce_id = ?', [$prix > 0 ? arrondirMontant($prix, $devise) : null, $prix > 0 ? $delai : null, maintenant(), $u['commerce_id']]);
    }
    repondre(['ok' => true] + reglagesLivreurs($u['commerce_id']));
}

/** Règles du restaurant : envoi aux livreurs et passage automatique au réseau Kaislo. */
function reglagesLivreurs(string $commerceId): array
{
    $b = requete('SELECT reseau_prix, reseau_delai FROM boutiques WHERE commerce_id = ?', [$commerceId])->fetch() ?: [];
    return ['dispatch' => dispatchCommerce($commerceId), 'reseauPrix' => (float) ($b['reseau_prix'] ?? 0), 'reseauDelai' => (int) ($b['reseau_delai'] ?? 0), 'reseauPossible' => optionLivraison('independants')];
}

// ---------- Alertes ----------

/** Téléphones des livreurs EN SERVICE de ce restaurant. */
function appareilsLivreursEnService(string $commerceId): array
{
    return requete("SELECT a.* FROM appareils_natifs a JOIN livreurs l ON l.id = a.proprietaire_id WHERE a.type = 'livreur' AND a.commerce_id = ? AND l.actif = 1 AND l.en_service = 1 AND l.mdp_hash IS NOT NULL", [$commerceId])->fetchAll();
}

/** Alerte les livreurs quand une commande change de statut (appelé par le restaurant). Ne bloque jamais le changement de statut. */
function alerterLivreursCommande(array $c, string $statut): void
{
    if (!livraisonActive() || ($c['mode'] ?: 'livraison') !== 'livraison' || !in_array($statut, ['confirmee', 'prete'], true)) return;
    try {
        if (empty($c['livreur_id'])) requete('UPDATE commandes_en_ligne SET alerte_le = ? WHERE id = ? AND alerte_le IS NULL', [maintenant(), $c['id']]); // départ du délai avant le réseau Kaislo
        $nom = requete('SELECT nom FROM commerces WHERE id = ?', [$c['commerce_id']])->fetch()['nom'] ?? 'Kaislo';
        $lieu = mb_substr((string) $c['adresse'], 0, 70);
        $assigne = !empty($c['livreur_id']) ? requete('SELECT * FROM livreurs WHERE id = ?', [$c['livreur_id']])->fetch() : null;
        if ($assigne) { // une personne est déjà désignée : seulement elle
            if ($statut === 'prete') envoyerPushNatif(appareilsNatifs('livreur', $assigne['id']), $c['commerce_id'], 'course', $nom, 'La commande n° ' . $c['numero'] . ' est prête : passez la récupérer.', '/livreur/', 'courses');
            return;
        }
        if (dispatchCommerce($c['commerce_id']) === 'manuel') return;
        $texte = $statut === 'prete' ? 'Commande n° ' . $c['numero'] . ' prête à récupérer · ' . $lieu : 'Nouvelle course : commande n° ' . $c['numero'] . ' · ' . $lieu;
        envoyerPushNatif(appareilsLivreursEnService($c['commerce_id']), $c['commerce_id'], 'course', $nom, $texte, '/livreur/', 'courses');
    } catch (Throwable) { /* l'alerte est un plus : la commande avance même si elle échoue */ }
}

/** Prévient un livreur (avec compte) que le restaurant lui confie une course. */
function alerterLivreurAssigne(array $livreur, array $c): void
{
    try {
        $nom = requete('SELECT nom FROM commerces WHERE id = ?', [$c['commerce_id']])->fetch()['nom'] ?? 'Kaislo';
        envoyerPushNatif(appareilsNatifs('livreur', $livreur['id']), $c['commerce_id'], 'course', $nom, 'Course pour vous : commande n° ' . $c['numero'] . ' · ' . mb_substr((string) $c['adresse'], 0, 70), '/livreur/', 'courses');
    } catch (Throwable) { /* idem */ }
}

// ---------- Passage automatique au réseau Kaislo ----------

/**
 * Une commande alertée depuis plus de « reseau_delai » minutes, toujours sans livreur, est proposée aux livreurs indépendants de Kaislo
 * au prix choisi par le restaurant. Pas de tâche planifiée : la vérification a lieu quand l'application du gérant, un livreur ou le client
 * actualise son écran (requête légère). Renvoie le nombre de commandes passées au réseau.
 */
function escaladerVersReseau(): int
{
    if (!livraisonActive() || !optionLivraison('independants')) return 0;
    $expiree = maintenant(-OFFRE_DUREE_SECONDES);
    // Jamais proposée (délai écoulé) ou proposée sans preneur depuis 30 minutes (reproposée, trois propositions au plus par course)
    $lignes = requete("SELECT o.*, b.reseau_prix, b.reseau_delai FROM commandes_en_ligne o JOIN boutiques b ON b.commerce_id = o.commerce_id
        WHERE o.statut IN ('confirmee', 'prete') AND (o.livreur_id IS NULL OR o.livreur_id = '') AND o.alerte_le IS NOT NULL
        AND (o.offre_le IS NULL OR o.offre_le < ?) AND COALESCE(o.offre_n, 0) < " . PROPOSITIONS_RESEAU_MAX . "
        AND b.reseau_prix > 0 AND b.reseau_delai > 0 AND (o.mode IS NULL OR o.mode = '' OR o.mode = 'livraison') LIMIT 50", [$expiree])->fetchAll();
    $n = 0;
    foreach ($lignes as $o) {
        $relance = $o['offre_le'] !== null;
        if (!$relance && strtotime((string) $o['alerte_le']) + (int) $o['reseau_delai'] * 60 > time()) continue;
        $q = requete("UPDATE commandes_en_ligne SET offre_le = ?, offre_prix = ?, offre_n = COALESCE(offre_n, 0) + 1, modifie_le = ?
            WHERE id = ? AND (offre_le IS NULL OR offre_le < ?) AND COALESCE(offre_n, 0) < " . PROPOSITIONS_RESEAU_MAX . " AND (livreur_id IS NULL OR livreur_id = '') AND statut IN ('confirmee', 'prete')",
            [maintenant(), (float) $o['reseau_prix'], maintenant(), $o['id'], $expiree]);
        if ($q->rowCount() !== 1) continue;
        $n++;
        journaliser($o['commerce_id'], null, 'course-reseau-auto', ['numero' => (int) $o['numero'], 'fois' => (int) ($o['offre_n'] ?? 0) + 1]);
        $dernier = (int) ($o['offre_n'] ?? 0) + 1 >= PROPOSITIONS_RESEAU_MAX;
        $texte = $relance
            ? 'Aucun livreur Kaislo n’a pris la commande n° ' . $o['numero'] . ' : elle est reproposée' . ($dernier ? ' (dernière fois : pensez à appeler un livreur).' : '.')
            : 'Aucun de vos livreurs n’a pris la commande n° ' . $o['numero'] . ' : elle est proposée aux livreurs Kaislo.';
        try { envoyerPush($o['commerce_id'], 'commande', 'Réseau Kaislo', $texte, '/app/'); } catch (Throwable) { /* le gérant le verra dans la commande */ }
    }
    return $n;
}
