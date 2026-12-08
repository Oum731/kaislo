// Codes promo : création par le gérant, vérification, remise calculée par le serveur, limites, livraison non remisée.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-cp-'));
let serveur;
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

async function demarrer() {
  const port = await portLibre();
  const env = path.join(dossier, 'env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\nCompteClientObligatoire=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${port}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  const U = `http://127.0.0.1:${port}/api`;
  for (let i = 0; i < 50; i++) { try { if ((await fetch(U + '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  const api = async (m, c, corps, jeton) => {
    const r = await fetch(U + c, { method: m, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
    return { statut: r.status, ...(await r.json()) };
  };
  const g = await api('POST', '/inscription', { commerce: { nom: 'Épicerie Promo', type: 'epicerie', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612350001' }, gerant: { nom: 'Hassan', telephone: '0612350002', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(g.statut, 201);
  await api('POST', '/donnees', { elements: [{ type: 'produits', id: 'p1', modifieLe: new Date().toISOString(), contenu: { id: 'p1', nom: 'Lait', prix: 100, actif: true, enLigne: true, groupes: [] } }] }, g.jeton);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'epicerie-promo', whatsapp: '0612350001', conditionsAcceptees: true, fraisLivraison: 10 }, g.jeton)).ok, true);
  return { api, jeton: g.jeton };
}
const commande = (api, plus) => api('POST', '/public/commande', { b: 'epicerie-promo', client: { nom: 'Sara', telephone: '0661482735', adresse: '12 rue Ibn Sina' }, lignes: [{ produitId: 'p1', quantite: 2 }], ...plus });

test('codes promo : création, remise en pourcentage sur les articles seulement, limite d’utilisations, expiration', async () => {
  const { api, jeton } = await demarrer();
  assert.equal((await api('POST', '/coupons', { code: 'x', type: 'pourcentage', valeur: 10 }, jeton)).statut, 400);
  assert.equal((await api('POST', '/coupons', { code: 'Bienvenue 10', type: 'pourcentage', valeur: 150 }, jeton)).statut, 400);
  const c = await api('POST', '/coupons', { code: 'Bienvenue 10', type: 'pourcentage', valeur: 10, max: 1 }, jeton);
  assert.equal(c.coupon.code, 'BIENVENUE10');
  assert.equal((await api('POST', '/coupons', { code: 'bienvenue10', type: 'montant', valeur: 5 }, jeton)).statut, 409);
  const v = await api('GET', '/public/coupon?b=epicerie-promo&code=bienvenue10&total=200');
  assert.equal(v.remise, 20);
  assert.equal((await api('GET', '/public/coupon?b=epicerie-promo&code=NIMPORTE&total=200')).statut, 400);
  const r = await commande(api, { coupon: 'bienvenue10', mode: 'livraison' });
  assert.equal(r.statut, 201, JSON.stringify(r));
  assert.equal(r.commande.remise, 20);
  assert.equal(r.commande.total, 200 - 20 + 12.5, 'la livraison n’est pas remisée');
  const liste = (await api('GET', '/commandes-en-ligne', null, jeton)).commandes[0];
  assert.equal(liste.remise, 20); assert.equal(liste.coupon, 'BIENVENUE10');
  assert.equal((await commande(api, { coupon: 'BIENVENUE10' })).statut, 400, 'une seule utilisation autorisée');
  const l = await api('GET', '/coupons', null, jeton);
  assert.equal(l.coupons[0].utilisations, 1);
  // montant fixe plafonné au total, minimum, expiré, désactivé
  await api('POST', '/coupons', { code: 'GROS', type: 'montant', valeur: 500, minimum: 150 }, jeton);
  assert.equal((await commande(api, { coupon: 'GROS', lignes: [{ produitId: 'p1', quantite: 1 }] })).statut, 400, 'minimum non atteint');
  assert.equal((await commande(api, { coupon: 'GROS' })).commande.total >= 0, true);
  await api('POST', '/coupons', { code: 'VIEUX', type: 'montant', valeur: 5, expire: '2020-01-01' }, jeton);
  assert.equal((await commande(api, { coupon: 'VIEUX' })).statut, 400);
  const off = (await api('POST', '/coupons', { code: 'OFF', type: 'montant', valeur: 5 }, jeton)).coupon;
  await api('POST', '/coupons', { id: off.id, actif: false }, jeton);
  assert.equal((await commande(api, { coupon: 'OFF' })).statut, 400);
  assert.equal((await api('POST', '/coupons', { id: off.id, supprimer: true }, jeton)).ok, true);
  assert.equal((await api('GET', '/coupons')).statut, 401);
});
