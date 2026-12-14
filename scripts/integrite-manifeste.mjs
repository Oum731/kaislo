// Écrit integrite.json à la racine du site publié : { fichiers: { 'chemin/relatif': sha256 } } pour chaque fichier PHP et .htaccess.
// Le serveur (api/lib/integrite.php) compare ce manifeste aux fichiers réellement présents. Mêmes extensions des deux côtés.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const EXTENSIONS = ['php', 'phtml', 'phar', 'pht', 'phps', 'php3', 'php4', 'php5', 'php7', 'php8', 'inc'];
export const NOMS = ['.htaccess', '.user.ini'];

function parcourir(dossier, base, sortie) {
  for (const e of fs.readdirSync(dossier, { withFileTypes: true })) {
    if (e.name === '.git') continue;
    const complet = path.join(dossier, e.name);
    if (e.isDirectory()) parcourir(complet, base, sortie);
    else if (e.isFile()) {
      const ext = path.extname(e.name).slice(1).toLowerCase();
      if (EXTENSIONS.includes(ext) || NOMS.includes(e.name.toLowerCase())) {
        sortie[path.relative(base, complet).split(path.sep).join('/')] = crypto.createHash('sha256').update(fs.readFileSync(complet)).digest('hex');
      }
    }
  }
}

/** Écrit le manifeste dans `dossier` et renvoie le nombre de fichiers surveillés. */
export function ecrireManifeste(dossier) {
  const fichiers = {};
  parcourir(dossier, dossier, fichiers);
  const tries = Object.fromEntries(Object.entries(fichiers).sort(([a], [b]) => (a < b ? -1 : 1)));
  fs.writeFileSync(path.join(dossier, 'integrite.json'), JSON.stringify({ fichiers: tries }));
  return Object.keys(tries).length;
}
