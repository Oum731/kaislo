// Lien de partage d'une boutique ou d'un produit (/?b=slug&p=id) : l'accueil avec l'aperçu de la boutique ou du produit (nom, prix, photo).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-partage-'));
let serveur;
const maintenant = () => new Date().toISOString();
const page = async (q) => { const r = await fetch(U + '/page-accueil?' + q); return { statut: r.status, texte: await r.text(), type: r.headers.get('content-type') }; };
const meta = (html, nom) => (html.match(new RegExp('<meta (?:property|name)="' + nom + '" content="([^"]*)"')) || [])[1];

before(async () => {
  fs.writeFileSync(path.join(dossier, 'index.html'), '<!DOCTYPE html><html><head><title>Kaislo, accueil</title><meta name="description" content="Accueil"><meta property="og:title" content="Accueil"><meta property="og:description" content="Accueil"><meta property="og:image" content="https://kaislo.com/accueil.png"></head><body>accueil</body></html>');
  const env = path.join(dossier, '.env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nDossierSite=${dossier}\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(U + '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  const api = async (m, c, corps, jeton) => (await fetch(U + c, { method: m, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined })).json();
  const g = await api('POST', '/inscription', { commerce: { nom: 'Maquis <Chez> Awa', type: 'restaurant', pays: 'CI', ville: 'Abidjan', quartier: 'Cocody', telephone: '0712345961' }, gerant: { nom: 'Awa Test', telephone: '0712345962', motDePasse: 'Gerant482915' }, conditionsAcceptees: true });
  await api('POST', '/donnees', { elements: [
    { type: 'categories', id: 'c1', modifieLe: maintenant(), contenu: { id: 'c1', nom: 'Plats' } },
    { type: 'produits', id: 'p1', modifieLe: maintenant(), contenu: { id: 'p1', nom: 'Poulet braisé "maison"', prix: 3500, categorieId: 'c1', actif: true, enLigne: true, groupes: [] } },
    { type: 'produits', id: 'p2', modifieLe: maintenant(), contenu: { id: 'p2', nom: 'Alloco', prix: 1000, categorieId: 'c1', actif: true, enLigne: true, groupes: [] } },
  ] }, g.jeton);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'chez-awa', whatsapp: '0712345962', conditionsAcceptees: true }, g.jeton)).ok, true);
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('lien d’un produit : aperçu avec le nom, le prix et la boutique ; texte protégé', async () => {
  const r = await page('b=chez-awa&p=p1');
  assert.equal(r.statut, 200);
  assert.match(r.type, /text\/html/);
  const titre = meta(r.texte, 'og:title');
  assert.match(titre, /Poulet braisé &quot;maison&quot;|Poulet braisé "maison"/);
  assert.match(titre, /3\s?500/);
  assert.match(titre, /Maquis &lt;Chez&gt; Awa|Maquis <Chez> Awa/);
  assert.ok(!r.texte.includes('<Chez>'), 'le nom de la boutique est échappé');
  assert.match(meta(r.texte, 'og:url'), /\?b=chez-awa&(amp;)?p=p1$/);
  assert.match(meta(r.texte, 'robots'), /noindex/);
  assert.ok(r.texte.includes('<body>accueil</body>'), 'le reste de l’accueil est inchangé');
});

test('lien de la boutique : aperçu avec quelques articles et leurs prix, au lieu de l’accueil', async () => {
  const r = await page('b=chez-awa');
  const d = meta(r.texte, 'og:description');
  assert.match(d, /Poulet braisé/);
  assert.match(d, /Alloco/);
  assert.notEqual(meta(r.texte, 'og:title'), 'Accueil');
});

test('boutique inconnue ou produit inconnu : l’accueil ou l’aperçu de la boutique, jamais une erreur', async () => {
  const a = await page('b=nexiste-pas');
  assert.equal(a.statut, 200);
  assert.equal(meta(a.texte, 'og:title'), 'Accueil');
  const b = await page('b=chez-awa&p=zzz');
  assert.equal(b.statut, 200);
  assert.match(meta(b.texte, 'og:description'), /Alloco/, 'produit inconnu : aperçu de la boutique');
});
