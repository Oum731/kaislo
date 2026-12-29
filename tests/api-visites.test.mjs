// Visites du site : mesure anonyme, source des visiteurs, robots écartés, une visite par 30 minutes, tableau de bord réservé à l'équipe.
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
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-visites-'));
const fichierEnv = path.join(dossier, '.env');
const MOBILE = 'Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
const ORDI = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
let serveur, admin;
const base = path.join(dossier, 't.sqlite');
const sql = (q) => JSON.parse(execFileSync('php', ['-r', `$p = new PDO('sqlite:${base}'); echo json_encode($p->query(${JSON.stringify(q)})->fetchAll(PDO::FETCH_ASSOC));`], { encoding: 'utf8' }));
const attendre = async (f) => { for (let i = 0; i < 40; i++) { if (f()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };

async function api(methode, chemin, corps, jeton, ua = ORDI) {
  const r = await fetch(U + chemin, {
    method: methode,
    headers: { 'Content-Type': 'application/json', 'User-Agent': ua, ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
  });
  return { statut: r.status, ...(await r.json()) };
}
const visite = (corps, ua) => api('POST', '/public/visite', { chemin: '/', ...corps }, null, ua);
const stats = (jours = 7) => api('GET', '/admin/visites?jours=' + jours, null, admin);

before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${base}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nVisitesPauseAlerte=2\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await api('GET', '/sante')).ok) break; } catch { /* le serveur démarre */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
});

after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('le tableau de bord des visites est réservé à l’équipe', async () => {
  assert.equal((await api('GET', '/admin/visites')).statut, 401);
  assert.equal((await api('POST', '/admin/visites/reglage', { alertes: 'aucune' })).statut, 401);
});

test('une visite avec un lien de campagne est classée « pub », avec sa campagne', async () => {
  const r = await visite({ referent: 'l.instagram.com', utm: { source: 'instagram', medium: 'pub', campagne: 'boost-decembre' }, clic: 'fbclid', langue: 'fr' }, MOBILE);
  assert.equal(r.ok, true);
  const s = await stats();
  assert.equal(s.periode.visites, 1);
  assert.equal(s.periode.pubs, 1);
  assert.equal(s.sources[0].nom, 'Instagram');
  assert.equal(s.campagnes[0].nom, 'boost-decembre');
  assert.equal(s.appareils[0].nom, 'mobile');
  assert.equal(s.dernieres[0].pub, true);
});

test('une même personne n’est comptée qu’une fois par visite (30 minutes)', async () => {
  await visite({}, MOBILE);
  await visite({}, MOBILE);
  assert.equal((await stats()).periode.visites, 1, 'le même visiteur est déjà compté');
});

test('un autre visiteur sans référent est « Direct ou inconnu » ; un référent connu est reconnu ; un clic Facebook sans lien de campagne est une pub', async () => {
  await visite({}, 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/605.1');
  await visite({ referent: 'www.google.com' }, 'Mozilla/5.0 (X11; Linux x86_64) Firefox/121.0');
  await visite({ clic: 'fbclid' }, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15');
  const s = await stats();
  const noms = Object.fromEntries(s.sources.map((x) => [x.nom, x]));
  assert.ok(noms['Direct ou inconnu']);
  assert.ok(noms['Google']);
  assert.equal(noms['Facebook / Instagram'].pubs, 1);
});

test('les robots, les chemins privés et les chemins invalides ne sont pas comptés', async () => {
  const avant = (await stats()).periode.visites;
  await visite({}, 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)');
  await visite({}, 'facebookexternalhit/1.1');
  await visite({}, 'Mozilla/5.0 HeadlessChrome/120.0');
  await visite({}, '');
  await visite({ chemin: '/admin/' }, 'Mozilla/5.0 (Windows NT 6.1) Firefox/115.0');
  await visite({ chemin: 'pas-un-chemin' }, 'Mozilla/5.0 (Windows NT 6.2) Firefox/116.0');
  assert.equal((await stats()).periode.visites, avant);
});

test('réglage des alertes : chaque | utiles | pubs | aucune, le reste est refusé', async () => {
  assert.equal((await stats()).alertes, 'chaque');
  assert.equal((await api('POST', '/admin/visites/reglage', { alertes: 'utiles' }, admin)).alertes, 'utiles');
  assert.equal((await api('POST', '/admin/visites/reglage', { alertes: 'pubs' }, admin)).alertes, 'pubs');
  assert.equal((await stats()).alertes, 'pubs');
  assert.equal((await api('POST', '/admin/visites/reglage', { alertes: 'bizarre' }, admin)).statut, 400);
  await api('POST', '/admin/visites/reglage', { alertes: 'chaque' }, admin);
});

test('une notification part vers l’équipe à chaque nouvelle visite (au plus une toutes les 15 secondes), selon le réglage', async () => {
  const JETON = 'dFq3' + 'x'.repeat(60);
  assert.equal((await api('POST', '/admin/push-natif', { jeton: JETON, appareil: 'test' }, admin)).ok, true);
  const nb = () => sql("SELECT COUNT(*) AS n FROM notifications WHERE type = 'visite'")[0].n;
  await api('POST', '/admin/visites/reglage', { alertes: 'chaque' }, admin);
  await new Promise((r) => setTimeout(r, 2200)); // la pause entre deux alertes (2 s dans ce test) doit être écoulée
  await visite({ utm: { source: 'facebook', medium: 'pub', campagne: 'test' } }, 'Mozilla/5.0 (Linux; Android 12; Pixel 6) Chrome/119 Mobile Safari/537.36');
  assert.ok(await attendre(() => nb() >= 1), 'une notification est enregistrée');
  const detail = sql("SELECT detail FROM notifications WHERE type = 'visite' ORDER BY cree_le DESC LIMIT 1")[0].detail;
  assert.match(detail, /Nouveau visiteur : Facebook \(pub\)/);
  const apres = nb();
  await visite({}, 'Mozilla/5.0 (Linux; Android 11; Redmi) Chrome/118 Mobile Safari/537.36'); // pendant la pause : pas de nouvelle alerte
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(nb(), apres, 'au plus une alerte par pause');
  await api('POST', '/admin/visites/reglage', { alertes: 'aucune' }, admin);
});

test('mode « utiles » : pas d’alerte pour « Direct ou inconnu », alerte pour une source connue', async () => {
  const JETON = 'dFq4' + 'y'.repeat(60);
  assert.equal((await api('POST', '/admin/push-natif', { jeton: JETON, appareil: 'test2' }, admin)).ok, true);
  const nb = () => sql("SELECT COUNT(*) AS n FROM notifications WHERE type = 'visite'")[0].n;
  await api('POST', '/admin/visites/reglage', { alertes: 'utiles' }, admin);
  await new Promise((r) => setTimeout(r, 2200));
  const avant = nb();
  await visite({}, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36'); // direct : pas d'alerte
  await new Promise((r) => setTimeout(r, 800));
  assert.equal(nb(), avant, 'visite directe : aucune alerte');
  await new Promise((r) => setTimeout(r, 2200));
  await visite({ utm: { source: 'tiktok', medium: 'live' } }, 'Mozilla/5.0 (Linux; Android 13; Pixel 7) Chrome/120 Mobile Safari/537.36');
  assert.ok(await attendre(() => nb() > avant), 'source connue : alerte');
  await api('POST', '/admin/visites/reglage', { alertes: 'aucune' }, admin);
});

test('l’inscription d’un commerce garde l’origine du visiteur, visible dans les statistiques et l’alerte', async () => {
  const ins = (n, origine) => api('POST', '/inscription', { commerce: { nom: 'Épicerie ' + n, type: 'epicerie', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: `06150${n}1` }, gerant: { nom: 'Gérant', telephone: `06150${n}2`, motDePasse: 'Gerant482915' }, conditionsAcceptees: true, ...(origine ? { origine } : {}) });
  const r1 = await ins(1000, { referent: 'l.instagram.com', utm: { source: 'instagram', medium: 'pub', campagne: 'boost-decembre' }, clic: 'fbclid' });
  assert.equal(r1.statut, 201, JSON.stringify(r1));
  assert.equal((await ins(2000, { referent: '', utm: {}, clic: '' })).statut, 201); // arrivé sans rien : « Direct ou inconnu »
  assert.equal((await ins(3000, null)).statut, 201); // application : pas d'origine
  const lignes = sql("SELECT nom, origine_source, origine_pub, origine_campagne FROM commerces WHERE nom LIKE 'Épicerie %' ORDER BY nom");
  assert.deepEqual(lignes.map((l) => [l.origine_source, Number(l.origine_pub || 0), l.origine_campagne]), [['Instagram', 1, 'boost-decembre'], ['Direct ou inconnu', 0, ''], [null, 0, null]].map((x) => x));
  const s = await stats();
  assert.equal(s.inscritsPeriode, 2);
  assert.equal(s.sources.find((x) => x.nom === 'Instagram').inscrits, 1);
  assert.equal(s.campagnes.find((x) => x.nom === 'boost-decembre').inscrits, 1);
});

test('les assistants IA (ChatGPT, Perplexity, Gemini…) sont regroupés sous « Assistants IA », avec le nom de l’assistant', async () => {
  await visite({ utm: { source: 'chatgpt.com' } }, 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/121 Mobile Safari/537.36');
  await visite({ referent: 'www.perplexity.ai' }, 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) Safari/604.1');
  await visite({ referent: 'gemini.google.com' }, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_2) Safari/605.1.15 Version/17.2');
  await visite({ referent: 'www.google.com' }, 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0'); // Google reste Google
  const s = await stats();
  const ia = s.sources.find((x) => x.nom === 'Assistants IA');
  assert.equal(ia.visites, 3);
  assert.equal(ia.pubs, 0);
  assert.deepEqual(s.assistants.map((a) => a.nom).sort(), ['ChatGPT', 'Gemini', 'Perplexity']);
  assert.ok(s.sources.find((x) => x.nom === 'Google'));
  assert.ok(!s.sources.find((x) => /chatgpt|perplexity|gemini/i.test(x.nom)));
  assert.equal(s.dernieres.find((v) => v.support === 'ChatGPT').source, 'Assistants IA');
});

test('l’alerte d’une visite venue d’un assistant IA nomme l’assistant', async () => {
  await api('POST', '/admin/visites/reglage', { alertes: 'chaque' }, admin);
  await new Promise((r) => setTimeout(r, 2200)); // pause entre deux alertes (2 s dans ce test)
  await visite({ utm: { source: 'claude.ai' } }, 'Mozilla/5.0 (Linux; Android 13; SM-S918B) Chrome/121 Mobile Safari/537.36');
  assert.ok(await attendre(() => sql("SELECT COUNT(*) AS n FROM notifications WHERE type = 'visite' AND detail LIKE '%Assistant IA : Claude%'")[0].n >= 1), 'alerte « Assistant IA : Claude »');
});

test('l’inscription d’un commerce venu d’un assistant IA garde « Assistants IA » comme origine', async () => {
  const r = await api('POST', '/inscription', { commerce: { nom: 'Épicerie IA', type: 'epicerie', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0615040001' }, gerant: { nom: 'Gérant', telephone: '0615040002', motDePasse: 'Gerant482915' }, conditionsAcceptees: true, origine: { referent: 'chatgpt.com', utm: { source: 'chatgpt.com' }, clic: '' } });
  assert.equal(r.statut, 201, JSON.stringify(r));
  assert.equal(sql("SELECT origine_source FROM commerces WHERE nom = 'Épicerie IA'")[0].origine_source, 'Assistants IA');
});
