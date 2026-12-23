// Horaires de la boutique : un créneau (ancien format) ou plusieurs (midi et soir), lus tels quels côté public. Lancer : npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-horaires-'));
const fichierEnv = path.join(dossier, '.env');
let serveur, gerant;
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
const fiche = (plus = {}) => ({ actif: true, conditionsAcceptees: true, slug: 'chez-horaires', whatsapp: '0712345702', ...plus });
const TOUS = [1, 2, 3, 4, 5, 6, 7];

before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await attendre(100); }
  gerant = await api('POST', '/inscription', { commerce: { nom: 'Chez Horaires', type: 'restaurant', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612345701', avisRestauration: true }, avisRestauration: true, gerant: { nom: 'Awa', telephone: '0712345702', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(gerant.statut, 201, JSON.stringify(gerant));
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('un seul créneau : l’ancien format est gardé tel quel', async () => {
  const r = await api('POST', '/boutique', fiche({ horaires: { de: '08:00', a: '22:00', jours: [3, 1, 2] } }), gerant.jeton);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.boutique.horaires, { de: '08:00', a: '22:00', jours: [1, 2, 3] });
});

test('midi et soir : les deux créneaux sont gardés, le premier recopié en tête (anciennes versions)', async () => {
  const h = { de: '11:30', a: '14:30', jours: TOUS, creneaux: [{ de: '11:30', a: '14:30', jours: TOUS }, { de: '18:30', a: '23:00', jours: TOUS }] };
  const r = await api('POST', '/boutique', fiche({ horaires: h }), gerant.jeton);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.boutique.horaires.creneaux.length, 2);
  assert.equal(r.boutique.horaires.de, '11:30');
  const lu = await api('GET', '/boutique', null, gerant.jeton);
  assert.deepEqual(lu.boutique.horaires, r.boutique.horaires);
});

test('créneaux invalides ignorés, au plus quatre gardés, aucun créneau valable refusé', async () => {
  const bons = Array.from({ length: 6 }, (_, i) => ({ de: '0' + (i + 1) + ':00', a: '0' + (i + 1) + ':30', jours: [1] }));
  const r = await api('POST', '/boutique', fiche({ horaires: { de: '01:00', a: '01:30', jours: [1], creneaux: [{ de: '25:00', a: '10:00', jours: [1] }, { de: '09:00', a: '10:00', jours: [] }, ...bons] } }), gerant.jeton);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.boutique.horaires.creneaux.length, 4);
  const mauvais = await api('POST', '/boutique', fiche({ horaires: { de: 'x', a: 'y', jours: [1], creneaux: [{ de: '25:00', a: '10:00', jours: [1] }] } }), gerant.jeton);
  assert.equal(mauvais.statut, 400);
});

test('null efface les horaires', async () => {
  const r = await api('POST', '/boutique', fiche({ horaires: null }), gerant.jeton);
  assert.equal(r.ok, true);
  assert.equal(r.boutique.horaires, null);
});
