// Service worker (public/sw.js) : sans connexion et sans copie, une image ou un fichier donne une vraie erreur réseau
// (et non « undefined », ce qui provoquait « Failed to convert value to 'Response' »). Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function charger() {
  const ecouteurs = {};
  const contexte = {
    self: { registration: { scope: 'https://kaislo.com/' }, addEventListener: (n, f) => { ecouteurs[n] = f; }, clients: { claim() {} }, skipWaiting() {} },
    location: { origin: 'https://kaislo.com' },
    caches: { match: async () => undefined, open: async () => ({ put() {}, addAll() {} }), keys: async () => [] },
    fetch: async () => { throw new TypeError('Failed to fetch'); },
    Response: class { static error() { return { erreur: true }; } },
    URL,
  };
  contexte.self.location = contexte.location;
  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), contexte);
  return ecouteurs.fetch;
}

async function reponse(url, mode = 'no-cors') {
  let promesse;
  charger()({ request: { url, method: 'GET', mode }, respondWith: (p) => { promesse = p; } });
  return promesse ? await promesse : null;
}

test('image sans connexion ni copie : erreur réseau explicite, jamais undefined', async () => {
  const r = await reponse('https://kaislo.com/logo.png');
  assert.deepEqual(r, { erreur: true });
});

test('page sans connexion ni copie : erreur réseau explicite', async () => {
  assert.deepEqual(await reponse('https://kaislo.com/', 'navigate'), { erreur: true });
});

test('l’API n’est jamais interceptée', async () => {
  assert.equal(await reponse('https://kaislo.com/api/public/chat'), null);
});
