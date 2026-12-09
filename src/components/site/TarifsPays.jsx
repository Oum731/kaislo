'use client';
// ------------------------------------------------------------
// Tableaux de prix de la page « Tarifs » : uniquement ceux du pays du visiteur
// (deviné par l'appareil, modifiable). Même grille que le serveur (tarifs.js).
// ------------------------------------------------------------
import { COMMISSION, tauxAccueil, tauxDirect } from '@/lib/donnees/commission';
import { TYPES_RESTAURATION } from '@/lib/donnees/restauration';
import { FORMULES, REGLES_TARIFS, prixCatalogue, catalogueEnVigueur, remiseCodeParrain } from '@/lib/donnees/tarifs';
import { PAYS, TYPES_COMMERCE, typeCommerce } from '@/lib/donnees/modeles';
import { symbole } from '@/lib/utils/format';
import { useSelectionPays } from '@/lib/pays-visiteur';
import { Puces } from '@/components/ui';
import { useState } from 'react';
import { tr, tt } from '@/lib/i18n';

// Prix d'abonnement en nombre entier : 149 DH, 9 000 FCFA
const formatPrix = (x, d) => Math.round(x).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ') + ' ' + symbole(d);
// Les restaurants, cafés, bars et maquis n'ont pas d'abonnement (commission) : leurs types sortent des lignes de prix
const typesAbonnement = (f) => f.types.filter((t) => !TYPES_RESTAURATION.includes(t));
const FAMILLES = [...new Set(FORMULES.filter((f) => typesAbonnement(f).length).map((f) => f.famille))];
const nomFamille = (famille) => (famille === 'Restauration et boissons' ? 'Boulangerie et pâtisserie' : famille);

export function ChoixPays({ pays, changer, gps, erreur }) {
  return (
    <div className="petit" style={{ margin: '0 0 18px' }}>
      <p>{tr('Prix pour :')} <b>{tt(pays.nom)}</b> ·{' '}
        <label className="lien" style={{ cursor: 'pointer' }}>{tr('ce n’est pas votre pays ?')}<select value={pays.id} onChange={(e) => changer(e.target.value)} aria-label={tr('Changer de pays')} style={{ maxWidth: 220 }}>
            {PAYS.map((p) => <option key={p.id} value={p.id}>{tt(p.nom)}</option>)}
          </select>
        </label>{' '}
        <button type="button" className="lien" onClick={gps}>{tr('Utiliser ma position')}</button>
      </p>
      {erreur && <p className="muet" role="status">{erreur}</p>}
    </div>
  );
}

export default function TarifsPays() {
  const [pays, changer, { gps, erreur }] = useSelectionPays();
  // Prix en euros (pour un virement bancaire) : même grille, colonne « EUR » (voir lib/donnees/tarifs.js)
  const [enEuros, setEnEuros] = useState(false);
  const peutEuros = pays.devise !== 'EUR';
  const d = enEuros && peutEuros ? 'EUR' : pays.devise;
  // Prix public = prix catalogue ; avec un code parrain, le client paie le prix de la grille (les tarifs actuels)
  const catalogue = catalogueEnVigueur();
  const public_ = (x) => (catalogue ? prixCatalogue(x, d) : x);
  const exemple = FORMULES.find((f) => f.id === 'epicerie');
  return (
    <>
      <ChoixPays pays={pays} changer={changer} gps={gps} erreur={erreur} />
      {peutEuros && (
        <div style={{ margin: '0 0 18px' }}>
          <Puces options={[['local', tr('Prix en {0}', [symbole(pays.devise)])], ['euro', tr('Prix en euros (€)')]]} valeur={enEuros ? 'euro' : 'local'} surChanger={(v) => setEnEuros(v === 'euro')} />
          {enEuros && <p className="petit muet" style={{ marginTop: 8 }}>{tr('Prix en euros : pour payer par virement bancaire depuis un compte en euros. Après votre inscription, l’application affiche le compte, le montant exact et la référence à indiquer.')}</p>}
        </div>
      )}
      <div className="encadre-regles pile" id="commission-restaurants">
        <h3>{tr('Restaurants, cafés, bars et maquis : pas d’abonnement')}</h3>
        <p className="petit">{tr('Vous ne payez que lorsque vous vendez : Kaislo prélève un pourcentage sur chaque commande livrée ou retirée qui passe par Kaislo (hors frais de livraison).')}</p>
        <ul className="liste-points">
          <li><b>{tauxAccueil} %</b> {tr('sur les commandes trouvées grâce à Kaislo (clients venus de l’accueil de kaislo.com).')}</li>
          <li><b>{tauxDirect} %</b> {tr('sur les commandes de vos propres clients (votre lien direct ou votre code QR).')}</li>
          <li><b>{tr('0 % pendant les {0} premiers jours', [COMMISSION.joursSansCommission])}</b> {tr('après votre inscription.')}</li>
          <li>{tr('La caisse, le stock, les tables, les rapports et les vendeurs restent sans frais.')}</li>
          <li>{tr('Une fois par mois, vous voyez dans l’application la commission du mois, commande par commande, et vous la réglez à Kaislo. Kaislo ne touche jamais l’argent de vos clients.')}</li>
        </ul>
      </div>
      {FAMILLES.map((famille) => {
        const formules = FORMULES.filter((f) => f.famille === famille && typesAbonnement(f).length);
        return (
          <div key={famille}>
            <h2 style={{ fontSize: 24 }}>{tt(nomFamille(famille))}</h2>
            <div className="tableau-tarifs prix">
              <table>
                <thead><tr><th>{tr('Métier')}</th><th>{tr('Par mois')}</th>{catalogue && <th>{tr('Avec un code parrain')}</th>}</tr></thead>
                <tbody>
                  {formules.flatMap((f) => typesAbonnement(f).filter((t) => t !== 'autre' && TYPES_COMMERCE.some((x) => x.id === t)).map((t) => (
                    <tr key={t}><td>{tt(typeCommerce(t).nom)}</td><td><b>{formatPrix(public_(f.prix[d]), d)}</b></td>{catalogue && <td><b className="vert-texte">{formatPrix(f.prix[d], d)}</b> <span className="tres-petit muet">(−{remiseCodeParrain(f, d)} %)</span></td>}</tr>
                  )))}
                </tbody>
              </table>
            </div>
            <p className="petit muet" style={{ marginTop: 8 }}>{tr('Poste supplémentaire : +{0} par mois.', [formatPrix(public_(formules[0].prixPoste[d]), d)])}</p>
          </div>
        );
      })}
      <div className="encadre-regles pile">
        <h3>{tr('Pour toutes les formules')}</h3>
        <ul className="liste-points">
          {catalogue && <li><b>{tr('Code parrain')}</b> {tr(': un commercial Kaislo vous a présenté l’application ? Saisissez son code à la création de votre compte et payez le prix de la colonne « Avec un code parrain ».')}</li>}
          <li><b>{tr('Paiement annuel : {0} mois offerts.', [REGLES_TARIFS.moisOffertsAnnuel])}</b></li>
          <li><b>{tr('Premier mois gratuit')}</b> {tr('et')} <b>{tr('installation offerte')}</b> {tr('pendant le lancement.')}</li>
          <li><b>{tr('Tarif fondateur')}</b> {tr(': remise de {0} % à vie pour les {1} premiers clients.', [REGLES_TARIFS.remiseFondateur, REGLES_TARIFS.placesFondateur])}</li>
          <li>{tr('Matériel à part : imprimante vendue ou louée (facultative).')}</li>
        </ul>
      </div>
      <p className="petit muet" data-exemple-postes>{tr('Exemple : une épicerie avec 2 postes paie {0} + {1} = {2} par mois.', [formatPrix(public_(exemple.prix[d]), d), formatPrix(public_(exemple.prixPoste[d]), d), formatPrix(public_(exemple.prix[d]) + public_(exemple.prixPoste[d]), d)])}</p>
    </>
  );
}
