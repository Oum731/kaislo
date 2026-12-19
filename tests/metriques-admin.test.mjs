// Indicateurs de l'équipe : revenu récurrent, départs, conversion, activation, rétention. Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abonnesA, revenuRecurrent, serieRevenu, departs, conversionEssais, activation, parcours, inscriptionsEtAbonnes, retention, abonnesARisque, evolutionPct } from '../src/lib/donnees/metriques-admin.js';

const maintenant = new Date(2026, 11, 19, 12); // samedi 19 décembre 2026
const d = (a, m, j) => new Date(a, m - 1, j, 12).toISOString();
const JOUR = 86400000;
const il_y_a = (j) => new Date(maintenant.getTime() - j * JOUR).toISOString();
let n = 0;
const commerce = ({ cree, paiements = [], extra = {}, statut = 'actif', joursRestants = 20 }) => ({
  id: 'c' + ++n, commerce: { creeLe: cree, devise: 'XOF', abonnement: { paiements: paiements.map((p, i) => ({ id: 'p' + n + i, devise: 'XOF', ...p })) } },
  etat: { statut, joursRestants }, nbProduits: 0, tickets30: 5, tickets7: 2, premiereVente: null, ...extra,
});

test('abonné à une date : un paiement qui couvre cette date ; revenu mensuel = montant ÷ mois payés', () => {
  const c = commerce({ cree: d(2026, 9, 1), paiements: [{ date: d(2026, 10, 1), montant: 30000, mois: 3 }] }); // couvre oct, nov, déc
  assert.equal(abonnesA([c], new Date(2026, 11, 15)).size, 1);
  assert.equal(abonnesA([c], new Date(2027, 0, 5)).size, 0, 'fini début janvier');
  assert.deepEqual(revenuRecurrent([c], new Date(2026, 11, 15)), { XOF: 10000 });
  assert.deepEqual(revenuRecurrent([c], new Date(2026, 8, 15)), {}, 'avant le paiement');
});

test('revenu récurrent : plusieurs devises ne s’additionnent jamais', () => {
  const a = commerce({ cree: d(2026, 9, 1), paiements: [{ date: d(2026, 12, 1), montant: 9000, mois: 1 }] });
  const b = commerce({ cree: d(2026, 9, 1), paiements: [{ date: d(2026, 12, 2), montant: 20, mois: 1, devise: 'EUR' }] });
  assert.deepEqual(revenuRecurrent([a, b], maintenant), { XOF: 9000, EUR: 20 });
});

test('série du revenu : un point par mois, le dernier est maintenant', () => {
  const c = commerce({ cree: d(2026, 6, 1), paiements: [{ date: d(2026, 10, 10), montant: 5000, mois: 1 }, { date: d(2026, 11, 10), montant: 5000, mois: 1 }, { date: d(2026, 12, 10), montant: 5000, mois: 1 }] });
  const s = serieRevenu([c], 'XOF', maintenant, 4);
  assert.equal(s.length, 4);
  assert.deepEqual(s.map((x) => x.valeur), [0, 5000, 5000, 5000], 'fin sept. : rien ; fin oct., fin nov. et maintenant : un abonné');
});

test('départs : abonné au début du mois et plus abonné maintenant', () => {
  const reste = commerce({ cree: d(2026, 6, 1), paiements: [{ date: d(2026, 11, 20), montant: 6000, mois: 3 }] });
  const part = commerce({ cree: d(2026, 6, 1), paiements: [{ date: d(2026, 11, 5), montant: 6000, mois: 1 }] }); // fini le 5 décembre, pas renouvelé
  const r = departs([reste, part], new Date(2026, 11, 1), maintenant);
  assert.deepEqual(r, { base: 2, perdus: 1, taux: 50 });
  assert.equal(departs([], new Date(2026, 11, 1), maintenant).taux, null);
});

test('conversion des essais : seulement les essais finis, payés ou non', () => {
  const paye = commerce({ cree: il_y_a(40), paiements: [{ date: il_y_a(20), montant: 1000, mois: 1 }] });
  const pasPaye = commerce({ cree: il_y_a(50) });
  const enCours = commerce({ cree: il_y_a(5) }); // essai pas fini : pas compté
  const vieux = commerce({ cree: il_y_a(120) });
  const r = conversionEssais([paye, pasPaye, enCours, vieux], maintenant, 90, 15);
  assert.deepEqual(r, { total: 2, payes: 1, taux: 50 });
  assert.equal(conversionEssais([paye, pasPaye, enCours, vieux], maintenant, 180, 90).taux, 0, 'période précédente : un vieux commerce non payé');
});

test('activation : première vente dans les 3 jours suivant l’inscription', () => {
  const vite = commerce({ cree: il_y_a(30), extra: { premiereVente: il_y_a(29) } });
  const tard = commerce({ cree: il_y_a(30), extra: { premiereVente: il_y_a(20) } });
  const jamais = commerce({ cree: il_y_a(30) });
  const recent = commerce({ cree: il_y_a(1) }); // trop récent pour juger
  assert.deepEqual(activation([vite, tard, jamais, recent], maintenant, 90), { total: 3, actifs: 1, taux: 33 });
});

test('parcours et inscriptions : étapes en % des inscrits récents', () => {
  const a = commerce({ cree: il_y_a(30), paiements: [{ date: il_y_a(10), montant: 1000, mois: 1 }], extra: { nbProduits: 3, premiereVente: il_y_a(29) } });
  const b = commerce({ cree: il_y_a(20), extra: { nbProduits: 2 } });
  const p = parcours([a, b], maintenant);
  assert.equal(p.n, 2);
  assert.deepEqual(p.etapes.map((e) => e.pct), [100, 100, 50, 50]);
  const m = inscriptionsEtAbonnes([a, b], maintenant, 2);
  assert.equal(m.length, 2);
  assert.equal(m[1].inscrits + m[0].inscrits >= 1, true);
});

test('rétention : part des abonnés d’un mois encore abonnée les mois suivants', () => {
  const fidele = commerce({ cree: d(2026, 8, 1), paiements: [{ date: d(2026, 9, 5), montant: 6000, mois: 6 }] });
  const parti = commerce({ cree: d(2026, 8, 1), paiements: [{ date: d(2026, 9, 6), montant: 1000, mois: 1 }] });
  const l = retention([fidele, parti], maintenant, 4).find((x) => x.debut.getMonth() === 8); // cohorte de septembre
  assert.equal(l.taille, 2);
  assert.deepEqual(l.cases, [100, 50, 50, null], '1er oct. : les deux (le 2e jusqu’au 6) ; 1er nov. et 1er déc. : un seul ; janvier n’est pas arrivé');
});

test('abonnés à risque : sans vente depuis 30 jours, ou abonnement qui finit bientôt', () => {
  const silencieux = commerce({ cree: d(2026, 5, 1), extra: { tickets30: 0 } });
  const bientot = commerce({ cree: d(2026, 5, 1), joursRestants: 4 });
  const bien = commerce({ cree: d(2026, 5, 1) });
  const essai = commerce({ cree: d(2026, 12, 1), statut: 'essai', extra: { tickets30: 0 } });
  const r = abonnesARisque([bien, bientot, silencieux, essai], maintenant);
  assert.deepEqual(r.map((x) => [x.c.id, x.raison]), [[silencieux.id, 'sansVente'], [bientot.id, 'expire']]);
});

test('évolution en pourcentage', () => {
  assert.equal(evolutionPct(108, 100), 8);
  assert.equal(evolutionPct(5, 0), null);
});
