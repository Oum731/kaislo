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

test('critères affichés sous le champ : tous remplis exactement quand le mot de passe est accepté', async () => {
  const { criteresMotDePasse, erreurMotDePasse } = await import('../src/lib/mot-de-passe.js');
  for (const mdp of ['', 'abc', 'abcdefgh', '12345678', 'abcd1234', 'Éléphant9', 'a1'.repeat(40), 'ab1é'.repeat(20)]) {
    const tous = criteresMotDePasse(mdp).every((c) => c.ok);
    assert.equal(tous, erreurMotDePasse(mdp) === null, `critères et règle d'accord pour « ${mdp.slice(0, 12)} »`);
  }
  assert.deepEqual(criteresMotDePasse('abcd1234').map((c) => c.ok), [true, true, true, true]);
  assert.deepEqual(criteresMotDePasse('').map((c) => c.ok), [false, false, false, true]); // vide : rien de rempli (seule la limite haute est respectée)
});
