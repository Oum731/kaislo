// Accueil admin : l'API donne l'activité récente (ventes des 7 jours) et la première vente de chaque commerce. Lancer : npm test (PHP 8.1 ou plus)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-metriques-'));
const fichierEnv = path.join(dossier, '.env');
let serveur, admin, support;
const il_y_a = (j) => new Date(Date.now() - j * 86400000).toISOString();

async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
const vente = (id, date) => ({ type: 'ventes', id, modifieLe: date, contenu: { id, numero: 1, date, sousTotal: 1500, total: 1500, remise: 0, paiement: 'Espèces', vendeurId: 'u1', vendeurNom: 'A', lignes: [{ produitId: 'p1', produitNom: 'Article', nom: 'Article', quantite: 1, prixUnitaire: 1500, total: 1500 }] } });

before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await api('GET', '/sante')).ok) break; } catch { /* le serveur démarre */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('commerces : ventes des 7 derniers jours, des 30 derniers jours et première vente reçue', async () => {
  const g = await api('POST', '/inscription', { commerce: { nom: 'Epicerie Test', type: 'epicerie', pays: 'CI', ville: 'Abidjan', quartier: 'Centre', telephone: '0712346099' }, gerant: { nom: 'Gérant', telephone: '0788200001', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(g.statut, 201, JSON.stringify(g));
  const sans = await api('POST', '/inscription', { commerce: { nom: 'Sans vente', type: 'epicerie', pays: 'CI', ville: 'Abidjan', quartier: 'Centre', telephone: '0712346098' }, gerant: { nom: 'Autre', telephone: '0788200002', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(sans.statut, 201);
  const envoi = await api('POST', '/donnees', { elements: [vente('v1', il_y_a(20)), vente('v2', il_y_a(2)), vente('v3', il_y_a(1))] }, g.jeton);
  assert.deepEqual(envoi.refuses, []);
  const liste = await api('GET', '/admin/commerces', null, admin);
  const c = liste.commerces.find((x) => x.id === g.commerce.id);
  assert.equal(c.tickets30, 3);
  assert.equal(c.tickets7, 2, 'la vente d’il y a 20 jours ne compte pas dans les 7 jours');
  assert.ok(c.premiereVente, 'la première vente reçue est donnée');
  const vide = liste.commerces.find((x) => x.id === sans.commerce.id);
  assert.equal(vide.tickets7, 0);
  assert.equal(vide.premiereVente, null);
});
