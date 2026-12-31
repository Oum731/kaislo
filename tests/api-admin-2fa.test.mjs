// Double authentification de l'espace Kaislo : activation, connexion en deux étapes, code déjà utilisé, codes de secours, essais limités, réinitialisation.
// Lancer : npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-2fa-'));
const fichierEnv = path.join(dossier, '.env');
let serveur, jeton;
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(methode, chemin, corps, j) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(j ? { Authorization: 'Bearer ' + j } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
// Même calcul que l'application d'authentification (RFC 6238)
const A32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const decoder = (t) => { let bits = ''; for (const c of t.replace(/[^A-Z2-7]/gi, '').toUpperCase()) bits += A32.indexOf(c).toString(2).padStart(5, '0'); return Buffer.from(bits.match(/.{8}/g).map((o) => parseInt(o, 2))); };
const code = (secret, decalage = 0) => {
  const pas = Math.floor(Date.now() / 30000) + decalage;
  const b = Buffer.alloc(8); b.writeUInt32BE(pas, 4);
  const h = createHmac('sha1', decoder(secret)).update(b).digest();
  const o = h[19] & 15;
  return String(((h[o] & 0x7f) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1000000).padStart(6, '0');
};
// Les essais ratés des tests précédents ne doivent pas bloquer les suivants
const oublierEchecs = () => execFileSync('php', ['-r', `$p = new PDO('sqlite:${path.join(dossier, 't.sqlite')}'); $p->exec('DELETE FROM tentatives');`]);
const EMAIL = 'equipe@kaislo.test', MDP = 'MotDePasse2026';

before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await attendre(100); }
  jeton = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: EMAIL, motDePasse: MDP })).jeton;
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

let secret, secours;

test('sans double authentification : la connexion se fait avec le mot de passe seul', async () => {
  const r = await api('POST', '/admin/connexion', { email: EMAIL, motDePasse: MDP });
  assert.ok(r.jeton);
  assert.equal(r.admin.deuxFacteurs, false);
});

test('activation : la clé est préparée, un mauvais code ou mot de passe est refusé, le bon active et donne 8 codes de secours', async () => {
  assert.equal((await api('POST', '/admin/2fa/preparer')).statut, 401);
  const p = await api('POST', '/admin/2fa/preparer', {}, jeton);
  assert.equal(p.ok, true);
  assert.match(p.uri, /^otpauth:\/\/totp\/Kaislo%3A/);
  secret = p.secret.replace(/\s/g, '');
  assert.equal(secret.length, 32);
  assert.equal((await api('POST', '/admin/2fa/activer', { code: '000000', motDePasse: MDP }, jeton)).statut, 400);
  assert.equal((await api('POST', '/admin/2fa/activer', { code: code(secret), motDePasse: 'faux-mot-de-passe1' }, jeton)).statut, 403);
  const a = await api('POST', '/admin/2fa/activer', { code: code(secret), motDePasse: MDP }, jeton);
  assert.equal(a.ok, true, JSON.stringify(a));
  assert.equal(a.codesSecours.length, 8);
  assert.match(a.codesSecours[0], /^[a-z2-7]{5}-[a-z2-7]{5}$/);
  secours = a.codesSecours;
  assert.equal((await api('GET', '/admin/moi', null, jeton)).admin.deuxFacteurs, true);
});

test('connexion en deux étapes : le mot de passe seul ne donne pas de session', async () => {
  const r = await api('POST', '/admin/connexion', { email: EMAIL, motDePasse: MDP });
  assert.equal(r.deuxFacteurs, true);
  assert.equal(r.jeton, undefined);
  assert.match(r.defi, /^[a-f0-9]{48}$/);
  assert.equal((await api('POST', '/admin/connexion/code', { defi: r.defi, code: '123456' })).statut, 401);
  const ok = await api('POST', '/admin/connexion/code', { defi: r.defi, code: code(secret, 1) }); // période suivante : acceptée (horloge décalée)
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.ok(ok.jeton);
  assert.equal((await api('GET', '/admin/moi', null, ok.jeton)).admin.email, EMAIL);
});

test('un code déjà utilisé est refusé ; un défi inconnu aussi', async () => {
  const r = await api('POST', '/admin/connexion', { email: EMAIL, motDePasse: MDP });
  assert.equal((await api('POST', '/admin/connexion/code', { defi: r.defi, code: code(secret, 1) })).statut, 401, 'même code qu’à l’étape précédente');
  assert.equal((await api('POST', '/admin/connexion/code', { defi: 'a'.repeat(48), code: code(secret, 1) })).statut, 401);
});

test('code de secours : marche une fois, puis plus', async () => {
  const d1 = (await api('POST', '/admin/connexion', { email: EMAIL, motDePasse: MDP })).defi;
  const ok = await api('POST', '/admin/connexion/code', { defi: d1, code: secours[0].toUpperCase() });
  assert.ok(ok.jeton, JSON.stringify(ok));
  const d2 = (await api('POST', '/admin/connexion', { email: EMAIL, motDePasse: MDP })).defi;
  assert.equal((await api('POST', '/admin/connexion/code', { defi: d2, code: secours[0] })).statut, 401, 'déjà utilisé');
});

test('5 mauvais codes : la connexion est annulée, il faut reprendre avec le mot de passe', async () => {
  oublierEchecs();
  const d = (await api('POST', '/admin/connexion', { email: EMAIL, motDePasse: MDP })).defi;
  let dernier;
  for (let i = 0; i < 5; i++) dernier = await api('POST', '/admin/connexion/code', { defi: d, code: '99999' + i });
  assert.ok([401, 429].includes(dernier.statut), 'refusé, et bloqué un moment comme pour un mot de passe');
  oublierEchecs();
  assert.equal((await api('POST', '/admin/connexion/code', { defi: d, code: secours[1] })).statut, 401, 'le bon code ne rouvre pas un défi usé');
});

test('désactivation : mot de passe et code demandés ; ensuite la connexion redevient simple', async () => {
  oublierEchecs();
  const s = await api('POST', '/admin/connexion', { email: EMAIL, motDePasse: MDP });
  const c = await api('POST', '/admin/connexion/code', { defi: s.defi, code: secours[2] });
  assert.ok(c.jeton);
  assert.equal((await api('POST', '/admin/2fa/desactiver', { code: '000000', motDePasse: MDP }, c.jeton)).statut, 403);
  assert.equal((await api('POST', '/admin/2fa/desactiver', { code: secours[3], motDePasse: 'faux-mot-de-passe1' }, c.jeton)).statut, 403);
  assert.equal((await api('POST', '/admin/2fa/desactiver', { code: secours[3], motDePasse: MDP }, c.jeton)).ok, true);
  assert.ok((await api('POST', '/admin/connexion', { email: EMAIL, motDePasse: MDP })).jeton);
});

test('un administrateur retire la double authentification d’un collègue qui a perdu son téléphone', async () => {
  const equipe = await api('POST', '/admin/equipe', { nom: 'Collègue', email: 'collegue@kaislo.test', role: 'admin', actif: true, motDePasse: 'AutreMotDePasse2026' }, jeton);
  const id = equipe.equipe.find((x) => x.email === 'collegue@kaislo.test').id;
  const jc = (await api('POST', '/admin/connexion', { email: 'collegue@kaislo.test', motDePasse: 'AutreMotDePasse2026' })).jeton;
  const p = await api('POST', '/admin/2fa/preparer', {}, jc);
  const sc = p.secret.replace(/\s/g, '');
  assert.equal((await api('POST', '/admin/2fa/activer', { code: code(sc), motDePasse: 'AutreMotDePasse2026' }, jc)).ok, true);
  assert.equal((await api('POST', '/admin/connexion', { email: 'collegue@kaislo.test', motDePasse: 'AutreMotDePasse2026' })).deuxFacteurs, true);
  const r = await api('POST', '/admin/equipe', { id, nom: 'Collègue', email: 'collegue@kaislo.test', role: 'admin', actif: true, reinitialiser2fa: true }, jeton);
  assert.equal(r.ok, true);
  assert.equal(r.equipe.find((x) => x.id === id).deuxFacteurs, false);
  assert.ok((await api('POST', '/admin/connexion', { email: 'collegue@kaislo.test', motDePasse: 'AutreMotDePasse2026' })).jeton);
});
