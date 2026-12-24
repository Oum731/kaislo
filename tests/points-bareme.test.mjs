// Le barème des points affiché par le site doit être celui de l'API. Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as p from '../src/lib/donnees/points.js';
import { estCodeInvitation } from '../src/lib/invitation.js';

const php = fs.readFileSync('api/lib/points.php', 'utf8');
const constante = (nom) => Number(new RegExp(`const ${nom} = (\\d+);`).exec(php)?.[1]);

test('barème identique dans points.php et points.js', () => {
  for (const nom of ['POINTS_AMI_INSCRIT', 'POINTS_AMI_COMMANDE', 'POINTS_BIENVENUE', 'POINTS_COMMERCE', 'POINTS_COUT_LIVRAISON', 'POINTS_COUT_REDUCTION', 'REDUCTION_BON_POURCENT']) {
    assert.equal(p[nom], constante(nom), nom);
  }
});

test('code d’invitation : K + 6 chiffres', () => {
  assert.equal(estCodeInvitation('K123456'), true);
  for (const c of ['P123456', 'K12345', 'k123456', 'AWA42', '', null]) assert.equal(estCodeInvitation(c), false, String(c));
});
