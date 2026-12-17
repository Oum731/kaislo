'use client';
// « À la une » côté équipe : qui est en tête de sa ville en ce moment, offrir une journée ou en lancer une directement. Voir api/lib/a-la-une.php.
import { useCallback, useEffect, useState } from 'react';

const dateHeure = (iso) => { try { return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return iso; } };

export function VueALaUne({ ctx, commerces, EnTeteAdmin }) {
  const [d, setD] = useState(null);
  const [erreur, setErreur] = useState('');
  const [commerceId, setCommerceId] = useState('');
  const [msg, setMsg] = useState('');
  const charger = useCallback(() => ctx.api('GET', '/admin/a-la-une').then((r) => { setD(r); setErreur(''); }).catch((e) => setErreur(e.message || 'Chargement impossible')), [ctx]);
  useEffect(() => { charger(); }, [charger]);
  const agir = async (action) => {
    if (!commerceId) return;
    setMsg('');
    try { await ctx.api('POST', '/admin/a-la-une', { commerceId, action }); setMsg(action === 'credit' ? 'Journée offerte (le commerçant est prévenu).' : 'Le commerce est à la une pour 24 h.'); await charger(); } catch (e) { setMsg(e.message); }
  };
  const mode = async (auto) => { try { await ctx.api('POST', '/admin/a-la-une', { action: 'mode', mode: auto ? 'auto' : 'manuel' }); await charger(); } catch (e) { setMsg(e.message); } };
  const lancer = async (id) => { setMsg(''); try { await ctx.api('POST', '/admin/a-la-une', { commerceId: id, action: 'lancer' }); setMsg('Lancé pour 24 h.'); await charger(); } catch (e) { setMsg(e.message); } };
  const liste = (commerces || []).map((c) => c.commerce).filter(Boolean);
  return (
    <div className="pile">
      <EnTeteAdmin surTitre={d ? d.enCours.length + ' en cours' : ''} titre="À la une" />
      <div className="contenu pile" style={{ maxWidth: 720 }}>
        {erreur && <p className="alerte petit">{erreur}</p>}
        {d && (
          <div className="carte pile">
            <b>Mise en ligne des journées gagnées</b>
            <label className="ligne" style={{ gap: 8 }}><input type="checkbox" checked={d.auto} onChange={(e) => mode(e.target.checked)} /> <span className="petit">Automatique : la journée est lancée dès qu’un commerce la gagne</span></label>
            <p className="petit muet">{d.auto ? 'Si une règle bloque (boutique fermée, ville pleine), la journée reste en attente ci-dessous.' : 'Manuel : vous recevez une notification et lancez la journée ci-dessous.'}</p>
          </div>
        )}
        <div className="carte pile">
          <b>Offrir ou lancer une journée</b>
          <label className="champ"><span>Commerce</span>
            <select value={commerceId} onChange={(e) => setCommerceId(e.target.value)}>
              <option value="">Choisir…</option>
              {liste.map((c) => <option key={c.id} value={c.id}>{c.nom} · {c.ville}</option>)}
            </select>
          </label>
          <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn" disabled={!commerceId} onClick={() => agir('credit')}>Offrir 1 journée</button>
            <button type="button" className="btn secondaire" disabled={!commerceId} onClick={() => agir('activer')}>Lancer maintenant (24 h)</button>
          </div>
          {msg && <p className="petit">{msg}</p>}
          {d && <p className="petit muet">{d.maxParVille} commerces au plus à la une en même temps dans une ville.</p>}
        </div>
        <div className="carte pile">
          <b>À la une maintenant</b>
          {d && !d.enCours.length && <p className="muet petit">Personne pour le moment.</p>}
          {d && d.enCours.map((x) => <p key={x.commerceId + x.debut} className="petit"><b>{x.nom}</b> · {x.ville} · jusqu’à {dateHeure(x.fin)}</p>)}
        </div>
        <div className="carte pile">
          <b>Journées gagnées, pas encore utilisées</b>
          {d && !d.avecCredits.length && <p className="muet petit">Aucune.</p>}
          {d && d.avecCredits.map((x) => <p key={x.commerceId} className="petit"><b>{x.nom}</b> · {x.ville} · {x.credits} journée(s) <button type="button" className="btn secondaire" style={{ marginLeft: 8 }} onClick={() => lancer(x.commerceId)}>Lancer</button></p>)}
        </div>
      </div>
    </div>
  );
}
