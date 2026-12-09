<?php
// ------------------------------------------------------------
// APPLICATION ANDROID (APK) : dernière version publiée par la fabrique GitHub (workflow « Application Android »).
// GET /api/android -> { ok, disponible, version, url, taille }
// Le serveur interroge GitHub (réponse gardée une heure) : le navigateur du visiteur ne contacte jamais GitHub avant qu'il clique.
// ------------------------------------------------------------

const DEPOT_ANDROID = 'Oum731/kaislo';
const NOM_APK = 'kaislo.apk';

/** Dernière version : ['version' => '1.0.12', 'url' => '…', 'taille' => 2345678] ou null si aucune n'est publiée. */
function versionAndroid(): ?array
{
    $fichier = sys_get_temp_dir() . '/kaislo-android-' . substr(hash('sha256', DEPOT_ANDROID), 0, 12) . '.json';
    $brut = getenv('KAISLO_ANDROID_JSON') ?: null; // tests : réponse GitHub imposée
    if ($brut === null && is_file($fichier) && time() - filemtime($fichier) < 3600) $brut = (string) @file_get_contents($fichier);
    if ($brut === null) {
        $ctx = stream_context_create(['http' => ['timeout' => 3, 'ignore_errors' => true, 'header' => "Accept: application/vnd.github+json\r\nUser-Agent: kaislo-site\r\n"]]);
        $texte = @file_get_contents('https://api.github.com/repos/' . DEPOT_ANDROID . '/releases/latest', false, $ctx);
        $brut = $texte !== false ? $texte : '';
        if ($brut !== '' && is_array(json_decode($brut, true))) @file_put_contents($fichier, $brut);
        elseif (is_file($fichier)) $brut = (string) @file_get_contents($fichier); // GitHub injoignable : la dernière réponse connue
    }
    $r = json_decode((string) $brut, true);
    if (!is_array($r)) return null;
    foreach ((array) ($r['assets'] ?? []) as $a) {
        $url = (string) ($a['browser_download_url'] ?? '');
        if (($a['name'] ?? '') === NOM_APK && str_starts_with($url, 'https://github.com/' . DEPOT_ANDROID . '/releases/download/')) {
            return ['version' => ltrim((string) preg_replace('/^android-v?/', '', (string) ($r['tag_name'] ?? '')), 'v'), 'url' => $url, 'taille' => (int) ($a['size'] ?? 0)];
        }
    }
    return null;
}

/**
 * Version minimale que l'application doit avoir pour continuer à marcher (ex : un nouveau module natif). Le site (kaislo.com/app/) se met à jour
 * tout seul : une nouvelle APK n'est PAS nécessaire à chaque mise à jour. On ne force l'installation que sous ce seuil.
 * Réglage du .env : AndroidVersionMinimale=2.0.30 (à monter seulement quand le code natif change).
 */
function versionAndroidMinimale(): string
{
    $v = trim((string) (lireFichierEnvCle('AndroidVersionMinimale') ?? ''));
    return preg_match('/^\d+(\.\d+){1,3}$/', $v) ? $v : '2.0.0';
}

function routeAndroid(): never
{
    header('Cache-Control: public, max-age=300');
    $v = versionAndroid();
    repondre($v ? ['ok' => true, 'disponible' => true, 'minimum' => versionAndroidMinimale()] + $v : ['ok' => true, 'disponible' => false]);
}
