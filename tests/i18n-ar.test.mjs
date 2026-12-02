// Arabe (de droite à gauche) : dictionnaire cohérent, sens de lecture, adresses des pages
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AR } from '../src/lib/i18n/ar.js';
import { enregistrerDictionnaire, tr, choisirLangue, sensLangue, localeIntl, langueDuNavigateur, CODES_APP } from '../src/lib/i18n/index.js';

const marques = (t) => (t.match(/\{\w+\}/g) || []).sort().join(',');

test('chaque traduction arabe garde les mêmes {valeurs} que le texte français, et contient de l’arabe', () => {
  for (const [fr, ar] of Object.entries(AR)) {
    assert.equal(marques(ar), marques(fr), fr);
    if (/\p{L}{4,}/u.test(fr) && fr !== 'Kaislo' && !/^[\w.@ ·©{}0-9-]+$/u.test(fr)) assert.match(ar, /[؀-ۿ]/, fr);
  }
});

test('sens de lecture et textes', () => {
  enregistrerDictionnaire('ar', AR);
  choisirLangue('ar');
  assert.equal(sensLangue('ar'), 'rtl');
  assert.equal(sensLangue('fr'), 'ltr');
  assert.equal(tr('Mes commandes'), 'طلباتي');
  assert.equal(tr('Commande n° {0}', [12]), 'الطلب رقم 12');
  assert.equal(tr('Un texte jamais traduit'), 'Un texte jamais traduit'); // sans traduction : reste en français
  assert.match(localeIntl(), /^ar/);
  assert.equal(new Intl.NumberFormat(localeIntl()).format(1234.5).replace(/[\s  ,.٬٫]/g, ''), '12345'); // chiffres occidentaux
  choisirLangue('fr');
});

test('l’application du commerçant ne passe pas en arabe', () => {
  assert.deepEqual(CODES_APP, ['fr', 'en']);
  assert.ok(CODES_APP.includes(langueDuNavigateur(CODES_APP)));
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'ar-MA' }, configurable: true });
  assert.equal(langueDuNavigateur(CODES_APP), 'fr'); // navigateur en arabe : l'application reste en français
  assert.equal(langueDuNavigateur(), 'ar'); // le site public, lui, passe en arabe
});
