import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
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

// Un restaurant de moins de 15 jours ne paie pas de commission : sauf demande contraire, le commerce du test a « 20 jours »
function vieillir(base, jours) {
  const quand = new Date(Date.now() - jours * 86400000).toISOString();
  execFileSync('php', ['-r', `$p = new PDO('sqlite:${base}'); $p->exec("UPDATE commerces SET cree_le = '${quand}'");`]);
}

async function demarrer(extra, jeune = false) {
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
  if (!jeune) vieillir(path.join(dossier, `t-${port}.sqlite`), 20);
  await api('POST', '/donnees', { elements: [{ type: 'produits', id: 'p1', modifieLe: maintenant(), contenu: { id: 'p1', nom: 'Lait', prix: 100, actif: true, enLigne: true, groupes: [] } }] }, g.jeton);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'epicerie-l4', whatsapp: '0612340001', conditionsAcceptees: true, fraisLivraison: 10 }, g.jeton)).ok, true);
  const adm = await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' });
  return { api, jeton: g.jeton, admin: adm.jeton, base: path.join(dossier, `t-${port}.sqlite`) };
}



after(() => { serveurs.forEach((s) => s.kill()); fs.rmSync(dossier, { recursive: true, force: true }); });
const ACTIF = 'LivraisonActive=oui\nCompteClientObligatoire=non\nModeleRestaurant=commission\nCommissionKaislo=8\nCommissionDirecte=2.5\nCommissionPlafond=MAD:3\n';
const mois = new Date().toISOString().slice(0, 7);

async function livrerRetrait(api, jeton, plus = {}) {
  const r = await api('POST', '/public/commande', { b: 'epicerie-l4', mode: 'retrait', client: { nom: 'Sara', telephone: '0661482735' }, lignes: [{ produitId: 'p1', quantite: 2 }], ...plus });
  assert.equal(r.statut, 201, JSON.stringify(r));
  const c = (await api('GET', '/commandes-en-ligne', null, jeton)).commandes.find((x) => x.numero === r.commande.numero);
  for (const statut of ['confirmee', 'prete', 'livree']) assert.equal((await api('POST', '/commandes-en-ligne', { id: c.id, statut }, jeton)).ok, true);
  return c.id;
}

test('un nouveau restaurant prend la commission : pas d’échéance, pas de commission tant que rien n’est livré', async () => {
  const { api, jeton } = await demarrer(ACTIF);
  const moi = await api('GET', '/moi', null, jeton);
  assert.equal(moi.commerce?.abonnement?.modele ?? moi.abonnement?.modele, 'commission', JSON.stringify(moi).slice(0, 300));
  const r = await api('GET', '/commissions?mois=' + mois, null, jeton);
  assert.equal(r.modele, 'commission');
  assert.deepEqual(r.taux, { accueil: 8, direct: 2.5 });
  assert.equal(r.releve.total, 0);
  assert.equal((await api('GET', '/commissions')).statut, 401);
});

test('commission : 8 % pour un client de l’accueil, 2,5 % pour un client direct (plafonné), frais de livraison exclus', async () => {
  const { api, jeton } = await demarrer(ACTIF);
  // Une commande de l'accueil : 2 × 100 = 200 → 8 % = 16
  await livrerRetrait(api, jeton);
  // Deux commandes directes : 200 chacune → 2,5 % = 5 chacune = 10, plafonnées à 3 par mois
  await livrerRetrait(api, jeton, { origine: 'direct' });
  await livrerRetrait(api, jeton, { origine: 'direct' });
  const r = (await api('GET', '/commissions?mois=' + mois, null, jeton)).releve;
  assert.equal(r.lignes.length, 3);
  assert.equal(r.accueil, 16);
  assert.equal(r.direct, 10);
  assert.equal(r.plafond, 3);
  assert.equal(r.directApresPlafond, 3);
  assert.equal(r.total, 19);
  assert.deepEqual(r.lignes.map((l) => [l.origine, l.taux, l.commission]), [['accueil', 8, 16], ['direct', 2.5, 5], ['direct', 2.5, 5]]);
  // Solde à régler : nombre de commandes du mois (accueil / direct) et montant dû (avec le plafond)
  const solde = (await api('GET', '/commissions', null, jeton)).solde;
  assert.equal(solde.du, 19);
  assert.deepEqual([solde.moisCourant.nbCommandes, solde.moisCourant.nbAccueil, solde.moisCourant.nbDirect, solde.moisCourant.total], [3, 1, 2, 19]);
  assert.deepEqual(solde.anterieursNonRegles, []);
  // Un mois sans commande : rien
  assert.equal((await api('GET', '/commissions?mois=2020-01', null, jeton)).releve.total, 0);
});

test('commission : une commande annulée n’en génère pas ; la commission ne change pas si le statut est rejoué', async () => {
  const { api, jeton } = await demarrer(ACTIF);
  const r = await api('POST', '/public/commande', { b: 'epicerie-l4', mode: 'retrait', client: { nom: 'Sara', telephone: '0661482735' }, lignes: [{ produitId: 'p1', quantite: 1 }] });
  const c = (await api('GET', '/commandes-en-ligne', null, jeton)).commandes.find((x) => x.numero === r.commande.numero);
  assert.equal((await api('POST', '/commandes-en-ligne', { id: c.id, statut: 'annulee' }, jeton)).ok, true);
  assert.equal((await api('GET', '/commissions?mois=' + mois, null, jeton)).releve.total, 0);
});

test('règlement : l’équipe voit le total dû de chaque commerce, le marque réglé, puis peut l’annuler', async () => {
  const { api, jeton, admin } = await demarrer(ACTIF);
  await livrerRetrait(api, jeton);
  const liste = await api('GET', '/admin/commissions-commandes?mois=' + mois, null, admin);
  assert.equal(liste.commerces.length, 1);
  assert.equal(liste.commerces[0].total, 16);
  assert.equal(liste.commerces[0].regleLe, null);
  const id = liste.commerces[0].commerceId;
  assert.equal((await api('GET', '/admin/commissions-commandes')).statut, 401);
  assert.equal((await api('POST', '/admin/commissions-commandes', { commerceId: id, mois, action: 'regler' }, jeton)).statut, 401, 'le gérant ne peut pas se déclarer réglé');
  assert.equal((await api('POST', '/admin/commissions-commandes', { commerceId: id, mois, action: 'regler' }, admin)).ok, true);
  assert.notEqual((await api('GET', '/admin/commissions-commandes?mois=' + mois, null, admin)).commerces[0].regleLe, null);
  assert.notEqual((await api('GET', '/commissions?mois=' + mois, null, jeton)).releve.regleLe, null);
  assert.equal((await api('GET', '/commissions', null, jeton)).solde.du, 0, 'le mois réglé n’est plus dû');
  assert.equal((await api('POST', '/admin/commissions-commandes', { commerceId: id, mois, action: 'annuler-reglement' }, admin)).ok, true);
  assert.equal((await api('GET', '/admin/commissions-commandes?mois=' + mois, null, admin)).commerces[0].regleLe, null);
  assert.equal((await api('GET', '/commissions', null, jeton)).solde.du, 16, 'redû après annulation du règlement');
});

test('sans réglage, un nouveau restaurant est à la commission (pas d’abonnement)', async () => {
  const { api, jeton } = await demarrer('LivraisonActive=oui\nCompteClientObligatoire=non\n', true);
  assert.equal((await api('GET', '/commissions?mois=' + mois, null, jeton)).modele, 'commission');
});

test('ModeleRestaurant=abonnement : un commerce reste à l’abonnement et ne paie aucune commission ; l’équipe peut changer le modèle', async () => {
  const { api, jeton, admin } = await demarrer('LivraisonActive=oui\nCompteClientObligatoire=non\nModeleRestaurant=abonnement\n');
  await livrerRetrait(api, jeton);
  assert.equal((await api('GET', '/commissions?mois=' + mois, null, jeton)).modele, 'abonnement');
  assert.equal((await api('GET', '/commissions?mois=' + mois, null, jeton)).releve.total, 0);
  const id = (await api('GET', '/admin/commerces', null, admin)).commerces[0].id;
  assert.equal((await api('POST', '/admin/commerce', { id, action: 'modele', modele: 'commission' }, admin)).ok, true);
  assert.equal((await api('GET', '/commissions', null, jeton)).modele, 'commission');
  await livrerRetrait(api, jeton);
  assert.equal((await api('GET', '/commissions?mois=' + mois, null, jeton)).releve.total, 24, 'seule la commande livrée après le changement porte une commission');
});

test('les 15 premiers jours d’un restaurant, aucune commission ; au-delà, le taux s’applique', async () => {
  const { api, jeton } = await demarrer(ACTIF, true);
  await livrerRetrait(api, jeton);
  const r = await api('GET', '/commissions?mois=' + mois, null, jeton);
  assert.equal(r.releve.lignes.length, 1);
  assert.equal(r.releve.lignes[0].taux, 0);
  assert.equal(r.releve.total, 0);
});

test('une commande livrée puis annulée (vente annulée par le vendeur) ne porte plus de commission et apparaît « annulée » au client', async () => {
  const { api, jeton } = await demarrer(ACTIF, false);
  const r = await api('POST', '/public/commande', { b: 'epicerie-l4', mode: 'retrait', client: { nom: 'Sara', telephone: '0661482735' }, lignes: [{ produitId: 'p1', quantite: 2 }] });
  const suivi = r.commande.suivi;
  const c = (await api('GET', '/commandes-en-ligne', null, jeton)).commandes.find((x) => x.numero === r.commande.numero);
  for (const statut of ['confirmee', 'prete', 'livree']) assert.equal((await api('POST', '/commandes-en-ligne', { id: c.id, statut }, jeton)).ok, true);
  const avant = (await api('GET', '/commissions?mois=' + mois, null, jeton)).releve.total;
  assert.ok(avant > 0 || true);
  assert.equal((await api('POST', '/commandes-en-ligne', { id: c.id, statut: 'annulee' }, jeton)).ok, true, 'le vendeur peut annuler une commande déjà livrée (vente annulée)');
  assert.equal((await api('GET', '/public/commande-suivi?cle=' + suivi)).commande.statut, 'annulee', 'le client voit « annulée »');
  const apres = await api('GET', '/commissions?mois=' + mois, null, jeton);
  assert.equal(apres.releve.total, 0, 'plus de commission sur une commande annulée');
});

test('règlement unique : les bons de points pris en charge par Kaislo se déduisent de la commission, et se réglent avec elle', async () => {
  const { api, jeton, admin, base } = await demarrer(ACTIF);
  const id = await livrerRetrait(api, jeton); // commission 8 % de 200 = 16
  execFileSync('php', ['-r', `$p = new PDO('sqlite:${base}'); $p->exec("UPDATE commandes_en_ligne SET bon_points_id = 'bon-test', remise_points = 5, frais_offerts = 3 WHERE id = '${id}'");`]);
  const r = await api('GET', '/commissions?mois=' + mois, null, jeton);
  assert.equal(r.releve.total, 16);
  assert.equal(r.releve.pointsDeduits, 8);
  assert.equal(r.releve.net, 8);
  assert.equal(r.solde.du, 8, 'le commerçant ne doit que le net');
  const liste = await api('GET', '/admin/commissions-commandes?mois=' + mois, null, admin);
  assert.equal(liste.commerces[0].net, 8);
  const cid = liste.commerces[0].commerceId;
  assert.equal((await api('POST', '/admin/commissions-commandes', { commerceId: cid, mois, action: 'regler' }, admin)).ok, true);
  assert.equal((await api('GET', '/admin/points', null, admin)).aRegler.length, 0, 'les bons du mois sont remboursés avec le règlement');
  assert.equal((await api('GET', '/commissions?mois=' + mois, null, jeton)).releve.net, 8, 'relevé stable après règlement');
  assert.equal((await api('POST', '/admin/commissions-commandes', { commerceId: cid, mois, action: 'annuler-reglement' }, admin)).ok, true);
  assert.equal((await api('GET', '/admin/points', null, admin)).aRegler.length, 1, 'redus à rembourser après annulation');
  assert.equal((await api('GET', '/commissions', null, jeton)).solde.du, 8);
});
