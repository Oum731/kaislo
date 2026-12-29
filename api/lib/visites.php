<?php
declare(strict_types=1);

// ------------------------------------------------------------
// VISITES DU SITE : mesure d'audience anonyme, pour savoir d'où viennent les visiteurs (publicité, réseaux sociaux, recherche…).
//   - Aucun cookie, aucune adresse IP conservée : un « visiteur » est une empreinte qui change chaque jour (IP + navigateur + date + secret),
//     donc impossible à suivre d'un jour à l'autre. Une visite = une arrivée sur le site (une par visiteur et par 30 minutes).
//   - Les robots sont écartés (navigateurs sans écran, aperçus de liens, moteurs). Les visites de l'équipe Kaislo ne sont pas comptées (côté navigateur).
//   - L'équipe peut recevoir une notification à chaque nouvelle visite (réglage « chaque » | « pubs » | « aucune »), au plus une toutes les 15 secondes.
//
//   POST /api/public/visite            { chemin, referent, utm: { source, medium, campagne, contenu }, clic, langue }   (le site, à l'arrivée)
//   GET  /api/admin/visites?jours=7    chiffres, sources, campagnes, pages, pays, appareils, dernières visites   (équipe)
//   POST /api/admin/visites/reglage    { alertes: chaque | utiles | pubs | aucune }                                       (équipe)
// ------------------------------------------------------------

const VISITE_PAUSE_ALERTE_SECONDES = 15; // réglable : « VisitesPauseAlerte=15 » dans le .env
const VISITE_CONSERVATION_JOURS = 180;
// « utiles » : pas d'alerte pour les visites « Direct ou inconnu » (souvent des robots qui exécutent du JavaScript) ; les pubs, réseaux, moteurs et assistants IA alertent toujours
const MODES_ALERTE_VISITES = ['chaque', 'utiles', 'pubs', 'aucune'];

/** Robots, aperçus de liens, outils d'audit : jamais comptés. */
function agentRobot(string $ua): bool
{
    if ($ua === '') return true;
    return (bool) preg_match('/bot|crawl|spider|slurp|facebookexternalhit|facebot|meta-external|whatsapp|telegram|preview|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|curl|wget|python|java\/|go-http|okhttp|axios|node-fetch|monitor|scanner|seobility|semrush|ahrefs|mj12|dotbot|bingpreview|google-read-aloud|chrome-lighthouse/i', $ua);
}

function appareilDepuisAgent(string $ua): string
{
    if (preg_match('/ipad|tablet|kindle|silk/i', $ua)) return 'tablette';
    if (preg_match('/mobi|android|iphone|ipod/i', $ua)) return 'mobile';
    return 'ordinateur';
}

/** Nom lisible d'un site de référence connu (null = site inconnu). */
function sourceDepuisReferent(string $hote): ?string
{
    $h = strtolower(preg_replace('/^(www|m|l|lm|mobile|web)\./', '', $hote));
    return match (true) {
        $h === 'facebook.com' || str_ends_with($h, '.facebook.com') || $h === 'fb.com' || $h === 'fb.me' => 'Facebook',
        $h === 'instagram.com' || str_ends_with($h, '.instagram.com') => 'Instagram',
        str_starts_with($h, 'google.') || str_contains($h, '.google.') || $h === 'googleadservices.com' || $h === 'googlesyndication.com' => 'Google',
        $h === 'bing.com' || str_ends_with($h, '.bing.com') => 'Bing',
        $h === 'duckduckgo.com' || $h === 'ecosia.org' || str_starts_with($h, 'yahoo.') || $h === 'qwant.com' => 'Autre moteur de recherche',
        $h === 't.co' || $h === 'twitter.com' || $h === 'x.com' => 'X (Twitter)',
        $h === 'wa.me' || $h === 'whatsapp.com' || str_ends_with($h, '.whatsapp.com') => 'WhatsApp',
        $h === 'tiktok.com' || str_ends_with($h, '.tiktok.com') => 'TikTok',
        $h === 'youtube.com' || $h === 'youtu.be' || str_ends_with($h, '.youtube.com') => 'YouTube',
        $h === 'linkedin.com' || str_ends_with($h, '.linkedin.com') || $h === 'lnkd.in' => 'LinkedIn',
        $h === 't.me' || $h === 'telegram.org' || $h === 'web.telegram.org' => 'Telegram',
        $h === 'snapchat.com' => 'Snapchat',
        default => null,
    };
}

/** Assistants IA (ChatGPT, Perplexity, Gemini…) : nom de l'assistant d'après le site d'où vient le visiteur ou la source du lien (utm_source) ; null si ce n'en est pas un. */
function assistantIa(string $valeur): ?string
{
    $v = strtolower(trim($valeur));
    $v = preg_replace('/^(www|chat)\./', '', $v);
    return match (true) {
        in_array($v, ['chatgpt.com', 'chatgpt', 'openai.com', 'openai', 'chat.openai.com'], true) => 'ChatGPT',
        in_array($v, ['perplexity.ai', 'perplexity'], true) => 'Perplexity',
        in_array($v, ['gemini.google.com', 'gemini', 'bard.google.com', 'bard'], true) => 'Gemini',
        in_array($v, ['copilot.microsoft.com', 'copilot'], true) => 'Copilot',
        in_array($v, ['claude.ai', 'claude'], true) => 'Claude',
        in_array($v, ['deepseek.com', 'deepseek'], true) => 'DeepSeek',
        in_array($v, ['grok.com', 'x.ai', 'grok'], true) => 'Grok',
        in_array($v, ['meta.ai'], true) => 'Meta AI',
        in_array($v, ['mistral.ai', 'lechat'], true) => 'Mistral',
        in_array($v, ['you.com', 'phind.com'], true) => ucfirst(explode('.', $v)[0]),
        default => null,
    };
}

/** Nom lisible d'une source déclarée dans le lien (utm_source). */
function sourceDepuisUtm(string $u): string
{
    $u = strtolower(trim($u));
    return match (true) {
        in_array($u, ['facebook', 'fb', 'meta', 'facebook.com'], true) => 'Facebook',
        in_array($u, ['instagram', 'ig', 'insta'], true) => 'Instagram',
        in_array($u, ['google', 'adwords', 'googleads'], true) => 'Google',
        in_array($u, ['tiktok', 'tt'], true) => 'TikTok',
        in_array($u, ['whatsapp', 'wa'], true) => 'WhatsApp',
        in_array($u, ['youtube', 'yt'], true) => 'YouTube',
        in_array($u, ['x', 'twitter'], true) => 'X (Twitter)',
        $u === 'linkedin' => 'LinkedIn',
        $u === 'telegram' => 'Telegram',
        $u === 'snapchat' => 'Snapchat',
        $u === 'email' || $u === 'newsletter' => 'E-mail',
        default => mb_substr(trim($u), 0, 40) ?: 'Direct',
    };
}

/** Source, publicité ou non, et support d'une arrivée. @return array{0: string, 1: bool, 2: string} */
function classerVisite(string $utmSource, string $utmMedium, string $clic, string $referent, string $notreHote): array
{
    $medium = strtolower(trim($utmMedium));
    $pub = $clic !== '' || (bool) preg_match('/cpc|ppc|paid|pub|ads?$|boost|sponsor|display|social_paid/', $medium);
    $source = null;
    $assistant = assistantIa($utmSource) ?? assistantIa($referent); // un assistant IA, même si le lien n'a pas de paramètre
    if ($assistant !== null) return ['Assistants IA', $clic !== '' || $pub, $assistant];
    if (trim($utmSource) !== '') $source = sourceDepuisUtm($utmSource);
    if ($source === null && $clic !== '') $source = match ($clic) { 'fbclid' => 'Facebook / Instagram', 'gclid', 'gbraid', 'wbraid' => 'Google', 'ttclid' => 'TikTok', 'msclkid' => 'Bing', default => null };
    if ($source === null && $referent !== '') {
        $hote = strtolower($referent);
        if ($hote === strtolower($notreHote) || str_ends_with($hote, '.' . strtolower($notreHote))) $source = null; // navigation interne
        else $source = sourceDepuisReferent($hote) ?? 'Site : ' . mb_substr($hote, 0, 50);
    }
    $support = $medium !== '' ? mb_substr($medium, 0, 40) : ($clic !== '' ? 'pub' : ($source !== null && $referent !== '' ? 'référent' : 'direct'));
    return [$source ?? 'Direct ou inconnu', $pub, $support];
}

function cheminVisiteValide(string $c): ?string
{
    $c = trim($c);
    if ($c === '' || $c[0] !== '/' || strlen($c) > 200 || preg_match('#^/(admin|commercial|app|api|livreur|espace-livreur|livraison)(/|$)#', $c)) return null;
    return $c;
}

function texteCourt(mixed $v, int $max): string
{
    return mb_substr(trim(preg_replace('/[\x00-\x1f]+/', ' ', (string) $v)), 0, $max);
}

function modeAlerteVisites(): string
{
    $m = (string) (reglageAmorac('alertes_visites', ['mode' => 'chaque'])['mode'] ?? 'chaque');
    return in_array($m, MODES_ALERTE_VISITES, true) ? $m : 'chaque';
}

/** Origine d'une inscription, envoyée par le site (même format que la visite) : ['source', pub, 'campagne'] ou null si inconnue (application, accès direct à /app/). */
function origineInscription(mixed $o): ?array
{
    if (!is_array($o)) return null;
    $utm = is_array($o['utm'] ?? null) ? $o['utm'] : [];
    $clic = in_array($o['clic'] ?? '', ['fbclid', 'gclid', 'gbraid', 'wbraid', 'ttclid', 'msclkid'], true) ? (string) $o['clic'] : '';
    $referent = strtolower(preg_replace('/[^a-z0-9.\-]/i', '', texteCourt($o['referent'] ?? '', 120)));
    [$source, $pub] = classerVisite(texteCourt($utm['source'] ?? '', 60), texteCourt($utm['medium'] ?? '', 60), $clic, $referent, domaineSite() ?: 'kaislo.com');
    return [$source, $pub, texteCourt($utm['campagne'] ?? '', 120)];
}

// POST /api/public/visite
function routeVisiteEnregistrer(): never
{
    $e = entree();
    $ua = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
    $chemin = cheminVisiteValide((string) ($e['chemin'] ?? ''));
    if ($chemin === null || agentRobot($ua)) repondre(['ok' => true]); // rien à compter, sans rien dire
    $ip = adresseIp();
    $sel = (string) (lireFichierEnvCle('CleAdmin') ?? 'kaislo');
    $visiteur = substr(hash('sha256', $ip . '|' . $ua . '|' . gmdate('Y-m-d') . '|' . $sel), 0, 20);
    // Une visite par visiteur et par 30 minutes ; au plus 400 visites par minute pour tout le site (protection)
    if (requete('SELECT 1 FROM visites WHERE visiteur = ? AND cree_le > ?', [$visiteur, maintenant(-1800)])->fetch()) repondre(['ok' => true]);
    if ((int) requete('SELECT COUNT(*) AS n FROM visites WHERE cree_le > ?', [maintenant(-60)])->fetch()['n'] >= 400) repondre(['ok' => true]);

    $utm = is_array($e['utm'] ?? null) ? $e['utm'] : [];
    $clic = in_array($e['clic'] ?? '', ['fbclid', 'gclid', 'gbraid', 'wbraid', 'ttclid', 'msclkid'], true) ? (string) $e['clic'] : '';
    $referent = strtolower(preg_replace('/[^a-z0-9.\-]/i', '', texteCourt($e['referent'] ?? '', 120)));
    $notreHote = domaineSite() ?: 'kaislo.com';
    [$source, $pub, $support] = classerVisite(texteCourt($utm['source'] ?? '', 60), texteCourt($utm['medium'] ?? '', 60), $clic, $referent, $notreHote);
    $id = nouvelId('vi');
    $appareil = appareilDepuisAgent($ua);
    $langue = in_array($e['langue'] ?? '', ['fr', 'en', 'ar'], true) ? (string) $e['langue'] : '';
    requete('INSERT INTO visites (id, cree_le, visiteur, chemin, source, pub, support, campagne, contenu, referent, pays, appareil, langue) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)', [
        $id, maintenant(), $visiteur, $chemin, $source, $pub ? 1 : 0, $support, texteCourt($utm['campagne'] ?? '', 120), texteCourt($utm['contenu'] ?? '', 120), $referent, $appareil, $langue,
    ]);
    // Après la réponse : pays (déduit de l'adresse, jamais conservée), nettoyage des vieilles lignes, notification de l'équipe
    apresReponse(function () use ($id, $ip, $source, $pub, $support, $appareil, $chemin) {
        try {
            $pays = paysDeLAdresse($ip);
            if ($pays) requete('UPDATE visites SET pays = ? WHERE id = ?', [$pays, $id]);
            if (random_int(1, 50) === 1) requete('DELETE FROM visites WHERE cree_le < ?', [maintenant(-VISITE_CONSERVATION_JOURS * 86400)]);
            $mode = modeAlerteVisites();
            if ($mode === 'aucune' || ($mode === 'pubs' && !$pub) || ($mode === 'utiles' && !$pub && $source === 'Direct ou inconnu')) return;
            $pause = max(0, (int) (lireFichierEnvCle('VisitesPauseAlerte') ?? VISITE_PAUSE_ALERTE_SECONDES));
            $fichier = sys_get_temp_dir() . '/kaislo-visite-alerte-' . substr(hash('sha256', __DIR__ . '|' . (string) lireFichierEnvCle('DbFichier')), 0, 12);
            if (is_file($fichier) && time() - (int) @filemtime($fichier) < $pause) return;
            @touch($fichier);
            $lieu = $pays ? (array_column(LISTE_PAYS, 'nom', 'id')[$pays] ?? $pays) : 'pays inconnu';
            $nom = $source === 'Assistants IA' ? 'Assistant IA : ' . $support : $source . ($pub ? ' (pub)' : '');
            diffuserAlerteEquipe('visite', 'Nouveau visiteur : ' . $nom, $lieu . ' · ' . $appareil . ' · ' . $chemin, '/admin/');
        } catch (Throwable) { /* la mesure ne doit jamais gêner le visiteur */ }
    });
    repondre(['ok' => true]);
}

/** Visiteurs distincts par jour (un visiteur = une empreinte du jour). */
function chiffresVisites(string $depuis): array
{
    $r = requete('SELECT COUNT(*) AS visites, COUNT(DISTINCT visiteur) AS visiteurs, SUM(CASE WHEN pub = 1 THEN 1 ELSE 0 END) AS pubs FROM visites WHERE cree_le >= ?', [$depuis])->fetch();
    return ['visites' => (int) $r['visites'], 'visiteurs' => (int) $r['visiteurs'], 'pubs' => (int) ($r['pubs'] ?? 0)];
}

// GET /api/admin/visites?jours=7
function routeAdminVisites(): never
{
    adminConnecte();
    $jours = max(1, min(90, (int) ($_GET['jours'] ?? 7)));
    $depuis = maintenant(-$jours * 86400);
    $groupes = function (string $colonne, int $limite = 12) use ($depuis): array {
        $l = requete("SELECT $colonne AS nom, COUNT(*) AS n, SUM(CASE WHEN pub = 1 THEN 1 ELSE 0 END) AS pubs FROM visites WHERE cree_le >= ? AND $colonne IS NOT NULL AND $colonne <> '' GROUP BY $colonne ORDER BY n DESC LIMIT $limite", [$depuis])->fetchAll();
        return array_map(fn ($x) => ['nom' => (string) $x['nom'], 'visites' => (int) $x['n'], 'pubs' => (int) ($x['pubs'] ?? 0)], $l);
    };
    $parJour = [];
    foreach (requete('SELECT cree_le, pub FROM visites WHERE cree_le >= ?', [maintenant(-14 * 86400)])->fetchAll() as $v) {
        $j = substr((string) $v['cree_le'], 0, 10);
        $parJour[$j]['visites'] = ($parJour[$j]['visites'] ?? 0) + 1;
        $parJour[$j]['pubs'] = ($parJour[$j]['pubs'] ?? 0) + ((int) $v['pub'] === 1 ? 1 : 0);
    }
    ksort($parJour);
    $inscrits = fn (string $colonne): array => array_column(requete("SELECT $colonne AS nom, COUNT(*) AS n FROM commerces WHERE cree_le >= ? AND $colonne IS NOT NULL AND $colonne <> '' GROUP BY $colonne", [$depuis])->fetchAll(), 'n', 'nom');
    $parSource = $inscrits('origine_source');
    $parCampagne = $inscrits('origine_campagne');
    $totalInscrits = (int) requete('SELECT COUNT(*) AS n FROM commerces WHERE cree_le >= ? AND origine_source IS NOT NULL', [$depuis])->fetch()['n'];
    $avecInscrits = fn (array $l, array $ins) => array_map(fn ($x) => $x + ['inscrits' => (int) ($ins[$x['nom']] ?? 0)], $l);
    $assistants = array_map(fn ($x) => ['nom' => (string) $x['nom'], 'visites' => (int) $x['n']], requete("SELECT support AS nom, COUNT(*) AS n FROM visites WHERE cree_le >= ? AND source = 'Assistants IA' GROUP BY support ORDER BY n DESC", [$depuis])->fetchAll());
    $dernieres = requete('SELECT cree_le, chemin, source, pub, support, campagne, contenu, referent, pays, appareil FROM visites ORDER BY cree_le DESC LIMIT 40')->fetchAll();
    repondre([
        'ok' => true, 'jours' => $jours,
        'aujourdhui' => chiffresVisites(gmdate('Y-m-d') . 'T00:00:00Z'),
        'periode' => chiffresVisites($depuis),
        'sources' => $avecInscrits($groupes('source'), $parSource), 'campagnes' => $avecInscrits($groupes('campagne'), $parCampagne), 'inscritsPeriode' => $totalInscrits, 'assistants' => $assistants, 'pages' => $groupes('chemin'), 'pays' => $groupes('pays'), 'appareils' => $groupes('appareil'),
        'parJour' => array_map(fn ($j, $v) => ['jour' => $j, 'visites' => $v['visites'], 'pubs' => $v['pubs']], array_keys($parJour), array_values($parJour)),
        'dernieres' => array_map(fn ($v) => ['le' => $v['cree_le'], 'chemin' => $v['chemin'], 'source' => $v['source'], 'pub' => (int) $v['pub'] === 1, 'support' => $v['support'], 'campagne' => $v['campagne'], 'contenu' => $v['contenu'], 'pays' => $v['pays'], 'appareil' => $v['appareil']], $dernieres),
        'alertes' => modeAlerteVisites(),
    ]);
}

// POST /api/admin/visites/reglage { alertes }
function routeAdminVisitesReglage(): never
{
    adminConnecte();
    $mode = (string) (entree()['alertes'] ?? '');
    if (!in_array($mode, MODES_ALERTE_VISITES, true)) throw new ErreurApi('Choix inconnu');
    enregistrerReglageAmorac('alertes_visites', ['mode' => $mode]);
    repondre(['ok' => true, 'alertes' => $mode]);
}
