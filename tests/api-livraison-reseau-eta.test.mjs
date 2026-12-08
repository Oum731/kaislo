// Passage automatique au réseau Kaislo (délai sans livreur du restaurant) et minutes restantes sur le suivi.
// Geocodage=non : aucune requête vers OpenStreetMap pendant les tests ; le point de livraison est inscrit directement dans la base.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-reseau-'));
const base = path.join(dossier, 't.sqlite');
let serveur, gerant;
async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
const sql = (q) => execFileSync('php', ['-r', `$p = new PDO('sqlite:${base}'); $p->exec(${JSON.stringify(q)});`]);
const lire = (q) => JSON.parse(execFileSync('php', ['-r', `$p = new PDO('sqlite:${base}'); echo json_encode($p->query(${JSON.stringify(q)})->fetchAll(PDO::FETCH_ASSOC));`], { encoding: 'utf8' }));
async function commande() {
  const r = await api('POST', '/public/commande', { b: 'maquis-reseau', mode: 'livraison', client: { nom: 'Sara', telephone: '0661482735', adresse: 'Rue des Fleurs 12, Maarif' }, lignes: [{ produitId: 'p1', quantite: 1 }] });
  assert.equal(r.statut, 201, JSON.stringify(r));
  const c = (await api('GET', '/commandes-en-ligne', null, gerant)).commandes.find((x) => x.numero === r.commande.numero);
  return { id: c.id, suivi: r.commande.suivi };
}
const confirmer = async (id) => assert.equal((await api('POST', '/commandes-en-ligne', { id, statut: 'confirmee' }, gerant)).ok, true);
const vue = async (id) => (await api('GET', '/commandes-en-ligne', null, gerant)).commandes.find((x) => x.id === id);

before(async () => {
  const env = path.join(dossier, '.env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${base}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\nCompteClientObligatoire=non\nLivraisonOptions=independants,carte\nGeocodage=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  const g = await api('POST', '/inscription', { commerce: { nom: 'Maquis Réseau', type: 'maquis', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612340051' }, gerant: { nom: 'Hassan', telephone: '0612340052', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(g.statut, 201, JSON.stringify(g));
  gerant = g.jeton;
  await api('POST', '/donnees', { elements: [{ type: 'produits', id: 'p1', modifieLe: new Date().toISOString(), contenu: { id: 'p1', nom: 'Poulet', prix: 100, actif: true, enLigne: true, groupes: [] } }] }, gerant);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'maquis-reseau', whatsapp: '0612340051', conditionsAcceptees: true, fraisLivraison: 10 }, gerant)).ok, true);
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('réglage du passage au réseau : prix et délai contrôlés, relus tels quels', async () => {
  assert.equal((await api('GET', '/livreurs', null, gerant)).reseauPossible, true);
  assert.equal((await api('POST', '/livreurs/reglage', { reseauDelai: 90 }, gerant)).statut, 400);
  assert.equal((await api('POST', '/livreurs/reglage', { reseauDelai: -5 }, gerant)).statut, 400);
  const r = await api('POST', '/livreurs/reglage', { reseauDelai: 5 }, gerant);
  assert.equal(r.reseauPrix, undefined, 'plus de prix à saisir : il est calculé');
  assert.equal(r.reseauDelai, 5);
  assert.equal(r.dispatch, 'tous', 'la règle d’envoi n’a pas bougé');
  assert.equal((await api('GET', '/livreurs', null, gerant)).reseauDelai, 5);
});

test('sans livreur au bout du délai, la course est proposée au réseau Kaislo, une seule fois, au prix choisi', async () => {
  const { id } = await commande();
  await confirmer(id);
  assert.equal((await vue(id)).offre, null, 'trop tôt : rien n’est proposé');
  sql(`UPDATE commandes_en_ligne SET alerte_le = '${new Date(Date.now() - 6 * 60000).toISOString().slice(0, 19).replace('T', ' ')}' WHERE id = '${id}'`);
  const apres = await vue(id);
  assert.equal(apres.offre.prix, 12.5, 'le prix proposé est celui de la livraison (8 + 1,5 x 3 km)');
  const premiere = lire(`SELECT offre_le FROM commandes_en_ligne WHERE id = '${id}'`)[0].offre_le;
  await vue(id);
  assert.equal(lire(`SELECT offre_le FROM commandes_en_ligne WHERE id = '${id}'`)[0].offre_le, premiere, 'pas de nouvelle proposition à chaque actualisation');
});

test('offre sans preneur : reproposée après 30 minutes, trois propositions au plus', async () => {
  await api('POST', '/livreurs/reglage', { reseauDelai: 5 }, gerant);
  const { id } = await commande();
  await confirmer(id);
  const iso = (minutes) => new Date(Date.now() - minutes * 60000).toISOString().slice(0, 19) + 'Z';
  const n = () => lire(`SELECT offre_n, offre_le FROM commandes_en_ligne WHERE id = '${id}'`)[0];
  sql(`UPDATE commandes_en_ligne SET alerte_le = '${iso(6)}' WHERE id = '${id}'`);
  await vue(id);
  assert.equal(n().offre_n, 1);
  await vue(id);
  assert.equal(n().offre_n, 1, 'tant que l’offre court, rien de nouveau');
  sql(`UPDATE commandes_en_ligne SET offre_le = '${iso(40)}' WHERE id = '${id}'`);
  assert.equal((await vue(id)).offre.prix, 12.5);
  assert.equal(n().offre_n, 2);
  sql(`UPDATE commandes_en_ligne SET offre_le = '${iso(40)}' WHERE id = '${id}'`);
  await vue(id);
  assert.equal(n().offre_n, 3);
  sql(`UPDATE commandes_en_ligne SET offre_le = '${iso(40)}' WHERE id = '${id}'`);
  await vue(id);
  assert.equal(n().offre_n, 3, 'jamais plus de trois propositions');
  await api('POST', '/livreurs/reglage', { reseauDelai: 0 }, gerant);
});

test('une commande déjà prise par un livreur, ou un réglage désactivé, ne part pas au réseau', async () => {
  const vieux = new Date(Date.now() - 20 * 60000).toISOString().slice(0, 19).replace('T', ' ');
  const a = (await commande()).id;
  await confirmer(a);
  const l = (await api('POST', '/livreurs', { nom: 'Karim', telephone: '0672581493' }, gerant)).livreur;
  assert.equal((await api('POST', '/commandes-en-ligne/assigner', { id: a, livreurId: l.id }, gerant)).ok, true);
  sql(`UPDATE commandes_en_ligne SET alerte_le = '${vieux}' WHERE id = '${a}'`);
  assert.equal((await vue(a)).offre, null);
  await api('POST', '/livreurs/reglage', { reseauDelai: 0 }, gerant);
  const b = (await commande()).id;
  await confirmer(b);
  sql(`UPDATE commandes_en_ligne SET alerte_le = '${vieux}' WHERE id = '${b}'`);
  assert.equal((await vue(b)).offre, null);
  assert.equal((await api('GET', '/livreurs', null, gerant)).reseauDelai, 0);
});

test('minutes restantes : position du livreur + point de livraison, jamais sans position fraîche', async () => {
  const { id, suivi } = await commande();
  await confirmer(id);
  const l = (await api('GET', '/livreurs', null, gerant)).livreurs[0];
  const cle = (await api('POST', '/commandes-en-ligne/assigner', { id, livreurId: l.id }, gerant)).commande.lienCourse.split('=')[1];
  await api('POST', '/public/course/statut', { cle, action: 'recupere' });
  // Point de livraison connu : ~2,2 km au nord du livreur
  sql(`UPDATE commandes_en_ligne SET dest_lat = 33.5931, dest_lng = -7.5898 WHERE id = '${id}'`);
  assert.equal((await api('GET', '/public/commande-suivi?cle=' + suivi)).commande.position, null, 'pas de position, pas de minutes');
  await api('POST', '/public/course/position', { cle, lat: 33.5731, lng: -7.5898 });
  const p = (await api('GET', '/public/commande-suivi?cle=' + suivi)).commande.position;
  assert.deepEqual(p.destination, { lat: 33.5931, lng: -7.5898 });
  assert.ok(p.distanceKm > 2.5 && p.distanceKm < 3.2, 'distance ' + p.distanceKm); // ≈ 2,22 km en ligne droite × 1,35
  assert.ok(p.etaMin >= 6 && p.etaMin <= 9, 'minutes ' + p.etaMin);
  assert.equal((await vue(id)).position.etaMin, p.etaMin, 'le restaurant voit la même estimation');
});

test('adresse introuvable : la carte reste utile, sans minutes', async () => {
  const { id, suivi } = await commande();
  await confirmer(id);
  const l = (await api('GET', '/livreurs', null, gerant)).livreurs[0];
  const cle = (await api('POST', '/commandes-en-ligne/assigner', { id, livreurId: l.id }, gerant)).commande.lienCourse.split('=')[1];
  await api('POST', '/public/course/statut', { cle, action: 'recupere' });
  await api('POST', '/public/course/position', { cle, lat: 33.5731, lng: -7.5898 });
  const p = (await api('GET', '/public/commande-suivi?cle=' + suivi)).commande.position;
  assert.equal(p.destination, null);
  assert.equal(p.etaMin, null);
  assert.equal(p.lat, 33.5731);
});
