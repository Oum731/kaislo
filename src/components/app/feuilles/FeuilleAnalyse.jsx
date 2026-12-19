'use client';
// ------------------------------------------------------------
// ANALYSE DES VENTES (gérant) : les ventes d'une période par catégorie ou par article, comparées à la période précédente,
// avec ce qu'il faut surveiller. Les chiffres viennent de analyserVentes() (lib/donnees/analyse-ventes.js), donc du rapport détaillé.
// ------------------------------------------------------------
import { useMemo, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { Feuille, Segment, Icone } from '@/components/ui';
import { analyserVentes } from '@/lib/donnees/analyse-ventes';
import { tr } from '@/lib/i18n';

const CONTRE = (enCours) => (enCours
  ? { jour: tr('vs hier à la même heure'), semaine: tr('vs même moment de la semaine dernière'), mois: tr('vs même moment du mois dernier'), annee: tr('vs même moment de l’année dernière') }
  : { jour: tr('vs hier'), semaine: tr('vs semaine dernière'), mois: tr('vs mois dernier'), annee: tr('vs année dernière') });

function Evolution({ valeur, suffixe = '' }) {
  if (valeur === null || valeur === undefined) return <span className="an-evol neutre">{tr('nouveau')}</span>;
  return <span className={'an-evol ' + (valeur < 0 ? 'baisse' : 'hausse')}>{(valeur > 0 ? '+' : valeur < 0 ? '−' : '') + Math.abs(valeur) + ' %'}{suffixe}</span>;
}

export function FeuilleAnalyse({ periode = 'semaine' }) {
  const s = useKaislo();
  const [type, setType] = useState(periode);
  const [onglet, setOnglet] = useState('categories');
  const a = useMemo(() => analyserVentes(s.d, type, new Date()), [s.d, type]);
  const maxCat = Math.max(1, ...a.categories.map((c) => c.total));
  return (
    <Feuille titre={tr('Analyse des ventes')} sousTitre={tr('Par catégorie et par article, comparées à la période précédente')} surFermer={s.fermer} pleine>
      <div className="pile">
        <Segment options={[['jour', tr('Jour')], ['semaine', tr('Semaine')], ['mois', tr('Mois')], ['annee', tr('Année')]]} valeur={type} surChanger={setType} />
        <Segment options={[['categories', tr('Catégories')], ['articles', tr('Articles')]]} valeur={onglet} surChanger={setOnglet} />
        <p className="tres-petit muet">{a.rapport.meta.titre}</p>
        {a.vide ? (
          <p className="astuce">{tr('Aucune vente sur cette période.')}</p>
        ) : (
          <>
            <div className="carte pile">
              <span className="petit muet">{tr('Ventes de la période')}</span>
              <div className="ligne espace" style={{ flexWrap: "wrap", gap: 6 }}><b className="chiffre" style={{ whiteSpace: "nowrap" }}>{s.prix(a.total)}</b><span><Evolution valeur={a.evolutionTotal} /> <span className="tres-petit muet">{CONTRE(a.enCours)[type]}</span></span></div>
            </div>
            {onglet === 'categories' ? (
              <div className="carte pile">
                {a.categories.map((c) => (
                  <div key={c.nom} className="an-ligne">
                    <div className="an-tete"><b>{c.nom}</b><span><b>{s.prix(c.total)}</b> <Evolution valeur={c.evolution} /></span></div>
                    <div className="an-barre" role="img" aria-label={c.part + ' %'}><i style={{ width: Math.max(3, (c.total / maxCat) * 100) + '%' }} /></div>
                    <span className="tres-petit muet">{tr('{0} % des ventes', [c.part])}</span>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <div className="carte pile">
                  <b>{tr('Les plus vendus')}</b>
                  {a.classement.map((x, i) => (
                    <div key={x.nom} className="an-article">
                      <span className={'an-rang' + (i === 0 ? ' premier' : '')}>{i + 1}</span>
                      <div className="an-article-nom"><b className="tronque">{x.nom}</b><span className="tres-petit muet">{tr('{0} vendu(s)', [x.quantite])}{x.tauxMarge !== null ? ' · ' + tr('marge {0} %', [x.tauxMarge]) : ''}</span></div>
                      <div className="an-article-droite"><b>{s.prix(x.total)}</b><Evolution valeur={x.evolution} /></div>
                    </div>
                  ))}
                </div>
                {(a.enBaisse.length > 0 || a.stockBas.length > 0) && (
                  <div className="an-surveiller">
                    <b><Icone nom="alerte" taille="sm" /> {tr('À surveiller')}</b>
                    {a.enBaisse.map((x) => <p key={x.nom} className="petit">{tr('« {0} » : {1} vendu(s) contre {2} la période d’avant.', [x.nom, x.quantite, x.avant])}</p>)}
                    {a.stockBas.length > 0 && <p className="petit">{tr('Stock bas : {0}', [a.stockBas.map((p) => `${p.nom} (${p.reste})`).join(', ')])}</p>}
                  </div>
                )}
                {a.meilleureMarge.length > 0 && (
                  <div className="carte pile">
                    <b>{tr('Meilleure marge')}</b>
                    {a.meilleureMarge.map((x) => (
                      <div key={x.nom} className="an-article">
                        <span className="an-rang etoile">★</span>
                        <div className="an-article-nom"><b className="tronque">{x.nom}</b><span className="tres-petit muet">{tr('marge {0} %', [x.tauxMarge])}</span></div>
                        <div className="an-article-droite"><b>{s.prix(x.marge)}</b><span className="tres-petit muet">{tr('gagnés')}</span></div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
            <button className="btn secondaire" onClick={() => s.ouvrir('rapport', { periode: type })}><Icone nom="carnet" taille="sm" /> {tr('Rapport détaillé (Excel, PDF)')}</button>
          </>
        )}
      </div>
    </Feuille>
  );
}
