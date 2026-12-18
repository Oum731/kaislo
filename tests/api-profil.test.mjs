// Profil : chaque personne modifie son nom et son e-mail (facultatif) ; le numéro ne se change pas ici. Lancer : npm test (PHP 8.1 ou plus)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-profil-'));
const fichierEnv = path.join(dossier, '.env');
let serveur, gerant;
async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  gerant = await api('POST', '/inscription', { commerce: { nom: 'Chez Awa', type: 'epicerie', pays: 'CI', ville: 'Abidjan', quartier: 'Cocody', telephone: '0712346001' }, gerant: { nom: 'Awa Koné', telephone: '0712346001', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(gerant.statut, 201, JSON.stringify(gerant));
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('le profil est lisible avec un e-mail vide par défaut', async () => {
  const m = await api('GET', '/moi', null, gerant.jeton);
  assert.equal(m.utilisateur.nom, 'Awa Koné');
  assert.equal(m.utilisateur.email, '');
});
test('on change son nom et son e-mail, puis on peut effacer l’e-mail', async () => {
  const r = await api('POST', '/moi/profil', { nom: 'Awa Koné-Traoré', email: 'awa@exemple.com' }, gerant.jeton);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.utilisateur.nom, 'Awa Koné-Traoré');
  assert.equal(r.utilisateur.email, 'awa@exemple.com');
  assert.equal((await api('GET', '/moi', null, gerant.jeton)).utilisateur.email, 'awa@exemple.com');
  const eff = await api('POST', '/moi/profil', { email: '' }, gerant.jeton);
  assert.equal(eff.utilisateur.email, '');
  assert.equal(eff.utilisateur.nom, 'Awa Koné-Traoré', 'le nom reste');
});
test('e-mail incorrect, rien à modifier, sans connexion : refusés ; le numéro ne change pas', async () => {
  assert.equal((await api('POST', '/moi/profil', { email: 'pas-un-mail' }, gerant.jeton)).statut, 400);
  assert.equal((await api('POST', '/moi/profil', {}, gerant.jeton)).statut, 400);
  assert.equal((await api('POST', '/moi/profil', { nom: 'X' })).statut, 401);
  const r = await api('POST', '/moi/profil', { nom: 'Awa K.', telephone: '0799999999' }, gerant.jeton);
  assert.equal(r.ok, true);
  assert.equal(r.utilisateur.telephone, gerant.utilisateur.telephone, 'téléphone inchangé');
});
