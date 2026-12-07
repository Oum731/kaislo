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
const ACTIF = 'LivraisonActive=oui\nCompteClientObligatoire=non\nLivraisonOptions=independants\n';

async function commandeLivree(api, jeton, plus = {}) {
  const r = await api('POST', '/public/commande', { b: 'epicerie-l4', client: { nom: 'Sara', telephone: '0661482735', adresse: '12 rue Ibn Sina' }, lignes: [{ produitId: 'p1', quantite: 2 }], ...plus });
  assert.equal(r.statut, 201, JSON.stringify(r));
  const c = (await api('GET', '/commandes-en-ligne', null, jeton)).commandes.find((x) => x.numero === r.commande.numero);
  assert.equal((await api('POST', '/commandes-en-ligne', { id: c.id, statut: 'confirmee' }, jeton)).ok, true);
  return { id: c.id, suivi: r.commande.suivi };
}
const marquerLivree = async (api, jeton, id) => {
  assert.equal((await api('POST', '/commandes-en-ligne', { id, statut: 'prete' }, jeton)).ok, true);
  const r = await api('POST', '/commandes-en-ligne', { id, statut: 'livree' }, jeton);
  assert.equal(r.ok, true, JSON.stringify(r));
};

test('notes : pas avant la livraison, valeurs de 1 à 5, une note par commande, moyenne publique, commentaire vu du commerçant', async () => {
  const { api, jeton } = await demarrer(ACTIF);
  const a = await commandeLivree(api, jeton, { mode: 'retrait' });
  const noter = (cle, corps) => api('POST', '/public/commande-suivi/evaluer', { cle, ...corps });
  assert.equal((await noter(a.suivi, { boutique: { note: 5 } })).statut, 400, 'pas encore livrée');
  assert.equal((await noter('a'.repeat(20), { boutique: { note: 5 } })).statut, 404);
  await marquerLivree(api, jeton, a.id);
  assert.equal((await noter(a.suivi, { boutique: { note: 0 } })).statut, 400);
  assert.equal((await noter(a.suivi, { boutique: { note: 6 } })).statut, 400);
  assert.equal((await noter(a.suivi, { boutique: {} })).statut, 400);
  const ok = await noter(a.suivi, { boutique: { note: 4, texte: 'très bon accueil. produits frais' }, livreur: { note: 5 } });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(ok.evaluation.livreur, null, 'retrait : pas de livreur à noter');
  // Le client revoit sa note ; la moyenne est publique, le commentaire ne l'est pas
  const suivi = await api('GET', '/public/commande-suivi?cle=' + a.suivi);
  assert.equal(suivi.commande.evaluation.boutique.note, 4);
  assert.equal(suivi.commande.evaluation.boutique.texte, 'Très bon accueil. Produits frais');
  const pub = (await api('GET', '/public/boutique?b=epicerie-l4')).boutique;
  assert.deepEqual(pub.note, { moyenne: 4, nombre: 1 });
  assert.equal(JSON.stringify(pub).includes('Très bon accueil'), false);
  // Corrigée dans la même commande : toujours une seule note
  assert.equal((await noter(a.suivi, { boutique: { note: 5, texte: 'très bon accueil. produits frais' } })).ok, true);
  assert.deepEqual((await api('GET', '/public/boutique?b=epicerie-l4')).boutique.note, { moyenne: 5, nombre: 1 });
  // Une deuxième commande avec une autre note : moyenne des deux
  const b = await commandeLivree(api, jeton, { mode: 'retrait' });
  await marquerLivree(api, jeton, b.id);
  assert.equal((await noter(b.suivi, { boutique: { note: 4 } })).ok, true);
  assert.deepEqual((await api('GET', '/public/boutique?b=epicerie-l4')).boutique.note, { moyenne: 4.5, nombre: 2 });
  // Le commerçant voit la note et le commentaire de chaque commande
  const liste = (await api('GET', '/commandes-en-ligne', null, jeton)).commandes;
  assert.equal(liste.find((x) => x.id === a.id).evaluation.boutique.texte, 'Très bon accueil. Produits frais');
  // L'annuaire montre la moyenne
  const annuaire = await api('POST', '/public/boutiques', { pays: 'MA' });
  assert.deepEqual(annuaire.boutiques.find((x) => x.slug === 'epicerie-l4').note, { moyenne: 4.5, nombre: 2 });
});

test('note du livreur : donnée par le client, lue par le livreur et par l’équipe, pas par le public', async () => {
  const { api, jeton, admin } = await demarrer(ACTIF);
  await api('POST', '/public/livreur/inscription', { nom: 'Youssef Amrani', telephone: '0661482735', pays: 'MA', ville: 'Casablanca', vehicule: 'moto', conditionsAcceptees: true });
  const [l] = (await api('GET', '/admin/livreurs', null, admin)).livreurs;
  const cleL = (await api('POST', '/admin/livreurs', { id: l.id, action: 'valider' }, admin)).livreur.lien.split('k=')[1];
  await api('POST', '/public/livreur/etat', { k: cleL, disponible: true });
  const c = await commandeLivree(api, jeton);
  assert.equal((await api('POST', '/commandes-en-ligne/offrir', { id: c.id, prix: 25 }, jeton)).ok, true);
  const acc = await api('POST', '/public/livreur/accepter', { k: cleL, offre: c.id });
  const cleCourse = acc.lienCourse.split('?c=')[1];
  await api('POST', '/public/course/statut', { cle: cleCourse, action: 'recupere' });
  const code = (await api('GET', '/public/commande-suivi?cle=' + c.suivi)).commande.code;
  await api('POST', '/public/course/statut', { cle: cleCourse, action: 'livre', code });
  const suivi = (await api('GET', '/public/commande-suivi?cle=' + c.suivi)).commande;
  assert.equal(suivi.aLivreur, true);
  assert.equal((await api('POST', '/public/commande-suivi/evaluer', { cle: c.suivi, boutique: { note: 5 }, livreur: { note: 3 } })).evaluation.livreur.note, 3);
  assert.deepEqual((await api('GET', '/public/livreur?k=' + cleL)).note, { moyenne: 3, nombre: 1 });
  assert.deepEqual((await api('GET', '/admin/livreurs', null, admin)).livreurs[0].note, { moyenne: 3, nombre: 1 });
  assert.equal(JSON.stringify((await api('GET', '/public/boutique?b=epicerie-l4')).boutique).includes('"livreur"'), false);
});

test('notes : interrupteur coupé = 404', async () => {
  const { api } = await demarrer('');
  assert.equal((await api('POST', '/public/commande-suivi/evaluer', { cle: 'a'.repeat(20), boutique: { note: 5 } })).statut, 404);
});
