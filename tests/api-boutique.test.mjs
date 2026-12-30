// Boutique en ligne : articles publiés, commande par WhatsApp, prix recalculés par le serveur, suivi des commandes.
// Lancer : npm test (PHP 8.1 ou plus doit être installé)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-boutique-'));
const fichierEnv = path.join(dossier, '.env');
let serveur, admin, gerant;

async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, {
    method: methode,
    headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
  });
  return { statut: r.status, ...(await r.json()) };
}



const maintenant = () => new Date().toISOString();
const el = (type, id, contenu) => ({ type, id, contenu, modifieLe: maintenant() });

before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await api('GET', '/sante')).ok) break; } catch { /* le serveur démarre */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  gerant = await api('POST', '/inscription', {
    commerce: { nom: 'Chez Awa Boutique', type: 'epicerie', pays: 'CI', ville: 'Abidjan', quartier: 'Cocody', telephone: '0712345601' },
    gerant: { nom: 'Awa', telephone: '0712345602', pin: '1234' }, conditionsAcceptees: true,
  });
  assert.equal(gerant.statut, 201, JSON.stringify(gerant));
  const r = await api('POST', '/donnees', { elements: [
    el('categories', 'c1', { id: 'c1', nom: 'Boissons' }),
    el('categories', 'c2', { id: 'c2', nom: 'Hors ligne' }),
    el('produits', 'p1', { id: 'p1', nom: 'Jus de bissap', prix: 1000, promo: null, prixAchat: 400, categorieId: 'c1', enLigne: true, image: 'img_abc', groupes: [
      { id: 'g1', nom: 'Taille', type: 'unique', obligatoire: true, options: [{ id: 'o1', nom: 'Petit', prix: 0 }, { id: 'o2', nom: 'Grand', prix: 500 }] },
      { id: 'g2', nom: 'Suppléments', type: 'multiple', obligatoire: false, options: [{ id: 'o3', nom: 'Glace', prix: 100 }] },
    ] }),
    el('produits', 'p2', { id: 'p2', nom: 'Eau 1,5 L', prix: 600, promo: 500, prixAchat: 200, categorieId: 'c1', enLigne: true, groupes: [] }),
    el('produits', 'p3', { id: 'p3', nom: 'Article privé', prix: 900, promo: null, categorieId: 'c2', enLigne: false, groupes: [] }),
    el('images', 'img_abc', { dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' }),
    el('images', 'img_secret', { dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' }),
  ] }, gerant.jeton);
  assert.deepEqual(r.refuses, [], JSON.stringify(r));
});

after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

const reglages = { actif: true, conditionsAcceptees: true, slug: 'chez-awa', whatsapp: '0712345603', description: 'Boissons fraîches', livraison: 'Livraison à Cocody' };

test('la boutique est introuvable tant qu\'elle n\'est pas activée, et réservée au gérant', async () => {
  assert.equal((await api('GET', '/public/boutique?b=chez-awa')).statut, 404);
  const l = await api('GET', '/boutique', null, gerant.jeton);
  assert.equal(l.boutique.actif, false);
  assert.equal(l.boutique.suggestion, 'chez-awa-boutique');
  assert.equal(l.boutique.articlesPublies, 2);
  assert.equal((await api('POST', '/boutique', { ...reglages, slug: 'AB' }, gerant.jeton)).statut, 400);
  assert.equal((await api('POST', '/boutique', { ...reglages, slug: 'admin' }, gerant.jeton)).statut, 400);
  assert.equal((await api('POST', '/boutique', { ...reglages, whatsapp: '12' }, gerant.jeton)).statut, 400);
  assert.equal((await api('POST', '/boutique', reglages)).statut, 401);
  // Activer la boutique demande d'accepter le rôle de Kaislo (outil, pas vendeur) ; la date est gardée ensuite
  const sansAccord = await api('POST', '/boutique', { ...reglages, conditionsAcceptees: false }, gerant.jeton);
  assert.equal(sansAccord.statut, 400);
  assert.match(sansAccord.erreur, /seul responsable/);
  assert.equal((await api('GET', '/boutique', null, gerant.jeton)).boutique.conditionsAcceptees, false);
  const ok = await api('POST', '/boutique', reglages, gerant.jeton);
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.match(ok.boutique.lien, /\/boutique\/chez-awa\/$/);
  assert.equal(ok.boutique.conditionsAcceptees, true);
  // Déjà accepté : pas besoin de recocher à chaque enregistrement
  assert.equal((await api('POST', '/boutique', { ...reglages, conditionsAcceptees: undefined }, gerant.jeton)).ok, true);
});

test('« Partager ma boutique » : la boutique s\'active d\'un geste avec l\'adresse proposée et le numéro du commerce, et le lien marche', async () => {
  const neuf = await api('POST', '/inscription', {
    commerce: { nom: 'Chez Koffi Partage', type: 'epicerie', pays: 'CI', ville: 'Abidjan', quartier: 'Cocody', telephone: '0712345690' },
    gerant: { nom: 'Koffi', telephone: '0712345691', pin: '1234' }, conditionsAcceptees: true,
  });
  assert.equal(neuf.statut, 201, JSON.stringify(neuf));
  const avant = await api('GET', '/boutique', null, neuf.jeton);
  assert.equal(avant.boutique.lien, '', 'pas de lien tant que la boutique n\'est pas activée');
  assert.equal(avant.boutique.suggestion, 'chez-koffi-partage');
  // Ce que fait la fenêtre : adresse proposée + numéro du commerce + conditions cochées
  const r = await api('POST', '/boutique', {
    actif: true, conditionsAcceptees: true, publique: true, chat: true, pro: false,
    slug: avant.boutique.suggestion, whatsapp: neuf.commerce.telephone, description: '', livraison: '',
  }, neuf.jeton);
  assert.equal(r.statut, 200, JSON.stringify(r));
  assert.equal(r.boutique.actif, true);
  assert.match(r.boutique.lien, /\/boutique\/chez-koffi-partage\/$/);
  // Le lien est celui que le commerçant partage : la boutique répond au public
  const pub = await api('GET', '/public/boutique?b=chez-koffi-partage');
  assert.equal(pub.statut, 200, JSON.stringify(pub));
  assert.equal(pub.boutique.nom, 'Chez Koffi Partage');
  // Sans cocher les conditions : refusé
  const autre = await api('POST', '/inscription', {
    commerce: { nom: 'Chez Yao Partage', type: 'epicerie', pays: 'CI', ville: 'Abidjan', quartier: 'Cocody', telephone: '0712345692' },
    gerant: { nom: 'Yao', telephone: '0712345693', pin: '1234' }, conditionsAcceptees: true,
  });
  const sans = await api('POST', '/boutique', { actif: true, conditionsAcceptees: false, slug: 'chez-yao-partage', whatsapp: autre.commerce.telephone }, autre.jeton);
  assert.equal(sans.statut, 400);
});

test('la vitrine ne montre que les articles publiés, sans prix d\'achat', async () => {
  const v = await api('GET', '/public/boutique?b=chez-awa');
  assert.equal(v.ok, true);
  assert.deepEqual(v.boutique.produits.map((p) => p.id).sort(), ['p1', 'p2']);
  assert.deepEqual(v.boutique.categories.map((c) => c.id), ['c1']);
  assert.equal(v.boutique.whatsapp, '2250712345603');
  assert.equal(JSON.stringify(v).includes('prixAchat'), false);
  assert.equal(v.boutique.produits.find((p) => p.id === 'p2').promo, 500);
  // Photos : seulement celles des articles publiés
  const photo = await fetch(`http://127.0.0.1:${PORT}/api/public/boutique-image?b=chez-awa&i=img_abc`);
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  assert.equal((await fetch(`http://127.0.0.1:${PORT}/api/public/boutique-image?b=chez-awa&i=img_secret`)).status, 404);
});

test('la commande est recalculée par le serveur et refuse les demandes incorrectes', async () => {
  const client = { nom: 'Koffi', telephone: '0701020304', adresse: 'Cocody Angré' };
  const base = { b: 'chez-awa', client, note: 'Sans sucre' };
  // Prix falsifié ignoré, option obligatoire, article non publié, honeypot
  assert.equal((await api('POST', '/public/commande', { ...base, lignes: [{ produitId: 'p1', quantite: 1, options: [] }] })).statut, 400);
  assert.equal((await api('POST', '/public/commande', { ...base, lignes: [{ produitId: 'p3', quantite: 1 }] })).statut, 400);
  assert.equal((await api('POST', '/public/commande', { ...base, lignes: [{ produitId: 'p2', quantite: 0 }] })).statut, 400);
  assert.equal((await api('POST', '/public/commande', { ...base, client: { nom: 'K', telephone: '12' }, lignes: [{ produitId: 'p2', quantite: 1 }] })).statut, 400);
  assert.equal((await api('POST', '/public/commande', { ...base, lignes: [] })).statut, 400);
  // Nom et adresse de livraison obligatoires
  assert.equal((await api('POST', '/public/commande', { ...base, client: { nom: 'Koffi', telephone: '0701020304' }, lignes: [{ produitId: 'p2', quantite: 1 }] })).statut, 400);
  assert.equal((await api('POST', '/public/commande', { ...base, client: { nom: 'Koffi', telephone: '0701020304', adresse: '  ' }, lignes: [{ produitId: 'p2', quantite: 1 }] })).statut, 400);
  assert.equal((await api('POST', '/public/commande', { ...base, client: { nom: '', telephone: '0701020304', adresse: 'Cocody' }, lignes: [{ produitId: 'p2', quantite: 1 }] })).statut, 400);
  assert.equal((await api('POST', '/public/commande', { ...base, b: 'inconnu', lignes: [{ produitId: 'p2', quantite: 1 }] })).statut, 404);
  const piege = await api('POST', '/public/commande', { ...base, site: 'robot', lignes: [{ produitId: 'p2', quantite: 1 }] });
  assert.equal(piege.ok, true);
  assert.equal(piege.commande, undefined);
  // Commande valide : 2 × (Jus grand + glace = 1000 + 500 + 100) + 3 × eau promo 500
  const r = await api('POST', '/public/commande', { ...base, lignes: [
    { produitId: 'p1', quantite: 2, options: ['o2', 'o3'], prixUnitaire: 1 }, { produitId: 'p2', quantite: 3, total: 1 },
  ] });
  assert.equal(r.statut, 201, JSON.stringify(r));
  assert.equal(r.commande.numero, 1);
  assert.equal(r.commande.total, 2 * 1600 + 3 * 500);
  assert.equal(r.commande.whatsapp, '2250712345603');
  assert.deepEqual(r.commande.lignes[0].options, ['Grand', 'Glace']);
  assert.deepEqual(r.commande.lignes[0].optionIds, ['o2', 'o3']);
  // Photo de l'article : adresse publique de l'image (jamais pour un article sans photo)
  assert.match(r.commande.lignes[0].photo, /\/api\/public\/boutique-image\?b=chez-awa&i=img_abc$/);
  assert.equal(r.commande.lignes[1].photo, null);
  const r2 = await api('POST', '/public/commande', { ...base, lignes: [{ produitId: 'p2', quantite: 1 }] });
  assert.equal(r2.commande.numero, 2);
});

test('le commerçant voit les commandes et change leur statut', async () => {
  const l = await api('GET', '/commandes-en-ligne', null, gerant.jeton);
  assert.equal(l.nouvelles, 2);
  assert.equal(l.commandes.length, 2);
  assert.equal(l.commandes[0].numero, 2);
  assert.equal(l.commandes[1].client.nom, 'Koffi');
  const id = l.commandes[1].id;
  assert.equal((await api('POST', '/commandes-en-ligne', { id, statut: 'bizarre' }, gerant.jeton)).statut, 400);
  const m = await api('POST', '/commandes-en-ligne', { id, statut: 'confirmee' }, gerant.jeton);
  assert.equal(m.commande.statut, 'confirmee');
  assert.equal((await api('GET', '/commandes-en-ligne', null, gerant.jeton)).nouvelles, 1);
  assert.equal((await api('GET', '/commandes-en-ligne')).statut, 401);
});

test('l\'annuaire des boutiques montre les boutiques actives et publiques, sans numéro WhatsApp', async () => {
  // Un visiteur ne voit que les boutiques de son pays : choisi (?pays=), sinon déduit de l'adresse IP (en-tête du serveur ou du CDN)
  assert.equal((await api('GET', '/public/boutiques')).boutiques.length, 0); // pays inconnu : rien à montrer
  const sansPays = await api('GET', '/public/boutiques');
  assert.equal(sansPays.pays, null);
  assert.deepEqual(sansPays.paysDisponibles, { CI: 1 }); // sert à proposer le choix du pays
  assert.equal((await api('GET', '/public/boutiques?pays=MA')).boutiques.length, 0);
  assert.equal((await api('GET', '/public/boutiques?pays=ma')).pays, 'MA');
  const parEntete = await (await fetch(`http://127.0.0.1:${PORT}/api/public/boutiques`, { headers: { 'CF-IPCountry': 'CI' } })).json();
  assert.equal(parEntete.pays, 'CI');
  assert.equal(parEntete.boutiques.length, 1);
  const autreEntete = await (await fetch(`http://127.0.0.1:${PORT}/api/public/boutiques`, { headers: { 'CF-IPCountry': 'MA' } })).json();
  assert.equal(autreEntete.boutiques.length, 0);
  // Le pays choisi l'emporte sur l'adresse IP
  const choisi = await (await fetch(`http://127.0.0.1:${PORT}/api/public/boutiques?pays=CI`, { headers: { 'CF-IPCountry': 'MA' } })).json();
  assert.equal(choisi.boutiques.length, 1);
  const a = await api('GET', '/public/boutiques?pays=CI');
  assert.equal(a.ok, true);
  assert.equal(a.boutiques.length, 1);
  const b = a.boutiques[0];
  assert.equal(b.slug, 'chez-awa');
  assert.equal(b.nom, 'Chez Awa Boutique');
  assert.equal(b.type, 'epicerie');
  assert.equal(b.pays, 'CI');
  assert.equal(b.nbArticles, 2);
  // Exemples : l'article avec photo d'abord, sans prix d'achat ni numéro
  assert.equal(b.exemples[0].nom, 'Jus de bissap');
  assert.equal(b.exemples[0].image, 'img_abc');
  assert.equal(JSON.stringify(a).includes('prixAchat'), false);
  assert.equal(JSON.stringify(a).includes('2250712345603'), false);
  assert.equal(JSON.stringify(a).includes('0712345603'), false);
  // La boutique peut refuser d'y figurer, tout en restant ouverte à ceux qui ont son lien
  assert.equal((await api('POST', '/boutique', { ...reglages, publique: false }, gerant.jeton)).boutique.publique, false);
  assert.equal((await api('GET', '/public/boutiques?pays=CI')).boutiques.length, 0);
  assert.equal((await api('GET', '/public/boutique?b=chez-awa')).ok, true);
  assert.equal((await api('POST', '/boutique', { ...reglages, publique: true }, gerant.jeton)).boutique.publique, true);
  assert.equal((await api('GET', '/public/boutiques?pays=CI')).boutiques.length, 1);
});

test('une boutique désactivée ou une adresse déjà prise sont refusées', async () => {
  const autre = await api('POST', '/inscription', {
    commerce: { nom: 'Autre commerce', type: 'epicerie', pays: 'CI', ville: 'Abidjan', quartier: 'Marcory', telephone: '0712345611' },
    gerant: { nom: 'Moussa', telephone: '0712345612', pin: '1234' }, conditionsAcceptees: true,
  });
  assert.equal((await api('POST', '/boutique', { ...reglages, whatsapp: '0712345613' }, autre.jeton)).statut, 409);
  assert.equal((await api('POST', '/boutique', { ...reglages, actif: false }, gerant.jeton)).ok, true);
  assert.equal((await api('GET', '/public/boutique?b=chez-awa')).statut, 404);
  assert.equal((await api('GET', '/public/boutiques?pays=CI')).boutiques.length, 0);
  assert.equal((await api('POST', '/public/commande', { b: 'chez-awa', client: { nom: 'K', telephone: '0701020304' }, lignes: [{ produitId: 'p2', quantite: 1 }] })).statut, 404);
});

test('présentation et livraison : retours à la ligne gardés, majuscule après le point, texte long accepté', async () => {
  const longue = 'boissons fraîches. jus naturels\nlivraison le soir. ' + 'x'.repeat(400);
  assert.equal((await api('POST', '/boutique', { ...reglages, description: longue, livraison: 'cocody. marcory' }, gerant.jeton)).ok, true);
  const b = (await api('GET', '/public/boutique?b=chez-awa')).boutique;
  assert.ok(b.description.startsWith('Boissons fraîches. Jus naturels\nLivraison le soir. '));
  assert.equal(b.livraison, 'Cocody. Marcory');
  assert.equal((await api('POST', '/boutique', { ...reglages, description: 'y'.repeat(601) }, gerant.jeton)).statut, 400);
});

test('moyens de paiement du commerçant : nettoyés, montrés aux clients, liens https seulement, retirables', async () => {
  const moyens = [
    { type: 'mobile', operateur: 'Wave', numero: '0712345603', titulaire: 'Awa Traoré' },
    { type: 'lien', operateur: 'Wave', lien: 'https://pay.wave.com/m/abc' },
    { type: 'lien', lien: 'javascript:alert(1)' },
    { type: 'mobile', operateur: 'Orange Money' },
    { type: 'banque', operateur: 'Banque X', numero: 'CI93 0000 1111 2222' },
  ];
  const r = await api('POST', '/boutique', { ...reglages, moyensPaiement: moyens }, gerant.jeton);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.boutique.moyensPaiement.map((m) => [m.type, m.numero, m.lien]), [['mobile', '0712345603', ''], ['lien', '', 'https://pay.wave.com/m/abc'], ['banque', 'CI93 0000 1111 2222', '']], 'lien dangereux et moyen vide écartés');
  const pub = (await api('GET', '/public/boutique?b=chez-awa')).boutique;
  assert.equal(pub.moyensPaiement.length, 3);
  assert.equal(pub.moyensPaiement[0].titulaire, 'Awa Traoré');
  assert.equal((await api('POST', '/boutique', { ...reglages, moyensPaiement: Array.from({ length: 9 }, (_, i) => ({ type: 'mobile', numero: '07' + i })) }, gerant.jeton)).boutique.moyensPaiement.length, 5, 'cinq au plus');
  // Un enregistrement qui n'en parle pas les garde ; une liste vide les retire
  assert.equal((await api('POST', '/boutique', reglages, gerant.jeton)).boutique.moyensPaiement.length, 5);
  assert.equal((await api('POST', '/boutique', { ...reglages, moyensPaiement: [] }, gerant.jeton)).boutique.moyensPaiement.length, 0);
  assert.equal((await api('GET', '/public/boutique?b=chez-awa')).boutique.moyensPaiement.length, 0);
});
