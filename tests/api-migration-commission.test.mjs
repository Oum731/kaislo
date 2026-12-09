// Migration 58 : les restaurants déjà inscrits passent à la commission, sauf celui qui a déjà payé sa période d'abonnement.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-mig-'));
const serveurs = [];
after(() => { serveurs.forEach((s) => s.kill()); fs.rmSync(dossier, { recursive: true, force: true }); });

async function demarrer(env) {
  const port = await portLibre();
  serveurs.push(spawn('php', ['-S', `127.0.0.1:${port}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' }));
  const U = `http://127.0.0.1:${port}/api`;
  for (let i = 0; i < 50; i++) { try { if ((await fetch(U + '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 1000)); }
  return U;
}

test('migration : restaurants en essai → commission ; abonnement payé conservé ; épicerie inchangée', async () => {
  const base = path.join(dossier, 't.sqlite');
  const env = path.join(dossier, 'env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${base}\nDefi=non\nNotificationsMode=test\nModeleRestaurant=abonnement\n`);
  let U = await demarrer(env);
  const ins = async (nom, type, n) => (await fetch(U + '/inscription', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ commerce: { nom, type, pays: 'CI', ville: 'Abidjan', quartier: 'Cocody', telephone: `07014${n}1` }, gerant: { nom: 'Awa Test', telephone: `07014${n}2`, motDePasse: 'Gerant482915' }, conditionsAcceptees: true }) })).status;
  assert.equal(await ins('Resto Essai', 'restaurant', 1000), 201);
  assert.equal(await ins('Resto Paye', 'restaurant', 2000), 201);
  assert.equal(await ins('Bar Essai', 'bar', 3000), 201);
  assert.equal(await ins('Epicerie', 'epicerie', 4000), 201);
  serveurs.forEach((s) => s.kill());
  await new Promise((r) => setTimeout(r, 4000));
  const db = new DatabaseSync(base);
  const modeles = () => Object.fromEntries(db.prepare('SELECT nom, modele_tarif AS m FROM commerces').all().map((r) => [r.nom, r.m || 'abonnement']));
  assert.equal(modeles()['Resto Essai'], 'abonnement', 'avant la migration (ModeleRestaurant=abonnement)');
  db.prepare("UPDATE commerces SET statut = 'actif', periode_fin = '2099-01-01' WHERE nom = 'Resto Paye'").run();
  db.prepare('UPDATE kaislo_version SET version = 57').run();
  db.close();
  U = await demarrer(env);
  await fetch(U + '/sante');
  const db2 = new DatabaseSync(base);
  const apres = Object.fromEntries(db2.prepare('SELECT nom, modele_tarif AS m FROM commerces').all().map((r) => [r.nom, r.m || 'abonnement']));
  db2.close();
  assert.equal(apres['Resto Essai'], 'commission');
  assert.equal(apres['Bar Essai'], 'commission');
  assert.equal(apres['Resto Paye'], 'abonnement', 'a déjà payé : garde son abonnement');
  assert.equal(apres['Epicerie'], 'abonnement');
});
