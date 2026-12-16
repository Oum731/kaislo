// Vider le cache du serveur (/purge-cache.txt) : protégé par une clé ; sans clé configurée, la route est fermée.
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
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-purge-'));
const fichierEnv = path.join(dossier, '.env');
let serveur, serveurSans;
const PORT_SANS = await portLibre();

async function appeler(port, cle, entetes = {}) {
  const r = await fetch(`http://127.0.0.1:${port}/api/purge-cache${cle === undefined ? '' : '?cle=' + encodeURIComponent(cle)}`, { headers: entetes });
  return { statut: r.status, entete: r.headers.get('x-litespeed-purge'), corps: await r.text() };
}

before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nClePurge=cle-de-purge-0123\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/api/sante`)).ok) break; } catch { /* le serveur démarre */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  // Serveur sans aucune clé configurée
  const sans = path.join(dossier, '.env-sans');
  fs.writeFileSync(sans, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 's.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\n`);
  serveurSans = spawn('php', ['-S', `127.0.0.1:${PORT_SANS}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: sans }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT_SANS}/api/sante`)).ok) break; } catch { /* le serveur démarre */ }
    await new Promise((r) => setTimeout(r, 100));
  }
});

after(() => { serveur?.kill(); serveurSans?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('sans clé ou avec une mauvaise clé : refusé, et le cache n’est pas vidé', async () => {
  const a = await appeler(PORT);
  assert.equal(a.statut, 403);
  assert.equal(a.entete, null);
  const b = await appeler(PORT, 'mauvaise-cle');
  assert.equal(b.statut, 403);
  assert.equal(b.entete, null);
});

test('avec la bonne clé : le cache est vidé (en-tête de purge) et la réponse n’est pas gardée', async () => {
  const r = await appeler(PORT, 'cle-de-purge-0123');
  assert.equal(r.statut, 200);
  assert.equal(r.entete, '*');
  assert.match(r.corps, /vidé/);
});

test('la clé peut aussi être envoyée dans un en-tête', async () => {
  const r = await appeler(PORT, undefined, { 'X-Cle-Purge': 'cle-de-purge-0123' });
  assert.equal(r.statut, 200);
  assert.equal(r.entete, '*');
});

test('après 10 clés fausses : blocage temporaire, même avec la bonne clé', async () => {
  for (let i = 0; i < 10; i++) await appeler(PORT, 'faux-' + i);
  const r = await appeler(PORT, 'cle-de-purge-0123');
  assert.equal(r.statut, 429);
  assert.equal(r.entete, null);
});

test('sans clé configurée sur le serveur : la route est fermée (503), même avec une clé envoyée', async () => {
  const r = await appeler(PORT_SANS, 'cle-de-purge-0123');
  assert.equal(r.statut, 503);
  assert.equal(r.entete, null);
});
