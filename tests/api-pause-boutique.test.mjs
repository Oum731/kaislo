// « Fermé pour aujourd'hui » : la boutique ne prend plus de commande jusqu'à l'heure indiquée, puis rouvre. Lancer : npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-pause-'));
const fichierEnv = path.join(dossier, '.env');
let serveur, gerant;
const maintenant = () => new Date().toISOString();
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
const dans = (heures) => new Date(Date.now() + heures * 3600000).toISOString();
const commander = () => api('POST', '/public/commande', { b: 'chez-pause', client: { nom: 'Lea', telephone: '0612345603', adresse: '1 rue du Test' }, lignes: [{ produitId: 'p1', quantite: 1 }] });
const complet = (plus = {}) => ({ actif: true, conditionsAcceptees: true, slug: 'chez-pause', whatsapp: '0712345602', ...plus });

before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await attendre(100); }
  gerant = await api('POST', '/inscription', { commerce: { nom: 'Chez Pause', type: 'epicerie', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612345601' }, gerant: { nom: 'Awa', telephone: '0612345602', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(gerant.statut, 201, JSON.stringify(gerant));
  await api('POST', '/donnees', { elements: [{ type: 'produits', id: 'p1', modifieLe: maintenant(), contenu: { id: 'p1', nom: 'Lait', prix: 10, actif: true, enLigne: true, groupes: [] } }] }, gerant.jeton);
  assert.equal((await api('POST', '/boutique', complet(), gerant.jeton)).ok, true);
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('sans pause : la commande passe', async () => {
  assert.equal((await commander()).statut, 201);
});

test('pause : le gérant la voit, le public la voit, la commande est refusée', async () => {
  const fin = dans(10);
  const r = await api('POST', '/boutique', complet({ pauseJusqua: fin }), gerant.jeton);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.boutique.pauseJusqua);
  assert.ok(new Date(r.boutique.pauseJusqua) > new Date());
  const pub = await api('GET', '/public/boutique?b=chez-pause');
  assert.ok(pub.boutique.pauseJusqua, 'visible côté client');
  const c = await commander();
  assert.equal(c.statut, 409, JSON.stringify(c));
  assert.match(c.erreur, /fermée/);
});

test('enregistrer la fiche sans « pauseJusqua » ne rouvre pas la boutique', async () => {
  const r = await api('POST', '/boutique', complet({ delai: 20 }), gerant.jeton);
  assert.equal(r.ok, true);
  assert.ok(r.boutique.pauseJusqua, 'toujours en pause');
  assert.equal(r.boutique.delai, 20);
});

test('heure de réouverture refusée : passée, ou au-delà de 48 h', async () => {
  assert.equal((await api('POST', '/boutique', complet({ pauseJusqua: dans(-1) }), gerant.jeton)).statut, 400);
  assert.equal((await api('POST', '/boutique', complet({ pauseJusqua: dans(60) }), gerant.jeton)).statut, 400);
  assert.equal((await api('POST', '/boutique', complet({ pauseJusqua: 'demain' }), gerant.jeton)).statut, 400);
});

test('rouvrir : la pause disparaît et la commande repasse', async () => {
  const r = await api('POST', '/boutique', complet({ pauseJusqua: null }), gerant.jeton);
  assert.equal(r.ok, true);
  assert.equal(r.boutique.pauseJusqua, null);
  assert.equal((await commander()).statut, 201);
});
