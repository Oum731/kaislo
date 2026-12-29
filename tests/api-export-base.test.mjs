// Export complet de la base (administrateurs seulement) : fichier gzip lisible, toutes les tables, sans les jetons de session.
// Lancer : npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-export-'));
const fichierEnv = path.join(dossier, '.env');
let serveur, admin, gerant;
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}

before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await attendre(100); }
  gerant = await api('POST', '/inscription', { commerce: { nom: 'Chez Export', type: 'epicerie', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612345611' }, gerant: { nom: 'Awa', telephone: '0612345612', pin: '1234' }, conditionsAcceptees: true });
  admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('l’export est refusé sans connexion et à un commerçant', async () => {
  assert.equal((await fetch(U + '/admin/export-base')).status, 401);
  assert.equal((await fetch(U + '/admin/export-base', { headers: { Authorization: 'Bearer ' + gerant.jeton } })).status, 401);
});

test('l’administrateur reçoit un fichier gzip avec toutes les tables et les données, sans jetons', async () => {
  const r = await fetch(U + '/admin/export-base', { headers: { Authorization: 'Bearer ' + admin } });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-disposition'), /kaislo-base-\d{4}-\d{2}-\d{2}\.json\.gz/);
  const dump = JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8'));
  assert.equal(dump.format, 'kaislo-export-1');
  assert.ok(dump.versionBase >= 70);
  assert.equal(dump.tables.commerces.length, 1);
  assert.equal(dump.tables.commerces[0].nom, 'Chez Export');
  assert.ok(dump.tables.admins.length >= 1);
  assert.ok(Object.keys(dump.tables).length > 30, 'toutes les tables');
  assert.ok(!Object.keys(dump.tables).some((t) => t.startsWith('jetons')), 'pas de jetons de session');
});
