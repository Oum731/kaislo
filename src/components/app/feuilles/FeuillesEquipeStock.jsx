'use client';
// ------------------------------------------------------------
// Deux feuilles : « Réapprovisionnement » (quoi commander à quel fournisseur : lib/donnees/reappro.js)
// et « Planning de l'équipe » (créneaux par personne et par jour : lib/donnees/planning.js).
// ------------------------------------------------------------
import { useMemo, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { Feuille, Icone, ChampMontant } from '@/components/ui';
import { aCommander, commandesEnAttente, texteBonDeCommande } from '@/lib/donnees/reappro';
import { joursDeLaSemaine, dureeHeures, heuresPlanifiees, prochainsCreneaux } from '@/lib/donnees/planning';
import { lienWhatsApp } from '@/lib/donnees/whatsapp';
import { formatDate } from '@/lib/utils/format';
import { tr } from '@/lib/i18n';

// ---------- Réapprovisionnement ----------
export function FeuilleReappro() {
  const s = useKaislo();
  const { d } = s;
  const reap = useMemo(() => aCommander(d), [d]);
  const [quantites, setQuantites] = useState({}); // { produitId: quantité modifiée à la main }
  const enAttente = commandesEnAttente(d);
  const lignesDe = (c) => c.lignes.map((l) => ({ ...l, quantite: quantites[l.produitId] ?? l.quantite }));
  const texte = (c) => texteBonDeCommande(d.commerce, { ...c, lignes: lignesDe(c) }, tr);
  const noter = (c) => { const err = s.noterCommandeFournisseur({ fournisseurId: c.fournisseurId, fournisseurNom: c.fournisseurNom, lignes: lignesDe(c) }); if (err) s.message(err, 'erreur'); return !err; };
  const copier = async (c) => {
    try { await navigator.clipboard.writeText(texte(c)); } catch { s.message(tr('Copie impossible : sélectionnez le texte à la main.'), 'erreur'); return; }
    if (noter(c)) s.message(tr('Bon de commande copié'));
  };
  const envoyer = (c) => { if (noter(c)) window.open(lienWhatsApp(c.telephone, d.commerce.pays, texte(c)), '_blank', 'noopener'); };
  return (
    <Feuille titre={tr('À recommander')} sousTitre={tr('Articles dont le stock est bas, par fournisseur')} surFermer={s.fermer} pleine>
      <div className="pile">
        {!reap.commandes.length && !reap.sansFournisseur.length && <p className="muet">{tr('Rien à recommander : tous vos articles suivis sont au-dessus de leur seuil d’alerte.')}</p>}
        {reap.commandes.map((c) => (
          <div key={c.fournisseurId} className="carte pile">
            <b>{c.fournisseurNom}</b>
            {c.lignes.map((l) => (
              <div key={l.produitId} className="ligne" style={{ gap: 8, justifyContent: 'space-between' }}>
                <span className="petit grandit">{l.produitNom}<br /><span className="tres-petit muet">{tr('en stock : {0}', [l.stock])}</span></span>
                <span style={{ width: 110 }}><ChampMontant valeur={quantites[l.produitId] ?? l.quantite} surChanger={(v) => setQuantites({ ...quantites, [l.produitId]: v })} /></span>
                <span className="tres-petit muet" style={{ width: 52 }}>{l.unite}</span>
              </div>
            ))}
            <div className="grille-2">
              {c.telephone
                ? <button className="btn" onClick={() => envoyer(c)}>{tr('Envoyer sur WhatsApp')}</button>
                : <button className="btn" disabled title={tr('Ajoutez son téléphone dans la fiche du fournisseur')}>{tr('Pas de numéro')}</button>}
              <button className="btn secondaire" onClick={() => copier(c)}>{tr('Copier le texte')}</button>
            </div>
            <p className="tres-petit muet">{tr('Quand vous envoyez ou copiez le bon, Kaislo s’en souvient : ces articles ne sont plus proposés tant que la marchandise n’est pas arrivée (notez l’achat dans Achats).')}</p>
          </div>
        ))}
        {reap.sansFournisseur.length > 0 && (
          <div className="carte pile">
            <b>{tr('Sans fournisseur')}</b>
            <p className="petit">{reap.sansFournisseur.map((l) => l.produitNom).join(', ')}</p>
            <p className="tres-petit muet">{tr('Choisissez un fournisseur habituel dans la fiche de chaque article, ou notez un premier achat chez un fournisseur.')}</p>
          </div>
        )}
        {enAttente.length > 0 && (
          <>
            <p className="section-titre">{tr('Commandées, pas encore arrivées')}</p>
            {enAttente.map((c) => (
              <div key={c.id} className="carte pile">
                <div className="ligne" style={{ justifyContent: 'space-between' }}>
                  <b>{c.fournisseurNom}</b><span className="tres-petit muet">{formatDate(c.date)}</span>
                </div>
                <p className="petit">{c.lignes.map((l) => l.quantite + ' × ' + l.produitNom).join(', ')}</p>
                <button className="btn secondaire petit" onClick={() => s.annulerCommandeFournisseur(c.id)}>{tr('Annuler cette commande')}</button>
              </div>
            ))}
          </>
        )}
      </div>
    </Feuille>
  );
}

// ---------- Planning de l'équipe ----------
const JOURS_COURTS = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
const MODELES = [['08:00', '16:00'], ['09:00', '17:00'], ['14:00', '22:00'], ['22:00', '06:00']];

export function FeuillePlanning() {
  const s = useKaislo();
  const { d } = s;
  const gerant = s.estGerant();
  const [ref, setRef] = useState(() => new Date());
  const [edition, setEdition] = useState(null); // créneau en cours de saisie
  const jours = joursDeLaSemaine(ref);
  const plannings = d.plannings || [];
  const equipe = d.utilisateurs.filter((u) => u.actif);
  const moi = s.utilisateur?.id;
  const personnes = gerant ? equipe : equipe.filter((u) => u.id === moi);
  const decaler = (n) => setRef((r) => new Date(r.getFullYear(), r.getMonth(), r.getDate() + 7 * n, 12));
  const creneauxDe = (uid, iso) => plannings.filter((c) => c.utilisateurId === uid && c.date === iso).sort((a, b) => a.debut.localeCompare(b.debut));
  const enregistrer = () => { const err = s.enregistrerCreneau(edition); err ? s.message(err, 'erreur') : setEdition(null); };
  const libelleSemaine = formatDate(jours[0].date.toISOString()) + ' → ' + formatDate(jours[6].date.toISOString());
  const prochains = prochainsCreneaux(plannings, moi);
  const nom = (id) => d.utilisateurs.find((u) => u.id === id)?.nom || '?';

  if (edition) {
    return (
      <Feuille titre={edition.id ? tr('Modifier le créneau') : tr('Nouveau créneau')} sousTitre={nom(edition.utilisateurId) + ' · ' + formatDate(edition.date + 'T12:00:00')} surFermer={() => setEdition(null)}
        pied={<button className="btn bloc" onClick={enregistrer}>{tr('Enregistrer')}</button>}>
        <div className="pile">
          <div className="ligne" style={{ flexWrap: 'wrap', gap: 6 }}>
            {MODELES.map(([a, b]) => <button key={a + b} type="button" className={'btn petit ' + (edition.debut === a && edition.fin === b ? '' : 'secondaire')} onClick={() => setEdition({ ...edition, debut: a, fin: b })}>{a}–{b}</button>)}
          </div>
          <div className="grille-2">
            <label className="champ"><span>{tr('Début')}</span><input type="time" value={edition.debut} onChange={(e) => setEdition({ ...edition, debut: e.target.value })} /></label>
            <label className="champ"><span>{tr('Fin')}</span><input type="time" value={edition.fin} onChange={(e) => setEdition({ ...edition, fin: e.target.value })} /></label>
          </div>
          <label className="champ"><span>{tr('Note (facultatif)')}</span><input value={edition.note || ''} maxLength={100} onChange={(e) => setEdition({ ...edition, note: e.target.value })} placeholder={tr('Ex : ouverture, livraison à 10 h')} /></label>
          {edition.id && <button className="btn danger bloc" onClick={() => { s.supprimerCreneau(edition.id); setEdition(null); }}>{tr('Supprimer ce créneau')}</button>}
        </div>
      </Feuille>
    );
  }
  return (
    <Feuille titre={gerant ? tr('Planning de l’équipe') : tr('Mon planning')} sousTitre={gerant ? tr('Touchez un jour pour planifier') : tr('Vos prochains créneaux')} surFermer={s.fermer} pleine large>
      <div className="pile">
        {!gerant && (
          <div className="carte pile">
            <b>{tr('À venir')}</b>
            {prochains.map((c) => <p key={c.id} className="petit" style={{ margin: 0 }}>{formatDate(c.date + 'T12:00:00')} · <b>{c.debut}–{c.fin}</b>{c.note ? ' · ' + c.note : ''}</p>)}
            {!prochains.length && <p className="petit muet" style={{ margin: 0 }}>{tr('Aucun créneau planifié.')}</p>}
          </div>
        )}
        <div className="ligne" style={{ justifyContent: 'space-between' }}>
          <button type="button" className="btn secondaire petit" onClick={() => decaler(-1)}>‹</button>
          <b className="petit">{libelleSemaine}</b>
          <button type="button" className="btn secondaire petit" onClick={() => decaler(1)}>›</button>
        </div>
        {personnes.map((u) => (
          <div key={u.id} className="carte pile">
            <div className="ligne" style={{ justifyContent: 'space-between' }}>
              <b>{u.nom}</b><span className="tres-petit muet">{tr('{0} h cette semaine', [heuresPlanifiees(plannings, u.id, jours.map((j) => j.iso))])}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
              {jours.map((j, i) => {
                const cs = creneauxDe(u.id, j.iso);
                return (
                  <div key={j.iso} style={{ textAlign: 'center' }}>
                    <span className="tres-petit muet">{tr(JOURS_COURTS[i])} {j.date.getDate()}</span>
                    {cs.map((c) => (
                      <button key={c.id} type="button" className="badge" style={{ display: 'block', width: '100%', marginTop: 2, cursor: gerant ? 'pointer' : 'default', fontSize: 11 }} onClick={() => gerant && setEdition({ ...c })} title={c.note || ''}>{c.debut}<br />{c.fin}</button>
                    ))}
                    {gerant && <button type="button" className="icone-btn" style={{ marginTop: 2 }} aria-label={tr('Ajouter un créneau')} onClick={() => setEdition({ id: null, date: j.iso, utilisateurId: u.id, debut: '08:00', fin: '16:00', note: '' })}><Icone nom="plus" taille="sm" /></button>}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        {!personnes.length && <p className="muet">{tr('Aucune personne dans l’équipe.')}</p>}
      </div>
    </Feuille>
  );
}
