// Renvoi des photos au serveur après une restauration : seules les photos réellement gardées dans l'appareil sont notées.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const magasin = new Map();
const faux = {
  open() {
    const req = { result: { createObjectStore() {}, transaction: () => {
      const tx = { objectStore: () => ({ get: (k) => { const r = { result: magasin.get(k) }; setTimeout(() => tx.oncomplete?.(), 0); return r; } }) };
      return tx;
    } } };
    setTimeout(() => req.onsuccess?.(), 0);
    return req;
  },
};
globalThis.indexedDB = faux;
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const { noterPhotos, chargerFile } = await import('../src/lib/donnees/synchro.js');

const d = (serveur = true) => ({ commerce: { id: 'c9', serveur, logo: 'img_logo' }, produits: [{ id: 'p1', image: 'img_a' }, { id: 'p2', image: 'img_b' }, { id: 'p3', image: '/demo/x.jpg' }, { id: 'p4' }] });

test('seules les photos présentes dans l’appareil sont renvoyées', async () => {
  magasin.set('img_a', 'data:image/jpeg;base64,AAAA');
  const n = await noterPhotos(d());
  assert.equal(n, 1);
  const file = chargerFile('c9');
  assert.deepEqual(Object.keys(file), ['images:img_a']);
  assert.equal(file['images:img_a'].supprime, undefined); // jamais notée « supprimée »
});

test('un commerce hors ligne ne renvoie rien', async () => {
  assert.equal(await noterPhotos(d(false)), 0);
});
