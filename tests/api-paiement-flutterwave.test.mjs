// Paiement en ligne Flutterwave (inactif par défaut) : testé contre un FAUX serveur Flutterwave local, pas contre l'API réelle.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const HASH = 'hash-webhook-0123456789';
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-fw-'));
const serveurs = [];
const appels = [];
let transaction = { status: 'successful', amount: 213, currency: 'MAD', tx_ref: '' };
const maintenant = () => new Date().toISOString();

const faux = http.createServer((req, res) => {
  let corps = '';
  req.on('data', (d) => (corps += d));
  req.on('end', () => {
    appels.push({ m: req.method, u: req.url, auth: req.headers.authorization, corps: corps ? JSON.parse(corps) : null });
    res.setHeader('Content-Type', 'application/json');
    if (req.method === 'POST' && req.url === '/v3/payments') return res.end(JSON.stringify({ status: 'success', data: { link: 'https://checkout.flutterwave.com/v3/hosted/pay/abc' } }));
    if (req.url.endsWith('/verify')) return res.end(JSON.stringify({ status: 'success', data: { id: 777, ...transaction } }));
    if (req.url.endsWith('/refund')) return res.end(JSON.stringify({ status: 'success' }));
    res.statusCode = 404; res.end('{}');
  });
});
await new Promise((r) => faux.listen(0, '127.0.0.1', r));
const BASE_FAUX = `http://127.0.0.1:${faux.address().port}/v3`;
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
  const g = await api('POST', '/inscription', { commerce: { nom: 'Épicerie FW', type: 'epicerie', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612340077' }, gerant: { nom: 'Hassan', telephone: '0612340002', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(g.statut, 201, JSON.stringify(g));
  await api('POST', '/donnees', { elements: [{ type: 'produits', id: 'p1', modifieLe: maintenant(), contenu: { id: 'p1', nom: 'Lait', prix: 100, actif: true, enLigne: true, groupes: [] } }] }, g.jeton);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'epicerie-fw', whatsapp: '0612340077', conditionsAcceptees: true, fraisLivraison: 10 }, g.jeton)).ok, true);
  api.U = U;
  return { api, jeton: g.jeton };
}
after(() => { serveurs.forEach((s) => s.kill()); faux.close(); fs.rmSync(dossier, { recursive: true, force: true }); });
const commander = (api, plus = {}) => api('POST', '/public/commande', { b: 'epicerie-fw', client: { nom: 'Sara', telephone: '0661482735', adresse: '12 rue Ibn Sina' }, lignes: [{ produitId: 'p1', quantite: 2 }], ...plus });
const ACTIF = `LivraisonActive=oui\nCompteClientObligatoire=non\nLivraisonOptions=paiement\nPaiementEnLigne=flutterwave\nPaiementCommission=5\nFlutterwaveSecret=FLWSECK_TEST-0123456789\nFlutterwaveHash=${HASH}\nFlutterwaveBase=${BASE_FAUX}\n`;
const idDe = async (api, jeton, numero) => (await api('GET', '/commandes-en-ligne', null, jeton)).commandes.find((x) => x.numero === numero).id;
const webhook = (api, corps, hash = HASH) => fetch(api.U + '/paiement/flutterwave', { method: 'POST', headers: { 'Content-Type': 'application/json', 'verif-hash': hash }, body: JSON.stringify(corps) }).then(async (r) => ({ statut: r.status, ...(await r.json()) }));

test('sans clés Flutterwave : le prestataire reste coupé', async () => {
  const { api, jeton } = await demarrer('LivraisonActive=oui\nCompteClientObligatoire=non\nLivraisonOptions=paiement\nPaiementEnLigne=flutterwave\n');
  assert.equal((await api('GET', '/livraison/etat')).paiementEnLigne, false);
  assert.equal((await api('POST', '/paiement/flutterwave', { data: {} })).statut, 404);
  assert.equal((await api('POST', '/admin/commerce', { id: 'x', action: 'sous-compte' })).statut, 401);
  assert.ok(jeton);
});

test('Flutterwave : lien de paiement, webhook vérifié auprès de Flutterwave, montant contrôlé, remboursement', async () => {
  const { api, jeton } = await demarrer(ACTIF + 'FlutterwaveSansSousCompte=oui\nFlutterwaveEmailClient=paiements@kaislo.test\n');
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'epicerie-fw', whatsapp: '0612340077', paiementEnLigne: true, reversement: 'Orange Money 0661482735' }, jeton)).ok, true);
  const c = await commander(api, { paiement: 'en_ligne' });
  assert.equal(c.statut, 201, JSON.stringify(c));
  assert.equal(c.commande.paiementUrl, 'https://checkout.flutterwave.com/v3/hosted/pay/abc');
  const demande = appels.find((a) => a.u === '/v3/payments');
  assert.equal(demande.auth, 'Bearer FLWSECK_TEST-0123456789');
  assert.equal(demande.corps.currency, 'MAD');
  assert.equal(demande.corps.amount, c.commande.total);
  assert.equal(demande.corps.subaccounts, undefined, 'sans sous-compte, tout reste sur le compte Kaislo');
  assert.equal(demande.corps.customer.email, 'paiements@kaislo.test', 'e-mail réglable pour les reçus');
  const txRef = demande.corps.tx_ref;
  assert.match(txRef, /^kfw_[a-f0-9]{16}$/);
  const id = await idDe(api, jeton, c.commande.numero);
  const etat = async () => (await api('GET', '/commandes-en-ligne', null, jeton)).commandes.find((x) => x.id === id).paiement.statut;
  // Mauvais en-tête : refusé ; rien ne bouge
  assert.equal((await webhook(api, { event: 'charge.completed', data: { id: 777, tx_ref: txRef } }, 'faux')).statut, 403);
  assert.equal(await etat(), 'a_payer');
  // Webhook d'un autre événement ou d'une autre référence : ignoré
  assert.equal((await webhook(api, { event: 'transfer.completed', data: { id: 1, tx_ref: 'autre' } })).ok, true);
  assert.equal(await etat(), 'a_payer');
  // Flutterwave dit « payé » mais pour un montant trop faible : refusé
  transaction = { status: 'successful', amount: 1, currency: 'MAD', tx_ref: txRef };
  assert.equal((await webhook(api, { event: 'charge.completed', data: { id: 777, tx_ref: txRef } })).statut, 409);
  assert.equal(await etat(), 'a_payer');
  // Mauvaise devise : refusé
  transaction = { status: 'successful', amount: c.commande.total, currency: 'USD', tx_ref: txRef };
  assert.equal((await webhook(api, { event: 'charge.completed', data: { id: 777, tx_ref: txRef } })).statut, 409);
  // Référence différente chez Flutterwave : refusé
  transaction = { status: 'successful', amount: c.commande.total, currency: 'MAD', tx_ref: 'kfw_0000000000000000' };
  assert.equal((await webhook(api, { event: 'charge.completed', data: { id: 777, tx_ref: txRef } })).statut, 502);
  assert.equal(await etat(), 'a_payer');
  // Bon paiement : confirmé, et répété sans effet
  transaction = { status: 'successful', amount: c.commande.total, currency: 'MAD', tx_ref: txRef };
  assert.equal((await webhook(api, { event: 'charge.completed', data: { id: 777, tx_ref: txRef } })).ok, true);
  assert.equal(await etat(), 'paye');
  assert.equal((await webhook(api, { event: 'charge.completed', data: { id: 777, tx_ref: txRef } })).ok, true);
  const liste = await api('GET', '/paiements-en-ligne', null, jeton);
  assert.equal(liste.paiements.length, 1);
  assert.equal(liste.paiements[0].commission, Math.round(c.commande.total * 5) / 100);
  // Remboursement : annulation puis appel de remboursement chez Flutterwave
  assert.equal((await api('POST', '/commandes-en-ligne', { id, statut: 'confirmee' }, jeton)).ok, true);
  assert.equal((await api('POST', '/commandes-en-ligne', { id, statut: 'annulee' }, jeton)).ok, true);
  assert.equal((await api('POST', '/commandes-en-ligne/rembourser', { id }, jeton)).ok, true);
  assert.ok(appels.some((a) => a.u === '/v3/transactions/777/refund' && a.corps.amount === c.commande.total));
  assert.equal(await etat(), 'rembourse');
});

test('Flutterwave : paiement échoué, et sous-compte réservé à l’équipe', async () => {
  const { api, jeton } = await demarrer(ACTIF);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'epicerie-fw', whatsapp: '0612340077', paiementEnLigne: true, reversement: 'Orange Money 0661482735' }, jeton)).ok, true);
  const mon = await api('GET', '/moi', null, jeton);
  const commerceId = mon.commerce?.id ?? mon.utilisateur?.commerceId;
  // Sous-compte : réservé à l'équipe (administrateur)
  assert.equal((await api('POST', '/admin/commerce', { id: commerceId, action: 'sous-compte', sousCompte: 'RS_ABCD1234' }, jeton)).statut, 401);
  const adm = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
  assert.equal((await api('POST', '/admin/commerce', { id: commerceId, action: 'sous-compte', sousCompte: 'pas valide!' }, adm)).statut, 400);
  assert.equal((await api('POST', '/admin/commerce', { id: commerceId, action: 'sous-compte', sousCompte: 'RS_ABCD1234' }, adm)).ok, true);
  const detail = await api('GET', '/admin/commerce?id=' + commerceId, null, adm);
  assert.deepEqual(detail.paiement, { actif: true, sousCompte: 'RS_ABCD1234' });
  const cs = await commander(api, { paiement: 'en_ligne' });
  assert.equal(cs.statut, 201);
  const split = appels.filter((a) => a.u === '/v3/payments').at(-1).corps.subaccounts;
  assert.deepEqual(split.map((x) => [x.id, x.transaction_charge]), [['RS_ABCD1234', 0.05]]);
  const c = await commander(api, { paiement: 'en_ligne' });
  const txRef = appels.filter((a) => a.u === '/v3/payments').at(-1).corps.tx_ref;
  transaction = { status: 'failed', amount: c.commande.total, currency: 'MAD', tx_ref: txRef };
  assert.equal((await webhook(api, { event: 'charge.completed', data: { id: 778, tx_ref: txRef } })).ok, true);
  const id = await idDe(api, jeton, c.commande.numero);
  assert.equal((await api('GET', '/commandes-en-ligne', null, jeton)).commandes.find((x) => x.id === id).paiement.statut, 'echoue');
});

test('Flutterwave : sans sous-compte, le paiement en ligne n’est pas proposé (l’argent ne doit pas rester chez Kaislo)', async () => {
  const { api, jeton } = await demarrer(ACTIF);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'epicerie-fw', whatsapp: '0612340077', paiementEnLigne: true, reversement: 'Orange Money 0661482735' }, jeton)).ok, true);
  assert.equal((await api('GET', '/public/boutique?b=epicerie-fw')).boutique.commande.paiementEnLigne, false);
  const refus = await commander(api, { paiement: 'en_ligne' });
  assert.equal(refus.statut, 400);
  assert.match(refus.erreur, /n’accepte pas le paiement en ligne/);
  assert.equal((await commander(api, {})).statut, 201, 'paiement à la livraison : toujours possible');
  const commerceId = (await api('GET', '/moi', null, jeton)).commerce?.id;
  const adm = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
  assert.equal((await api('POST', '/admin/commerce', { id: commerceId, action: 'sous-compte', sousCompte: 'RS_ABCD1234' }, adm)).ok, true);
  assert.equal((await api('GET', '/public/boutique?b=epicerie-fw')).boutique.commande.paiementEnLigne, true);
  assert.equal((await commander(api, { paiement: 'en_ligne' })).statut, 201);
});
