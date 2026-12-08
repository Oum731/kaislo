// Compte client obligatoire pour commander dans Kaislo (par défaut) : pas de commande sans compte, avec un compte elle est suivie.
// Lancer : npm test (PHP 8.1 ou plus doit être installé)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-compte-obl-'));
let serveur, gerant;
async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
const commande = { b: 'epicerie-obl', mode: 'retrait', client: { nom: 'Sara', telephone: '0661482735' }, lignes: [{ produitId: 'p1', quantite: 1 }] };

before(async () => {
  const env = path.join(dossier, '.env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  const g = await api('POST', '/inscription', { commerce: { nom: 'Épicerie Obl', type: 'epicerie', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612340021' }, gerant: { nom: 'Hassan', telephone: '0612340022', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(g.statut, 201, JSON.stringify(g));
  gerant = g.jeton;
  await api('POST', '/donnees', { elements: [{ type: 'produits', id: 'p1', modifieLe: new Date().toISOString(), contenu: { id: 'p1', nom: 'Lait', prix: 100, actif: true, enLigne: true, groupes: [] } }] }, gerant);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'epicerie-obl', whatsapp: '0612340021', conditionsAcceptees: true }, gerant)).ok, true);
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('sans compte, la commande est refusée avec un message qui dit quoi faire', async () => {
  const r = await api('POST', '/public/commande', commande);
  assert.equal(r.statut, 401);
  assert.match(r.erreur, /compte/);
});

test('avec un compte client, la commande passe et rejoint son historique', async () => {
  const c = await api('POST', '/public/client/inscription', { telephone: '0661482735', pays: 'MA', nom: 'Sara', motDePasse: 'Client482915' });
  assert.equal(c.ok, true, JSON.stringify(c));
  const r = await api('POST', '/public/commande', commande, c.jeton);
  assert.equal(r.statut, 201, JSON.stringify(r));
  const histo = await api('GET', '/public/client/commandes', null, c.jeton);
  assert.equal(histo.ok, true, JSON.stringify(histo));
  assert.equal(histo.commandes.length, 1);
});
