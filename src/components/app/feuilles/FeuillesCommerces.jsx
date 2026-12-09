'use client';
// ------------------------------------------------------------
// Plusieurs commerces pour un gérant : liste (avec le total des abonnements) et ajout d'un commerce.
// Chaque activité (épicerie, restaurant…) est un commerce à part : son abonnement, son stock, ses ventes et ses
// comptes du soir ne se mélangent pas avec ceux des autres.
// ------------------------------------------------------------
import { sansAbonnement } from '../ecrans/Abonnement';
import { quartiersExemples } from '@/lib/donnees/liste-pays';
import { reglementRestauration, typeRefuse } from '@/lib/donnees/restauration';
import { ConfirmationRestauration } from '../AvisRestauration';
import { useEffect, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { Feuille, Icone, ChampVille, ChampTypePrecis, Segment, ChampMotDePasse } from '@/components/ui';
import { appelApi } from '@/lib/api';
import { TYPES_COMMERCE } from '@/lib/donnees/modeles';
import { etatAbonnement, LIBELLES_STATUT } from '@/lib/donnees/abonnement';
import { formuleDuType, prixAbonnement, catalogueEnVigueur, REGLES_TARIFS } from '@/lib/donnees/tarifs';
import { formatPrix } from '@/lib/utils/format';
import { chemin } from '@/config';
import { tr, tt } from '@/lib/i18n';

const libelleType = (id) => tt(TYPES_COMMERCE.find((t) => t.id === id)?.nom || id);

// ---------- Vue d'ensemble : ventes de tous mes commerces sur une période ----------
function VueEnsemble() {
  const s = useKaislo();
  const [periode, setPeriode] = useState('jour');
  const [r, setR] = useState(null);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    const debut = new Date(); debut.setHours(0, 0, 0, 0);
    if (periode === 'semaine') debut.setDate(debut.getDate() - 6);
    if (periode === 'mois') debut.setDate(1);
    const fin = new Date(); fin.setHours(23, 59, 59, 999);
    setErreur('');
    appelApi('GET', '/commerces/resume?du=' + encodeURIComponent(debut.toISOString()) + '&au=' + encodeURIComponent(new Date(fin.getTime() + 1).toISOString()), null, s.jetonServeur())
      .then(setR).catch((e) => { setR(null); setErreur(e.horsLigne ? tr('Pas de connexion internet : réessayez quand le réseau est revenu.') : e.message); });
  }, [periode]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="carte pile">
      <b>{tr('Vue d’ensemble de mes commerces')}</b>
      <Segment options={[['jour', tr('Aujourd’hui')], ['semaine', tr('7 jours')], ['mois', tr('Ce mois')]]} valeur={periode} surChanger={setPeriode} />
      {erreur && <p className="alerte petit">{erreur}</p>}
      {r && r.commerces.map((c) => (
        <div key={c.commerceId} className="ligne" style={{ justifyContent: 'space-between', gap: 8 }}>
          <span className="petit"><b>{c.nom}</b><br /><span className="tres-petit muet">{tr('{0} ticket(s)', [c.tickets])}{c.depenses > 0 ? ' · ' + tr('dépenses {0}', [formatPrix(c.depenses, c.devise)]) : ''}</span></span>
          <b className="chiffre">{formatPrix(c.chiffreAffaires, c.devise)}</b>
        </div>
      ))}
      {r && r.totaux.map((t) => <p key={t.devise} className="petit" style={{ margin: 0 }}><b>{tr('Total {0}', [t.devise])} : {formatPrix(t.chiffreAffaires, t.devise)}</b> · {tr('{0} ticket(s)', [t.tickets])}</p>)}
      <p className="tres-petit muet">{tr('D’après les ventes déjà envoyées au serveur : un appareil resté hors connexion apparaît après sa synchronisation.')}</p>
    </div>
  );
}

// ---------- Liste des commerces et total ----------
export function FeuilleCommerces() {
  const s = useKaislo();
  const [erreur, setErreur] = useState('');
  useEffect(() => { s.chargerMesCommerces(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const demo = s.estDemoActuel();
  const c0 = s.d.commerce;
  // Démo : le commerce de démonstration + ceux qu'on ajoute pour essayer (rien n'est enregistré)
  const liste = demo
    ? [{ commerceId: c0.id, nom: c0.nom, type: c0.type, ville: c0.ville, abonnement: c0.abonnement, tarif: { devise: c0.devise, remiseMulti: 0, parMois: prixAbonnement({ formule: formuleDuType(c0.type), devise: c0.devise, mode: catalogueEnVigueur() ? 'catalogue' : 'base' }).parMois } }, ...s.commercesDemo]
    : s.commercesGerant();
  const totaux = {};
  for (const c of liste) totaux[c.tarif.devise] = (totaux[c.tarif.devise] || 0) + c.tarif.parMois;
  const ouvrir = async (id) => { setErreur(''); if (demo) return id === c0.id ? s.fermer() : setErreur(tr('Démo : avec un vrai compte, ce commerce s’ouvrirait ici avec son propre stock et ses propres ventes.')); const e = await s.basculerCommerce(id); if (e) setErreur(e); };
  return (
    <Feuille titre={tr('Mes commerces')} surFermer={s.fermer} pied={<button className="btn bloc" onClick={() => s.ouvrir('ajoutCommerce')}><Icone nom="plus" /> {tr('Ajouter un commerce')}</button>}>
      <div className="pile">
        <p className="petit muet">{tr('Un seul numéro et un seul code PIN pour tous vos commerces. Chaque activité a son propre abonnement, son stock, ses ventes et ses comptes du soir : rien ne se mélange.')}</p>
        {demo && <p className="info-verte petit">{tr('Démo : essayez d’ajouter un commerce pour voir le prix et le total. Rien n’est créé.')}</p>}
        {erreur && <p className="alerte">{erreur}</p>}
        {!demo && liste.length > 1 && <VueEnsemble />}
        <div className="liste">
          {liste.map((c) => {
            const etat = etatAbonnement(c.abonnement);
            const courant = c.commerceId === s.d.commerce.id;
            return (
              <button key={c.commerceId} className="liste-item" onClick={() => ouvrir(c.commerceId)} disabled={s.connexionEnCours}>
                <span className="mini-emoji teinte-vert"><Icone nom={courant ? 'ok' : 'caisse'} /></span>
                <span className="texte-commerce">
                  <b>{c.nom}</b>
                  <span className="petit muet" style={{ display: 'block' }}>{libelleType(c.type)} · {c.ville}</span>
                  <span className="tres-petit muet" style={{ display: 'block' }}>
                    {sansAbonnement(c) ? tr('Commission sur les commandes · pas d’abonnement') : tr('{0} par mois', [formatPrix(c.tarif.parMois, c.tarif.devise)])}{!sansAbonnement(c) && c.tarif.remiseMulti > 0 ? ' · ' + tr('remise de {0} % comprise', [c.tarif.remiseMulti]) : ''}
                  </span>
                </span>
                <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                  <span className={`badge ${{ essai: 'safran', actif: '', expire: 'rouge', suspendu: 'rouge' }[etat.statut]}`}>{tr(LIBELLES_STATUT[etat.statut])}</span>
                  {courant && <span className="tres-petit muet">{tr('Ouvert')}</span>}
                </span>
              </button>
            );
          })}
        </div>
        {liste.length > 1 && (
          <div className="carte pile">
            <p className="petit muet">{tr('Total de tous vos abonnements')}</p>
            {Object.entries(totaux).map(([devise, montant]) => <b key={devise} style={{ fontSize: 22 }}>{tr('{0} par mois', [formatPrix(montant, devise)])}</b>)}
            <p className="tres-petit muet">{tr('Vous payez tout en une seule fois : demandez-le à l’équipe Kaislo (bouton « Discuter avec nous »). Chaque commerce garde ses propres rapports de ventes.')}</p>
          </div>
        )}
      </div>
    </Feuille>
  );
}

// ---------- Ajouter un commerce ----------
export function FeuilleAjoutCommerce() {
  const s = useKaislo();
  const [f, setF] = useState({ nom: '', type: 'epicerie', typePrecis: '', ville: s.d.commerce.ville || '', quartier: '', pin: '', accepte: false, avisResto: false });
  const [erreur, setErreur] = useState('');
  const demo = s.estDemoActuel();
  const devise = s.d.commerce.devise;
  const formule = formuleDuType(f.type);
  // Le commerce ajouté est au moins le 2e : remise multi-commerce
  // Un commerce ajouté n'a pas de code parrain : il suit le prix catalogue quand celui-ci est en vigueur
  const prix = prixAbonnement({ formule, devise, multi: true, mode: catalogueEnVigueur() ? 'catalogue' : 'base' }).parMois;
  const valider = async (e) => {
    e.preventDefault();
    setErreur('');
    if (!f.accepte && !demo) return setErreur(tr('Merci d’accepter les conditions d’utilisation pour continuer'));
    if (!demo && reglementRestauration(s.d.commerce.pays, f.type) === 'avis' && !f.avisResto) return setErreur(tr('Merci de confirmer que vous restez responsable du respect des règles de votre pays'));
    const err = await s.ajouterCommerce(f);
    if (err) setErreur(err);
  };
  const chaque = REGLES_TARIFS.remiseMultiCommerce;
  return (
    <Feuille titre={tr('Ajouter un commerce')} surFermer={s.fermer} pied={
      <button type="submit" form="form-ajout-commerce" className="btn grand bloc" disabled={s.connexionEnCours || (!f.accepte && !demo)}>{s.connexionEnCours ? tr('Création…') : tr('Créer ce commerce')}</button>
    }>
      <form id="form-ajout-commerce" className="ajout-commerce" onSubmit={valider}>
        <p className="introduction">
          <span className="mini-emoji teinte-vert"><Icone nom="caisse" /></span>
          <span>{tr('Une activité = un commerce, avec son stock, ses ventes et son abonnement.')}</span>
        </p>
        <label className="champ"><span>{tr('Nom du commerce')}</span><input value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} placeholder={tr('Ex : Chez Awa Restaurant')} autoFocus /></label>
        <div className="duo">
          <label className="champ"><span>{tr('Activité')}</span>
            <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
              {TYPES_COMMERCE.filter((t) => reglementRestauration(s.d.commerce.pays, t.id) !== 'desactive' && !typeRefuse(s.d.commerce.pays, t.id)).map((t) => <option key={t.id} value={t.id}>{tt(t.nom)}</option>)}
            </select>
          </label>
          <ChampVille libelle={tr('Ville')} pays={s.d.commerce.pays} valeur={f.ville} surChanger={(v) => setF({ ...f, ville: v })} />
        </div>
        {f.type === 'autre' && <ChampTypePrecis valeur={f.typePrecis} surChanger={(v) => setF((c) => ({ ...c, typePrecis: v }))} />}
        <label className="champ"><span>{tr('Quartier')}</span><input value={f.quartier} onChange={(e) => setF({ ...f, quartier: e.target.value })} placeholder={tr('Ex : {0}', [quartiersExemples(s.d.commerce.pays)])} /></label>
        <div className="prix-commerce">
          <span className="petit-titre">{tr('Abonnement de ce commerce')}</span>
          <div className="montant"><b>{formatPrix(prix, devise)}</b><span>{tr('par mois, environ')}</span></div>
          <span className="petit muet">{tr(formule.nom)}</span>
          <div className="puces"><span>{tr('{0} % de remise comprise', [chaque])}</span><span>{tr('15 jours d’essai gratuit')}</span></div>
        </div>
        {!demo && <>
          <ChampMotDePasse libelle={tr('Votre mot de passe (pour confirmer)')} valeur={f.pin} surChanger={(v) => setF({ ...f, pin: v })} />
          {!demo && <ConfirmationRestauration pays={s.d.commerce.pays} type={f.type} accepte={f.avisResto} surChanger={(v) => setF({ ...f, avisResto: v })} />}
          <label className="case-accord">
            <input type="checkbox" checked={f.accepte} onChange={(e) => setF({ ...f, accepte: e.target.checked })} />
            <span>{tr('J’accepte les')} <a href={chemin('/conditions-utilisation/')} target="_blank" rel="noreferrer">{tr('conditions d’utilisation')}</a> {tr('de Kaislo.')}</span>
          </label>
        </>}
        {erreur && <p className="alerte">{erreur}</p>}
      </form>
    </Feuille>
  );
}
