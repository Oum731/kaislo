'use client';
// ------------------------------------------------------------
// ÉCRAN PRODUITS : articles par catégorie (prix, promo, marge),
// et catégories (gérant). Les vendeurs autorisés peuvent ajouter
// et modifier des articles, mais pas les supprimer.
// ------------------------------------------------------------
import { stockDe } from '@/lib/donnees/stock.js';
import { useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { Icone, Segment, Interrupteur, ImageStockee, initiales } from '@/components/ui';
import { EnTete } from '../EnTete';
import { tr } from '@/lib/i18n';

export default function Produits() {
  const s = useKaislo();
  const { d } = s;
  const [onglet, setOnglet] = useState('articles');
  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState('tous'); // tous | actif | masque | promo | enLigne
  const sansPhoto = d.produits.filter((p) => p.actif && !p.image).length;
  const r = recherche.trim().toLowerCase();
  const enPromo = (p) => p.promo !== null && p.promo !== undefined && p.promo < p.prix;
  const nb = { actif: d.produits.filter((p) => p.actif).length, masque: d.produits.filter((p) => !p.actif).length, promo: d.produits.filter(enPromo).length, enLigne: d.produits.filter((p) => p.enLigne).length };
  const garde = (p) => filtre === 'tous' || (filtre === 'actif' && p.actif) || (filtre === 'masque' && !p.actif) || (filtre === 'promo' && enPromo(p)) || (filtre === 'enLigne' && p.enLigne);

  return (
    <>
      <EnTete surTitre={tr('{0} articles · {1} catégories', [d.produits.length, d.categories.length])} titre={tr('Produits')}>
        {onglet === 'articles' && s.peut('peutGererProduits') && (
          <button className="btn secondaire cache-mobile" onClick={() => s.ouvrir('importProduits')}><Icone nom="installer" /> {tr('Importer')}</button>
        )}
        <button className="btn cache-mobile" onClick={() => (onglet === 'articles' ? s.ouvrir('produit') : s.ouvrir('categorie'))}>
          <Icone nom="plus" /> {onglet === 'articles' ? tr('Nouvel article') : tr('Nouvelle catégorie')}
        </button>
      </EnTete>
      <div className="contenu" style={{ maxWidth: 980 }}>
        {s.peut('peutGererProduits') && (
          <div style={{ maxWidth: 420, marginBottom: 14 }}>
            <Segment options={[['articles', tr('Articles')], ['categories', tr('Catégories')]]} valeur={onglet} surChanger={setOnglet} />
          </div>
        )}

        {onglet === 'articles' && (
          <>
            {sansPhoto > 0 && s.peut('peutGererProduits') && (
              <div className="carte pile" style={{ marginBottom: 12, borderColor: 'var(--safran)', maxWidth: 560 }}>
                <b>{tr('{0} article(s) sans photo', [sansPhoto])}</b>
                <p className="petit muet">{tr('Les clients commandent plus quand ils voient le plat ou l’article.')}</p>
                <button className="btn" onClick={() => s.ouvrir('photos')}><Icone nom="photo" taille="sm" /> {tr('Ajouter les photos')}</button>
              </div>
            )}
            <div className="stock-etats quatre" role="group" aria-label={tr('Filtrer les articles')} style={{ marginBottom: 12 }}>
              {[['actif', 'bon', tr('En vente'), nb.actif], ['masque', 'neutre', tr('Masqués'), nb.masque], ['promo', 'bas', tr('Promo'), nb.promo], ['enLigne', 'bon', tr('En ligne'), nb.enLigne]].map(([cle, classe, libelle, n]) => (
                <button key={cle} className={`${classe} ${filtre === cle ? 'on' : ''}`} onClick={() => setFiltre(filtre === cle ? 'tous' : cle)} aria-pressed={filtre === cle}>
                  <span className="n">{n}</span>
                  <span className="l"><i />{libelle}</span>
                </button>
              ))}
            </div>
            <label className="recherche">
              <Icone nom="recherche" taille="sm" />
              <input type="search" placeholder={tr('Rechercher un article ou un code-barres…')} value={recherche} onChange={(e) => setRecherche(e.target.value)} />
            </label>
            {s.peut('peutGererProduits') && (
              <button className={`btn secondaire bloc ${d.produits.length ? 'seulement-mobile' : ''}`} style={{ marginTop: 10 }} onClick={() => s.ouvrir('importProduits')}>
                <Icone nom="installer" /> {tr('Importer depuis Excel')}
              </button>
            )}
            {d.categories.map((c) => {
              const liste = d.produits.filter((p) => p.categorieId === c.id && garde(p) && (!r || p.nom.toLowerCase().includes(r) || p.codeBarre === r));
              if ((r || filtre !== 'tous') && !liste.length) return null;
              return (
                <div key={c.id}>
                  <div className="entete-section">
                    <p className="section-titre">{c.nom}</p>
                    <button className="lien" onClick={() => s.ouvrir('produit', { categorieId: c.id })}>{tr('+ Ajouter')}</button>
                  </div>
                  <div className={`liste teinte-${c.couleur}`}>
                    {liste.map((p) => {
                      const prixVente = p.promo !== null && p.promo !== undefined && p.promo < p.prix ? p.promo : p.prix;
                      const marge = p.prixAchat > 0 && prixVente > 0 ? Math.round(((prixVente - p.prixAchat) / prixVente) * 100) : null;
                      return (
                        <div key={p.id} className={`liste-item cliquable ${p.actif ? '' : 'inactif'}`} onClick={() => s.ouvrir('produit', { produit: p })}>
                          <ImageStockee reference={p.image} className="mini-photo" alt="" secours={<span className="mini-emoji">{initiales(p.nom)}</span>} />
                          <span className="grandit">
                            <span className="ligne" style={{ gap: 6 }}>
                              <b className="tronque">{p.nom}</b>
                              {prixVente < p.prix && <span className="badge safran">{tr('Promo')}</span>}
                              {!p.actif && <span className="badge gris">{tr('Masqué')}</span>}
                            </span>
                            <span className="tres-petit muet tronque bloc-texte">
                              {prixVente < p.prix ? <><s>{s.prix(p.prix)}</s> <b>{s.prix(prixVente)}</b></> : <b>{s.prix(p.prix)}</b>}
                              {p.groupes.length > 0 && ' · ' + p.groupes.map((g) => g.nom).join(', ')}
                            </span>
                            <span className="produit-pastilles">
                              {marge !== null && <span className={'marge-pastille ' + (marge >= 30 ? 'haute' : marge < 10 ? 'faible' : '')}>{tr('marge {0} %', [marge])}</span>}
                              {p.suiviStock && <span className={'marge-pastille ' + (stockDe(p) <= 0 ? 'faible' : '')}>{tr('stock {0}', [stockDe(p)])}</span>}
                              {p.enLigne && <span className="marge-pastille">{tr('En ligne')}</span>}
                            </span>
                          </span>
                          <span onClick={(e) => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <button type="button" className="icone-btn" aria-label={tr('Partager ce produit')} onClick={() => s.ouvrir('partageProduit', { produit: p })}><Icone nom="partager" taille="sm" /></button>
                            <Interrupteur actif={p.actif} surChanger={() => s.basculerProduit(p.id)} label={p.actif ? tr('Masquer de la vente') : tr('Afficher à la vente')} />
                          </span>
                        </div>
                      );
                    })}
                    {!liste.length && <p className="muet petit" style={{ padding: 16 }}>{tr('Aucun article dans cette catégorie.')}</p>}
                  </div>
                </div>
              );
            })}
                        <button className="bouton-flottant seulement-mobile" onClick={() => s.ouvrir('produit')}><Icone nom="plus" /> {tr('Article')}</button>
          </>
        )}

        {onglet === 'categories' && (
          <>
            <div className="liste">
              {d.categories.map((c, i) => (
                <div key={c.id} className={`liste-item teinte-${c.couleur}`}>
                  <span className="mini-emoji">{c.nom.charAt(0)}</span>
                  <button className="grandit" style={{ textAlign: 'left' }} onClick={() => s.ouvrir('categorie', { categorie: c })}>
                    <b className="bloc-texte">{c.nom}</b>
                    <span className="tres-petit muet">{tr('{0} articles', [d.produits.filter((p) => p.categorieId === c.id).length])}</span>
                  </button>
                  <button className="icone-btn" onClick={() => s.deplacerCategorie(c.id, -1)} disabled={i === 0} aria-label={tr('Monter')}><Icone nom="haut" taille="sm" /></button>
                  <button className="icone-btn" onClick={() => s.deplacerCategorie(c.id, 1)} disabled={i === d.categories.length - 1} aria-label={tr('Descendre')}><Icone nom="bas" taille="sm" /></button>
                </div>
              ))}
            </div>
            <p className="tres-petit muet centre" style={{ marginTop: 18 }}>{tr('L’ordre des catégories est celui de l’écran de vente.{0}', [!s.estGerant() && tr(' Seul le gérant peut supprimer une catégorie.')])}</p>
            <button className="bouton-flottant seulement-mobile" onClick={() => s.ouvrir('categorie')}><Icone nom="plus" /> {tr('Catégorie')}</button>
          </>
        )}
      </div>
    </>
  );
}
