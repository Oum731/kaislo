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
  const g = await api('POST', '/inscription', { commerce: { nom: 'Épicerie L5', type: 'epicerie', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612340001' }, gerant: { nom: 'Hassan', telephone: '0612340002', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(g.statut, 201, JSON.stringify(g));
  await api('POST', '/donnees', { elements: [{ type: 'produits', id: 'p1', modifieLe: maintenant(), contenu: { id: 'p1', nom: 'Lait', prix: 100, actif: true, enLigne: true, groupes: [] } }] }, g.jeton);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'epicerie-l4', whatsapp: '0612340001', conditionsAcceptees: true, fraisLivraison: 10 }, g.jeton)).ok, true);
  const adm = await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' });
  return { api, jeton: g.jeton, admin: adm.jeton };
}



after(() => { serveurs.forEach((s) => s.kill()); fs.rmSync(dossier, { recursive: true, force: true }); });
const ACTIF = 'LivraisonActive=oui\nCompteClientObligatoire=non\n';
const inscription = (api, plus = {}) => api('POST', '/public/client/inscription', { telephone: '0661482735', pays: 'MA', nom: 'sara benali', motDePasse: 'Client482916', ...plus });
const commander = (api, jeton) => api('POST', '/public/commande', { b: 'epicerie-l4', mode: 'retrait', client: { nom: 'Sara', telephone: '0661482735' }, lignes: [{ produitId: 'p1', quantite: 1 }] }, jeton);

test('compte client : coupé sans l’interrupteur', async () => {
  const { api } = await demarrer('');
  assert.equal((await inscription(api)).statut, 404);
  assert.equal((await api('GET', '/public/client/moi')).statut, 404);
});

test('inscription : mot de passe trop faible, numéro faux, doublon refusés ; nom mis en forme', async () => {
  const { api } = await demarrer(ACTIF);
  assert.equal((await inscription(api, { motDePasse: 'court1' })).statut, 400, 'trop court');
  assert.equal((await inscription(api, { motDePasse: 'abcdefghij' })).statut, 400, 'sans chiffre');
  assert.equal((await inscription(api, { motDePasse: '1234567890' })).statut, 400, 'sans lettre');
  assert.equal((await inscription(api, { motDePasse: undefined, code: '482915' })).statut, 400, 'l’ancien code à 6 chiffres n’est plus accepté pour un nouveau compte');
  assert.equal((await inscription(api, { telephone: '0600000000' })).statut, 400);
  const r = await inscription(api);
  assert.equal(r.statut, 201, JSON.stringify(r));
  assert.equal(r.client.nom, 'Sara Benali');
  assert.match(r.jeton, /^[a-f0-9]{64}$/);
  assert.equal((await inscription(api, { nom: 'Autre' })).statut, 409);
});

test('connexion : bon code, mauvais code, blocage après des essais ratés, et déconnexion', async () => {
  const { api } = await demarrer(ACTIF);
  const r = await inscription(api);
  assert.equal((await api('GET', '/public/client/moi', null, r.jeton)).client.telephone, r.client.telephone);
  assert.equal((await api('GET', '/public/client/moi')).statut, 401);
  assert.equal((await api('POST', '/public/client/deconnexion', {}, r.jeton)).ok, true);
  assert.equal((await api('GET', '/public/client/moi', null, r.jeton)).statut, 401, 'jeton révoqué');
  const ok = await api('POST', '/public/client/connexion', { telephone: '06 61 48 27 35', pays: 'MA', motDePasse: 'Client482916' });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  let dernier = 0;
  for (let i = 0; i < 6; i++) dernier = (await api('POST', '/public/client/connexion', { telephone: '0661482735', pays: 'MA', motDePasse: 'Client000999' })).statut;
  assert.equal(dernier, 429, 'bloqué après des essais ratés');
  assert.equal((await api('POST', '/public/client/connexion', { telephone: '0661482735', pays: 'MA', motDePasse: 'Client482916' })).statut, 429, 'même avec le bon code, pendant le blocage');
});

test('adresses, favoris, historique : seules les commandes passées connecté ou rattachées par leur clé', async () => {
  const { api } = await demarrer(ACTIF);
  const r = await inscription(api);
  const p = await api('POST', '/public/client/profil', { adresses: [{ libelle: 'maison', adresse: '12 rue Ibn Sina, Maarif' }, { libelle: 'Bureau', adresse: '12 RUE IBN SINA, MAARIF' }, { libelle: 'Travail', adresse: '5 bd Zerktouni' }], favoris: ['epicerie-l4', 'Pas Valide!', 'epicerie-l4'] }, r.jeton);
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.deepEqual(p.client.adresses.map((a) => a.adresse), ['12 rue Ibn Sina, Maarif', '5 bd Zerktouni'], 'doublon écarté');
  assert.deepEqual(p.client.favoris, ['epicerie-l4']);
  assert.equal((await api('POST', '/public/client/profil', { adresses: Array.from({ length: 11 }, (_, i) => ({ adresse: 'rue ' + i })) }, r.jeton)).statut, 400);
  // Une commande passée sans compte : n'apparaît pas, même avec le même numéro
  const anonyme = await commander(api);
  assert.equal(anonyme.statut, 201);
  assert.deepEqual((await api('GET', '/public/client/commandes', null, r.jeton)).commandes, []);
  // Une commande passée connecté : dans l'historique
  const connecte = await commander(api, r.jeton);
  const h = (await api('GET', '/public/client/commandes', null, r.jeton)).commandes;
  assert.equal(h.length, 1);
  assert.equal(h[0].numero, connecte.commande.numero);
  assert.equal(h[0].cle, connecte.commande.suivi);
  // Rattacher l'ancienne commande avec sa clé de suivi (et ignorer une clé fausse)
  const rat = await api('POST', '/public/client/rattacher', { cles: [anonyme.commande.suivi, 'a'.repeat(20), 'pas-une-cle'] }, r.jeton);
  assert.equal(rat.rattachees, 1);
  assert.equal((await api('GET', '/public/client/commandes', null, r.jeton)).commandes.length, 2);
  // Un autre compte ne peut pas voler une commande déjà rattachée
  const autre = await inscription(api, { telephone: '0661482799', nom: 'Karim Idrissi' });
  assert.equal((await api('POST', '/public/client/rattacher', { cles: [anonyme.commande.suivi] }, autre.jeton)).rattachees, 0);
  assert.deepEqual((await api('GET', '/public/client/commandes', null, autre.jeton)).commandes, []);
});

test('suppression du compte : le code est exigé, le compte et le jeton disparaissent, les commandes restent', async () => {
  const { api, jeton: jetonCommerce } = await demarrer(ACTIF);
  const r = await inscription(api);
  await commander(api, r.jeton);
  assert.equal((await api('POST', '/public/client/supprimer', { motDePasse: 'Client000999' }, r.jeton)).statut, 401);
  assert.equal((await api('POST', '/public/client/supprimer', { motDePasse: 'Client482916' }, r.jeton)).ok, true);
  assert.equal((await api('GET', '/public/client/moi', null, r.jeton)).statut, 401);
  assert.equal((await api('POST', '/public/client/connexion', { telephone: '0661482735', pays: 'MA', motDePasse: 'Client482916' })).statut, 401);
  assert.equal((await api('GET', '/commandes-en-ligne', null, jetonCommerce)).commandes.length, 1, 'la boutique garde sa commande');
  assert.equal((await inscription(api)).statut, 201, 'le numéro peut recréer un compte');
});

test('espace Kaislo : retrouver un client par numéro ou nom et supprimer son compte (code oublié)', async () => {
  const { api, admin } = await demarrer(ACTIF);
  const r = await inscription(api);
  assert.equal((await api('GET', '/admin/clients?q=0661482735')).statut, 401);
  assert.equal((await api('GET', '/admin/clients?q=06', null, admin)).clients.length, 0, 'recherche trop courte');
  const parNumero = (await api('GET', '/admin/clients?q=0661482735', null, admin)).clients;
  assert.equal(parNumero.length, 1);
  assert.equal(parNumero[0].nom, 'Sara Benali');
  assert.equal((await api('GET', '/admin/clients?q=benali', null, admin)).clients.length, 1);
  assert.equal(JSON.stringify(parNumero).includes('code_hash'), false);
  assert.equal((await api('POST', '/admin/clients', { id: parNumero[0].id }, admin)).ok, true);
  assert.equal((await api('GET', '/public/client/moi', null, r.jeton)).statut, 401);
  assert.equal((await inscription(api, { motDePasse: 'Client735291' })).statut, 201, 'nouveau compte avec un nouveau code');
  assert.equal((await api('POST', '/admin/clients', { id: 'inconnu' }, admin)).statut, 404);
});

test('favoris indépendants (produit sans boutique, boutique sans produits) et historique de recherches et de pages consultées', async () => {
  const { api } = await demarrer(ACTIF);
  const r = await inscription(api);
  // Un produit favori, sans que sa boutique le soit
  let p = await api('POST', '/public/client/profil', { favorisProduits: [{ slug: 'epicerie-l4', produitId: 'p1', nom: 'Lait', boutique: 'Épicerie L4' }] }, r.jeton);
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.deepEqual(p.client.favoris, [], 'la boutique n’est pas devenue favorite');
  assert.equal(p.client.favorisProduits.length, 1);
  // Une boutique favorite sans ses produits : le produit favori reste seul, la boutique s'ajoute
  p = await api('POST', '/public/client/profil', { favoris: ['epicerie-l4'] }, r.jeton);
  assert.deepEqual(p.client.favoris, ['epicerie-l4']);
  assert.equal(p.client.favorisProduits.length, 1, 'les produits favoris ne changent pas quand on touche aux boutiques');
  // Un deuxième produit de la même boutique ; en retirer un seul ; les entrées invalides et les doublons sont écartés
  p = await api('POST', '/public/client/profil', { favorisProduits: [
    { slug: 'epicerie-l4', produitId: 'p1', nom: 'Lait' }, { slug: 'epicerie-l4', produitId: 'p2', nom: 'Thé' }, { slug: 'epicerie-l4', produitId: 'p2', nom: 'Thé' }, { slug: 'Pas Valide', produitId: 'p3' }, { slug: 'epicerie-l4', produitId: '<script>' },
  ] }, r.jeton);
  assert.deepEqual(p.client.favorisProduits.map((x) => x.produitId), ['p1', 'p2']);
  p = await api('POST', '/public/client/profil', { favorisProduits: [{ slug: 'epicerie-l4', produitId: 'p2', nom: 'Thé' }] }, r.jeton);
  assert.deepEqual(p.client.favorisProduits.map((x) => x.produitId), ['p2'], 'seul p1 a été retiré');
  assert.deepEqual(p.client.favoris, ['epicerie-l4'], 'et la boutique reste favorite');
  // Historique
  p = await api('POST', '/public/client/profil', { recherches: [{ q: 'poulet braisé' }, { q: '   ' }, { q: 'riz' }], vus: [{ slug: 'epicerie-l4', nom: 'Épicerie L4', produit: 'Lait' }, { slug: 'Pas Valide', nom: 'X' }] }, r.jeton);
  assert.deepEqual(p.client.historique.recherches.map((x) => x.q), ['poulet braisé', 'riz']);
  assert.equal(p.client.historique.vus.length, 1);
  p = await api('POST', '/public/client/profil', { recherches: [], vus: [] }, r.jeton);
  assert.deepEqual(p.client.historique, { recherches: [], vus: [] }, 'historique effaçable');
  assert.equal((await api('GET', '/public/client/moi', null, r.jeton)).client.favorisProduits.length, 1);
});
