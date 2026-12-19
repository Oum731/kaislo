'use client';
// ------------------------------------------------------------
// ACCUEIL ADMIN : revenu récurrent, indicateurs (actifs, départs, conversion, activation), graphiques, rétention et abonnés à contacter.
// Les calculs sont dans lib/donnees/metriques-admin.js (testés) ; ici seulement l'affichage. Écran réservé à l'équipe : pas de traduction.
// ------------------------------------------------------------
import { useMemo } from 'react';
import { Icone } from '@/components/ui';
import { formatPrix, zeroDevise } from '@/lib/utils/format';
import { revenuRecurrent, serieRevenu, ajouterMois, evolutionPct, departs, conversionEssais, activation, parcours, inscriptionsEtAbonnes, retention, abonnesARisque } from '@/lib/donnees/metriques-admin';

const JOUR = 86400000;
const nomMois = (d) => d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '');

/** Évolution : en pourcentage ou en points ; « meilleur » = le sens qui est une bonne nouvelle. */
function Delta({ valeur, unite = '%', meilleur = 'haut', suffixe = '' }) {
  if (valeur === null || valeur === undefined) return <span className="an-evol neutre">nouveau</span>;
  if (valeur === 0) return <span className="an-evol neutre">stable{suffixe}</span>;
  const bien = meilleur === 'haut' ? valeur > 0 : valeur < 0;
  return <span className={'an-evol ' + (bien ? 'hausse' : 'baisse')}>{(valeur > 0 ? '+' : '−') + Math.abs(valeur).toLocaleString('fr-FR') + (unite === 'pts' ? ' pt' + (Math.abs(valeur) > 1 ? 's' : '') : ' %')}{suffixe}</span>;
}
const ecart = (a, b) => (a === null || b === null ? null : Math.round((a - b) * 10) / 10);

export function HautMetriques({ commerces, devise, encaisse, nbPaiements }) {
  const m = useMemo(() => {
    const maintenant = new Date();
    const debut = new Date(maintenant.getFullYear(), maintenant.getMonth(), 1);
    const debutPrec = new Date(maintenant.getFullYear(), maintenant.getMonth() - 1, 1);
    const mrr = revenuRecurrent(commerces, maintenant);
    const avant = revenuRecurrent(commerces, ajouterMois(maintenant, -1));
    const serie = serieRevenu(commerces, devise, maintenant, 6);
    const dep = departs(commerces, debut, maintenant);
    const depPrec = departs(commerces, debutPrec, debut);
    const conv = conversionEssais(commerces, maintenant, 90, 15);
    const convPrec = conversionEssais(commerces, maintenant, 180, 90);
    const act = activation(commerces, maintenant, 90, 3);
    const actPrec = activation(commerces, maintenant, 180, 90);
    const vus = commerces.filter((c) => c.tickets7 !== null && c.tickets7 !== undefined);
    return { mrr, evolution: evolutionPct(mrr[devise] || 0, avant[devise] || 0), serie, dep, depPrec, conv, convPrec, act, actPrec, actifs: vus.filter((c) => c.tickets7 > 0).length, chiffresVisibles: vus.length > 0 };
  }, [commerces, devise]);
  const max = Math.max(1, ...m.serie.map((p) => p.valeur));
  const pts = m.serie.map((p, i) => [(i / (m.serie.length - 1)) * 240, 74 - (p.valeur / max) * 64]);
  const ligne = pts.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join(' ');
  const total = Object.entries(m.mrr).map(([dev, v]) => formatPrix(v, dev)).join(' · ') || zeroDevise(devise);
  return (
    <>
      <div className="ad-hero-carte mt-hero">
        <div>
          <span className="ad-hero-t">Revenu récurrent mensuel (estimé)</span>
          <b className="ad-hero-v">{total}</b>
          <div className="mt-pastilles">
            {m.evolution !== null && <span className="ad-hero-pastille">{(m.evolution >= 0 ? '+' : '−') + Math.abs(m.evolution)} % vs mois dernier</span>}
            <span className="ad-hero-pastille">Encaissé ce mois : {encaisse} · {nbPaiements} paiement{nbPaiements > 1 ? 's' : ''}</span>
          </div>
          <span className="ad-hero-s">Estimation d’après les abonnements payés en cours</span>
        </div>
        <svg className="mt-spark" viewBox="0 0 240 84" preserveAspectRatio="none" role="img" aria-label="Revenu récurrent des 6 derniers mois">
          <path d={ligne + ' L240 84 L0 84Z'} fill="rgba(255,255,255,.16)" />
          <path d={ligne} fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="5" fill="#f5b014" />
        </svg>
      </div>
      <div className="ad-kpis mt-indicateurs">
        <div className="ad-kpi"><span className="ad-kpi-t">Commerces actifs</span><b>{m.chiffresVisibles ? m.actifs : '—'}</b><span className="ad-kpi-s">{m.chiffresVisibles ? 'ont vendu ces 7 jours, sur ' + commerces.length : 'chiffres réservés aux administrateurs'}</span></div>
        <div className="ad-kpi"><span className="ad-kpi-t">Départs ce mois</span><b>{m.dep.taux === null ? '—' : m.dep.taux.toLocaleString('fr-FR') + ' %'}</b><span className="ad-kpi-s">{m.dep.base ? m.dep.perdus + ' non renouvelé(s) sur ' + m.dep.base + ' · provisoire' : 'aucun abonné au 1er du mois'}</span>{m.dep.taux !== null && m.depPrec.taux !== null && <Delta valeur={ecart(m.dep.taux, m.depPrec.taux)} unite="pts" meilleur="bas" suffixe=" vs mois dernier" />}</div>
        <div className="ad-kpi"><span className="ad-kpi-t">Conversion des essais</span><b>{m.conv.taux === null ? '—' : m.conv.taux + ' %'}</b><span className="ad-kpi-s">{m.conv.total ? m.conv.payes + ' payants sur ' + m.conv.total + ' essais finis (90 j)' : 'aucun essai fini en 90 jours'}</span>{m.conv.taux !== null && m.convPrec.taux !== null && <Delta valeur={ecart(m.conv.taux, m.convPrec.taux)} unite="pts" suffixe=" vs 90 j avant" />}</div>
        <div className="ad-kpi"><span className="ad-kpi-t">Activation</span><b>{m.act.taux === null ? '—' : m.act.taux + ' %'}</b><span className="ad-kpi-s">{m.act.total ? '1re vente dans les 3 jours (' + m.act.actifs + '/' + m.act.total + ')' : 'pas assez d’inscrits'}</span>{m.act.taux !== null && m.actPrec.taux !== null && <Delta valeur={ecart(m.act.taux, m.actPrec.taux)} unite="pts" suffixe=" vs 90 j avant" />}</div>
      </div>
    </>
  );
}

const ETAPES_PARCOURS = { inscrits: 'Inscrits', article: 'Ont créé un article', vente: '1re vente (3 jours)', abonnes: 'Abonnés' };

export function BasMetriques({ commerces, ctx, lienWhatsApp }) {
  const m = useMemo(() => {
    const maintenant = new Date();
    return { mois: inscriptionsEtAbonnes(commerces, maintenant, 6), parcours: parcours(commerces, maintenant), retention: retention(commerces, maintenant, 4), risque: abonnesARisque(commerces, maintenant, 5), maintenant };
  }, [commerces]);
  const max = Math.max(1, ...m.mois.flatMap((x) => [x.inscrits, x.abonnes]));
  const couleur = (p) => `rgba(21, 132, 58, ${0.18 + (p / 100) * 0.55})`;
  return (
    <>
      <div className="mt-rangee">
        <div className="ad-carte">
          <h3>Inscriptions et nouveaux abonnés</h3>
          <div className="mt-barres" role="img" aria-label="Inscriptions et nouveaux abonnés des 6 derniers mois">
            {m.mois.map((x) => (
              <div key={x.cle} className="mt-col"><div className="mt-paire"><i className="a" style={{ height: Math.max(4, (x.inscrits / max) * 100) + '%' }} title={x.inscrits + ' inscrits'} /><i className="b" style={{ height: Math.max(4, (x.abonnes / max) * 100) + '%' }} title={x.abonnes + ' nouveaux abonnés'} /></div><span className="mt-val">{x.inscrits} · {x.abonnes}</span><span className="ad-lab">{nomMois(x.debut)}</span></div>
            ))}
          </div>
          <div className="ad-legende"><span><i className="a" />Inscriptions</span><span><i className="e" />Nouveaux abonnés (1er paiement)</span></div>
        </div>
        <div className="ad-carte">
          <h3>Parcours d’un nouveau commerce</h3>
          <div className="mt-parcours">
            {m.parcours.etapes.map((e) => (
              <div key={e.cle} className="mt-etape"><span>{ETAPES_PARCOURS[e.cle]}</span><div className="mt-piste"><i style={{ width: e.pct + '%' }} /></div><b>{e.pct} %</b></div>
            ))}
          </div>
          <p className="tres-petit muet">Sur les {m.parcours.n} commerce(s) inscrit(s) ces 90 derniers jours.</p>
        </div>
      </div>
      <div className="mt-rangee">
        <div className="ad-carte">
          <h3>Rétention des abonnés</h3>
          <table className="mt-coh">
            <thead><tr><th scope="col">1er paiement</th>{[1, 2, 3, 4].map((k) => <th key={k} scope="col">M+{k}</th>)}</tr></thead>
            <tbody>
              {m.retention.map((l) => (
                <tr key={l.debut.toISOString()}>
                  <th scope="row">{l.debut.toLocaleDateString('fr-FR', { month: 'long' })}<small> ({l.taille})</small></th>
                  {l.cases.map((p, i) => <td key={i} style={p === null ? undefined : { background: couleur(p) }}>{p === null ? '' : p + ' %'}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="tres-petit muet">Part des abonnés du mois encore abonnés le 1er des mois suivants. Entre parenthèses : le nombre d’abonnés du mois.</p>
        </div>
        <div className="ad-carte">
          <h3>Abonnés à contacter</h3>
          {!m.risque.length && <p className="petit muet">Aucun abonné à risque pour le moment.</p>}
          {m.risque.map(({ c, raison, jours }) => {
            const texte = raison === 'sansVente'
              ? `Bonjour ${(c.gerant || '').split(' ')[0]}, ici l’équipe Kaislo. Nous avons vu que ${c.commerce.nom} n’a pas enregistré de vente ces derniers jours : tout va bien ? Pouvons-nous vous aider ?`
              : `Bonjour ${(c.gerant || '').split(' ')[0]}, ici l’équipe Kaislo. L’abonnement de ${c.commerce.nom} se termine bientôt : souhaitez-vous le renouveler ? Nous restons disponibles pour vous aider.`;
            const lien = lienWhatsApp(c, texte);
            return (
              <div key={c.id} className="mt-risque">
                <button type="button" className="mt-risque-nom" onClick={() => ctx.ouvrir(c.id)}><b>{c.commerce.nom}</b><span className="tres-petit muet">{raison === 'sansVente' ? 'Abonné · aucune vente depuis 30 jours' : 'Abonnement : ' + (jours <= 0 ? 'expire aujourd’hui' : 'expire dans ' + jours + ' jour' + (jours > 1 ? 's' : ''))}</span></button>
                {lien && <a className="btn petit" href={lien} target="_blank" rel="noreferrer"><Icone nom="whatsapp" taille="sm" /> WhatsApp</a>}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
