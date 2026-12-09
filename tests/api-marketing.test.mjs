// Tableau de bord marketing de l'équipe : commerces et restaurants actifs par ville, commandes, conversion des essais.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-mk-'));
let serveur;
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('marketing : regroupement par ville (casse et accents ignorés), restaurants, accès réservé à l’équipe', async () => {
  const port = await portLibre();
  const env = path.join(dossier, 'env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${port}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  const U = `http://127.0.0.1:${port}/api`;
  for (let i = 0; i < 50; i++) { try { if ((await fetch(U + '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 1000)); }
  const api = async (m, c, corps, jeton) => { const r = await fetch(U + c, { method: m, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined }); return { statut: r.status, ...(await r.json()) }; };
  const inscrire = (nom, type, ville, n) => api('POST', '/inscription', { commerce: { nom, type, pays: 'MA', ville, quartier: 'Maarif', telephone: `06120${n}1` }, gerant: { nom: 'Gérant', telephone: `06120${n}2`, pin: '1234' }, conditionsAcceptees: true });
  const r1 = await inscrire('Chez Karim', 'restaurant', 'Casablanca', 1000); assert.equal(r1.statut, 201, JSON.stringify(r1));
  assert.equal((await inscrire('Café du Port', 'cafe', ' casablanca ', 2000)).statut, 201);
  assert.equal((await inscrire('Épicerie Hassan', 'epicerie', 'Casablanca', 3000)).statut, 201);
  assert.equal((await inscrire('Café Rabat', 'restaurant', 'Rabat', 4000)).statut, 201);
  const admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
  assert.equal((await api('GET', '/admin/marketing')).statut, 401);
  const m = await api('GET', '/admin/marketing', null, admin);
  assert.equal(m.ok, true, JSON.stringify(m));
  const casa = m.villes.find((v) => v.ville.toLowerCase().trim() === 'casablanca');
  assert.equal(casa.commerces, 3);
  assert.equal(casa.restaurants, 2);
  assert.equal(casa.restaurantsActifs, 2);
  assert.equal(casa.inscrits7j, 3);
  assert.equal(m.villes.length, 2);
  assert.equal(m.villes[0].ville.toLowerCase().trim(), 'casablanca', 'la ville la plus active en premier');
  assert.equal(m.total.commerces, 4);
  assert.equal(casa.conversion, null, 'aucun essai terminé : pas de taux');
});

test('bars et maquis : refusés au Maroc, acceptés ailleurs ; le café est un commerce de restauration', async () => {
  const port = await portLibre();
  const env = path.join(dossier, 'env2');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't2.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\n`);
  const s2 = spawn('php', ['-S', `127.0.0.1:${port}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  try {
    const U = `http://127.0.0.1:${port}/api`;
    for (let i = 0; i < 50; i++) { try { if ((await fetch(U + '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
    const ins = async (type, pays, n) => { const r = await fetch(U + '/inscription', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ commerce: { nom: 'Test ' + type, type, pays, ville: pays === 'MA' ? 'Casablanca' : 'Abidjan', quartier: 'Centre', telephone: pays === 'MA' ? `06130${n}1` : `07130${n}1` }, gerant: { nom: 'Gérant', telephone: pays === 'MA' ? `06130${n}2` : `07130${n}2`, motDePasse: 'Gerant482915' }, conditionsAcceptees: true, avisRestauration: true }) }); return { statut: r.status, ...(await r.json()) }; };
    const bar = await ins('bar', 'MA', 1000); assert.equal(bar.statut, 400); assert.match(bar.erreur, /pas proposé/);
    assert.equal((await ins('maquis', 'MA', 2000)).statut, 400);
    assert.equal((await ins('cafe', 'MA', 3000)).statut, 201, 'un café est proposé au Maroc');
    assert.equal((await ins('restaurant', 'MA', 4000)).statut, 201);
    assert.equal((await ins('bar', 'CI', 5000)).statut, 201, 'les bars restent proposés en Côte d’Ivoire');
  } finally { s2.kill(); }
});
