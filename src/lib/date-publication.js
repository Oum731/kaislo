// Date de la dernière modification du site (pour <lastmod> du plan du site) : celle du dernier changement enregistré dans git au moment de la construction.
// Sans git (copie du code sans historique), aucune date : mieux vaut pas de date qu'une fausse.
import { execSync } from 'node:child_process';

export function dateDerniereModification() {
  try {
    const d = new Date(execSync('git log -1 --format=%cI', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim());
    return Number.isNaN(d.getTime()) ? undefined : d;
  } catch {
    return undefined;
  }
}
