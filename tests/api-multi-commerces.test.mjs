// Vue d'ensemble de plusieurs commerces d'un même gérant : chiffre d'affaires, tickets, dépenses par commerce et par devise. Lancer : npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-multi-'));
let serveur;
const api = async (m, c, corps, jeton) => {
  const r = await fetch(U + c, { method: m, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
};
const maintenant = () => new Date().toISOString();
const vente = (id, total, extra = {}) => ({ type: 'ventes', id, modifieLe: maintenant(), contenu: { id, numero: 1, date: maintenant(), sousTotal: total, total, lignes: [{ produitId: 'p1', nom: 'Article', quantite: total < 0 ? -1 : 1, prixUnitaire: Math.abs(total), total }], paiement: 'Espèces', ...extra } });

before(async () => {
  const env = path.join(dossier, '.env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('résumé : plusieurs commerces du même gérant, annulées ignorées, retours en négatif, autre gérant invisible', async () => {
  const g = await api('POST', '/inscription', { commerce: { nom: 'Épicerie Un', type: 'epicerie', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612360001' }, gerant: { nom: 'Hassan', telephone: '0612360002', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(g.statut, 201);
  const r1 = await api('POST', '/donnees', { elements: [vente('v1', 100), vente('v2', 50, { annulee: true }), vente('v3', -20, { retourDe: 'v1' }), vente('v0', 999, { date: '2020-01-01T10:00:00.000Z' }),
    { type: 'depenses', id: 'd1', modifieLe: maintenant(), contenu: { id: 'd1', date: maintenant(), montant: 30, categorie: 'loyer' } }] }, g.jeton);
  assert.deepEqual(r1.refuses, [], JSON.stringify(r1));
  const ajout = await api('POST', '/ajouter-commerce', { commerce: { nom: 'Boutique Deux', type: 'boutique', pays: 'MA', ville: 'Rabat', quartier: 'Agdal', telephone: '0612360003' }, pin: '1234', conditionsAcceptees: true }, g.jeton);
  assert.equal(ajout.statut, 201, JSON.stringify(ajout));
  const h = await api('POST', '/donnees', { elements: [vente('w1', 200)] }, ajout.jeton);
  assert.deepEqual(h.refuses, [], JSON.stringify(h));
  const du = new Date(Date.now() - 3600000).toISOString(), au = new Date(Date.now() + 3600000).toISOString();
  const r = await api('GET', `/commerces/resume?du=${encodeURIComponent(du)}&au=${encodeURIComponent(au)}`, null, g.jeton);
  assert.equal(r.statut, 200, JSON.stringify(r));
  const un = r.commerces.find((c) => c.nom === 'Épicerie Un'), deux = r.commerces.find((c) => c.nom === 'Boutique Deux');
  assert.deepEqual([un.chiffreAffaires, un.tickets, un.depenses], [80, 1, 30]);
  assert.deepEqual([deux.chiffreAffaires, deux.tickets], [200, 1]);
  assert.deepEqual(r.totaux, [{ devise: 'MAD', chiffreAffaires: 280, tickets: 2, depenses: 30 }]);
  assert.equal((await api('GET', '/commerces/resume?du=x&au=y', null, g.jeton)).statut, 400);
  const autre = await api('POST', '/inscription', { commerce: { nom: 'Ailleurs', type: 'epicerie', pays: 'MA', ville: 'Fès', quartier: 'Centre', telephone: '0612360011' }, gerant: { nom: 'Autre', telephone: '0612360012', pin: '4321' }, conditionsAcceptees: true });
  const ra = await api('GET', `/commerces/resume?du=${encodeURIComponent(du)}&au=${encodeURIComponent(au)}`, null, autre.jeton);
  assert.deepEqual(ra.commerces.map((c) => c.nom), ['Ailleurs']);
});
