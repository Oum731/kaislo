<?php
// ------------------------------------------------------------
// EXPORT COMPLET DE LA BASE : copie de toutes les tables (comptes, commandes, points, paiements…), en un fichier JSON compressé (gzip).
// Réservé aux administrateurs Kaislo. Les sauvegardes par commerce (lib/sauvegardes.php) ne couvrent que les données d'un commerce ;
// celle-ci sert avant une grosse mise à jour ou pour garder une copie hors du serveur. Procédure complète : docs/sauvegardes.md
//
//   GET /api/admin/export-base      fichier kaislo-base-AAAA-MM-JJ.json.gz
// ------------------------------------------------------------

/** Tables à ne pas copier : sessions et jetons (inutiles à une restauration, sensibles si le fichier fuit). */
function tablesExclues(string $nom): bool
{
    return str_starts_with($nom, 'jetons') || str_starts_with($nom, 'sqlite_');
}

/** Noms des tables de la base (SQLite ou MySQL). */
function tablesDeLaBase(): array
{
    $sql = config()['driver'] === 'sqlite' ? "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name" : 'SHOW TABLES';
    $noms = array_map(fn ($l) => (string) array_values($l)[0], requete($sql)->fetchAll());
    return array_values(array_filter($noms, fn ($n) => !tablesExclues($n) && preg_match('/^[a-z0-9_]+$/i', $n)));
}

/** Le contenu de l'export : { format, date, versionBase, tables: { nom: [lignes] } }, écrit morceau par morceau dans $ecrire. */
function ecrireExportBase(callable $ecrire): array
{
    $compte = [];
    $ecrire('{"format":"kaislo-export-1","date":' . json_encode(maintenant()) . ',"versionBase":' . (int) requete('SELECT MAX(version) AS v FROM kaislo_version')->fetch()['v'] . ',"tables":{');
    $premiere = true;
    foreach (tablesDeLaBase() as $table) {
        $ecrire(($premiere ? '' : ',') . json_encode($table) . ':[');
        $premiere = false;
        $n = 0;
        $flux = requete('SELECT * FROM `' . $table . '`');
        while (($ligne = $flux->fetch()) !== false) {
            $ecrire(($n ? ',' : '') . json_encode($ligne, JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_UNICODE));
            $n++;
        }
        $ecrire(']');
        $compte[$table] = $n;
    }
    $ecrire('}}');
    return $compte;
}

function routeAdminExportBase(): never
{
    $admin = adminConnecte(true); // administrateurs seulement : le fichier contient tout
    @set_time_limit(120);
    $nom = 'kaislo-base-' . gmdate('Y-m-d') . '.json.gz';
    header('Content-Type: application/gzip');
    header('Content-Disposition: attachment; filename="' . $nom . '"');
    $z = deflate_init(ZLIB_ENCODING_GZIP);
    $compte = ecrireExportBase(function (string $morceau) use ($z) {
        $sortie = deflate_add($z, $morceau, ZLIB_NO_FLUSH);
        if ($sortie !== '') echo $sortie;
    });
    echo deflate_add($z, '', ZLIB_FINISH);
    journaliser(null, null, 'export-base', ['par' => $admin['nom'], 'lignes' => array_sum($compte)]);
    exit;
}
