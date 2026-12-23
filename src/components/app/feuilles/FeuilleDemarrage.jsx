'use client';
// ------------------------------------------------------------
// DÉMARRAGE GUIDÉ : au premier lancement d'un commerce sans article, on propose une carte de départ selon son métier
// (lib/donnees/articles-depart.js, sans prix), puis le commerçant ne saisit que les prix.
//   Étape 1 : choisir les articles   ·   Étape 2 : entrer les prix   ·   Étape 3 : prêt (lien de commande, première vente)
// Un article sans prix n'est PAS créé (jamais d'article vendu à 0 par oubli).
// ------------------------------------------------------------
import { useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { articlesDepart } from '@/lib/donnees/articles-depart';
import { typeCommerce, COULEURS } from '@/lib/donnees/modeles';
import { symbole } from '@/lib/utils/format';
import { Feuille, ChampMontant } from '@/components/ui';
import { tr } from '@/lib/i18n';

const CLE_VU = (commerceId) => 'kaislo-demarrage-vu-' + commerceId;
export const demarrageDejaVu = (commerceId) => { try { return localStorage.getItem(CLE_VU(commerceId)) === '1'; } catch { return false; } };
const noterVu = (commerceId) => { try { localStorage.setItem(CLE_VU(commerceId), '1'); } catch { /* stockage bloqué : la proposition reviendra */ } };

export function FeuilleDemarrage() {
  const s = useKaislo();
  const { d } = s;
  const propositions = articlesDepart(d.commerce.type);
  const [etape, setEtape] = useState(1);
  const [choisis, setChoisis] = useState(() => new Set(propositions.slice(0, 8).map((a) => a.id)));
  const [prix, setPrix] = useState({});
  const [crees, setCrees] = useState(0);
  const dev = symbole(s.devise());
  const selection = propositions.filter((a) => choisis.has(a.id));
  const fermer = () => { noterVu(d.commerce.id); s.fermer(); };
  const basculer = (id) => setChoisis((x) => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const creer = () => {
    let n = 0;
    let erreur = '';
    // Les catégories de départ du métier sont créées si elles manquent (commerce sans catégorie, ou catégorie supprimée)
    for (const nom of new Set(selection.filter((a) => prix[a.id] >= 0 && prix[a.id] !== null && prix[a.id] !== undefined).map((a) => a.categorie))) {
      if (!useKaislo.getState().d.categories.some((c) => c.nom === nom)) s.enregistrerCategorie({ id: null, nom, couleur: COULEURS[useKaislo.getState().d.categories.length % COULEURS.length] });
    }
    for (const a of selection) {
      const p = prix[a.id];
      if (!(p >= 0) || p === null || p === undefined) continue; // sans prix : pas créé
      const cat = useKaislo.getState().d.categories.find((c) => c.nom === a.categorie) || useKaislo.getState().d.categories[0];
      const err = s.enregistrerProduit({ id: null, categorieId: cat?.id, nom: a.nom, prix: p, promo: null, prixAchat: null, emoji: a.emoji, image: null, codeBarre: '', unite: typeCommerce(d.commerce.type).unite, suiviStock: false, stock: 0, seuilAlerte: 5, actif: true, groupes: [] });
      if (!err) n++; else erreur = err;
    }
    if (erreur) s.message(erreur, 'erreur');
    setCrees(n);
    noterVu(d.commerce.id);
    setEtape(3);
  };

  if (etape === 3) {
    return (
      <Feuille titre={tr('Vous êtes prêt')} sousTitre={tr('Étape 3 sur 3')} surFermer={fermer}>
        <div className="carte pile" style={{ textAlign: 'center' }}>
          <p style={{ fontSize: 40, margin: 0 }} aria-hidden="true">🎉</p>
          <h3>{crees ? tr('Votre carte est prête') : tr('Aucun article ajouté pour l’instant')}</h3>
          <p className="petit muet">{crees ? tr('{0} article(s) ajouté(s). Vous pouvez les modifier à tout moment.', [crees]) : tr('Ajoutez vos articles quand vous voulez, depuis l’écran Produits.')}</p>
        </div>
        <div className="pile" style={{ marginTop: 14 }}>
          {crees > 0 && <button className="btn bloc" style={{ background: 'var(--safran)', color: '#14211c' }} onClick={() => s.ouvrir('photos')}>{tr('Ajouter les photos (2 min)')}</button>}
          <button className={'btn bloc' + (crees > 0 ? ' secondaire' : '')} onClick={() => { s.fermer(); s.allerA('caisse'); }}>{tr('Faire ma première vente')}</button>
          <button className="btn secondaire bloc" onClick={() => { s.fermer(); s.allerA('produits'); }}>{tr('Voir mes articles')}</button>
        </div>
      </Feuille>
    );
  }

  if (etape === 2) {
    const remplis = selection.filter((a) => prix[a.id] > 0 || prix[a.id] === 0).length;
    return (
      <Feuille titre={tr('Entrez les prix')} sousTitre={tr('Étape 2 sur 3 · {0} sur {1}', [remplis, selection.length])} surFermer={fermer}
        pied={<button className="btn bloc" onClick={creer}>{remplis ? tr('Ajouter {0} article(s)', [remplis]) : tr('Continuer sans prix')}</button>}>
        <div className="premiers-pas-barre" aria-hidden="true" style={{ marginBottom: 12 }}><i style={{ width: (selection.length ? (remplis / selection.length) * 100 : 0) + '%' }} /></div>
        <p className="petit muet" style={{ marginBottom: 10 }}>{tr('Un article sans prix n’est pas ajouté : vous pourrez le créer plus tard.')}</p>
        <div className="pile" style={{ gap: 8 }}>
          {selection.map((a) => (
            <label key={a.id} className="carte ligne" style={{ gap: 12 }}>
              <span style={{ fontSize: 26 }} aria-hidden="true">{a.emoji}</span>
              <span className="grandit"><b>{a.nom}</b></span>
              <span style={{ width: 120 }}><ChampMontant valeur={prix[a.id] ?? null} surChanger={(v) => setPrix({ ...prix, [a.id]: v })} placeholder={dev} /></span>
            </label>
          ))}
        </div>
      </Feuille>
    );
  }

  const categories = [...new Set(propositions.map((a) => a.categorie))];
  return (
    <Feuille titre={tr('Votre carte de départ')} sousTitre={tr('Étape 1 sur 3')} surFermer={fermer}
      pied={(
        <div className="pile" style={{ gap: 8 }}>
          <button className="btn bloc" disabled={!selection.length} onClick={() => setEtape(2)}>{tr('Choisir ces {0} article(s)', [selection.length])}</button>
          <button className="btn secondaire bloc" onClick={fermer}>{tr('Je commence avec une carte vide')}</button>
        </div>
      )}>
      <p className="petit muet" style={{ marginBottom: 10 }}>{tr('Voici des articles courants pour votre métier. Touchez pour retirer ceux que vous ne vendez pas. Vous pourrez tout modifier.')}</p>
      {categories.map((c) => (
        <section key={c} aria-label={c} style={{ marginBottom: 12 }}>
          <h3 className="titre-groupe-menu">{c}</h3>
          <div className="pile" style={{ gap: 8 }}>
            {propositions.filter((a) => a.categorie === c).map((a) => (
              <button key={a.id} type="button" className="carte ligne" style={{ gap: 12, textAlign: 'left', width: '100%' }} aria-pressed={choisis.has(a.id)} onClick={() => basculer(a.id)}>
                <span style={{ fontSize: 26 }} aria-hidden="true">{a.emoji}</span>
                <b className="grandit">{a.nom}</b>
                <span className={'badge ' + (choisis.has(a.id) ? '' : 'rouge')}>{choisis.has(a.id) ? '✓' : '—'}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </Feuille>
  );
}
