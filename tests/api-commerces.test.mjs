// Tests de l'API PHP : un gérant avec plusieurs commerces (séparation des données, changement, ajout),
// détection d'une activité mal déclarée, consultation des produits sans chiffres, paiement groupé.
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
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-commerces-'));
const fichierBase = path.join(dossier, 'test.sqlite');
const fichierEnv = path.join(dossier, '.env');
let serveur, admin, epicerie, resto;

async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, {
    method: methode,
    headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
  });
  return { statut: r.status, ...(await r.json()) };
}
const maintenant = () => new Date().toISOString();
const element = (type, id, contenu) => ({ type, id, contenu, modifieLe: maintenant() });
const produit = (id, nom, extra = {}) => element('produits', id, { id, nom, categorieId: 'c1', prix: 1000, prixAchat: 600, stock: 10, unite: 'pièce', groupes: [], ...extra });

before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${fichierBase}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await api('GET', '/sante')).ok) break; } catch { /* le serveur démarre */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  const ins = await api('POST', '/inscription', {
    commerce: { nom: 'Épicerie Awa', type: 'epicerie', pays: 'CI', ville: 'Abidjan', quartier: 'Cocody', telephone: '0712345701' },
    gerant: { nom: 'Awa Koné', telephone: '0712345702', pin: '1234' }, conditionsAcceptees: true,
  });
  assert.equal(ins.ok, true, JSON.stringify(ins));
  epicerie = ins;
  const install = await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' });
  assert.equal(install.ok, true, JSON.stringify(install));
  admin = install.jeton;
});

after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('ajouter un commerce : le code PIN est redemandé, puis le second commerce apparaît avec son propre abonnement', async () => {
  const corps = { commerce: { nom: 'Chez Awa Maquis', type: 'maquis', ville: 'Abidjan', quartier: 'Cocody' }, conditionsAcceptees: true };
  assert.equal((await api('POST', '/ajouter-commerce', { ...corps, pin: '0000' }, epicerie.jeton)).statut, 401);
  assert.equal((await api('POST', '/ajouter-commerce', { ...corps, pin: '1234', conditionsAcceptees: false }, epicerie.jeton)).statut, 400);
  await new Promise((r) => setTimeout(r, 1100)); // les dates ont une précision d'une seconde : le 2e commerce doit être créé après le 1er
  resto = await api('POST', '/ajouter-commerce', { ...corps, pin: '1234' }, epicerie.jeton);
  assert.equal(resto.statut, 201, JSON.stringify(resto));
  assert.equal(resto.commerce.type, 'maquis');
  assert.notEqual(resto.commerce.id, epicerie.commerce.id);
  const liste = await api('GET', '/mes-commerces', null, resto.jeton);
  assert.equal(liste.commerces.length, 2);
  assert.equal(liste.courant, resto.commerce.id);
  const e = liste.commerces.find((c) => c.type === 'epicerie');
  const m = liste.commerces.find((c) => c.type === 'maquis');
  assert.equal(e.tarif.formule, 'epicerie');
  assert.equal(m.tarif.formule, 'maquis');
  // Total à payer = somme des deux abonnements (chacun au tarif de son métier)
  assert.equal(liste.totaux.FCFA, e.tarif.parMois + m.tarif.parMois);
  // Le 2e commerce du gérant a 10 % de remise (le 1er n'en a pas)
  assert.equal(e.tarif.remiseMulti, 0);
  assert.equal(m.tarif.remiseMulti, 10);
  assert.ok(Math.abs(m.tarif.parMois - m.tarif.parMoisSansRemiseMulti * 0.9) <= 100, JSON.stringify(m.tarif));
});

test('les données de chaque commerce restent séparées', async () => {
  const v = (id) => element('ventes', id, { id, date: maintenant(), total: 5000, lignes: [], vendeurId: 'x', paiement: 'Espèces' });
  assert.equal((await api('POST', '/donnees', { elements: [produit('p-epic', 'Huile')] }, epicerie.jeton)).ok, true);
  assert.equal((await api('POST', '/donnees', { elements: [produit('p-maq', 'Poulet braisé', { unite: 'portion' }), v('v-maq')] }, resto.jeton)).ok, true);
  const donneesEpicerie = await api('GET', '/donnees', null, epicerie.jeton);
  const ids = (d) => (d.elements || []).map((x) => x.id);
  assert.ok(ids(donneesEpicerie).includes('p-epic'));
  assert.ok(!ids(donneesEpicerie).includes('p-maq') && !ids(donneesEpicerie).includes('v-maq'));
});

test('la connexion ouvre le dernier commerce utilisé, et le gérant change de commerce sans ressaisir son code', async () => {
  const conn = await api('POST', '/connexion', { telephone: '0712345702', pays: 'CI', pin: '1234' });
  assert.equal(conn.ok, true, JSON.stringify(conn));
  assert.equal(conn.commerces.length, 2);
  const autre = await api('POST', '/changer-commerce', { commerceId: epicerie.commerce.id }, resto.jeton);
  assert.equal(autre.ok, true, JSON.stringify(autre));
  assert.equal(autre.commerce.id, epicerie.commerce.id);
  assert.equal((await api('GET', '/moi', null, autre.jeton)).commerce.id, epicerie.commerce.id);
  assert.equal((await api('POST', '/changer-commerce', { commerceId: 'com_inconnu' }, resto.jeton)).statut, 404);
});

test('un vendeur ne peut ni ajouter ni changer de commerce, et ne peut pas prendre le numéro d’un gérant', async () => {
  const cree = await api('POST', '/utilisateurs', { nom: 'Vendeur', telephone: '0712345703', motDePasse: 'Vendeur5678x', actif: true }, epicerie.jeton);
  assert.equal(cree.ok, true, JSON.stringify(cree));
  const conn = await api('POST', '/connexion', { telephone: '0712345703', pays: 'CI', motDePasse: 'Vendeur5678x' });
  assert.equal(conn.commerces.length, 0);
  assert.equal((await api('POST', '/ajouter-commerce', { commerce: { nom: 'X', type: 'epicerie', ville: 'Abidjan', quartier: 'Cocody' }, motDePasse: 'Vendeur5678x', conditionsAcceptees: true }, conn.jeton)).statut, 403);
  assert.equal((await api('POST', '/changer-commerce', { commerceId: resto.commerce.id }, conn.jeton)).statut, 403);
  // Le numéro du gérant est déjà pris dans les deux commerces : refusé pour un vendeur
  assert.equal((await api('POST', '/utilisateurs', { nom: 'Autre', telephone: '0712345702', motDePasse: 'Vendeur9999x', actif: true }, resto.jeton)).statut, 409);
  // Une autre personne ne peut pas s'inscrire avec le numéro d'un gérant
  const ins = await api('POST', '/inscription', { commerce: { nom: 'Intrus', type: 'epicerie', pays: 'CI', ville: 'Abidjan', quartier: 'Cocody', telephone: '0712345799' }, gerant: { nom: 'Intrus', telephone: '0712345702', pin: '1111' }, conditionsAcceptees: true });
  assert.equal(ins.statut, 409);
});

test('le numéro d’un commerce qui appartient à quelqu’un d’autre est refusé', async () => {
  const autreGerant = await api('POST', '/inscription', { commerce: { nom: 'Chez Moussa', type: 'boutique', pays: 'CI', ville: 'Abidjan', quartier: 'Cocody', telephone: '0712345710' }, gerant: { nom: 'Moussa', telephone: '0712345711', pin: '2222' }, conditionsAcceptees: true });
  assert.equal(autreGerant.ok, true);
  const r = await api('POST', '/ajouter-commerce', { commerce: { nom: 'Pirate', type: 'epicerie', ville: 'Abidjan', quartier: 'Cocody', telephone: '0712345710' }, pin: '1234', conditionsAcceptees: true }, epicerie.jeton);
  assert.equal(r.statut, 409);
});

test('une épicerie qui vend des plats à la portion est signalée, une vraie épicerie non', async () => {
  const plats = ['Attiéké poisson', 'Riz sauce', 'Foutou', 'Poulet braisé', 'Garba', 'Alloco'].map((nom, i) => produit('plat' + i, nom, { unite: 'portion', groupes: [{ id: 'g', nom: 'Accompagnement', obligatoire: true, options: [{ id: 'o', nom: 'Alloco', prix: 0 }] }] }));
  const faux = await api('POST', '/inscription', { commerce: { nom: 'Fausse Boutique', type: 'boutique', pays: 'CI', ville: 'Abidjan', quartier: 'Cocody', telephone: '0712345720' }, gerant: { nom: 'Faux', telephone: '0712345721', pin: '3333' }, conditionsAcceptees: true });
  assert.equal((await api('POST', '/donnees', { elements: plats }, faux.jeton)).ok, true);
  const vraie = ['Huile', 'Riz', 'Sucre', 'Lait', 'Savon'].map((nom, i) => produit('e' + i, nom));
  assert.equal((await api('POST', '/donnees', { elements: vraie }, epicerie.jeton)).ok, true);
  const liste = (await api('GET', '/admin/commerces', null, admin)).commerces;
  const parNom = Object.fromEntries(liste.map((c) => [c.commerce.nom, c]));
  const s = parNom['Fausse Boutique'].signaux;
  assert.equal(s.length, 1, JSON.stringify(s));
  assert.equal(s[0].code, 'restauration');
  assert.equal(s[0].formuleSuggeree.id, 'maquis');
  assert.ok(s[0].ecartParMois > 0);
  assert.deepEqual(parNom['Épicerie Awa'].signaux, []);
  // Le maquis du même gérant n'est pas signalé (activité déclarée = activité réelle) et les deux commerces sont reliés
  assert.deepEqual(parNom['Chez Awa Maquis'].signaux, []);
  assert.deepEqual(parNom['Épicerie Awa'].autresCommerces.map((c) => c.nom), ['Chez Awa Maquis']);
});

test('l’équipe tranche un signal : mettre à jour l’activité ou l’ignorer', async () => {
  const plats = ['Attiéké poisson', 'Riz sauce', 'Foutou', 'Poulet braisé', 'Garba', 'Alloco'].map((nom, i) => produit('dec' + i, nom, { unite: 'portion', groupes: [{ id: 'g', nom: 'Accompagnement', obligatoire: true, options: [{ id: 'o', nom: 'Alloco', prix: 0 }] }] }));
  const fausse = async (nom, tel, telGerant) => {
    const r = await api('POST', '/inscription', { commerce: { nom, type: 'boutique', pays: 'CI', ville: 'Abidjan', quartier: 'Cocody', telephone: tel }, gerant: { nom, telephone: telGerant, pin: '3333' }, conditionsAcceptees: true });
    assert.equal((await api('POST', '/donnees', { elements: plats }, r.jeton)).ok, true);
    return r.commerce.id;
  };
  const trouver = async (id) => (await api('GET', '/admin/commerces', null, admin)).commerces.find((c) => c.id === id);
  const aMettreAJour = await fausse('Doute Un', '0712345730', '0712345731');
  const aIgnorer = await fausse('Doute Deux', '0712345732', '0712345733');
  assert.equal((await trouver(aMettreAJour)).signaux.length, 1);
  const maj = await api('POST', '/admin/commerce', { id: aMettreAJour, action: 'activite', formule: 'maquis' }, admin);
  assert.equal(maj.ok, true, JSON.stringify(maj));
  const apres = await trouver(aMettreAJour);
  assert.equal(apres.commerce.type, 'maquis');
  assert.deepEqual(apres.signaux, []);
  assert.equal((await api('POST', '/admin/commerce', { id: aMettreAJour, action: 'activite', formule: 'inconnue' }, admin)).statut, 400);
  const ign = await api('POST', '/admin/commerce', { id: aIgnorer, action: 'signal-ignorer' }, admin);
  assert.equal(ign.ok, true, JSON.stringify(ign));
  const reste = await trouver(aIgnorer);
  assert.deepEqual(reste.signaux, []);
  assert.equal(reste.commerce.type, 'boutique');
});

test('l’équipe voit les produits d’un commerce sans aucun chiffre, et la consultation est notée', async () => {
  const r = await api('GET', '/admin/catalogue?commerceId=' + resto.commerce.id, null, admin);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.produits.map((p) => p.nom), ['Poulet braisé']);
  // L'identifiant du commerce est aléatoire et peut contenir « 600 » par hasard : on le retire avant de chercher les chiffres
  const texte = JSON.stringify({ ...r, commerce: { nom: r.commerce.nom, type: r.commerce.type } });
  for (const interdit of ['prix', 'prixAchat', 'stock', 'total', '5000', '1000', '600']) assert.ok(!texte.includes(interdit), `« ${interdit} » ne doit pas apparaître : ${texte}`);
  const notees = Number(execFileSync('php', ['-r', `$p = new PDO('sqlite:${fichierBase}'); echo $p->query("SELECT COUNT(*) FROM journal WHERE action = 'amorac-catalogue' AND commerce_id = '${resto.commerce.id}'")->fetchColumn();`]).toString());
  assert.equal(notees, 1);
  assert.equal((await api('GET', '/admin/catalogue?commerceId=com_inconnu', null, admin)).statut, 404);
  assert.equal((await api('GET', '/admin/catalogue?commerceId=' + resto.commerce.id)).statut, 401);
});

test('paiement groupé : un seul paiement pour tous les commerces du même gérant, pas pour des gérants différents', async () => {
  const montant = (id) => ({ commerceId: id, montant: 9000, mois: 1 });
  const ok = await api('POST', '/admin/paiement-groupe', { lignes: [{ ...montant(epicerie.commerce.id) }, { commerceId: resto.commerce.id, montant: 10000, mois: 1 }], moyen: 'Wave', note: 'Virement groupé' }, admin);
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(ok.commerces.length, 2);
  for (const c of ok.commerces) {
    assert.equal(c.commerce.abonnement.statut, 'actif');
    assert.equal(c.commerce.abonnement.paiements.at(-1).moyen, 'Wave');
  }
  const liste = (await api('GET', '/admin/commerces', null, admin)).commerces;
  const moussa = liste.find((c) => c.commerce.nom === 'Chez Moussa');
  const melange = await api('POST', '/admin/paiement-groupe', { lignes: [montant(epicerie.commerce.id), montant(moussa.id)], moyen: 'Wave' }, admin);
  assert.equal(melange.statut, 400);
  // Rien n'a été enregistré pour le gérant refusé
  const apres = (await api('GET', '/admin/commerces', null, admin)).commerces.find((c) => c.commerce.nom === 'Chez Moussa');
  assert.equal(apres.commerce.abonnement.paiements.length, 0);
});

test('avis : un gérant donne son avis, rien n’est public avant validation, le support peut modérer', async () => {
  const vide = await api('GET', '/avis');
  assert.equal(vide.nombre, 0);
  assert.equal(vide.moyenne, null);
  // Conditions de l'envoi
  assert.equal((await api('POST', '/avis', { note: 5, texte: 'Très bien, vraiment.', autorisation: true })).statut, 401);
  assert.equal((await api('POST', '/avis', { note: 0, texte: 'x'.repeat(30), autorisation: true }, epicerie.jeton)).statut, 400);
  assert.equal((await api('POST', '/avis', { note: 5, texte: 'trop court', autorisation: true }, epicerie.jeton)).statut, 400);
  assert.equal((await api('POST', '/avis', { note: 5, texte: 'x'.repeat(30), autorisation: false }, epicerie.jeton)).statut, 400);
  const texte = 'Je suis mes ventes et mon stock depuis mon téléphone, même quand le réseau coupe.';
  assert.equal((await api('POST', '/avis', { note: 5, texte, autorisation: true }, epicerie.jeton)).statut, 201);
  const mon = await api('GET', '/mon-avis', null, epicerie.jeton);
  assert.equal(mon.avis.statut, 'attente');
  // Rien de public tant que l'équipe n'a pas validé
  assert.equal((await api('GET', '/avis')).nombre, 0);
  // Modification : un seul avis par commerce, qui repart en validation
  assert.equal((await api('POST', '/avis', { note: 4, texte, autorisation: true }, epicerie.jeton)).statut, 201);
  const liste = await api('GET', '/admin/avis', null, admin);
  assert.equal(liste.avis.length, 1);
  assert.equal(liste.enAttente, 1);
  assert.equal(liste.avis[0].nom, 'Awa K.');
  assert.equal(liste.avis[0].note, 4);
  // Validation par l'équipe
  assert.equal((await api('POST', '/admin/avis', { id: liste.avis[0].id, action: 'publier' }, admin)).ok, true);
  const publics = await api('GET', '/avis');
  assert.equal(publics.nombre, 1);
  assert.equal(publics.moyenne, 4);
  assert.equal(publics.avis[0].nom, 'Awa K.');
  assert.equal(publics.avis[0].texte, texte);
  assert.equal(JSON.stringify(publics).includes('0712345702'), false, 'le numéro ne doit jamais apparaître');
  // Traduction anglaise saisie par l'équipe : servie avec l'avis, texte d'origine inchangé
  assert.equal(publics.avis[0].texteEn, '[EN] ' + texte, 'traduction automatique à la publication (mode essai)');
  assert.equal((await api('POST', '/admin/avis', { id: liste.avis[0].id, action: 'traduire', texteEn: 'Very good, really.' }, admin)).ok, true);
  const publicsEn = await api('GET', '/avis');
  assert.equal(publicsEn.avis[0].texteEn, 'Very good, really.');
  assert.equal(publicsEn.avis[0].texte, texte);
  // Refus : l'avis disparaît du site
  await api('POST', '/admin/avis', { id: liste.avis[0].id, action: 'refuser' }, admin);
  assert.equal((await api('GET', '/avis')).nombre, 0);
  // Un vendeur ne peut pas donner l'avis du commerce
  const v = await api('POST', '/utilisateurs', { nom: 'Vendeur', telephone: '0712345799', motDePasse: 'Vendeur5555x', role: 'vendeur' }, epicerie.jeton);
  if (v.ok) {
    const cx = await api('POST', '/connexion', { telephone: '0712345799', motDePasse: 'Vendeur5555x' });
    if (cx.jeton) assert.equal((await api('POST', '/avis', { note: 5, texte, autorisation: true }, cx.jeton)).statut, 403);
  }
});

test('le quartier est obligatoire à l\'inscription d\'un commerce et d\'un commercial', async () => {
  const sans = await api('POST', '/inscription', { commerce: { nom: 'Sans quartier', type: 'epicerie', pays: 'CI', ville: 'Abidjan', telephone: '0712345790' }, gerant: { nom: 'Gérant', telephone: '0712345791', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(sans.statut, 400);
  assert.match(sans.erreur || sans.message || '', /quartier/i);
  const sansVille = await api('POST', '/commercial/inscription', { nom: 'Sans ville', telephone: '0712345792', pays: 'CI', quartier: 'Yopougon', motDePasse: 'Commercial123', conditionsAcceptees: true });
  assert.equal(sansVille.statut, 400);
  const sansQuartier = await api('POST', '/commercial/inscription', { nom: 'Sans quartier', telephone: '0712345793', pays: 'CI', ville: 'Abidjan', motDePasse: 'Commercial123', conditionsAcceptees: true });
  assert.equal(sansQuartier.statut, 400);
  const ok = await api('POST', '/commercial/inscription', { nom: 'Avec lieu', telephone: '0712345794', pays: 'CI', ville: 'Abidjan', quartier: 'Yopougon', motDePasse: 'Commercial123', conditionsAcceptees: true });
  assert.equal(ok.statut, 201, JSON.stringify(ok));
});
