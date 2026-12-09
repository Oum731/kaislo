// Téléchargement de l'application Android : GET /api/android propose la dernière version publiée par la fabrique GitHub.
// Lancer : npm test (PHP 8.1 ou plus doit être installé)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-android-'));
const fichierEnv = path.join(dossier, '.env');
fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nDefi=non\nNotificationsMode=test\n`);
const serveurs = [];

async function demarrer(releaseJson) {
  const port = await portLibre();
  const s = spawn('php', ['-S', `127.0.0.1:${port}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv, KAISLO_ANDROID_JSON: releaseJson }, stdio: 'ignore' });
  serveurs.push(s);
  const u = `http://127.0.0.1:${port}/api`;
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(u + '/sante')).ok) break; } catch { /* le serveur démarre */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  return u;
}
after(() => { serveurs.forEach((s) => s.kill()); fs.rmSync(dossier, { recursive: true, force: true }); });

test('une version publiée est proposée avec son adresse de téléchargement', async () => {
  const u = await demarrer(JSON.stringify({
    tag_name: 'android-v1.0.7',
    assets: [
      { name: 'autre.txt', browser_download_url: 'https://github.com/Oum731/kaislo/releases/download/android-v1.0.7/autre.txt', size: 3 },
      { name: 'kaislo.apk', browser_download_url: 'https://github.com/Oum731/kaislo/releases/download/android-v1.0.7/kaislo.apk', size: 2500000 },
    ],
  }));
  const r = await (await fetch(u + '/android')).json();
  assert.equal(r.ok, true);
  assert.equal(r.disponible, true);
  assert.equal(r.version, '1.0.7');
  assert.equal(r.url, 'https://github.com/Oum731/kaislo/releases/download/android-v1.0.7/kaislo.apk');
  assert.equal(r.taille, 2500000);
  // Pas de nouvelle APK exigée à chaque version : seul le seuil « minimum » force l'installation
  assert.match(r.minimum, /^\d+\.\d+\.\d+$/);
});

test('aucune version publiée, ou adresse qui n’est pas celle du dépôt : rien n’est proposé', async () => {
  const u = await demarrer('{"message":"Not Found"}');
  assert.deepEqual(await (await fetch(u + '/android')).json(), { ok: true, disponible: false });
  const v = await demarrer(JSON.stringify({ tag_name: 'x', assets: [{ name: 'kaislo.apk', browser_download_url: 'https://exemple.test/kaislo.apk', size: 1 }] }));
  assert.equal((await (await fetch(v + '/android')).json()).disponible, false);
});
