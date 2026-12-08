// Commission de 12 % par défaut, et part du commercial sur un restaurant à la commission (20 % de ce que Kaislo gagne, mois terminés).
// Lancer : npm test (PHP 8.1 ou plus doit être installé)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-comm-resto-'));
const serveurs = [];
const maintenant = () => new Date().toISOString();
after(() => { serveurs.forEach((s) => s.kill()); fs.rmSync(dossier, { recursive: true, force: true }); });

async function demarrer(extra, avecCommercial) {
  const port = await portLibre();
  const base = path.join(dossier, `t-${port}.sqlite`);
  const env = path.join(dossier, `env-${port}`);
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${base}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\nCompteClientObligatoire=non\nModeleRestaurant=commission\n${extra}`);
  serveurs.push(spawn('php', ['-S', `127.0.0.1:${port}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' }));
  const U = `http://127.0.0.1:${port}/api`;
  for (let i = 0; i < 50; i++) { try { if ((await fetch(U + '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  const api = async (methode, chemin, corps, jeton) => {
    const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
    return { statut: r.status, ...(await r.json()) };
  };
  const sql = (requete) => execFileSync('php', ['-r', `$p = new PDO('sqlite:${base}'); $p->exec(${JSON.stringify(requete)});`]);
  const adm = await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' });
  if (avecCommercial) assert.equal((await api('POST', '/admin/commercial', { nom: 'Awa Commerciale', telephone: '0712349501', pays: 'CI', code: 'AWA20', taux: 25, actif: true, motDePasse: 'Commercial123' }, adm.jeton)).ok, true);
  const g = await api('POST', '/inscription', { commerce: { nom: 'Maquis Chez Awa', type: 'restaurant', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612340011' }, gerant: { nom: 'Hassan', telephone: '0612340012', pin: '1234' }, ...(avecCommercial ? { codeParrain: 'AWA20' } : {}), conditionsAcceptees: true });
  assert.equal(g.statut, 201, JSON.stringify(g));
  sql(`UPDATE commerces SET cree_le = '${new Date(Date.now() - 20 * 86400000).toISOString()}'`); // plus de 15 jours : la commission s'applique
  await api('POST', '/donnees', { elements: [{ type: 'produits', id: 'p1', modifieLe: maintenant(), contenu: { id: 'p1', nom: 'Poulet', prix: 100, actif: true, enLigne: true, groupes: [] } }] }, g.jeton);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'maquis-awa', whatsapp: '0612340011', conditionsAcceptees: true, fraisLivraison: 10 }, g.jeton)).ok, true);
  return { api, sql, jeton: g.jeton, admin: adm.jeton, commerceId: g.commerce.id };
}

async function livrer(api, jeton) {
  const r = await api('POST', '/public/commande', { b: 'maquis-awa', mode: 'retrait', client: { nom: 'Sara', telephone: '0661482735' }, lignes: [{ produitId: 'p1', quantite: 2 }] });
  assert.equal(r.statut, 201, JSON.stringify(r));
  const c = (await api('GET', '/commandes-en-ligne', null, jeton)).commandes.find((x) => x.numero === r.commande.numero);
  for (const statut of ['confirmee', 'prete', 'livree']) assert.equal((await api('POST', '/commandes-en-ligne', { id: c.id, statut }, jeton)).ok, true);
  return c.id;
}

const mois = new Date().toISOString().slice(0, 7);
const moisPasse = (n) => { const d = new Date(); d.setUTCDate(15); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 7); };

test('sans réglage CommissionKaislo, une commande trouvée grâce à Kaislo porte 12 % (direct : 2,5 %)', async () => {
  const { api, jeton } = await demarrer('', false);
  assert.deepEqual((await api('GET', '/commissions?mois=' + mois, null, jeton)).taux, { accueil: 12, direct: 2.5 });
  await livrer(api, jeton); // 2 × 100 = 200 → 12 % = 24
  assert.equal((await api('GET', '/commissions?mois=' + mois, null, jeton)).releve.total, 24);
});

test('le commercial touche 20 % de la commission de Kaislo, mois terminé, « à payer » seulement quand le restaurant a réglé', async () => {
  const { api, sql, jeton, admin, commerceId } = await demarrer('', true);
  const idCommande = await livrer(api, jeton); // commission de Kaislo : 24
  // On fait « vieillir » le restaurant et la commande : inscrit il y a 2 mois, commande livrée le mois dernier
  const passe = moisPasse(1);
  sql(`UPDATE commerces SET cree_le = '${moisPasse(2)}-10T10:00:00Z' WHERE id = '${commerceId}'`);
  sql(`UPDATE commandes_en_ligne SET commission_plateforme_le = '${passe}-12T10:00:00Z' WHERE id = '${idCommande}'`);
  const tok = (await api('POST', '/commercial/connexion', { telephone: '0712349501', pays: 'CI', motDePasse: 'Commercial123' })).jeton;
  let moi = await api('GET', '/commercial/moi', null, tok);
  assert.equal(moi.ok, true, JSON.stringify(moi).slice(0, 300));
  const client = moi.clients.find((c) => c.id === commerceId);
  assert.equal(client.modele, 'commission');
  assert.equal(client.tauxRestaurant, 20);
  assert.equal(client.commissions.length, 1, JSON.stringify(client.commissions));
  assert.deepEqual([client.commissions[0].moisCommandes, client.commissions[0].montant, client.commissions[0].statut], [passe, 4.8, 'attente']); // 20 % de 24
  // le restaurant règle son mois à Kaislo → la part du commercial devient « à payer »
  assert.equal((await api('POST', '/admin/commissions-commandes', { commerceId, mois: passe, action: 'regler' }, admin)).ok, true);
  moi = await api('GET', '/commercial/moi', null, tok);
  assert.equal(moi.clients.find((c) => c.id === commerceId).commissions[0].statut, 'a_payer');
  // la ligne ne compte pas comme « mois payés » d'un abonnement
  assert.equal(moi.clients.find((c) => c.id === commerceId).controle.moisPayes, 0);
  // le mois en cours n'est pas encore versé : pas de seconde ligne
  assert.equal(moi.clients.find((c) => c.id === commerceId).commissions.length, 1);
  // la part estimée du mois en cours (20 % des 24 déjà gagnés par Kaislo) est annoncée, sans être encore due
  assert.deepEqual(Object.values(moi.commercial.totaux.encours), [], 'rien ce mois-ci tant qu’aucune commande n’est livrée');
  await livrer(api, jeton);
  moi = await api('GET', '/commercial/moi', null, tok);
  assert.deepEqual(Object.values(moi.commercial.totaux.encours), [4.8]);
  assert.equal(moi.clients.find((c) => c.id === commerceId).commissions.length, 1, 'toujours pas de ligne : le mois n’est pas terminé');
});
