// Notes des articles : possibles 24 heures après la livraison, une par article et par commande, moyenne affichée sur la boutique.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-ea-'));
let serveur;
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });
const base = path.join(dossier, 't.sqlite');
const sql = (q) => execFileSync('php', ['-r', `$p = new PDO('sqlite:${base}'); $p->exec(${JSON.stringify(q)});`]);

test('les articles se notent 24 h après la livraison ; la moyenne apparaît sur la boutique', async () => {
  const port = await portLibre();
  const env = path.join(dossier, 'env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${base}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\nCompteClientObligatoire=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${port}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  const U = `http://127.0.0.1:${port}/api`;
  for (let i = 0; i < 50; i++) { try { if ((await fetch(U + '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  const api = async (m, c, corps, jeton) => { const r = await fetch(U + c, { method: m, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined }); return { statut: r.status, ...(await r.json()) }; };
  const g = await api('POST', '/inscription', { commerce: { nom: 'Épicerie Notes', type: 'epicerie', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612370001' }, gerant: { nom: 'Hassan', telephone: '0612370002', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(g.statut, 201, JSON.stringify(g));
  await api('POST', '/donnees', { elements: ['p1', 'p2'].map((id, i) => ({ type: 'produits', id, modifieLe: new Date().toISOString(), contenu: { id, nom: i ? 'Thé' : 'Lait', prix: 10 + i, actif: true, enLigne: true, groupes: [] } })) }, g.jeton);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'epicerie-notes', whatsapp: '0612370001', conditionsAcceptees: true }, g.jeton)).ok, true);
  const r = await api('POST', '/public/commande', { b: 'epicerie-notes', mode: 'retrait', client: { nom: 'Sara', telephone: '0661482735' }, lignes: [{ produitId: 'p1', quantite: 1 }, { produitId: 'p2', quantite: 2 }] });
  assert.equal(r.statut, 201, JSON.stringify(r));
  const cle = r.commande.suivi;
  const c = (await api('GET', '/commandes-en-ligne', null, g.jeton)).commandes.find((x) => x.numero === r.commande.numero);
  const noter = (articles) => api('POST', '/public/commande-suivi/evaluer-articles', { cle, articles });
  assert.equal((await noter([{ produitId: 'p1', note: 5 }])).statut, 400, 'pas avant la livraison');
  for (const statut of ['confirmee', 'prete', 'livree']) assert.equal((await api('POST', '/commandes-en-ligne', { id: c.id, statut }, g.jeton)).ok, true);
  const trop = await noter([{ produitId: 'p1', note: 5 }]);
  assert.equal(trop.statut, 400, 'pas avant 24 heures');
  assert.match(trop.erreur, /24 heures/);
  let suivi = (await api('GET', '/public/commande-suivi?cle=' + cle)).commande;
  assert.equal(suivi.notationArticles.ouvert, false);
  assert.deepEqual(suivi.lignes.map((l) => l.produitId), ['p1', 'p2']);
  // 25 heures plus tard
  sql(`UPDATE commandes_en_ligne SET modifie_le = '${new Date(Date.now() - 25 * 3600000).toISOString()}'`);
  suivi = (await api('GET', '/public/commande-suivi?cle=' + cle)).commande;
  assert.equal(suivi.notationArticles.ouvert, true);
  assert.equal((await noter([{ produitId: 'inconnu', note: 4 }])).statut, 400);
  assert.equal((await noter([{ produitId: 'p1', note: 9 }])).statut, 400);
  assert.equal((await noter([{ produitId: 'p1', note: 5, texte: 'Très frais' }, { produitId: 'p2', note: 3 }])).ok, true);
  assert.equal((await noter([{ produitId: 'p2', note: 4 }])).ok, true, 'la note d’un article se corrige');
  suivi = (await api('GET', '/public/commande-suivi?cle=' + cle)).commande;
  assert.equal(suivi.notationArticles.notes.p1.note, 5);
  assert.equal(suivi.notationArticles.notes.p2.note, 4);
  // Moyenne publique par article
  const pub = await api('GET', '/public/boutique?b=epicerie-notes');
  const produits = (pub.boutique ?? pub).produits;
  assert.deepEqual(produits.find((p) => p.id === 'p1').note, { moyenne: 5, nombre: 1 });
  assert.deepEqual(produits.find((p) => p.id === 'p2').note, { moyenne: 4, nombre: 1 });
  // Plus de 30 jours après : fermé
  sql(`UPDATE commandes_en_ligne SET modifie_le = '${new Date(Date.now() - 31 * 86400000).toISOString()}'`);
  assert.equal((await noter([{ produitId: 'p1', note: 1 }])).statut, 400);
});
