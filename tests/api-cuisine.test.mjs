import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const SECRET = 'secret-de-test-0123456789';
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-l4-'));
const serveurs = [];
const maintenant = () => new Date().toISOString();
const signer = (ref, statut) => createHmac('sha256', SECRET).update(`${ref}|${statut}`).digest('hex');

async function demarrer(extra) {
  const port = await portLibre();
  const env = path.join(dossier, `env-${port}`);
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${path.join(dossier, `t-${port}.sqlite`)}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\n${extra}`);
  serveurs.push(spawn('php', ['-S', `127.0.0.1:${port}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' }));
  const U = `http://127.0.0.1:${port}/api`;
  for (let i = 0; i < 50; i++) { try { if ((await fetch(U + '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  const api = async (methode, chemin, corps, jeton) => {
    const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
    const type = r.headers.get('content-type') || '';
    return type.includes('json') ? { statut: r.status, ...(await r.json()) } : { statut: r.status, html: await r.text() };
  };
  const g = await api('POST', '/inscription', { commerce: { nom: 'Épicerie L5', type: 'restaurant', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612340001' }, gerant: { nom: 'Hassan', telephone: '0612340002', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(g.statut, 201, JSON.stringify(g));
  await api('POST', '/donnees', { elements: [{ type: 'produits', id: 'p1', modifieLe: maintenant(), contenu: { id: 'p1', nom: 'Lait', prix: 100, actif: true, enLigne: true, groupes: [] } }] }, g.jeton);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'epicerie-l4', whatsapp: '0612340001', conditionsAcceptees: true, fraisLivraison: 10 }, g.jeton)).ok, true);
  const adm = await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' });
  return { api, jeton: g.jeton, admin: adm.jeton };
}




after(() => { serveurs.forEach((s) => s.kill()); fs.rmSync(dossier, { recursive: true, force: true }); });

const billet = (id, statut, plus = {}) => ({ id, commandeId: 'cmd1', table: 'Table 4', vendeurNom: 'Hassan', le: new Date().toISOString(), statut, lignes: [{ quantite: 2, nom: 'Poulet braisé', details: ['sans piment'] }], ...plus });
const element = (b, modifieLe) => ({ type: 'ticketsCuisine', id: b.id, modifieLe, contenu: b });

test('billets de cuisine : deux téléphones modifient deux billets en même temps, rien ne se perd', async () => {
  const { api, jeton } = await demarrer('');
  const t0 = new Date(Date.now() - 60000).toISOString();
  // Le serveur envoie deux billets
  const a = billet('cua', 'attente'), b = billet('cub', 'attente');
  assert.equal((await api('POST', '/donnees', { elements: [element(a, t0), element(b, t0)] }, jeton)).statut, 200);
  // La cuisine marque le premier « prêt » ; en même temps, le serveur envoie un troisième billet
  const t1 = new Date().toISOString();
  const r1 = await api('POST', '/donnees', { elements: [element({ ...a, statut: 'pret', pretLe: t1 }, t1)] }, jeton);
  const r2 = await api('POST', '/donnees', { elements: [element(billet('cuc', 'attente'), t1)] }, jeton);
  assert.equal(r1.statut, 200);
  assert.equal(r2.statut, 200);
  const lu = await api('GET', '/donnees?depuis=', null, jeton);
  const billets = Object.fromEntries(lu.elements.filter((x) => x.type === 'ticketsCuisine').map((x) => [x.id, x.contenu.statut]));
  assert.deepEqual(billets, { cua: 'pret', cub: 'attente', cuc: 'attente' });
  // Un billet « servi » reste lisible (la cuisine ne l'affiche plus)
  const t2 = new Date().toISOString();
  await api('POST', '/donnees', { elements: [element({ ...a, statut: 'servi', pretLe: t1, serviLe: t2 }, t2)] }, jeton);
  const apres = (await api('GET', '/donnees?depuis=', null, jeton)).elements.find((x) => x.id === 'cua');
  assert.equal(apres.contenu.statut, 'servi');
  assert.equal(apres.contenu.lignes[0].details[0], 'sans piment');
});
