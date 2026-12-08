'use client';
// ------------------------------------------------------------
// Tableau de bord sombre du gérant (boutiques et restaurants) :
// rayons en pastilles, articles populaires, rapport des commandes
// et panneau des commandes en ligne (statut modifiable d'un geste).
// ------------------------------------------------------------
import { useCallback, useEffect, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { Icone, ImageStockee } from '@/components/ui';
import { appelApi } from '@/lib/api';
import { estServeur } from '@/lib/donnees/synchro';
import { useEnDirect } from '@/lib/rafraichir';
import { formatDate, formatHeure } from '@/lib/utils/format';
import { tr } from '@/lib/i18n';

// Étapes d'une commande : acceptée → prête → (en route, si livraison) → livrée. Livrée ou retirée : elle devient une vente (chiffres, rapports, stock).
const suivant = (c) => ({ nouvelle: 'confirmee', confirmee: 'prete', prete: c.mode === 'retrait' ? 'livree' : 'en_route', en_route: 'livree' }[c.statut]);
const libelle = (id) => ({ nouvelle: tr('Nouvelle'), confirmee: tr('Confirmée'), prete: tr('Prête'), en_route: tr('En route'), livree: tr('Livrée'), annulee: tr('Annulée') }[id] || id);
const action = (c) => ({ nouvelle: tr('Confirmer'), confirmee: tr('Prête'), prete: c.mode === 'retrait' ? tr('Retirée') : tr('En route'), en_route: tr('Livrée') }[c.statut]);
const initiales = (nom) => (nom || '?').trim().slice(0, 2).toUpperCase();

export function BarreRecherche({ valeur, surChanger }) {
  return (
    <label className="tb-recherche">
      <Icone nom="recherche" taille="sm" />
      <input type="search" value={valeur} onChange={(e) => surChanger(e.target.value)} placeholder={tr('Rechercher un article, un ticket…')} aria-label={tr('Rechercher')} />
    </label>
  );
}

export function Rayons({ choix, surChoisir }) {
  const s = useKaislo();
  const { d } = s;
  const cats = (d.categories || []).filter((c) => d.produits.some((p) => p.actif && p.categorieId === c.id));
  if (!cats.length) return null;
  return (
    <section className="tb-bloc">
      <h3>{tr('Rayons')}</h3>
      <div className="tb-rayons">
        <button type="button" className={'tb-rayon' + (!choix ? ' actif' : '')} onClick={() => surChoisir(null)}><span className="tb-rond">✦</span><b>{tr('Tout')}</b></button>
        {cats.map((c) => {
          const p = d.produits.find((x) => x.actif && x.categorieId === c.id);
          return (
            <button type="button" key={c.id} className={'tb-rayon' + (choix === c.id ? ' actif' : '')} onClick={() => surChoisir(choix === c.id ? null : c.id)}>
              <span className="tb-rond">{p?.image ? <ImageStockee reference={p.image} alt="" secours={<span>{p.emoji || initiales(c.nom)}</span>} /> : (p?.emoji || initiales(c.nom))}</span>
              <b>{c.nom}</b>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function Populaires({ st, categorie, recherche }) {
  const s = useKaislo();
  const { d } = s;
  const q = recherche.trim().toLowerCase();
  const ventes = new Map(st.produits.map((e) => [e.nom, e]));
  const liste = d.produits
    .filter((p) => p.actif && (!categorie || p.categorieId === categorie) && (!q || p.nom.toLowerCase().includes(q)))
    .map((p) => ({ p, vendu: ventes.get(p.nom)?.quantite || 0 }))
    .sort((a, b) => b.vendu - a.vendu)
    .slice(0, 8);
  return (
    <section className="tb-bloc">
      <div className="ligne espace"><h3>{tr('Articles populaires')}</h3><button className="lien" onClick={() => s.allerA('produits')}>{tr('Tout voir')}</button></div>
      <div className="tb-cartes">
        {liste.map(({ p, vendu }) => (
          <button type="button" key={p.id} className="tb-article" onClick={() => s.ouvrir('produit', { produit: p })}>
            <span className="tb-photo">{p.image ? <ImageStockee reference={p.image} alt="" secours={<span>{p.emoji || initiales(p.nom)}</span>} /> : <span>{p.emoji || initiales(p.nom)}</span>}</span>
            <b className="tronque">{p.nom}</b>
            <span className="tb-prix">{s.prix(p.prix)}</span>
            <span className="tres-petit">{vendu ? tr('{0} vendus', [vendu]) : tr('Pas encore vendu')}</span>
          </button>
        ))}
        {!liste.length && <p className="petit tb-muet">{tr('Aucun article trouvé.')}</p>}
      </div>
    </section>
  );
}

export function RapportCommandes({ recherche }) {
  const s = useKaislo();
  const q = recherche.trim().toLowerCase();
  const lignes = [...s.d.ventes]
    .filter((v) => !q || String(v.numero).includes(q) || (v.clientNom || '').toLowerCase().includes(q))
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 8);
  return (
    <section className="tb-bloc">
      <div className="ligne espace"><h3>{tr('Rapport des commandes')}</h3><button className="lien" onClick={() => s.allerA('ventes')}>{tr('Tout voir')}</button></div>
      <div className="tb-table" role="table">
        <div className="tb-tr tb-th" role="row"><span>{tr('Ticket')}</span><span>{tr('Client')}</span><span>{tr('Date')}</span><span className="tb-droite">{tr('Montant')}</span><span>{tr('Statut')}</span></div>
        {lignes.map((v) => (
          <button type="button" key={v.id} className="tb-tr" role="row" onClick={() => s.ouvrir('ticket', { vente: v })}>
            <span>#{v.numero}</span>
            <span className="tronque">{v.clientNom || tr('Client comptoir')}</span>
            <span>{formatDate(v.date).slice(0, 5)} {formatHeure(v.date)}</span>
            <span className="tb-droite">{s.prix(v.total)}</span>
            <span><i className={'tb-badge ' + (v.annulee ? 'rouge' : v.paiement === 'Crédit' ? 'safran' : 'vert')}>{v.annulee ? tr('Annulée') : v.paiement === 'Crédit' ? tr('À crédit') : tr('Payée')}</i></span>
          </button>
        ))}
        {!lignes.length && <p className="petit tb-muet" style={{ padding: 12 }}>{tr('Aucune commande.')}</p>}
      </div>
    </section>
  );
}

export function CommandesEnLigne({ limite = 5, complet = false }) {
  const s = useKaislo();
  const [liste, setListe] = useState(null);
  const actif = estServeur(s.d) && !s.estDemoActuel();
  const charger = useCallback(() => {
    if (actif) appelApi('GET', '/commandes-en-ligne', null, s.jetonServeur()).then((r) => setListe(r.commandes || [])).catch(() => setListe([]));
  }, [actif, s]);
  useEffect(() => { charger(); }, [actif]); // eslint-disable-line react-hooks/exhaustive-deps
  useEnDirect(charger, 15000);
  const avancer = async (c) => {
    try { await appelApi('POST', '/commandes-en-ligne', { id: c.id, statut: suivant(c) }, s.jetonServeur()); charger(); } catch (e) { s.message(e.message, 'erreur'); }
  };
  if (!actif) return null;
  const ouvertes = (liste || []).filter((c) => !['livree', 'annulee'].includes(c.statut));
  const terminees = (liste || []).filter((c) => ['livree', 'annulee'].includes(c.statut));
  const modeTexte = (c) => (c.mode === 'retrait' ? tr('À retirer') : tr('Livraison'));
  return (
    <section className="tb-bloc">
      <div className="ligne espace"><h3>{tr('Commandes en ligne')}</h3><button className="lien" onClick={() => s.ouvrir('commandesEnLigne')}>{tr('Détails et livreur')}</button></div>
      <div className="pile" style={{ gap: 10 }}>
        {ouvertes.slice(0, limite).map((c) => (
          <div key={c.id} className="tb-cmd">
            <div className="ligne espace"><b>#{c.numero} · {c.client?.nom || ''}</b><i className={'tb-badge ' + (c.statut === 'nouvelle' ? 'safran' : 'vert')}>{libelle(c.statut)}</i></div>
            <p className="tres-petit tb-muet">{modeTexte(c)} · {(c.lignes || []).map((l) => l.quantite + ' × ' + l.nom).join(', ')}</p>
            <div className="ligne espace"><b>{s.prix(c.total)}</b>{suivant(c) && <button className="btn petit" onClick={() => avancer(c)}>{action(c)}</button>}</div>
          </div>
        ))}
        {liste && !ouvertes.length && <p className="petit tb-muet">{tr('Aucune commande en attente.')}</p>}
        {terminees.length > 0 && <p className="tres-petit tb-muet" style={{ marginTop: 6 }}>{tr('Terminées (comptées dans vos ventes)')}</p>}
        {terminees.slice(0, complet ? 8 : 3).map((c) => (
          <div key={c.id} className="tb-cmd">
            <div className="ligne espace"><b>#{c.numero} · {c.client?.nom || ''}</b><i className={'tb-badge ' + (c.statut === 'annulee' ? 'rouge' : 'vert')}>{libelle(c.statut)}</i></div>
            <div className="ligne espace"><span className="tres-petit tb-muet">{formatDate(c.modifieLe || c.creeLe).slice(0, 5)} · {modeTexte(c)}</span><b>{s.prix(c.total)}</b></div>
          </div>
        ))}
      </div>
    </section>
  );
}
