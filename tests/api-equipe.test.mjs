// Commandes aux fournisseurs et planning de l'équipe côté serveur : écrits par le gérant seulement, lus par toute l'équipe.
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
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-equipe-'));
const fichierBase = path.join(dossier, 'test.sqlite');
const fichierEnv = path.join(dossier, '.env');
let serveur;

async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, {
    method: methode,
    headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
  });
  return { statut: r.status, ...(await r.json()) };
}

const maintenant = () => new Date().toISOString();
const sql = (requete) => execFileSync('php', ['-r', `$p = new PDO('sqlite:${fichierBase}'); $p->exec(${JSON.stringify(requete)});`]);
const lire = (requete) => Number(execFileSync('php', ['-r', `$p = new PDO('sqlite:${fichierBase}'); echo $p->query(${JSON.stringify(requete)})->fetchColumn();`]).toString());
const envoyer = (jeton, elements) => api('POST', '/donnees', { elements }, jeton);
const element = (type, id, contenu) => ({ type, id, contenu, modifieLe: maintenant() });


let gerant, vendeur, idVendeur;

before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${fichierBase}\nCleAdmin=cle-de-test-0123456789\nDefi=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await api('GET', '/sante')).ok) break; } catch { /* le serveur démarre */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  const ins = await api('POST', '/inscription', {
    commerce: { nom: 'Chez Retour', type: 'epicerie', pays: 'CI', ville: 'Abidjan', quartier: 'Cocody', telephone: '0712345611' },
    gerant: { nom: 'Gérant Test', telephone: '0712345612', pin: '1234' }, conditionsAcceptees: true,
  });
  assert.equal(ins.ok, true, JSON.stringify(ins));
  gerant = ins.jeton;
  const cree = await api('POST', '/utilisateurs', { nom: 'Awa', telephone: '0712345613', motDePasse: 'Vendeur5678x', actif: true }, gerant);
  assert.equal(cree.ok, true, JSON.stringify(cree));
  idVendeur = cree.id;
  const conn = await api('POST', '/connexion', { telephone: '0712345613', pays: 'CI', motDePasse: 'Vendeur5678x' });
  assert.equal(conn.ok, true, JSON.stringify(conn));
  vendeur = conn.jeton;
});

after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });


test('commandes fournisseurs et plannings : le gérant écrit, le vendeur lit mais ne peut ni écrire ni supprimer', async () => {
  const cf = { id: 'cf1', date: maintenant(), fournisseurId: 'f1', fournisseurNom: 'Grossiste', lignes: [{ produitId: 'p1', produitNom: 'Riz', quantite: 5 }], statut: 'envoyee' };
  const pl = { id: 'pl1', date: '2026-11-02', utilisateurId: idVendeur, debut: '08:00', fin: '16:00', note: '' };
  const ok = await envoyer(gerant, [element('commandesFournisseurs', 'cf1', cf), element('plannings', 'pl1', pl)]);
  assert.deepEqual(ok.refuses, [], JSON.stringify(ok));
  for (const [type, id, contenu] of [['commandesFournisseurs', 'cf9', { ...cf, id: 'cf9' }], ['plannings', 'pl9', { ...pl, id: 'pl9' }]]) {
    assert.match((await envoyer(vendeur, [element(type, id, contenu)])).refuses[0].raison, /réservé au gérant/, type);
  }
  assert.equal((await envoyer(vendeur, [{ type: 'plannings', id: 'pl1', supprime: true, modifieLe: maintenant() }])).refuses.length, 1);
  const lu = await api('GET', '/donnees', null, vendeur);
  assert.ok(lu.elements.some((e) => e.type === 'plannings' && e.id === 'pl1'), 'le vendeur voit son planning');
});
