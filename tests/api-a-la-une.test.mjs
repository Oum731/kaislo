// Journée « à la une » : 24 h en tête de la ville, gagnée par parrainage (3 filleuls) ou par 5 commandes livrées, cadeau de l'équipe ;
// 3 commerces au plus en même temps dans une ville. Lancer : npm test (PHP 8.1 ou plus)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-une-'));
const fichierEnv = path.join(dossier, '.env');
let serveur, admin, dernier, n = 0; // l'inscription est limitée à 10 par adresse : on réutilise les commerces
const maintenant = () => new Date().toISOString();

async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
const produit = { type: 'produits', id: 'p1', modifieLe: maintenant(), contenu: { id: 'p1', nom: 'Article', prix: 1000, actif: true, groupes: [], enLigne: true } };

async function creer(nom, extra = {}) {
  n++;
  const tel = '07123460' + String(10 + n);
  const g = await api('POST', '/inscription', { commerce: { nom, type: 'boutique', pays: 'CI', ville: 'Abidjan', quartier: 'Centre', telephone: tel }, gerant: { nom: 'Gérant', telephone: '0788' + String(100000 + n), pin: '1234' }, conditionsAcceptees: true, ...extra });
  assert.equal(g.statut, 201, JSON.stringify(g));
  await api('POST', '/donnees', { elements: [produit] }, g.jeton);
  const b = await api('POST', '/boutique', { actif: true, slug: 'une-' + n, whatsapp: tel, conditionsAcceptees: true }, g.jeton);
  assert.equal(b.ok, true, JSON.stringify(b));
  return { jeton: g.jeton, id: g.commerce.id, code: g.commerce.code, slug: 'une-' + n };
}
const aLaUne = async (slug) => (await api('GET', '/public/boutiques?pays=CI')).boutiques.find((b) => b.slug === slug)?.aLaUne;

before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await api('GET', '/sante')).ok) break; } catch { /* le serveur démarre */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('sans crédit : rien à activer ; la boutique n’est pas à la une', async () => {
  const a = await creer('Boutique A');
  const e = await api('GET', '/a-la-une', null, a.jeton);
  assert.equal(e.credits, 0);
  assert.equal(e.enCours, null);
  assert.equal(e.boutiqueActive, true);
  assert.equal((await api('POST', '/a-la-une/activer', {}, a.jeton)).statut, 403);
  assert.equal(await aLaUne(a.slug), false);
  assert.equal((await api('GET', '/a-la-une')).statut, 401);
});

test('l’équipe offre une journée : le gérant l’active, 24 h, une seule à la fois', async () => {
  const a = await creer('Boutique B');
  assert.equal((await api('POST', '/admin/a-la-une', { commerceId: a.id, action: 'credit' }, admin)).credits, 1);
  assert.equal((await api('GET', '/a-la-une', null, a.jeton)).credits, 1);
  const r = await api('POST', '/a-la-une/activer', {}, a.jeton);
  assert.equal(r.ok, true, JSON.stringify(r));
  const heures = (new Date(r.enCours.fin) - new Date(r.enCours.debut)) / 3600000;
  assert.equal(Math.round(heures), 24);
  assert.equal(await aLaUne(a.slug), true);
  const e = await api('GET', '/a-la-une', null, a.jeton);
  assert.equal(e.credits, 0);
  assert.ok(e.enCours);
  // Déjà à la une : un 2e crédit n'est pas consommé
  await api('POST', '/admin/a-la-une', { commerceId: a.id, action: 'credit' }, admin);
  assert.equal((await api('POST', '/a-la-une/activer', {}, a.jeton)).statut, 409);
  assert.equal((await api('GET', '/a-la-une', null, a.jeton)).credits, 1);
  const vue = await api('GET', '/admin/a-la-une', null, admin);
  assert.ok(vue.enCours.some((x) => x.commerceId === a.id));
});

test('3 commerces au plus à la une dans une ville : le 4e garde son crédit', async () => {
  // A et B sont déjà à la une ou l'ont été : on complète jusqu'à 3 puis on en ajoute un
  const actifs = (await api('GET', '/admin/a-la-une', null, admin)).enCours.length;
  const liste = [];
  for (let i = actifs; i < 3; i++) {
    const c = await creer('Boutique plein ' + i);
    await api('POST', '/admin/a-la-une', { commerceId: c.id, action: 'activer' }, admin);
    liste.push(c);
  }
  dernier = await creer('Boutique en trop');
  await api('POST', '/admin/a-la-une', { commerceId: dernier.id, action: 'credit' }, admin);
  const r = await api('POST', '/a-la-une/activer', {}, dernier.jeton);
  assert.equal(r.statut, 409);
  assert.match(r.erreur, /Trois commerces/);
  assert.equal((await api('GET', '/a-la-une', null, dernier.jeton)).credits, 1);
  assert.equal(await aLaUne(dernier.slug), false);
});

test('3 filleuls récompensés = une journée', async () => {
  const parrain = await creer('Parrain');
  const filleuls = [];
  for (let i = 0; i < 3; i++) filleuls.push(await creer('Filleul ' + i, { codeParrain: 'P' + parrain.code }));
  for (let i = 0; i < 3; i++) {
    assert.equal((await api('GET', '/a-la-une', null, parrain.jeton)).credits, i < 3 ? 0 : 1);
    const p = await api('POST', '/admin/paiement', { commerceId: filleuls[i].id, montant: 9000, mois: 1, moyen: 'Wave' }, admin);
    assert.equal(p.ok, true, JSON.stringify(p));
  }
  const e = await api('GET', '/a-la-une', null, parrain.jeton);
  assert.equal(e.credits, 1);
  assert.equal(e.parrainage.gagnes, 3);
});

test('5 commandes livrées = une journée, une seule fois', async () => {
  const c = await creer('Boutique commandes');
  const client = { nom: 'Client', telephone: '0709990000', adresse: 'Rue 1' };
  const livrer = async () => {
    const o = await api('POST', '/public/commande', { b: c.slug, client, lignes: [{ produitId: 'p1', quantite: 1 }], mode: 'retrait' });
    assert.equal(o.statut, 201, JSON.stringify(o));
    const liste = (await api('GET', '/commandes-en-ligne', null, c.jeton)).commandes;
    const cible = liste.find((x) => x.statut !== 'livree');
    assert.ok(cible, JSON.stringify(liste));
    return api('POST', '/commandes-en-ligne', { id: cible.id, statut: 'livree' }, c.jeton);
  };
  for (let i = 0; i < 4; i++) { const l = await livrer(); assert.equal(l.ok, true, JSON.stringify(l)); }
  assert.equal((await api('GET', '/a-la-une', null, c.jeton)).credits, 0);
  assert.equal((await api('GET', '/a-la-une', null, c.jeton)).commandes.livrees, 4);
  assert.equal((await livrer()).ok, true);
  assert.equal((await api('GET', '/a-la-une', null, c.jeton)).credits, 1);
  for (let i = 0; i < 2; i++) await livrer();
  const e = await api('GET', '/a-la-une', null, c.jeton);
  assert.equal(e.credits, 1, 'pas de crédit en plus');
  assert.equal(e.commandes.obtenu, true);
});

test('boutique fermée : pas de journée à la une, le crédit est gardé', async () => {
  await api('POST', '/boutique', { actif: false, slug: dernier.slug, whatsapp: '0700000000' }, dernier.jeton);
  const r = await api('POST', '/a-la-une/activer', {}, dernier.jeton);
  assert.ok([400, 409].includes(r.statut));
  assert.equal((await api('GET', '/a-la-une', null, dernier.jeton)).credits, 1);
});

test('l’équipe voit les journées en attente et choisit le mode automatique ou manuel', async () => {
  const vue = await api('GET', '/admin/a-la-une', null, admin);
  assert.equal(vue.auto, false);
  const attente = vue.avecCredits.find((x) => x.nom === 'Parrain');
  assert.ok(attente, 'journée gagnée par parrainage, en attente de lancement');
  // La ville est pleine (3 à la une) : le lancement est refusé, la journée reste en attente
  const l = await api('POST', '/admin/a-la-une', { commerceId: attente.commerceId, action: 'lancer' }, admin);
  assert.equal(l.statut, 409);
  assert.equal((await api('POST', '/admin/a-la-une', { action: 'mode', mode: 'auto' }, admin)).auto, true);
  assert.equal((await api('GET', '/admin/a-la-une', null, admin)).auto, true);
  assert.equal((await api('POST', '/admin/a-la-une', { action: 'mode', mode: 'manuel' }, admin)).auto, false);
  assert.equal((await api('POST', '/admin/a-la-une', { action: 'mode', mode: 'auto' })).statut, 401);
});
