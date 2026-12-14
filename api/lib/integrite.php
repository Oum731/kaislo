<?php
declare(strict_types=1);

// Contrôle d'intégrité du site publié : chaque publication écrit « integrite.json » (empreinte de chaque fichier PHP et .htaccess).
// Sur le serveur, on compare : un fichier PHP inconnu, ou modifié, est le signe d'une intrusion (le scanner d'Hostinger en a déjà vu un en temp).
// Le résultat est mis en cache une heure ; /api/sante en publie seulement l'état (ok | alerte | inconnue), le détail est réservé à l'équipe.

const INTEGRITE_EXTENSIONS = ['php', 'phtml', 'phar', 'pht', 'phps', 'php3', 'php4', 'php5', 'php7', 'php8', 'inc'];
const INTEGRITE_NOMS = ['.htaccess', '.user.ini'];
const INTEGRITE_FICHIER = 'integrite.json';

/** Fichiers surveillés d'un dossier : ['chemin/relatif' => empreinte sha256]. */
function fichiersSurveilles(string $racine): array
{
    $racine = rtrim(str_replace('\\', '/', $racine), '/');
    $trouves = [];
    if (!is_dir($racine)) return $trouves;
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($racine, FilesystemIterator::SKIP_DOTS | FilesystemIterator::CURRENT_AS_FILEINFO));
    foreach ($it as $f) {
        if (!$f->isFile()) continue;
        $nom = $f->getFilename();
        $ext = strtolower($f->getExtension());
        if (!in_array($ext, INTEGRITE_EXTENSIONS, true) && !in_array(strtolower($nom), INTEGRITE_NOMS, true)) continue;
        $rel = ltrim(substr(str_replace('\\', '/', $f->getPathname()), strlen($racine)), '/');
        $h = @hash_file('sha256', $f->getPathname());
        if ($h !== false) $trouves[$rel] = $h;
    }
    ksort($trouves);
    return $trouves;
}

/** Compare le site au manifeste de la publication : ['etat' => ok|alerte|inconnue, 'inconnus' => [], 'modifies' => [], 'manquants' => []]. */
function controleIntegrite(string $racine): array
{
    $brut = @file_get_contents(rtrim($racine, '/') . '/' . INTEGRITE_FICHIER);
    $manifeste = is_string($brut) ? json_decode($brut, true) : null;
    if (!is_array($manifeste) || !is_array($manifeste['fichiers'] ?? null)) return ['etat' => 'inconnue', 'inconnus' => [], 'modifies' => [], 'manquants' => []];
    $attendus = $manifeste['fichiers'];
    $presents = fichiersSurveilles($racine);
    $inconnus = array_values(array_diff(array_keys($presents), array_keys($attendus)));
    $manquants = array_values(array_diff(array_keys($attendus), array_keys($presents)));
    $modifies = [];
    foreach ($presents as $rel => $h) if (isset($attendus[$rel]) && !hash_equals((string) $attendus[$rel], $h)) $modifies[] = $rel;
    $alerte = $inconnus || $modifies || $manquants;
    return ['etat' => $alerte ? 'alerte' : 'ok', 'inconnus' => $inconnus, 'modifies' => $modifies, 'manquants' => $manquants];
}

/** Résultat en cache (1 h) ; prévient l'équipe une seule fois par anomalie nouvelle. $force : nouvelle analyse tout de suite. */
function etatIntegrite(bool $force = false): array
{
    $cache = sys_get_temp_dir() . '/kaislo-integrite-' . substr(hash('sha256', __DIR__), 0, 12) . '.json';
    if (!$force && is_file($cache) && time() - (int) @filemtime($cache) < 3600) {
        $r = json_decode((string) @file_get_contents($cache), true);
        if (is_array($r) && isset($r['etat'])) return $r;
    }
    $r = controleIntegrite(dirname(__DIR__, 2));
    $empreinte = $r['etat'] === 'alerte' ? substr(hash('sha256', json_encode([$r['inconnus'], $r['modifies'], $r['manquants']])), 0, 16) : '';
    $avant = is_file($cache) ? json_decode((string) @file_get_contents($cache), true) : null;
    if ($empreinte !== '' && ($avant['empreinte'] ?? '') !== $empreinte) {
        $liste = array_slice(array_merge($r['inconnus'], $r['modifies']), 0, 5);
        $texte = (count($r['inconnus']) + count($r['modifies']) + count($r['manquants'])) . ' fichier(s) à vérifier : ' . implode(', ', $liste);
        try {
            alerterEquipe('securite', 'Fichier suspect sur le site', $texte, 'Kaislo — fichier suspect sur le site',
                "Le contrôle d'intégrité a trouvé une différence avec la dernière publication.\n\nInconnus : " . (implode(', ', $r['inconnus']) ?: '—') . "\nModifiés : " . (implode(', ', $r['modifies']) ?: '—') . "\nManquants : " . (implode(', ', $r['manquants']) ?: '—') . "\n\nVérifiez dans hPanel (Gestionnaire de fichiers), changez les mots de passe si besoin.");
        } catch (Throwable) { /* l'alerte ne doit jamais casser /api/sante */ }
    }
    $r['empreinte'] = $empreinte;
    @file_put_contents($cache, json_encode($r));
    return $r;
}

// GET /api/admin/integrite : nouvelle analyse, avec le détail des fichiers (équipe seulement)
function routeAdminIntegrite(): never
{
    adminConnecte();
    $r = etatIntegrite(true);
    repondre(['ok' => true, 'etat' => $r['etat'], 'inconnus' => $r['inconnus'], 'modifies' => $r['modifies'], 'manquants' => $r['manquants']]);
}
