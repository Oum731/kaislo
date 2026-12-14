<?php
// ------------------------------------------------------------
// STORIES VIDÉO : de courtes vidéos (24 heures) que les commerçants publient pour se faire connaître.
//   GET  /api/stories                 les stories du commerçant (gérant) : vues, expiration
//   POST /api/stories                 { video: "data:video/mp4;base64,…", legende? } publie une story ; { id, supprimer: true } la retire
//   GET  /api/public/story-media?i=   la vidéo (lecture en continu, requêtes « Range » comprises : iPhone)
//   POST /api/public/story-vue        { id } compte une vue
// Les vidéos sont gardées dans la base (champ « donnees ») ; elles disparaissent d'elles-mêmes après 24 heures.
// ------------------------------------------------------------

const STORY_HEURES = 24;
const STORY_MAX_ACTIVES = 5;
const STORY_OCTETS_MAX = 8 * 1024 * 1024; // 8 Mo : une vidéo de 15 secondes bien compressée tient dans 3 à 5 Mo

/** Efface les stories périmées (appelé à chaque lecture : pas de tâche planifiée à prévoir). */
function purgerStoriesPerimees(): void
{
    requete('DELETE FROM stories WHERE expire_le < ?', [maintenant()]);
}

/** Stories encore visibles d'un commerce (sans la vidéo), les plus récentes d'abord. */
function storiesActives(string $commerceId): array
{
    $l = requete('SELECT id, legende, cree_le, expire_le FROM stories WHERE commerce_id = ? AND expire_le >= ? ORDER BY cree_le DESC LIMIT ' . STORY_MAX_ACTIVES, [$commerceId, maintenant()])->fetchAll();
    return array_map(fn ($r) => ['id' => $r['id'], 'legende' => (string) ($r['legende'] ?? ''), 'creeLe' => $r['cree_le'], 'expireLe' => $r['expire_le']], $l);
}

function routeStoriesLire(): never
{
    $u = utilisateurConnecte();
    if (!in_array($u['role'], ['gerant', 'vendeur'], true)) throw new ErreurApi('Réservé au gérant et aux vendeurs', 403);
    purgerStoriesPerimees();
    $l = requete('SELECT id, legende, octets, vues, cree_le, expire_le FROM stories WHERE commerce_id = ? ORDER BY cree_le DESC', [$u['commerce_id']])->fetchAll();
    repondre(['ok' => true, 'stories' => array_map(fn ($r) => ['id' => $r['id'], 'legende' => (string) ($r['legende'] ?? ''), 'octets' => (int) $r['octets'], 'vues' => (int) $r['vues'], 'creeLe' => $r['cree_le'], 'expireLe' => $r['expire_le']], $l), 'max' => STORY_MAX_ACTIVES, 'heures' => STORY_HEURES]);
}

function routeStoriesEcrire(): never
{
    $u = utilisateurConnecte();
    if (!in_array($u['role'], ['gerant', 'vendeur'], true)) throw new ErreurApi('Réservé au gérant et aux vendeurs', 403);
    $e = entree();
    if (!empty($e['supprimer'])) {
        requete('DELETE FROM stories WHERE id = ? AND commerce_id = ?', [(string) ($e['id'] ?? ''), $u['commerce_id']]);
        repondre(['ok' => true]);
    }
    purgerStoriesPerimees();
    $b = requete('SELECT actif FROM boutiques WHERE commerce_id = ?', [$u['commerce_id']])->fetch();
    if (!$b || !(int) $b['actif']) throw new ErreurApi('Activez d’abord votre boutique en ligne : les stories s’affichent sur votre boutique');
    exigerAbonnementPaye($u['commerce_id'], 'Abonnement non payé : activez-le pour publier des stories.');
    $video = (string) ($e['video'] ?? '');
    if (!preg_match('#^data:(video/(?:mp4|webm|quicktime));base64,([A-Za-z0-9+/=]+)$#', $video, $m)) throw new ErreurApi('Vidéo non reconnue : envoyez un fichier MP4 ou WebM');
    $octets = base64_decode($m[2], true);
    if ($octets === false || strlen($octets) < 1000) throw new ErreurApi('Vidéo illisible');
    if (strlen($octets) > STORY_OCTETS_MAX) throw new ErreurApi('Vidéo trop lourde (8 Mo au plus) : filmez 15 secondes, en qualité normale');
    $nb = (int) requete('SELECT COUNT(*) AS n FROM stories WHERE commerce_id = ? AND expire_le >= ?', [$u['commerce_id'], maintenant()])->fetch()['n'];
    if ($nb >= STORY_MAX_ACTIVES) throw new ErreurApi('Vous avez déjà ' . STORY_MAX_ACTIVES . ' stories en ligne : retirez-en une, ou attendez qu’elle expire');
    $id = nouvelId('st');
    requete('INSERT INTO stories (id, commerce_id, type, legende, donnees, octets, vues, cree_le, expire_le) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)', [
        $id, $u['commerce_id'], $m[1], mb_substr(trim((string) ($e['legende'] ?? '')), 0, 80), $m[2], strlen($octets), maintenant(), maintenant(STORY_HEURES * 3600),
    ]);
    journaliser($u['commerce_id'], $u['id'], 'story-publiee', ['id' => $id, 'octets' => strlen($octets)]);
    repondre(['ok' => true, 'id' => $id], 201);
}

function routeStoryMedia(): never
{
    $id = (string) ($_GET['i'] ?? '');
    if (!preg_match('/^st[A-Za-z0-9_]{4,40}$/', $id)) throw new ErreurApi('Vidéo introuvable', 404);
    $r = requete('SELECT s.type, s.donnees, s.expire_le FROM stories s JOIN boutiques b ON b.commerce_id = s.commerce_id JOIN commerces c ON c.id = s.commerce_id WHERE s.id = ? AND b.actif = 1 AND c.statut <> \'suspendu\'', [$id])->fetch();
    if (!$r || $r['expire_le'] < maintenant()) throw new ErreurApi('Vidéo introuvable', 404);
    $octets = base64_decode((string) $r['donnees'], true);
    if ($octets === false) throw new ErreurApi('Vidéo introuvable', 404);
    $taille = strlen($octets);
    $debut = 0;
    $fin = $taille - 1;
    $statut = 200;
    // Lecture partielle (« Range ») : indispensable à la lecture des vidéos sur iPhone
    if (preg_match('/^bytes=(\d*)-(\d*)$/', (string) ($_SERVER['HTTP_RANGE'] ?? ''), $m) && ($m[1] !== '' || $m[2] !== '')) {
        if ($m[1] === '') { $debut = max(0, $taille - (int) $m[2]); } else { $debut = (int) $m[1]; if ($m[2] !== '') $fin = min($fin, (int) $m[2]); }
        if ($debut > $fin || $debut >= $taille) { http_response_code(416); header('Content-Range: bytes */' . $taille); exit; }
        $statut = 206;
    }
    http_response_code($statut);
    header('Content-Type: ' . $r['type']);
    header('Accept-Ranges: bytes');
    header('Content-Length: ' . ($fin - $debut + 1));
    if ($statut === 206) header("Content-Range: bytes $debut-$fin/$taille");
    header('Cache-Control: public, max-age=3600');
    echo substr($octets, $debut, $fin - $debut + 1);
    exit;
}

function routeStoryVue(): never
{
    $e = entree();
    $cleIp = 'story-vue:' . adresseIp();
    verifierBlocage($cleIp);
    noterEchec($cleIp, 300); // au plus 300 vues par adresse sur la période : pas de gonflage des compteurs
    requete('UPDATE stories SET vues = vues + 1 WHERE id = ? AND expire_le >= ?', [(string) ($e['id'] ?? ''), maintenant()]);
    repondre(['ok' => true]);
}
