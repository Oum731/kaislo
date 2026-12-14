// Partenaire et canal d'un compte commercial : enregistrés par l'équipe, visibles dans la liste.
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
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-partenaire-'));
const fichierEnv = path.join(dossier, '.env');
let serveur, admin;

async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, {
    method: methode,
    headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
  });
  return { statut: r.status, ...(await r.json()) };
}


before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await api('GET', '/sante')).ok) break; } catch { /* le serveur démarre */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
});

after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('le partenaire et le canal sont enregistrés, modifiables et listés', async () => {
  const r = await api('POST', '/admin/commercial', { nom: 'Canal Site', telephone: '0712349911', pays: 'CI', taux: 25, actif: true, motDePasse: 'Commercial123', partenaire: 'Nations Hub', canal: 'Site partenaires' }, admin);
  assert.equal(r.ok, true, JSON.stringify(r));
  let l = (await api('GET', '/admin/commerciaux', null, admin)).commerciaux;
  assert.equal(l[0].partenaire, 'Nations Hub');
  assert.equal(l[0].canal, 'Site partenaires');
  const r2 = await api('POST', '/admin/commercial', { id: l[0].id, nom: 'Canal Site', telephone: '0712349911', pays: 'CI', taux: 25, actif: true, partenaire: 'Nations Hub', canal: 'WhatsApp Côte d’Ivoire' }, admin);
  assert.equal(r2.ok, true, JSON.stringify(r2));
  l = (await api('GET', '/admin/commerciaux', null, admin)).commerciaux;
  assert.equal(l[0].canal, 'WhatsApp Côte d’Ivoire');
});

test('sans partenaire ni canal : champs vides', async () => {
  await api('POST', '/admin/commercial', { nom: 'Sans Partenaire', telephone: '0712349922', pays: 'CI', taux: 25, actif: true, motDePasse: 'Commercial123' }, admin);
  const l = (await api('GET', '/admin/commerciaux', null, admin)).commerciaux.find((c) => c.nom === 'Sans Partenaire');
  assert.equal(l.partenaire, '');
  assert.equal(l.canal, '');
});
