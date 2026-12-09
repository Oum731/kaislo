// Serveur MCP en lecture seule (POST /api/mcp) : protocole, outils, résultats publics seulement.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-page-'));
const fichierEnv = path.join(dossier, '.env');
const fichierBase = path.join(dossier, 't.sqlite');
let serveur, gerant, autre;
const maintenant = () => new Date().toISOString();
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
const page = async (chemin) => { const r = await fetch(U + chemin); return { statut: r.status, type: r.headers.get('content-type'), texte: await r.text() }; };
const donneesLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1].replaceAll('<\\/', '</'))).flat();

async function creerCommerce(nom, tel, slug, { publique = true, articles = true } = {}) {
  const g = await api('POST', '/inscription', {
    commerce: { nom, type: 'epicerie', pays: 'CI', ville: 'Abidjan', quartier: 'Cocody', telephone: tel },
    gerant: { nom: 'Awa', telephone: tel.slice(0, -1) + '9', pin: '1234' }, conditionsAcceptees: true,
  });
  assert.equal(g.statut, 201, JSON.stringify(g));
  if (articles) {
    const r = await api('POST', '/donnees', { elements: [
      { type: 'categories', id: 'c1', modifieLe: maintenant(), contenu: { id: 'c1', nom: 'Épicerie' } },
      { type: 'produits', id: 'p1', modifieLe: maintenant(), contenu: { id: 'p1', nom: 'Riz <b>"parfumé"</b>', prix: 2500, categorieId: 'c1', actif: true, enLigne: true, groupes: [] } },
      { type: 'produits', id: 'p2', modifieLe: maintenant(), contenu: { id: 'p2', nom: 'Huile', prix: 1500, promo: 1200, categorieId: 'c1', actif: true, enLigne: true, groupes: [] } },
    ] }, g.jeton);
    assert.deepEqual(r.refuses, [], JSON.stringify(r));
  }
  const b = await api('POST', '/boutique', { actif: true, slug, whatsapp: tel.slice(0, -1) + '9', publique, conditionsAcceptees: true, description: 'Épicerie de quartier, livraison le jour même.' }, g.jeton);
  assert.equal(b.ok, true, JSON.stringify(b));
  return g;
}


const COQUE = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Kaislo — Boutiques et produits près de chez vous</title><meta name="description" content="Accueil"><meta name="robots" content="index, follow"><link rel="canonical" href="https://kaislo.com/"><meta property="og:title" content="Accueil"><meta property="og:description" content="Accueil"><meta property="og:url" content="https://kaislo.com/"></head><body><main>Accueil Kaislo</main></body></html>`;

async function commerce(nom, type, ville, tel, articles, { slug, publique = true, pays = 'MA' } = {}) {
  const g = await api('POST', '/inscription', {
    commerce: { nom, type, pays, ville, quartier: 'Maarif', telephone: tel },
    gerant: { nom: 'Awa', telephone: tel.slice(0, -1) + '9', pin: '1234' }, conditionsAcceptees: true,
  });
  assert.equal(g.statut, 201, JSON.stringify(g));
  if (articles.length) {
    const elements = [{ type: 'categories', id: 'c1', modifieLe: maintenant(), contenu: { id: 'c1', nom: 'Carte' } },
      ...articles.map(([id, nomArticle, prix, promo], i) => ({ type: 'produits', id, modifieLe: maintenant(), contenu: { id, nom: nomArticle, prix, ...(promo ? { promo } : {}), categorieId: 'c1', actif: true, enLigne: true, groupes: [] } }))];
    const r = await api('POST', '/donnees', { elements }, g.jeton);
    assert.deepEqual(r.refuses, [], JSON.stringify(r));
  }
  const b = await api('POST', '/boutique', { actif: true, slug, whatsapp: tel.slice(0, -1) + '9', publique, conditionsAcceptees: true }, g.jeton);
  assert.equal(b.ok, true, JSON.stringify(b));
  return g;
}

before(async () => {
  fs.writeFileSync(path.join(dossier, 'index.html'), COQUE);
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${fichierBase}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nDossierSite=${dossier}\nLivraisonActive=oui\nCompteClientObligatoire=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await attendre(100); }
  await commerce('Chez Mama Awa', 'restaurant', 'Casablanca', '0661480011', [['p1', 'Poulet braisé', 60], ['p2', 'Attiéké <b>"maison"</b>', 25], ['p3', 'Jus', 12]], { slug: 'chez-mama-awa' });
  await commerce('Épicerie Al Baraka', 'epicerie', 'Casablanca', '0661480021', [['p1', 'Poulet braisé (x5)', 70, 55], ['p2', 'Riz', 18]], { slug: 'epicerie-al-baraka' });
  await commerce('Café de Rabat', 'cafe', 'Rabat', '0661480031', [['p1', 'Thé à la menthe', 10]], { slug: 'cafe-de-rabat' });
  await commerce('Boutique Privée', 'epicerie', 'Casablanca', '0661480041', [['p1', 'Produit secret', 99]], { slug: 'boutique-privee', publique: false });
  await commerce('Sans Articles', 'epicerie', 'Casablanca', '0661480051', [], { slug: 'sans-articles' });
  await commerce('Chez Awa Abidjan', 'restaurant', 'Abidjan', '0712340061', [['p1', 'Poulet braisé', 3500]], { slug: 'chez-awa-abidjan', pays: 'CI' });
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });


const mcp = async (corps, extra = {}) => {
  const r = await fetch(U + '/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', ...extra }, body: typeof corps === 'string' ? corps : JSON.stringify(corps) });
  const texte = await r.text();
  return { statut: r.status, entetes: r.headers, json: texte ? JSON.parse(texte) : null };
};
const appeler = async (nom, args) => (await mcp({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: nom, arguments: args } })).json.result;

test('protocole : initialize, ping, notification sans réponse, liste des outils, méthode inconnue, JSON invalide, GET refusé', async () => {
  const i = await mcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });
  assert.equal(i.json.result.protocolVersion, '2025-06-18');
  assert.equal(i.json.result.serverInfo.name, 'kaislo');
  assert.deepEqual(i.json.result.capabilities, { tools: { listChanged: false } });
  assert.equal(i.entetes.get('access-control-allow-origin'), '*');
  assert.equal((await mcp({ jsonrpc: '2.0', method: 'notifications/initialized' })).statut, 202);
  assert.deepEqual((await mcp({ jsonrpc: '2.0', id: 2, method: 'ping' })).json.result, {});
  const l = (await mcp({ jsonrpc: '2.0', id: 3, method: 'tools/list' })).json.result.tools;
  assert.deepEqual(l.map((t) => t.name), ['rechercher_boutiques', 'rechercher_produits', 'infos_kaislo']);
  assert.ok(l.every((t) => t.annotations.readOnlyHint && t.inputSchema.type === 'object'));
  assert.equal((await mcp({ jsonrpc: '2.0', id: 4, method: 'nimporte/quoi' })).json.error.code, -32601);
  assert.equal((await mcp('pas du json')).statut, 400);
  const lot = await mcp([{ jsonrpc: '2.0', id: 5, method: 'ping' }, { jsonrpc: '2.0', id: 6, method: 'tools/list' }]);
  assert.equal(lot.json.length, 2);
  const get = await fetch(U + '/mcp');
  assert.equal(get.status, 405);
  assert.equal((await fetch(U + '/mcp', { method: 'OPTIONS' })).status, 204);
});

test('outils : boutiques d’une ville, produit avec prix, pays invalide, aucun détail privé', async () => {
  const b = await appeler('rechercher_boutiques', { pays: 'ma', ville: 'Casablanca' });
  const donnees = JSON.parse(b.content[0].text);
  assert.equal(donnees.villes[0].ville, 'Casablanca');
  assert.deepEqual(donnees.villes[0].boutiques.map((x) => x.nom).sort(), ['Chez Mama Awa', 'Épicerie Al Baraka']);
  assert.doesNotMatch(b.content[0].text, /Boutique Privée|Sans Articles|0661|slug|whatsapp/i);
  const p = JSON.parse((await appeler('rechercher_produits', { produit: 'poulet braisé', pays: 'MA' })).content[0].text);
  assert.deepEqual(p.villes[0].resultats[0].offres.map((o) => o.prix).sort((x, y) => x - y), [55, 60]);
  assert.match(p.villes[0].resultats[0].page, /\/decouvrir\/ma\/casablanca\/poulet-braise\/$/);
  assert.equal((await appeler('rechercher_produits', { produit: 'x', pays: 'MA' })).isError, true);
  assert.equal((await appeler('rechercher_boutiques', { pays: 'maroc' })).isError, true);
  assert.match((await appeler('rechercher_boutiques', { pays: 'FR' })).content[0].text, /Aucun résultat/);
  assert.match(JSON.parse((await appeler('infos_kaislo', {})).content[0].text).editeur, /Amorac/);
  assert.equal((await mcp({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'inconnu' } })).json.error.code, -32602);
});

test('la carte du serveur (public/.well-known/mcp/server-card.json) décrit les mêmes outils que le serveur', async () => {
  const carte = JSON.parse(fs.readFileSync('public/.well-known/mcp/server-card.json', 'utf8'));
  const outils = (await mcp({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).json.result.tools;
  assert.deepEqual(carte.tools, JSON.parse(JSON.stringify(outils)), 'régénérer la carte : voir api/lib/mcp.php (mcpOutils)');
  assert.equal(carte.transport.endpoint, 'https://kaislo.com/api/mcp');
  assert.equal(carte.serverInfo.name, 'kaislo');
  assert.equal(carte.authentication.required, false);
  for (const f of ['public/llms.txt', 'public/accueil.md']) assert.ok(fs.readFileSync(f, 'utf8').includes('https://kaislo.com/'), f);
  assert.ok(fs.readFileSync('public/llms.txt', 'utf8').includes('/.well-known/mcp/server-card.json'));
});
