// Mot de passe du gérant (8 caractères, lettre et chiffre) et code PIN du vendeur (4 chiffres) : inscription, connexion, confirmations.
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
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-mdp-'));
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



before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${fichierBase}\nCleAdmin=cle-de-test-0123456789\nDefi=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

const inscrire = (gerant, nom = 'Chez Mdp', tel = '0712340001') => api('POST', '/inscription', { commerce: { nom, type: 'epicerie', pays: 'CI', ville: 'Abidjan', quartier: 'Cocody', telephone: tel }, gerant, conditionsAcceptees: true });

test('inscription : mot de passe fort exigé ; l’ancien PIN à 4 chiffres reste accepté (anciennes versions)', async () => {
  for (const faible of ['court1', 'seulementdeslettres', '1234567890']) assert.equal((await inscrire({ nom: 'Awa', telephone: '0712340002', motDePasse: faible })).statut, 400, faible);
  assert.equal((await inscrire({ nom: 'Awa', telephone: '0712340002' })).statut, 400, 'ni mot de passe ni PIN');
  const ok = await inscrire({ nom: 'Awa', telephone: '0712340002', motDePasse: 'MonMotDePasse2026' });
  assert.equal(ok.statut, 201, JSON.stringify(ok));
  const ancien = await inscrire({ nom: 'Koffi', telephone: '0712340004', pin: '1234' }, 'Ancien', '0712340003');
  assert.equal(ancien.statut, 201, 'ancienne version de l’application');
});

test('connexion : mot de passe ou PIN selon le compte ; mauvais secret refusé ; confirmations du gérant avec le mot de passe', async () => {
  const mauvais = await api('POST', '/connexion', { telephone: '0712340002', pays: 'CI', motDePasse: 'MauvaisMdp123' });
  assert.equal(mauvais.statut, 401);
  const conn = await api('POST', '/connexion', { telephone: '0712340002', pays: 'CI', motDePasse: 'MonMotDePasse2026' });
  assert.equal(conn.statut, 200, JSON.stringify(conn));
  assert.equal((await api('POST', '/connexion', { telephone: '0712340004', pays: 'CI', pin: '1234' })).statut, 200, 'ancien gérant : son PIN marche encore');
  assert.equal((await api('POST', '/connexion', { telephone: '0712340002', pays: 'CI', pin: '12' })).statut, 400, 'secret trop court');
  const jeton = conn.jeton;
  assert.equal((await api('POST', '/verifier-gerant', { pin: 'MonMotDePasse2026' }, jeton)).ok, true);
  assert.equal((await api('POST', '/verifier-gerant', { pin: 'Autre1234567' }, jeton)).statut, 401);
  // vendeur : mot de passe (plus de PIN pour un nouveau compte) ; il ne peut pas prendre le secret du gérant
  assert.equal((await api('POST', '/utilisateurs', { nom: 'Vendeur', telephone: '0712340005', pin: '4321', actif: true }, jeton)).statut, 400, 'un PIN n’est plus accepté pour créer un vendeur');
  assert.equal((await api('POST', '/utilisateurs', { nom: 'Vendeur', telephone: '0712340005', motDePasse: 'MonMotDePasse2026', actif: true }, jeton)).statut, 400, 'pas le secret du gérant');
  assert.equal((await api('POST', '/utilisateurs', { nom: 'Vendeur', telephone: '0712340005', pin: 'abcd1234', actif: true }, jeton)).statut, 400);
  const v = await api('POST', '/utilisateurs', { nom: 'Vendeur', telephone: '0712340005', motDePasse: 'Vendeur4321x', actif: true }, jeton);
  assert.equal(v.ok, true, JSON.stringify(v));
  assert.equal((await api('POST', '/connexion', { telephone: '0712340005', pays: 'CI', motDePasse: 'Vendeur4321x' })).statut, 200);
  // le gérant change son mot de passe (faible refusé, ancien PIN refusé comme champ) ; l'ancien ne marche plus
  const gerantId = conn.utilisateur.id;
  assert.equal((await api('POST', '/utilisateurs', { id: gerantId, nom: 'Awa', telephone: '0712340002', pin: '9999', actif: true }, jeton)).statut, 400);
  assert.equal((await api('POST', '/utilisateurs', { id: gerantId, nom: 'Awa', telephone: '0712340002', motDePasse: 'faible', actif: true }, jeton)).statut, 400);
  const change = await api('POST', '/utilisateurs', { id: gerantId, nom: 'Awa', telephone: '0712340002', motDePasse: 'NouveauMdp2027', actif: true }, jeton);
  assert.equal(change.ok, true, JSON.stringify(change));
  assert.equal((await api('POST', '/connexion', { telephone: '0712340002', pays: 'CI', motDePasse: 'MonMotDePasse2026' })).statut, 401);
  assert.equal((await api('POST', '/connexion', { telephone: '0712340002', pays: 'CI', motDePasse: 'NouveauMdp2027' })).statut, 200);
});

test('profil : chacun change son propre secret (ancien redemandé), les autres appareils sont déconnectés', async () => {
  const g = await inscrire({ nom: 'Fanta', telephone: '0712340012', motDePasse: 'Initial2026ab' }, 'Chez Fanta', '0712340011');
  assert.equal(g.statut, 201);
  const appareil1 = g.jeton;
  const appareil2 = (await api('POST', '/connexion', { telephone: '0712340012', pays: 'CI', motDePasse: 'Initial2026ab' })).jeton;
  assert.ok(appareil2);
  const change = (jeton, corps) => api('POST', '/mon-secret', corps, jeton);
  assert.equal((await change(appareil1, { actuel: 'MauvaisMdp123', nouveau: 'Nouveau2027abc' })).statut, 401, 'ancien faux');
  assert.equal((await change(appareil1, { actuel: 'Initial2026ab', nouveau: 'faible' })).statut, 400, 'nouveau trop faible');
  assert.equal((await change(appareil1, { actuel: 'Initial2026ab', nouveau: 'Initial2026ab' })).statut, 400, 'identique');
  assert.equal((await change(appareil1, { actuel: 'Initial2026ab', nouveau: 'Nouveau2027abc' })).ok, true);
  assert.equal((await api('POST', '/connexion', { telephone: '0712340012', pays: 'CI', motDePasse: 'Initial2026ab' })).statut, 401, 'l’ancien ne marche plus');
  assert.equal((await api('POST', '/connexion', { telephone: '0712340012', pays: 'CI', motDePasse: 'Nouveau2027abc' })).statut, 200);
  assert.equal((await api('GET', '/messages', null, appareil1)).statut !== 401, true, 'cet appareil reste connecté');
  assert.equal((await api('GET', '/messages', null, appareil2)).statut, 401, 'l’autre appareil est déconnecté');
  // vendeur : son mot de passe, différent de celui du gérant
  const jeton = (await api('POST', '/connexion', { telephone: '0712340012', pays: 'CI', motDePasse: 'Nouveau2027abc' })).jeton;
  assert.equal((await api('POST', '/utilisateurs', { nom: 'Vendeur', telephone: '0712340013', motDePasse: 'Vendeur4321x', actif: true }, jeton)).ok, true);
  const v = (await api('POST', '/connexion', { telephone: '0712340013', pays: 'CI', motDePasse: 'Vendeur4321x' })).jeton;
  assert.equal((await change(v, { actuel: 'Faux0000abc', nouveau: 'Vendeur5678y' })).statut, 401);
  assert.equal((await change(v, { actuel: 'Vendeur4321x', nouveau: '5678' })).statut, 400, 'un PIN n’est plus un secret valide');
  assert.equal((await change(v, { actuel: 'Vendeur4321x', nouveau: 'Nouveau2027abc' })).statut, 400, 'pas le secret du gérant');
  assert.equal((await change(v, { actuel: 'Vendeur4321x', nouveau: 'Vendeur5678y' })).ok, true);
  assert.equal((await api('POST', '/connexion', { telephone: '0712340013', pays: 'CI', motDePasse: 'Vendeur4321x' })).statut, 401);
  assert.equal((await api('POST', '/connexion', { telephone: '0712340013', pays: 'CI', motDePasse: 'Vendeur5678y' })).statut, 200);
  assert.equal((await api('POST', '/mon-secret', { actuel: 'x', nouveau: 'y' })).statut, 401, 'connexion nécessaire');
});
