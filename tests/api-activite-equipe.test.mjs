// Journal d'activité de l'équipe : inscriptions (restaurant, client, vendeur, livreur), boutique en ligne, première commande ; sourdine par type.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-act-'));
let serveur;
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('activité : chaque inscription et jalon est dans le journal de l’équipe', async () => {
  const port = await portLibre();
  const env = path.join(dossier, 'env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\nCompteClientObligatoire=non\nAlertesEquipeMuet=client\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${port}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  const U = `http://127.0.0.1:${port}/api`;
  for (let i = 0; i < 50; i++) { try { if ((await fetch(U + '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  const api = async (m, c, corps, jeton) => { const r = await fetch(U + c, { method: m, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined }); return { statut: r.status, ...(await r.json()) }; };
  const g = await api('POST', '/inscription', { commerce: { nom: 'Maquis Activité', type: 'restaurant', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612370001' }, gerant: { nom: 'Hassan', telephone: '0612370002', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(g.statut, 201, JSON.stringify(g));
  const admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
  assert.equal((await api('GET', '/admin/activite')).statut, 401);
  assert.equal((await api('POST', '/public/client/inscription', { telephone: '0661472811', pays: 'MA', nom: 'Sara', motDePasse: 'Client482915' })).ok, true);
  const vr = await api('POST', '/utilisateurs', { nom: 'Karim', telephone: '0612370003', motDePasse: 'Vendeur482915', actif: true }, g.jeton); assert.equal(vr.ok, true, JSON.stringify(vr));
  await api('POST', '/donnees', { elements: [{ type: 'produits', id: 'p1', modifieLe: new Date().toISOString(), contenu: { id: 'p1', nom: 'Poulet', prix: 100, actif: true, enLigne: true, groupes: [] } }] }, g.jeton);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'maquis-activite', whatsapp: '0612370001', conditionsAcceptees: true }, g.jeton)).ok, true);
  const cmd = await api('POST', '/public/commande', { b: 'maquis-activite', mode: 'retrait', client: { nom: 'Moussa', telephone: '0612370004' }, lignes: [{ produitId: 'p1', quantite: 2 }] });
  assert.ok(cmd.ok, JSON.stringify(cmd));
  const a = await api('GET', '/admin/activite', null, admin);
  const titres = a.evenements.map((x) => x.titre);
  const a1 = (re) => titres.some((t) => re.test(t));
  assert.ok(a1(/^Nouveau restaurant : Maquis Activité/), titres.join(' | '));
  assert.ok(a1(/^Nouveau client : Sara/), 'le client est dans le journal même en sourdine');
  assert.ok(a1(/^Nouveau vendeur : Karim/));
  assert.ok(a1(/^Boutique en ligne : Maquis Activité/));
  assert.ok(a1(/^Première commande en ligne : Maquis Activité/));
  // La commande suivante ne refait pas l'alerte « première »
  await api('POST', '/public/commande', { b: 'maquis-activite', mode: 'retrait', client: { nom: 'Moussa', telephone: '0612370004' }, lignes: [{ produitId: 'p1', quantite: 1 }] });
  const b = await api('GET', '/admin/activite', null, admin);
  assert.equal(b.evenements.filter((x) => /^Première commande/.test(x.titre)).length, 1);
  assert.ok(b.parType7j.inscription >= 1 && b.parType7j.client === 1);
  const f = await api('GET', '/admin/activite?type=client', null, admin);
  assert.ok(f.evenements.length === 1 && f.evenements[0].type === 'client');
});
