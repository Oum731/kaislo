// Pages « Découvrir » pour Google : pays, ville, produit ou plat, et plan du site. DossierSite : dossier de la page d'accueil statique ; ici une page d'essai.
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

test('page ville : titre, description, adresse canonique, boutiques et produits ; aucune adresse de boutique', async () => {
  const r = await page('/page-decouvrir?p=ma&v=casablanca');
  assert.equal(r.statut, 200);
  assert.match(r.texte, /<title>Boutiques, restaurants et produits à Casablanca \| Kaislo<\/title>/);
  assert.match(r.texte, /<link rel="canonical" href="https:\/\/kaislo\.com\/decouvrir\/ma\/casablanca\/">/);
  assert.match(r.texte, /<h1>Boutiques, restaurants et produits à Casablanca<\/h1>/);
  assert.match(r.texte, /Chez Mama Awa/);
  assert.match(r.texte, /Épicerie Al Baraka/);
  assert.doesNotMatch(r.texte, /Boutique Privée|Sans Articles|Café de Rabat|Produit secret/, 'ni privée, ni sans article, ni autre ville');
  assert.match(r.texte, /\/decouvrir\/ma\/casablanca\/poulet-braise\//);
  assert.doesNotMatch(r.texte, /chez-mama-awa|epicerie-al-baraka/, 'pas de lien propre à chaque boutique');
  assert.match(r.texte, /<main>Accueil Kaislo<\/main>/, 'la page d’accueil reste la base');
  const ld = donneesLd(r.texte);
  assert.equal(ld.find((x) => x['@type'] === 'ItemList').itemListElement.length, 2);
  assert.equal(ld.find((x) => x['@type'] === 'BreadcrumbList').itemListElement.length, 3);
});

test('page produit : prix de chaque boutique, fourchette, données structurées Product', async () => {
  const r = await page('/page-decouvrir?p=ma&v=casablanca&a=poulet-braise');
  assert.equal(r.statut, 200);
  assert.match(r.texte, /<title>Poulet braisé à Casablanca : prix et boutiques \| Kaislo<\/title>/);
  assert.match(r.texte, /2 boutiques à Casablanca proposent/);
  assert.match(r.texte, /Prix de 55,00 MAD à 60,00 MAD/);
  const produit = donneesLd(r.texte).find((x) => x['@type'] === 'Product');
  assert.equal(produit.offers['@type'], 'AggregateOffer');
  assert.equal(produit.offers.lowPrice, '55');
  assert.equal(produit.offers.highPrice, '60');
  assert.equal(produit.offers.offerCount, 2);
  assert.equal(produit.offers.priceCurrency, 'MAD');
  assert.match(r.texte, /<link rel="canonical" href="https:\/\/kaislo\.com\/decouvrir\/ma\/casablanca\/poulet-braise\/">/);
});

test('un nom d’article avec du HTML est protégé ; page pays ; les autres pays et villes restent séparés', async () => {
  const ville = await page('/page-decouvrir?p=ma&v=casablanca');
  assert.doesNotMatch(ville.texte, /<b>"maison"<\/b>/);
  assert.match(ville.texte, /Attiéké &lt;b&gt;/);
  const pays = await page('/page-decouvrir?p=ma');
  assert.equal(pays.statut, 200);
  assert.match(pays.texte, /Casablanca \(2 boutiques\)/);
  assert.match(pays.texte, /Rabat \(1 boutique\)/);
  assert.doesNotMatch(pays.texte, /Abidjan/);
  const ci = await page('/page-decouvrir?p=ci&v=abidjan&a=poulet-braise');
  assert.match(ci.texte, /1 boutique à Abidjan propose/);
  assert.match(ci.texte, /3 500 FCFA/);
  assert.equal(donneesLd(ci.texte).find((x) => x['@type'] === 'Product').offers.priceCurrency, 'XOF');
});

test('pages vides : 404 pour Google (pays sans boutique, ville inconnue, produit absent, boutique privée) mais la page d’accueil s’affiche', async () => {
  for (const q of ['p=fr', 'p=ma&v=marrakech', 'p=ma&v=rabat&a=poulet-braise', 'p=ma&v=casablanca&a=produit-secret', 'p=ma&v=casablanca&a=riz-x'] /* « riz-x » n'existe pas */) {
    const r = await page('/page-decouvrir?' + q);
    assert.equal(r.statut, 404, q);
    assert.match(r.texte, /Accueil Kaislo/, q);
  }
});

test('plan du site : pays, villes et produits qui ont du contenu, rien de privé', async () => {
  const r = await fetch(U + '/plan-decouvrir');
  const xml = await r.text();
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /xml/);
  for (const u of ['/decouvrir/ma/', '/decouvrir/ma/casablanca/', '/decouvrir/ma/casablanca/poulet-braise/', '/decouvrir/ma/rabat/', '/decouvrir/ma/rabat/the-a-la-menthe/', '/decouvrir/ci/abidjan/']) assert.ok(xml.includes('https://kaislo.com' + u), u);
  assert.doesNotMatch(xml, /secret|sans-articles|boutique-privee|chez-mama-awa/);
  assert.match(xml, /<loc>https:\/\/kaislo\.com\/<\/loc>/, 'l’accueil figure toujours (Google refuse un plan vide)');
  assert.match(xml, /<loc>https:\/\/kaislo\.com\/decouvrir\/ma\/casablanca\/<\/loc><lastmod>\d{4}-\d\d-\d\d<\/lastmod>/, 'chaque page a la date du dernier changement d’un article');
});

test('page catégorie : « épiceries à Casablanca » (titre sans marque en tête, FAQ, liste typée) ; 404 si la catégorie est vide ou inconnue ; dans le plan du site', async () => {
  const r = await page('/page-decouvrir?p=ma&v=casablanca&c=epiceries-boulangeries');
  assert.equal(r.statut, 200);
  assert.match(r.texte, /<title>Épiceries et boulangeries à Casablanca : produits, prix et livraison \| Kaislo<\/title>/);
  assert.match(r.texte, /<link rel="canonical" href="https:\/\/kaislo\.com\/decouvrir\/ma\/casablanca\/categorie\/epiceries-boulangeries\/">/);
  assert.match(r.texte, /<h1>Épiceries et boulangeries à Casablanca<\/h1>/);
  const ld = donneesLd(r.texte);
  assert.equal(ld.find((x) => x['@type'] === 'ItemList').itemListElement[0].item['@type'], 'GroceryStore');
  assert.equal(ld.find((x) => x['@type'] === 'FAQPage').mainEntity.length, 2);
  assert.equal(ld.find((x) => x['@type'] === 'BreadcrumbList').itemListElement.length, 4);
  assert.doesNotMatch(r.texte, /chez-mama-awa|epicerie-al-baraka/, 'toujours pas de lien propre à une boutique');
  assert.equal((await page('/page-decouvrir?p=ma&v=casablanca&c=librairie-papeterie')).statut, 404, 'aucune librairie');
  assert.equal((await page('/page-decouvrir?p=ma&v=casablanca&c=inconnue')).statut, 404);
  // La page de la ville renvoie vers ses catégories
  assert.match((await page('/page-decouvrir?p=ma&v=casablanca')).texte, /\/decouvrir\/ma\/casablanca\/categorie\/epiceries-boulangeries\//);
  assert.match((await page('/plan-decouvrir')).texte, /\/decouvrir\/ma\/casablanca\/categorie\/epiceries-boulangeries\//);
});
