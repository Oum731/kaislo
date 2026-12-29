'use client';
// Visites du site : d'où viennent les visiteurs (publicité, réseaux sociaux, recherche…), en temps réel. Mesure anonyme : voir api/lib/visites.php.
import { useCallback, useEffect, useState } from 'react';
import { paysParId } from '@/lib/donnees/modeles';
import { SITE_URL } from '@/config';

const PERIODES = [[1, 'Aujourd’hui'], [7, '7 jours'], [30, '30 jours']];
const ALERTES = [['chaque', 'Chaque visite'], ['utiles', 'Sans « direct ou inconnu »'], ['pubs', 'Seulement les pubs'], ['aucune', 'Aucune']];
const SOURCES_LIEN = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['google', 'Google'], ['whatsapp', 'WhatsApp'], ['autre', 'Autre']];
const heure = (iso) => { try { return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
const jourCourt = (iso) => { try { return new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }); } catch { return iso; } };

function Barres({ lignes, vide, nomDe }) {
  const max = Math.max(1, ...lignes.map((l) => l.visites));
  if (!lignes.length) return <p className="muet petit">{vide}</p>;
  return (
    <div className="pile" style={{ gap: 6 }}>
      {lignes.map((l) => (
        <div key={l.nom}>
          <div className="ligne" style={{ justifyContent: 'space-between', gap: 8 }}>
            <span className="petit">{nomDe ? nomDe(l.nom) : l.nom}{l.pubs ? <span className="badge" style={{ marginLeft: 6 }}>{l.pubs} pub</span> : null}{l.inscrits ? <span className="badge sombre" style={{ marginLeft: 6 }}>{l.inscrits} inscrit{l.inscrits > 1 ? 's' : ''}</span> : null}</span>
            <b className="petit">{l.visites}</b>
          </div>
          <div style={{ height: 6, background: 'var(--bordure, #e3e0d6)', borderRadius: 3 }}>
            <div style={{ width: (l.visites / max) * 100 + '%', height: 6, background: '#0e6b2f', borderRadius: 3 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function LienCampagne() {
  const [source, setSource] = useState('facebook');
  const [campagne, setCampagne] = useState('');
  const [copie, setCopie] = useState(false);
  const nettoyer = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const lien = `${SITE_URL}/?utm_source=${source}&utm_medium=pub&utm_campaign=${encodeURIComponent(nettoyer(campagne) || 'ma-campagne')}`;
  const copier = async () => { try { await navigator.clipboard.writeText(lien); setCopie(true); setTimeout(() => setCopie(false), 2000); } catch { window.prompt('Copiez ce lien :', lien); } };
  return (
    <div className="carte pile">
      <h3>Lien pour une publicité</h3>
      <p className="tres-petit muet">Utilisez ce lien comme adresse de destination de votre publicité : Kaislo saura quelle publicité amène chaque visiteur.</p>
      <div className="grille-2">
        <label className="champ"><span>Réseau</span><select value={source} onChange={(e) => setSource(e.target.value)}>{SOURCES_LIEN.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        <label className="champ"><span>Nom de la campagne</span><input value={campagne} onChange={(e) => setCampagne(e.target.value)} placeholder="Ex : boost décembre" maxLength={60} /></label>
      </div>
      <p className="tres-petit" style={{ wordBreak: 'break-all' }}>{lien}</p>
      <button className="btn secondaire petit" onClick={copier}>{copie ? 'Lien copié ✓' : 'Copier le lien'}</button>
    </div>
  );
}

export function VueVisites({ ctx, EnTeteAdmin }) {
  const [jours, setJours] = useState(7);
  const [d, setD] = useState(null);
  const [erreur, setErreur] = useState('');
  const charger = useCallback(() => ctx.api('GET', '/admin/visites?jours=' + jours).then((r) => { setD(r); setErreur(''); }).catch((e) => setErreur(e.message || 'Chargement impossible')), [ctx, jours]);
  useEffect(() => { setD(null); charger(); const m = setInterval(charger, 15000); return () => clearInterval(m); }, [charger]);
  const regler = async (mode) => { try { await ctx.api('POST', '/admin/visites/reglage', { alertes: mode }); setD((x) => ({ ...x, alertes: mode })); } catch (e) { setErreur(e.message); } };
  const nomPays = (c) => (c ? paysParId(c)?.nom || c : 'Inconnu');
  const maxJour = Math.max(1, ...(d?.parJour || []).map((j) => j.visites));
  const part = d && d.periode.visites ? Math.round((d.periode.pubs / d.periode.visites) * 100) : 0;
  return (
    <>
      <EnTeteAdmin surTitre="D’où viennent vos visiteurs" titre="Visites" />
      <div className="contenu pile" style={{ maxWidth: 900 }}>
        {erreur && <p className="alerte">{erreur}</p>}
        <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
          {PERIODES.map(([j, n]) => <button key={j} type="button" className={'btn petit' + (jours === j ? '' : ' secondaire')} onClick={() => setJours(j)}>{n}</button>)}
        </div>
        {!d ? <p className="muet petit">Chargement…</p> : (
          <>
            <div className="ad-kpis">
              <div className="ad-kpi"><span className="ad-kpi-t">Aujourd’hui</span><b>{d.aujourdhui.visiteurs}</b><span className="ad-kpi-s">visiteurs · {d.aujourdhui.pubs} venus d’une pub</span></div>
              <div className="ad-kpi"><span className="ad-kpi-t">{jours === 1 ? 'Dernières 24 h' : jours + ' derniers jours'}</span><b>{d.periode.visites}</b><span className="ad-kpi-s">visites · {d.periode.visiteurs} visiteurs distincts par jour</span></div>
              <div className="ad-kpi"><span className="ad-kpi-t">Commerces inscrits</span><b>{d.inscritsPeriode}</b><span className="ad-kpi-s">sur la période, avec leur origine</span></div>
              <div className="ad-kpi"><span className="ad-kpi-t">Venus d’une publicité</span><b>{d.periode.pubs}</b><span className="ad-kpi-s">{part} % des visites</span></div>
            </div>
            <div className="carte pile">
              <h3>14 derniers jours</h3>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 90 }}>
                {d.parJour.map((j) => (
                  <div key={j.jour} title={jourCourt(j.jour) + ' : ' + j.visites + ' visites, ' + j.pubs + ' pub'} style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}>
                    <div style={{ height: (j.pubs / maxJour) * 100 + '%', background: '#f5b800' }} />
                    <div style={{ height: ((j.visites - j.pubs) / maxJour) * 100 + '%', background: '#0e6b2f' }} />
                  </div>
                ))}
                {!d.parJour.length && <p className="muet petit">Pas encore de visite.</p>}
              </div>
              <p className="tres-petit muet"><span style={{ color: '#0e6b2f' }}>■</span> visites sans pub · <span style={{ color: '#f5b800' }}>■</span> visites venues d’une pub</p>
            </div>
            <div className="grille-ecran deux">
              <div className="carte pile"><h3>Comment ils sont arrivés</h3><Barres lignes={d.sources} vide="Aucune visite sur cette période." /></div>
              {d.assistants?.length > 0 && <div className="carte pile"><h3>Assistants IA</h3><p className="tres-petit muet">Visiteurs venus d’un lien dans une réponse de ChatGPT, Perplexity, Gemini, Claude…</p><Barres lignes={d.assistants} vide="—" /></div>}
              <div className="carte pile"><h3>Campagnes</h3><Barres lignes={d.campagnes} vide="Aucune campagne : ajoutez un lien de campagne à vos publicités (ci-dessous)." /></div>
              <div className="carte pile"><h3>Pages d’arrivée</h3><Barres lignes={d.pages} vide="—" /></div>
              <div className="carte pile"><h3>Pays</h3><Barres lignes={d.pays} vide="—" nomDe={nomPays} /></div>
              <div className="carte pile"><h3>Appareils</h3><Barres lignes={d.appareils} vide="—" /></div>
              <div className="carte pile">
                <h3>Alertes en direct</h3>
                <p className="tres-petit muet">Une notification sur vos appareils à chaque nouvelle visite (au plus une toutes les 15 secondes).</p>
                <div className="ligne" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {ALERTES.map(([m, n]) => <button key={m} type="button" className={'btn petit' + (d.alertes === m ? '' : ' secondaire')} onClick={() => regler(m)}>{n}</button>)}
                </div>
              </div>
            </div>
            <LienCampagne />
            <div className="carte pile">
              <h3>Dernières visites</h3>
              <div className="liste">
                {d.dernieres.map((v, i) => (
                  <div key={i} className="liste-item">
                    <span className="texte-commerce">
                      <b className="bloc-texte">{v.source}{v.source === 'Assistants IA' && v.support ? ' · ' + v.support : ''}{v.pub ? <span className="badge" style={{ marginLeft: 6 }}>pub</span> : null}{v.campagne ? <span className="muet"> · {v.campagne}</span> : null}</b>
                      <span className="tres-petit muet bloc-texte">{heure(v.le)} · {nomPays(v.pays)} · {v.appareil} · {v.chemin}</span>
                    </span>
                  </div>
                ))}
                {!d.dernieres.length && <p className="muet petit" style={{ padding: 16 }}>Aucune visite enregistrée pour le moment.</p>}
              </div>
            </div>
            <p className="tres-petit muet">Mesure anonyme : aucun cookie, aucune adresse IP gardée. Les robots, vos propres visites (connecté à l’espace Équipe) et l’application ne sont pas comptés. Les jours suivent l’heure UTC. Les « inscrits » sont les commerces créés dans le même onglet que la visite (origine gardée pendant l’onglet seulement) ; une inscription faite plus tard ou depuis l’application n’a pas d’origine. « Visiteurs distincts par jour » : une même personne revenue un autre jour compte à nouveau.</p>
          </>
        )}
      </div>
    </>
  );
}
