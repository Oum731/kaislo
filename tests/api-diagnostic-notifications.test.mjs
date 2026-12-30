// Diagnostic des notifications : réservé à l'équipe, signale ce qui manque sans montrer de secret, essai à l'équipe seulement.
// Lancer : npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-diag-'));
const fichierEnv = path.join(dossier, '.env');
let serveur, admin, gerant;
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nCleCron=cle-cron-de-test-123456\nWhatsAppToken=secret-ne-pas-montrer\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await attendre(100); }
  gerant = await api('POST', '/inscription', { commerce: { nom: 'Chez Diag', type: 'epicerie', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612345621' }, gerant: { nom: 'Awa', telephone: '0612345622', pin: '1234' }, conditionsAcceptees: true });
  admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('refusé sans connexion et à un commerçant', async () => {
  assert.equal((await api('GET', '/admin/diagnostic-notifications')).statut, 401);
  assert.equal((await api('GET', '/admin/diagnostic-notifications', null, gerant.jeton)).statut, 401);
  assert.equal((await api('POST', '/admin/diagnostic-notifications/tester')).statut, 401);
});

test('signale ce qui manque, sans montrer de secret ; le planificateur est noté après son passage', async () => {
  let r = await api('GET', '/admin/diagnostic-notifications', null, admin);
  assert.equal(r.ok, true);
  assert.equal(r.config.whatsappToken, 'présent');
  assert.equal(r.config.whatsappNumero, 'absent');
  assert.ok(!JSON.stringify(r).includes('secret-ne-pas-montrer'));
  assert.ok(r.problemes.some((p) => p.includes('WhatsApp Business')));
  assert.ok(r.problemes.some((p) => p.includes('planificateur')), 'jamais passé');
  assert.equal(r.planificateur, null);
  const cron = await fetch(U + '/cron/notifications', { method: 'POST', headers: { 'X-Cle-Cron': 'cle-cron-de-test-123456' } });
  assert.equal((await cron.json()).ok, true);
  r = await api('GET', '/admin/diagnostic-notifications', null, admin);
  assert.ok(r.planificateur && r.planificateur.ilYAMinutes <= 1);
  assert.ok(!r.problemes.some((p) => p.includes('planificateur n’est pas')));
});

test('l’essai ne part qu’à l’équipe et reste honnête sur ce qu’il prouve', async () => {
  const r = await api('POST', '/admin/diagnostic-notifications/tester', {}, admin);
  assert.equal(r.ok, true);
  assert.equal(r.appareilsWeb, 0);
  assert.match(r.note, /Confirmez vous-même/);
});

test('le diagnostic décrit aussi le paiement en ligne sans montrer de clé', async () => {
  const r = await api('GET', '/admin/diagnostic-notifications', null, admin);
  assert.equal(r.paiement.actif, false);
  assert.equal(r.paiement.choix, 'aucun');
  assert.equal(r.paiement.secret, 'absent');
  assert.match(r.paiement.adresseNotification, /\/api\/paiement\/flutterwave$/);
});
