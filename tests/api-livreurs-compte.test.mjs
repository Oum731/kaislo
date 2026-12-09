// Comptes livreurs du restaurant : accès donné par le restaurant, connexion par la porte unique, alerte « nouvelle course », premier qui accepte, règle d'envoi.
// NotificationsMode=test : les notifications natives sont notées dans la table notifications (rien n'est envoyé à Google).
// Lancer : npm test (PHP 8.1 ou plus doit être installé)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-livreurs-'));
const base = path.join(dossier, 't.sqlite');
let serveur, gerant;
const T1 = 'aaaaaa-livreur-un:APA91b' + 'x'.repeat(80);
const T2 = 'bbbbbb-livreur-deux:APA91b' + 'y'.repeat(80);
async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
const sql = (q) => JSON.parse(execFileSync('php', ['-r', `$p = new PDO('sqlite:${base}'); echo json_encode($p->query(${JSON.stringify(q)})->fetchAll(PDO::FETCH_ASSOC));`], { encoding: 'utf8' }));
const nbAlertes = () => sql("SELECT COUNT(*) AS n FROM notifications WHERE canal = 'push-natif' AND type = 'course'")[0].n;
let n = 0;
async function nouvelleCommande() {
  const r = await api('POST', '/public/commande', { b: 'maquis-livreurs', mode: 'livraison', client: { nom: 'Sara', telephone: '0661482735', adresse: 'Rue des Fleurs 12, Maarif' }, lignes: [{ produitId: 'p1', quantite: 1 }] });
  assert.equal(r.statut, 201, JSON.stringify(r));
  const c = (await api('GET', '/commandes-en-ligne', null, gerant)).commandes.find((x) => x.numero === r.commande.numero);
  return c.id;
}
const statut = async (id, s) => assert.equal((await api('POST', '/commandes-en-ligne', { id, statut: s }, gerant)).ok, true);

before(async () => {
  const env = path.join(dossier, '.env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${base}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\nCompteClientObligatoire=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  const g = await api('POST', '/inscription', { commerce: { nom: 'Maquis Livreurs', type: 'restaurant', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612340041' }, gerant: { nom: 'Hassan', telephone: '0612340042', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(g.statut, 201, JSON.stringify(g));
  gerant = g.jeton;
  await api('POST', '/donnees', { elements: [{ type: 'produits', id: 'p1', modifieLe: new Date().toISOString(), contenu: { id: 'p1', nom: 'Poulet', prix: 100, actif: true, enLigne: true, groupes: [] } }] }, gerant);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'maquis-livreurs', whatsapp: '0612340041', conditionsAcceptees: true, fraisLivraison: 10 }, gerant)).ok, true);
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

let a, b; // jetons des deux livreurs
let idA, idB;
test('le restaurant donne un accès : mot de passe aussi solide que celui d’un gérant, un numéro par livreur', async () => {
  const faible = await api('POST', '/livreurs', { nom: 'Karim', telephone: '0661472839', motDePasse: '123456' }, gerant);
  assert.equal(faible.statut, 400);
  const ka = await api('POST', '/livreurs', { nom: 'Karim', telephone: '0661472839', motDePasse: 'Karim2026Moto' }, gerant);
  assert.equal(ka.ok, true, JSON.stringify(ka));
  assert.equal(ka.livreur.acces, true);
  idA = ka.livreur.id;
  const ya = await api('POST', '/livreurs', { nom: 'Youssef', telephone: '0662583947', motDePasse: 'Youssef2026Moto' }, gerant);
  idB = ya.livreur.id;
  assert.equal((await api('POST', '/livreurs', { nom: 'Autre Karim', telephone: '0661472839' }, gerant)).statut, 409);
  const sans = await api('POST', '/livreurs', { nom: 'Sans accès', telephone: '0663694051' }, gerant);
  assert.equal(sans.livreur.acces, false);
  assert.equal((await api('GET', '/livreurs', null, gerant)).dispatch, 'tous');
});

test('connexion par la porte unique : le livreur reçoit un jeton de livreur, pas de session de commerce', async () => {
  const r = await api('POST', '/connexion', { telephone: '0661472839', pays: 'MA', motDePasse: 'Karim2026Moto' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.role, 'livreur');
  a = r.jeton;
  b = (await api('POST', '/connexion', { telephone: '0662583947', pays: 'MA', motDePasse: 'Youssef2026Moto' })).jeton;
  assert.equal((await api('POST', '/connexion', { telephone: '0661472839', pays: 'MA', motDePasse: 'Mauvais2026Moto' })).statut, 401);
  assert.equal((await api('POST', '/connexion', { telephone: '0663694051', pays: 'MA', motDePasse: 'Karim2026Moto' })).statut, 401, 'livreur sans accès : pas de connexion');
  assert.equal((await api('GET', '/commandes-en-ligne', null, a)).statut, 401, 'le jeton livreur n’ouvre pas les données du commerce');
  assert.equal((await api('GET', '/livreur/moi')).statut, 401);
});

test('session glissante : chaque utilisation repousse l’expiration (90 jours), une session expirée reste refusée', async () => {
  const dans = (jours) => new Date(Date.now() + jours * 86400000).toISOString().slice(0, 19) + 'Z';
  sql(`UPDATE jetons_livreurs SET expire_le = '${dans(10)}'`);
  assert.equal((await api('GET', '/livreur/moi', null, a)).ok, true);
  const apres = sql('SELECT expire_le FROM jetons_livreurs')[0].expire_le;
  assert.ok(new Date(apres) > new Date(Date.now() + 80 * 86400000), 'expiration repoussée à ~90 jours : ' + apres);
  sql(`UPDATE jetons_livreurs SET expire_le = '${dans(-1)}' WHERE jeton_hash IN (SELECT jeton_hash FROM jetons_livreurs LIMIT 1)`);
  const refus = [(await api('GET', '/livreur/moi', null, a)).statut, (await api('GET', '/livreur/moi', null, b)).statut];
  assert.ok(refus.includes(401), 'une session expirée est refusée');
  // on rouvre les deux sessions pour la suite
  sql(`UPDATE jetons_livreurs SET expire_le = '${dans(90)}'`);
});

test('alerte « nouvelle course » aux seuls livreurs en service, première prise gagnante', async () => {
  for (const [tok, t] of [[a, T1], [b, T2]]) assert.equal((await api('POST', '/livreur/push-natif', { jeton: t, appareil: 'Pixel' }, tok)).ok, true);
  const id = await nouvelleCommande();
  const avant = nbAlertes();
  await statut(id, 'confirmee');
  assert.equal(nbAlertes(), avant, 'personne n’est en service : aucune alerte');
  assert.equal((await api('POST', '/livreur/service', { actif: true }, a)).enService, true);
  assert.equal((await api('POST', '/livreur/service', { actif: true }, b)).enService, true);
  const id2 = await nouvelleCommande();
  await statut(id2, 'confirmee');
  assert.equal(nbAlertes(), avant + 2, 'les deux livreurs en service sont alertés');
  const moiA = await api('GET', '/livreur/moi', null, a);
  assert.deepEqual(moiA.offres.map((o) => o.numero).sort(), [1, 2].sort(), JSON.stringify(moiA.offres));
  assert.match(moiA.offres[0].adresse, /Rue des Fleurs/);
  // A prend la course 2 ; B la voit disparaître et ne peut plus la prendre
  const pris = await api('POST', '/livreur/accepter', { id: id2 }, a);
  assert.equal(pris.ok, true, JSON.stringify(pris));
  assert.equal((await api('POST', '/livreur/accepter', { id: id2 }, b)).statut, 409);
  assert.equal((await api('GET', '/livreur/moi', null, b)).offres.some((o) => o.id === id2), false);
  const moiA2 = await api('GET', '/livreur/moi', null, a);
  assert.equal(moiA2.courses.length, 1);
  assert.equal(moiA2.courses[0].cle, pris.cle);
  // la course se poursuit avec les écrans existants (lien de course)
  assert.equal((await api('GET', '/public/course?cle=' + pris.cle)).ok, true);
  // le restaurant a vu qui prend la commande
  const cmd = (await api('GET', '/commandes-en-ligne', null, gerant)).commandes.find((x) => x.id === id2);
  assert.equal(cmd.livreur.nom, 'Karim');
});

test('commande prête : seul le livreur désigné est prévenu', async () => {
  const id = (await api('GET', '/livreur/moi', null, a)).courses[0].id;
  const avant = nbAlertes();
  await statut(id, 'prete');
  assert.equal(nbAlertes(), avant + 1);
});

test('règle « manuel » : aucune alerte automatique ; le livreur choisi par le restaurant est prévenu', async () => {
  assert.equal((await api('POST', '/livreurs/reglage', { dispatch: 'au-hasard' }, gerant)).statut, 400);
  assert.equal((await api('POST', '/livreurs/reglage', { dispatch: 'manuel' }, gerant)).dispatch, 'manuel');
  const id = await nouvelleCommande();
  const avant = nbAlertes();
  await statut(id, 'confirmee');
  assert.equal(nbAlertes(), avant, 'pas d’alerte à tous en mode manuel');
  const r = await api('POST', '/commandes-en-ligne/assigner', { id, livreurId: idB }, gerant);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(nbAlertes(), avant + 1, 'Youssef est prévenu de la course qui lui est confiée');
});

test('retirer l’accès : plus de connexion, session coupée, plus d’alerte', async () => {
  assert.equal((await api('POST', '/livreurs', { id: idB, nom: 'Youssef', telephone: '0662583947', retirerAcces: true }, gerant)).livreur.acces, false);
  assert.equal((await api('GET', '/livreur/moi', null, b)).statut, 401);
  assert.equal((await api('POST', '/connexion', { telephone: '0662583947', pays: 'MA', motDePasse: 'Youssef2026Moto' })).statut, 401);
  assert.equal(sql("SELECT COUNT(*) AS n FROM appareils_natifs WHERE type = 'livreur' AND proprietaire_id = '" + idB + "'")[0].n, 0);
  assert.equal((await api('POST', '/livreur/deconnexion', null, a)).ok, true);
  assert.equal((await api('GET', '/livreur/moi', null, a)).statut, 401);
});
