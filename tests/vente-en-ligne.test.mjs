// Commandes en ligne livrées → ventes : comptées dans les chiffres, une seule fois, livraison exclue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commandesARepertorier, venteDepuisCommande } from '../src/lib/donnees/vente-en-ligne.js';
import { calculerStats } from '../src/lib/donnees/statistiques.js';

const maintenant = new Date('2026-12-20T10:00:00.000Z');
const d = () => ({
  commerce: { devise: 'XOF' }, ventes: [], prochainNumero: 7,
  categories: [{ id: 'c1', nom: 'Plats' }],
  produits: [{ id: 'p1', nom: 'Poulet braisé', prix: 3500, prixAchat: 2000, categorieId: 'c1', actif: true, groupes: [] }],
});
const commande = (extra = {}) => ({
  id: 'cmd1', numero: 4, statut: 'livree', modifieLe: maintenant.toISOString(), mode: 'livraison', frais: 600, total: 7600, gros: false,
  client: { nom: 'Moussa', telephone: '0712340088' }, paiement: { mode: 'livraison', statut: null },
  lignes: [{ produitId: 'p1', nom: 'Poulet braisé', quantite: 2, prixUnitaire: 3500, total: 7000, optionIds: [] }], ...extra,
});

test('une commande livrée devient une vente : articles seulement (sans la livraison), prix de la commande, lien conservé', () => {
  const v = venteDepuisCommande(d(), commande(), 7);
  assert.equal(v.id, 'vo_cmd1');
  assert.equal(v.numero, 7);
  assert.equal(v.total, 7000, 'la livraison (600) n’est pas du chiffre d’affaires des articles');
  assert.equal(v.sousTotal, 7000);
  assert.equal(v.paiement, 'À la livraison');
  assert.equal(v.commandeEnLigne.id, 'cmd1');
  assert.equal(v.lignes[0].coutUnitaire, 2000, 'le coût d’achat sert au calcul de la marge');
  assert.equal(venteDepuisCommande(d(), commande({ paiement: { mode: 'en_ligne', statut: 'paye' } }), 8).paiement, 'Paiement en ligne');
  // Prix de la commande, même si le catalogue a changé depuis
  const cher = { ...d(), produits: [{ ...d().produits[0], prix: 9999 }] };
  assert.equal(venteDepuisCommande(cher, commande(), 9).total, 7000);
  // Code promo : la remise apparaît
  const promo = venteDepuisCommande(d(), commande({ total: 6600 }), 10);
  assert.equal(promo.total, 6000);
  assert.equal(promo.remise, 1000);
});

test('à répertorier : livrées seulement, une seule fois, pas celles déjà encaissées à la caisse, pas l’ancien historique', () => {
  const base = d();
  assert.equal(commandesARepertorier(base, [commande()], maintenant.getTime()).length, 1);
  assert.equal(commandesARepertorier(base, [commande({ statut: 'prete' }), commande({ statut: 'annulee' })], maintenant.getTime()).length, 0);
  assert.equal(commandesARepertorier(base, [commande({ modifieLe: '2026-08-01T10:00:00.000Z' })], maintenant.getTime()).length, 0, 'plus de 90 jours : ancien historique');
  assert.equal(commandesARepertorier(base, [commande({ modifieLe: '2026-12-08T10:00:00.000Z' })], maintenant.getTime()).length, 1, 'livrée il y a 12 jours : reprise');
  assert.equal(commandesARepertorier({ ...base, ventes: [{ id: 'vo_cmd1' }] }, [commande()], maintenant.getTime()).length, 0, 'déjà répertoriée');
  assert.equal(commandesARepertorier({ ...base, ventes: [{ id: 'v9', commandeEnLigne: { id: 'cmd1' } }] }, [commande()], maintenant.getTime()).length, 0, 'encaissée à la caisse');
});

test('les ventes en ligne entrent dans les chiffres du tableau de bord', () => {
  const base = d();
  const vente = venteDepuisCommande(base, commande(), 7);
  const st = calculerStats([vente], 'jour', new Date(maintenant.getTime() + 1000), []);
  assert.equal(st.total, 7000);
  assert.equal(st.nb, 1);
  assert.equal(st.marge, 3000, '7000 − 2 × 2000');
  assert.equal(st.paiements[0].nom, 'À la livraison');
});
