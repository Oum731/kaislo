// Points d'invitation : gains (ami inscrit, 1re commande, commerce), conversion en bons, bon utilisé sur une commande, bon rendu si annulée,
// ce que Kaislo doit au commerce. Lancer : npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-points-'));
const fichierEnv = path.join(dossier, '.env');
let serveur, gerant, admin;
const maintenant = () => new Date().toISOString();
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
let compteur = 10;
// Donne des points sans créer d'amis (la création de comptes est limitée à 10 par adresse et par heure)
const offrirPoints = (codeInvitation, points) => { const b = new DatabaseSync(path.join(dossier, 't.sqlite')); const clientId = b.prepare('SELECT id FROM clients WHERE code_invitation = ?').get(codeInvitation).id; b.prepare('INSERT INTO points_mouvements (id, client_id, points, motif, reference, cree_le) VALUES (?, ?, ?, ?, ?, ?)').run('pt-test-' + Math.random(), clientId, points, 'test', String(Math.random()), maintenant()); b.close(); };
const nouveauClient = (invitation) => { const n = String(compteur++).padStart(2, '0'); return api('POST', '/public/client/inscription', { telephone: '06614827' + n, pays: 'MA', nom: 'Client ' + n, motDePasse: 'Client482916', ...(invitation ? { invitation } : {}) }); };
const commander = (jeton, plus = {}) => api('POST', '/public/commande', { b: 'chez-points', mode: 'retrait', client: { nom: 'Sara', telephone: '0661482799' }, lignes: [{ produitId: 'p1', quantite: 1 }], ...plus }, jeton);
const livrer = async (id) => (await api('POST', '/commandes-en-ligne', { id, statut: 'livree' }, gerant.jeton)).ok;
const idCommande = async (numero) => (await api('GET', '/commandes-en-ligne', null, gerant.jeton)).commandes.find((c) => c.numero === numero).id;

before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\nCompteClientObligatoire=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await attendre(100); }
  gerant = await api('POST', '/inscription', { commerce: { nom: 'Chez Points', type: 'epicerie', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612345601' }, gerant: { nom: 'Awa', telephone: '0612345602', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(gerant.statut, 201, JSON.stringify(gerant));
  await api('POST', '/donnees', { elements: [{ type: 'produits', id: 'p1', modifieLe: maintenant(), contenu: { id: 'p1', nom: 'Lait', prix: 100, actif: true, enLigne: true, groupes: [] } }] }, gerant.jeton);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'chez-points', whatsapp: '0712345602', conditionsAcceptees: true, fraisLivraison: 10 }, gerant.jeton)).ok, true);
  admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

let A; // l'invitant
let code;

test('chaque client a un code d’invitation et un lien, à 0 point au départ', async () => {
  A = await nouveauClient();
  assert.equal(A.statut, 201, JSON.stringify(A));
  const p = await api('GET', '/public/client/points', null, A.jeton);
  assert.match(p.code, /^K\d{6}$/);
  assert.ok(p.lien.endsWith(`/?inv=${p.code}`));
  assert.equal(p.solde, 0);
  assert.equal(p.bareme.coutLivraison, 100);
  code = p.code;
  assert.equal((await api('GET', '/public/client/points')).statut, 401, 'connexion nécessaire');
});

test('un ami qui crée son compte avec le code : +10 points ; code inconnu ou son propre code : rien', async () => {
  const B = await nouveauClient(code);
  assert.equal(B.statut, 201);
  assert.equal((await api('GET', '/public/client/points', null, A.jeton)).solde, 10);
  assert.equal((await nouveauClient('K000000')).statut, 201, 'un code inconnu n’empêche pas de s’inscrire');
  assert.equal((await api('GET', '/public/client/points', null, A.jeton)).solde, 10);
  // Le même ami ne rapporte qu'une fois : le code est lu à l'inscription seulement
  const p = await api('GET', '/public/client/points', null, A.jeton);
  assert.equal(p.amis.inscrits, 1);
});

test('1re commande livrée de l’ami : +50 pour l’invitant, +20 de bienvenue pour l’ami, une seule fois', async () => {
  const B = await nouveauClient(code);
  const c = await commander(B.jeton);
  assert.equal(c.statut, 201, JSON.stringify(c));
  assert.equal(await livrer(await idCommande(c.commande.numero)), true);
  assert.equal((await api('GET', '/public/client/points', null, A.jeton)).solde, 10 + 10 + 50);
  assert.equal((await api('GET', '/public/client/points', null, B.jeton)).solde, 20);
  const c2 = await commander(B.jeton);
  await livrer(await idCommande(c2.commande.numero));
  assert.equal((await api('GET', '/public/client/points', null, A.jeton)).solde, 70, 'pas de seconde récompense');
  assert.equal((await api('GET', '/public/client/points', null, B.jeton)).solde, 20);
});

test('conversion : pas assez de points refusé, puis un bon livraison à 100 points', async () => {
  assert.equal((await api('POST', '/public/client/points/convertir', { type: 'livraison' }, A.jeton)).statut, 409);
  assert.equal((await api('POST', '/public/client/points/convertir', { type: 'cadeau' }, A.jeton)).statut, 400);
  for (let i = 0; i < 3; i++) await nouveauClient(code); // +30
  const r = await api('POST', '/public/client/points/convertir', { type: 'livraison' }, A.jeton);
  assert.equal(r.statut, 201, JSON.stringify(r));
  assert.equal(r.solde, 0);
  assert.equal(r.bons.length, 1);
  assert.equal(r.bons[0].type, 'livraison');
});

test('bon livraison : frais à 0, Kaislo doit les frais au commerce ; refusé en retrait ; pas deux fois', async () => {
  const p = await api('GET', '/public/client/points', null, A.jeton);
  const bon = p.bons[0].id;
  const retrait = await commander(A.jeton, { bon });
  assert.equal(retrait.statut, 400, 'le bon livraison ne sert pas au retrait');
  const c = await commander(A.jeton, { bon, mode: 'livraison', client: { nom: 'Sara', telephone: '0661482799', adresse: '1 rue du Test' } });
  assert.equal(c.statut, 201, JSON.stringify(c));
  assert.equal(c.commande.frais, 0);
  assert.equal(c.commande.total, 100);
  assert.equal(c.commande.bon.type, 'livraison');
  const offerts = c.commande.bon.fraisOfferts;
  assert.ok(offerts > 0, 'frais offerts');
  const encore = await commander(A.jeton, { bon, mode: 'livraison', client: { nom: 'Sara', telephone: '0661482799', adresse: '1 rue du Test' } });
  assert.equal(encore.statut, 409, 'bon déjà utilisé');
  // Livrée : Kaislo doit 10 au commerce
  assert.equal(await livrer(await idCommande(c.commande.numero)), true);
  const adm = await api('GET', '/admin/points', null, admin);
  assert.equal(adm.aRegler.length, 1);
  assert.equal(adm.aRegler[0].fraisOfferts, offerts);
  assert.equal(adm.aRegler[0].commandes, 1);
  assert.equal((await api('POST', '/admin/points/regler', { commerceId: adm.aRegler[0].commerceId }, admin)).commandes, 1);
  assert.equal((await api('GET', '/admin/points', null, admin)).aRegler.length, 0);
});

test('bon réduction : 20 % des articles ; rendu si la commande est annulée', async () => {
  offrirPoints(code, 150);
  const r = await api('POST', '/public/client/points/convertir', { type: 'reduction' }, A.jeton);
  assert.equal(r.statut, 201, JSON.stringify(r));
  const bon = r.nouveauBon;
  const c = await commander(A.jeton, { bon });
  assert.equal(c.statut, 201, JSON.stringify(c));
  assert.equal(c.commande.bon.remise, 20);
  assert.equal(c.commande.total, 80);
  assert.equal((await api('GET', '/public/client/points', null, A.jeton)).bons.length, 0, 'bon consommé');
  const id = await idCommande(c.commande.numero);
  assert.equal((await api('POST', '/commandes-en-ligne', { id, statut: 'annulee' }, gerant.jeton)).ok, true);
  assert.equal((await api('GET', '/public/client/points', null, A.jeton)).bons.length, 1, 'bon rendu après annulation');
});

test('un commerce inscrit avec le code d’un client : +100 points ; son propre code refusé', async () => {
  const avant = (await api('GET', '/public/client/points', null, A.jeton)).solde;
  const nouveau = (tel, plus = {}) => api('POST', '/inscription', { commerce: { nom: 'Chez Ami', type: 'epicerie', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: tel }, gerant: { nom: 'Bob', telephone: tel, pin: '1234' }, conditionsAcceptees: true, codeParrain: code, ...plus });
  assert.equal((await nouveau('0623981476', { codeParrain: 'K999999' })).statut, 400, 'code inconnu');
  const r = await nouveau('0634781925');
  assert.equal(r.statut, 201, JSON.stringify(r));
  assert.equal((await api('GET', '/public/client/points', null, A.jeton)).solde, avant + 100);
  assert.equal((await api('GET', '/public/client/points', null, A.jeton)).amis.commerces, 1);
});
