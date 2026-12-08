// Avis sur Kaislo et ses services : tous les types de comptes, un avis par personne et par service, vus par l'équipe.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-ak-'));
let serveur;
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('avis sur Kaislo : client et gérant, modifiable, moyennes pour l’équipe', async () => {
  const port = await portLibre();
  const env = path.join(dossier, 'env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\nCompteClientObligatoire=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${port}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  const U = `http://127.0.0.1:${port}/api`;
  for (let i = 0; i < 50; i++) { try { if ((await fetch(U + '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  const api = async (m, c, corps, jeton) => { const r = await fetch(U + c, { method: m, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined }); return { statut: r.status, ...(await r.json()) }; };
  const g = await api('POST', '/inscription', { commerce: { nom: 'Épicerie Avis', type: 'epicerie', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612380001' }, gerant: { nom: 'Hassan', telephone: '0612380002', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(g.statut, 201, JSON.stringify(g));
  const cl = await api('POST', '/public/client/inscription', { telephone: '0661472899', pays: 'MA', nom: 'Sara', motDePasse: 'Client482915' });
  assert.equal(cl.ok, true, JSON.stringify(cl));
  const admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
  assert.equal((await api('GET', '/avis-kaislo')).statut, 401);
  assert.equal((await api('POST', '/avis-kaislo', { service: 'kaislo', note: 5 })).statut, 401);
  assert.equal((await api('POST', '/avis-kaislo', { service: 'inconnu', note: 5 }, cl.jeton)).statut, 400);
  assert.equal((await api('POST', '/avis-kaislo', { service: 'kaislo', note: 7 }, cl.jeton)).statut, 400);
  assert.equal((await api('POST', '/avis-kaislo', { service: 'kaislo', note: 5, texte: 'Pratique' }, cl.jeton)).ok, true);
  assert.equal((await api('POST', '/avis-kaislo', { service: 'livraison', note: 4 }, cl.jeton)).ok, true);
  assert.equal((await api('POST', '/avis-kaislo', { service: 'kaislo', note: 2, texte: 'Trop lent' }, g.jeton)).ok, true);
  // Corriger son avis ne le double pas
  assert.equal((await api('POST', '/avis-kaislo', { service: 'kaislo', note: 4 }, cl.jeton)).ok, true);
  const mes = await api('GET', '/avis-kaislo', null, cl.jeton);
  assert.deepEqual(mes.mes.kaislo, { note: 4, texte: '' });
  assert.equal(mes.mes.livraison.note, 4);
  assert.equal((await api('GET', '/admin/avis-kaislo', null, cl.jeton)).statut, 401, 'un client n’est pas de l’équipe');
  const a = await api('GET', '/admin/avis-kaislo', null, admin);
  assert.deepEqual(a.moyennes.kaislo, { nombre: 2, moyenne: 3 });
  assert.equal(a.avis.length, 3);
  assert.equal(a.avis.some((x) => x.de === 'gerant' && x.texte === 'Trop lent'), true);
});
