// Prix de la livraison calculé automatiquement : base + prix au kilomètre × distance, barème par devise, borné ; le devis et la commande donnent le même prix.
// NotificationsMode=test : aucune requête vers OpenStreetMap ; les adresses « localisées » sont inscrites directement dans la table geocodes.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-tarif-'));
const base = path.join(dossier, 't.sqlite');
let serveur, admin, mad, cfa;
async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
const sql = (q) => execFileSync('php', ['-r', `$p = new PDO('sqlite:${base}'); $p->exec(${JSON.stringify(q)});`]);
// Même clé que api/lib/livraison-tarif.php : sha1(minuscules(adresse|ville|PAYS))
const cle = (adresse, ville, pays) => crypto.createHash('sha1').update((adresse.trim() + '|' + ville.trim() + '|' + pays.toUpperCase()).toLowerCase()).digest('hex');
const localiser = (adresse, ville, pays, lat, lng) => sql(`INSERT INTO geocodes (cle, lat, lng, cree_le) VALUES ('${cle(adresse, ville, pays)}', ${lat}, ${lng}, '${new Date().toISOString()}')`);
const devis = (b, adresse) => api('POST', '/public/livraison/devis', { b, adresse });

async function creer(nom, pays, ville, tel, gtel, slug, devisePays) {
  const g = await api('POST', '/inscription', { commerce: { nom, type: 'epicerie', pays, ville, quartier: 'Centre', telephone: tel }, gerant: { nom: 'Gérant', telephone: gtel, motDePasse: 'Gerant2026Test' }, conditionsAcceptees: true });
  assert.equal(g.statut, 201, JSON.stringify(g));
  await api('POST', '/donnees', { elements: [{ type: 'produits', id: 'p1', modifieLe: new Date().toISOString(), contenu: { id: 'p1', nom: 'Article', prix: 100, actif: true, enLigne: true, groupes: [] } }] }, g.jeton);
  assert.equal((await api('POST', '/boutique', { actif: true, slug, whatsapp: tel, conditionsAcceptees: true }, g.jeton)).ok, true);
  sql(`UPDATE boutiques SET lat = 33.5731, lng = -7.5898 WHERE slug = '${slug}'`); // la boutique est à Casablanca (même position pour les deux : seule la devise change)
  return g.jeton;
}

before(async () => {
  const env = path.join(dossier, '.env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${base}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\nCompteClientObligatoire=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
  mad = await creer('Épicerie Maroc', 'MA', 'Casablanca', '0612340061', '0612340062', 'epicerie-maroc');
  cfa = await creer('Épicerie Abidjan', 'CI', 'Abidjan', '0712340063', '0712340064', 'epicerie-abidjan');
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('sans adresse localisée : prix d’une course de 3 km, dans la devise du pays (10 MAD + 1 MAD / km, équivalents dans les autres devises)', async () => {
  assert.equal((await devis('epicerie-abidjan', 'Rue des Jardins, Cocody')).frais, 950); // 500 FCFA + 150 FCFA x 3
  const m = await devis('epicerie-maroc', 'Rue des Fleurs 12');
  assert.equal(m.frais, 13); // 10 MAD + 1 MAD x 3
  assert.equal(m.devise, 'MAD');
  assert.equal(m.distanceKm, null);
});

test('adresse localisée : base + prix au km x distance (à vol d’oiseau x 1,35), arrondi selon la devise', async () => {
  localiser('Boulevard Zerktouni 100', 'Casablanca', 'MA', 33.6131, -7.5898); // ≈ 4,45 km au nord → 6,0 km de route
  const r = await devis('epicerie-maroc', 'Boulevard Zerktouni 100');
  assert.ok(r.distanceKm >= 5.9 && r.distanceKm <= 6.1, 'distance ' + r.distanceKm);
  assert.equal(r.frais, 16); // 10 + 1 x 6,005
  localiser('Boulevard Zerktouni 100', 'Abidjan', 'CI', 33.6131, -7.5898);
  assert.equal((await devis('epicerie-abidjan', 'Boulevard Zerktouni 100')).frais, 1401); // 500 + 150 x 6,005 = 1400,75 → 1401 (arrondi au franc)
});

test('un maximum protège d’une adresse très éloignée ; une adresse à plus de 60 km (homonyme) est ignorée', async () => {
  localiser('Route de Settat km 55', 'Casablanca', 'MA', 34.0731, -7.5898); // ≈ 55 km → 75 km de route : 10 + 75 = 85 → plafonné à 50
  assert.equal((await devis('epicerie-maroc', 'Route de Settat km 55')).frais, 50);
  localiser('Rue du Port', 'Casablanca', 'MA', 48.8566, 2.3522); // Paris : ignoré → prix par défaut
  const r = await devis('epicerie-maroc', 'Rue du Port');
  assert.equal(r.frais, 13);
  assert.equal(r.distanceKm, null);
});

test('la commande donne exactement le prix du devis ; le retrait n’a pas de frais', async () => {
  const d = await devis('epicerie-maroc', 'Boulevard Zerktouni 100');
  const c = await api('POST', '/public/commande', { b: 'epicerie-maroc', mode: 'livraison', client: { nom: 'Sara', telephone: '0661482735', adresse: 'Boulevard Zerktouni 100' }, lignes: [{ produitId: 'p1', quantite: 1 }] });
  assert.equal(c.statut, 201, JSON.stringify(c));
  assert.equal(c.commande.frais, d.frais);
  assert.equal(c.commande.total, 100 + d.frais);
  const r = await api('POST', '/public/commande', { b: 'epicerie-maroc', mode: 'retrait', client: { nom: 'Sara', telephone: '0661482735' }, lignes: [{ produitId: 'p1', quantite: 1 }] });
  assert.equal(r.commande.frais, 0);
  assert.equal(r.commande.total, 100);
});

test('barème par devise : six devises de départ, modifiable par l’équipe seulement, contrôlé', async () => {
  assert.equal((await api('GET', '/admin/tarifs-livraison')).statut, 401);
  const t = (await api('GET', '/admin/tarifs-livraison', null, admin)).tarifs;
  assert.deepEqual(Object.keys(t).sort(), ['CAD', 'EUR', 'FCFA', 'GNF', 'MAD', 'USD']);
  assert.deepEqual([t.MAD.base, t.MAD.parKm], [10, 1]);
  assert.deepEqual([t.FCFA.base, t.FCFA.parKm], [500, 150]);
  assert.equal((await api('POST', '/admin/tarifs-livraison', { tarifs: { MAD: { base: 10 } } }, mad)).statut, 401, 'un commerce ne règle pas le barème');
  assert.equal((await api('POST', '/admin/tarifs-livraison', { tarifs: { MAD: { base: -1 } } }, admin)).statut, 400);
  assert.equal((await api('POST', '/admin/tarifs-livraison', { tarifs: { MAD: { minimum: 20, maximum: 10 } } }, admin)).statut, 400, 'maximum sous le minimum');
  assert.equal((await api('POST', '/admin/tarifs-livraison', { tarifs: { MAD: { base: 12, minimum: 12 } } }, admin)).ok, true);
  assert.equal((await devis('epicerie-maroc', 'Rue des Fleurs 12')).frais, 15); // 12 + 1 x 3
  assert.equal((await devis('epicerie-abidjan', 'Rue des Jardins, Cocody')).frais, 950, 'les autres devises ne bougent pas');
});
