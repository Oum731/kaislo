// Catalogue qui s'enrichit : type, ville et pays saisis librement, validés tout seuls à partir de 3 commerces différents.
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
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-catalogue-'));
let serveur, admin;
async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
let n = 0;
const NUMEROS = ['0661472839', '0662583947', '0663694051', '0664705162', '0665816273', '0666927384', '0667038495', '0668149506', '0669250617', '0661361728'];
const inscrire = (commerce) => {
  const i = n++;
  return api('POST', '/inscription', {
    commerce: { nom: 'Commerce ' + i, pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: NUMEROS[i % NUMEROS.length], ...commerce },
    gerant: { nom: 'Gérant ' + i, telephone: '07' + String(61472839 + i * 1111111).slice(0, 8), motDePasse: 'MotDePasse2026' }, conditionsAcceptees: true,
  });
};
before(async () => {
  const env = path.join(dossier, '.env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('« Autre commerce » demande le type, et refuse une saisie qui n’en est pas une', async () => {
  assert.equal((await inscrire({ type: 'autre' })).statut, 400);
  assert.match((await inscrire({ type: 'autre' })).erreur, /type de commerce/);
  assert.equal((await inscrire({ type: 'autre', typePrecis: '12345' })).statut, 400);
  assert.equal((await inscrire({ type: 'autre', typePrecis: 'www.exemple.com' })).statut, 400);
});

test('un type saisi par 3 commerces différents (écritures différentes) devient un choix de la liste', async () => {
  const a = await inscrire({ type: 'autre', typePrecis: 'Boutique de jouets' });
  assert.equal(a.statut, 201, JSON.stringify(a));
  assert.equal(a.commerce.typePrecis, 'Boutique de jouets');
  assert.deepEqual((await api('GET', '/catalogue-ajoute?pays=MA')).types, []);
  await inscrire({ type: 'autre', typePrecis: 'boutique de jouets' });
  assert.deepEqual((await api('GET', '/catalogue-ajoute?pays=MA')).types, [], 'pas encore : 2 commerces');
  await inscrire({ type: 'autre', typePrecis: 'BOUTIQUE  DE JOUETS' });
  assert.deepEqual((await api('GET', '/catalogue-ajoute?pays=MA')).types, [{ nom: 'Boutique de jouets' }]);
});

test('une ville hors liste est ajoutée pour son pays après 3 commerces ; une ville de la liste ne compte pas', async () => {
  for (let i = 0; i < 3; i++) assert.equal((await inscrire({ type: 'epicerie', ville: 'Bouskoura' })).statut, 201);
  const m = await api('GET', '/catalogue-ajoute?pays=MA');
  assert.deepEqual(m.villes, ['Bouskoura']);
  assert.deepEqual((await api('GET', '/catalogue-ajoute?pays=CI')).villes, [], 'la ville est ajoutée pour le Maroc seulement');
  await inscrire({ type: 'epicerie', ville: 'Rabat' });
  const liste = await api('GET', '/admin/suggestions', null, admin);
  assert.equal(liste.suggestions.some((s) => s.libelle === 'Rabat'), false);
});

test('« Autre pays » demande le nom du pays ; après 3 commerces il devient un choix proposé sous « Autre pays »', async () => {
  assert.equal((await inscrire({ type: 'epicerie', pays: 'XX', ville: 'Lima', quartier: 'Miraflores', telephone: '+51 912 345 678' })).statut, 400);
  const commerces = ['+51 947 281 603', '+51 958 392 714', '+51 969 403 825'];
  const gerants = ['+51 971 514 936', '+51 982 625 047', '+51 993 736 158'];
  for (let i = 0; i < 3; i++) {
    const r = await api('POST', '/inscription', { commerce: { nom: 'Tienda ' + i, type: 'epicerie', pays: 'XX', paysPrecis: 'Pérou', ville: 'Lima', quartier: 'Miraflores', telephone: commerces[i] }, gerant: { nom: 'Gerente ' + i, telephone: gerants[i], motDePasse: 'MotDePasse2026' }, conditionsAcceptees: true });
    assert.equal(r.statut, 201, JSON.stringify(r));
  }
  const liste = await api('GET', '/admin/suggestions', null, admin);
  const pays = liste.suggestions.find((s) => s.genre === 'pays');
  assert.ok(pays, JSON.stringify(liste.suggestions));
  assert.equal(pays.statut, 'valide');
  assert.equal(pays.libelle, 'Pérou');
  assert.deepEqual((await api('GET', '/catalogue-ajoute')).pays, ['Pérou']);
  // l’équipe peut le retirer, puis le remettre
  assert.equal((await api('POST', '/admin/suggestions', { id: pays.id, action: 'refuser' }, admin)).ok, true);
  assert.deepEqual((await api('GET', '/catalogue-ajoute')).pays, []);
  assert.equal((await api('POST', '/admin/suggestions', { id: pays.id, action: 'valider' }, admin)).ok, true);
});

test('l’équipe peut refuser une saisie, corriger un libellé, et le catalogue public suit', async () => {
  const liste = await api('GET', '/admin/suggestions', null, admin);
  const type = liste.suggestions.find((s) => s.genre === 'type');
  assert.equal(type.statut, 'valide');
  assert.equal((await api('POST', '/admin/suggestions', { id: type.id, action: 'valider', libelle: 'Magasin de jouets' }, admin)).ok, true);
  assert.deepEqual((await api('GET', '/catalogue-ajoute')).types, [{ nom: 'Magasin de jouets' }]);
  assert.equal((await api('POST', '/admin/suggestions', { id: type.id, action: 'refuser' }, admin)).ok, true);
  assert.deepEqual((await api('GET', '/catalogue-ajoute')).types, []);
  assert.equal((await api('GET', '/admin/suggestions')).statut, 401);
});
