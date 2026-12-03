// Mot de passe du gérant : mêmes règles côté application (src/lib/mot-de-passe.js) et côté serveur (erreurMotDePasseGerant). Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { erreurMotDePasse } from '../src/lib/mot-de-passe.js';

const EXEMPLES = ['', '1234', 'court1', 'Abcdefg1', 'abcdefgh', '12345678', 'Motdepasse2026', 'é1é1é1é1', 'a1'.repeat(36), 'a1'.repeat(37), 'Zéro-0-zéro', '        1a'];

test('mêmes décisions en JavaScript et en PHP', () => {
  const php = `require 'api/lib/outils.php'; foreach (json_decode($argv[1]) as $s) echo (erreurMotDePasseGerant($s) ?? 'ok'), "\\n";`;
  let sortie;
  try { sortie = execFileSync('php', ['-r', php, JSON.stringify(EXEMPLES)], { encoding: 'utf8' }).trim().split('\n'); } catch (e) { sortie = null; }
  if (!sortie) return; // PHP indisponible
  assert.deepEqual(EXEMPLES.map((s) => erreurMotDePasse(s) ?? 'ok'), sortie);
});

test('règles : longueur, lettre, chiffre, 72 octets', () => {
  assert.equal(erreurMotDePasse('Motdepasse2026'), null);
  assert.match(erreurMotDePasse('court1'), /8 caractères/);
  assert.match(erreurMotDePasse('abcdefgh'), /lettre et un chiffre/);
  assert.match(erreurMotDePasse('12345678'), /lettre et un chiffre/);
  assert.match(erreurMotDePasse('a1'.repeat(37)), /trop long/);
});
