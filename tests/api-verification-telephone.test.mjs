// Vérification du numéro par WhatsApp : code à 6 chiffres, une seule utilisation, 5 essais, 3 envois, code oublié.
// Lancer : npm test (PHP 8.1 ou plus doit être installé)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-verif-'));
const serveurs = [];
after(() => { serveurs.forEach((s) => s.kill()); fs.rmSync(dossier, { recursive: true, force: true }); });

async function demarrer(extra) {
  const port = await portLibre();
  const base = path.join(dossier, `t-${port}.sqlite`);
  const env = path.join(dossier, `env-${port}`);
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${base}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\n${extra}`);
  serveurs.push(spawn('php', ['-S', `127.0.0.1:${port}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' }));
  const U = `http://127.0.0.1:${port}/api`;
  for (let i = 0; i < 50; i++) { try { if ((await fetch(U + '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  const api = async (methode, chemin, corps) => {
    const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined });
    return { statut: r.status, ...(await r.json()) };
  };
  // Dernier code envoyé (mode d'essai : le message est noté dans la table notifications)
  const dernierCode = () => {
    const brut = execFileSync('php', ['-r', `$p = new PDO('sqlite:${base}'); echo $p->query("SELECT detail FROM notifications WHERE type = 'verification' ORDER BY cree_le DESC, rowid DESC LIMIT 1")->fetchColumn();`], { encoding: 'utf8' });
    const charge = JSON.parse(brut.replace(/^essai : /, ''));
    const [corps, bouton] = charge.template.components;
    assert.equal(corps.parameters[0].text, bouton.parameters[0].text, 'le bouton « Copier le code » porte le même code');
    assert.equal(charge.template.name, 'kaislo_code');
    return { code: corps.parameters[0].text, a: charge.to };
  };
  return { api, dernierCode };
}

const CLIENT = { telephone: '0661472839', pays: 'MA', nom: 'Sara' };
let s;
before(async () => { s = await demarrer('WhatsAppToken=jeton-de-test\nWhatsAppNumeroId=123456789\n'); });

test('sans le code reçu sur WhatsApp, le compte n’est pas créé ; avec le bon code, il l’est, une seule fois', async () => {
  const sans = await s.api('POST', '/public/client/inscription', { ...CLIENT, motDePasse: 'Client482915' });
  assert.equal(sans.statut, 400);
  assert.match(sans.erreur, /Code expiré ou absent/);
  const v = await s.api('POST', '/public/client/verifier', CLIENT);
  assert.deepEqual([v.ok, v.verification], [true, true]);
  const { code, a } = s.dernierCode();
  assert.equal(a, '212661472839', 'le code part sur le numéro du client, au format international');
  assert.match(code, /^\d{6}$/);
  const faux = await s.api('POST', '/public/client/inscription', { ...CLIENT, motDePasse: 'Client482915', codeVerif: code === '111111' ? '222222' : '111111' });
  assert.equal(faux.statut, 400);
  assert.match(faux.erreur, /incorrect/);
  const ok = await s.api('POST', '/public/client/inscription', { ...CLIENT, motDePasse: 'Client482915', codeVerif: code });
  assert.equal(ok.statut, 201, JSON.stringify(ok));
  const rejoue = await s.api('POST', '/public/client/inscription', { ...CLIENT, nom: 'Autre', motDePasse: 'Client482915', codeVerif: code });
  assert.notEqual(rejoue.statut, 201, 'le code ne sert qu’une fois (et le numéro a déjà un compte)');
});

test('code oublié : un nouveau code de compte après vérification du numéro', async () => {
  assert.equal((await s.api('POST', '/public/client/reinitialiser', { ...CLIENT, motDePasse: 'Client735914', codeVerif: '000000' })).statut, 400);
  await s.api('POST', '/public/client/verifier', CLIENT);
  const { code } = s.dernierCode();
  const r = await s.api('POST', '/public/client/reinitialiser', { ...CLIENT, motDePasse: 'Client735914', codeVerif: code });
  assert.equal(r.statut, 200, JSON.stringify(r));
  assert.equal((await s.api('POST', '/public/client/connexion', { ...CLIENT, motDePasse: 'Client735914' })).ok, true);
  assert.equal((await s.api('POST', '/public/client/connexion', { ...CLIENT, motDePasse: 'Client482915' })).statut, 401, 'l’ancien code ne marche plus');
});

test('pas plus de 3 codes demandés pour le même numéro, et 5 essais par code', async () => {
  const t = { ...CLIENT, telephone: '0662583947' };
  const a = await s.api('POST', '/public/client/verifier', t);
  assert.equal(a.statut, 200);
  const { code } = s.dernierCode();
  const mauvais = code === '123456' ? '654321' : '123456';
  for (let i = 0; i < 5; i++) assert.equal((await s.api('POST', '/public/client/inscription', { ...t, motDePasse: 'Client482915', codeVerif: mauvais })).statut, 400);
  assert.equal((await s.api('POST', '/public/client/inscription', { ...t, motDePasse: 'Client482915', codeVerif: code })).statut, 429, 'après 5 essais ratés, même le bon code est refusé');
  await s.api('POST', '/public/client/verifier', t);
  await s.api('POST', '/public/client/verifier', t);
  assert.equal((await s.api('POST', '/public/client/verifier', t)).statut, 429);
});

test('sans WhatsApp configuré, la vérification est coupée : le compte se crée comme avant', async () => {
  const x = await demarrer('');
  assert.deepEqual((await x.api('POST', '/public/client/verifier', CLIENT)).verification, false);
  assert.equal((await x.api('POST', '/public/client/inscription', { ...CLIENT, motDePasse: 'Client482915' })).statut, 201);
  assert.equal((await x.api('POST', '/public/client/reinitialiser', { ...CLIENT, motDePasse: 'Client735914', codeVerif: '123456' })).statut, 409);
});
