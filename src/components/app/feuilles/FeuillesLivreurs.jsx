'use client';
// ------------------------------------------------------------
// MES LIVREURS (restaurant) : le gérant donne un accès (numéro + mot de passe) à ses livreurs, choisit la règle d'envoi des commandes
// et voit qui est en service. Le livreur installe Kaislo, se connecte avec ce numéro et ce mot de passe, et reçoit les courses.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { appelApi } from '@/lib/api';
import { useEnDirect } from '@/lib/rafraichir';
import { Feuille, Icone, Segment, ChampTelephone, ChampMotDePasse } from '@/components/ui';
import { erreurMotDePasse } from '@/lib/mot-de-passe';
import { tr } from '@/lib/i18n';

export function FeuilleMesLivreurs() {
  const s = useKaislo();
  const jeton = s.jetonServeur();
  const pays = s.d.commerce.pays;
  const [livreurs, setLivreurs] = useState(null);
  const [dispatch, setDispatch] = useState('tous');
  const [reseau, setReseau] = useState({ possible: false, prix: '', delai: '5' }); // passage automatique au réseau Kaislo
  const [edition, setEdition] = useState(null); // { id?, nom, telephone, motDePasse } pendant la création ou le changement d'accès
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);
  const charger = () => appelApi('GET', '/livreurs', null, jeton).then((r) => { setLivreurs(r.livreurs); setDispatch(r.dispatch || 'tous'); setReseau((a) => (a.modifie ? { ...a, possible: !!r.reseauPossible } : { possible: !!r.reseauPossible, prix: r.reseauPrix ? String(r.reseauPrix) : '', delai: String(r.reseauDelai || 5) })); }).catch((e) => setErreur(e.horsLigne ? tr('Pas de connexion internet : réessayez quand le réseau est revenu.') : e.message));
  useEffect(() => { charger(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEnDirect(charger, 8000);
  useEffect(() => undefined, []); // eslint-disable-line react-hooks/exhaustive-deps

  const agir = async (promesse) => {
    setErreur(''); setOccupe(true);
    try { await promesse; await charger(); setEdition(null); } catch (e) { setErreur(e.horsLigne ? tr('Pas de connexion internet : réessayez quand le réseau est revenu.') : e.message); }
    setOccupe(false);
  };
  const enregistrer = () => {
    const e = edition;
    if (e.nom.trim().length < 2) return setErreur(tr('Indiquez le nom du livreur'));
    if (e.motDePasse && erreurMotDePasse(e.motDePasse)) return setErreur(tr(erreurMotDePasse(e.motDePasse)));
    if (!e.id && !e.motDePasse) return setErreur(tr('Choisissez un mot de passe pour que le livreur puisse se connecter'));
    agir(appelApi('POST', '/livreurs', { id: e.id, nom: e.nom.trim(), telephone: e.telephone, motDePasse: e.motDePasse || undefined, actif: true }, jeton));
  };
  const enregistrerReseau = () => agir(appelApi('POST', '/livreurs/reglage', { reseauPrix: reseau.prix === '' ? 0 : Number(String(reseau.prix).replace(',', '.')), reseauDelai: Number(reseau.delai) || 5 }, jeton).then(() => setReseau((a) => ({ ...a, modifie: false }))));
  const choisirRegle = (d) => { setDispatch(d); agir(appelApi('POST', '/livreurs/reglage', { dispatch: d }, jeton)); };

  return (
    <Feuille titre={tr('Mes livreurs')} surFermer={s.fermer} avant={<span className="mini-emoji teinte-vert"><Icone nom="clients" /></span>}>
      <div className="pile">
        <p className="petit muet">{tr('Donnez un accès à vos livreurs : ils installent Kaislo, se connectent avec leur numéro et leur mot de passe, et sont alertés à chaque commande à livrer, sans que vous ayez à les appeler.')}</p>
        {erreur && <p className="alerte">{erreur}</p>}

        <div className="carte pile">
          <b>{tr('Quand une commande est acceptée')}</b>
          <Segment options={[['tous', tr('Alerter tous mes livreurs')], ['manuel', tr('Je choisis le livreur')]]} valeur={dispatch} surChanger={choisirRegle} />
          <p className="tres-petit muet">{dispatch === 'tous' ? tr('Tous les livreurs « en service » reçoivent l’alerte : le premier qui accepte prend la course, les autres la voient disparaître.') : tr('Aucune alerte automatique : vous choisissez un livreur depuis la commande, et lui seul est prévenu.')}</p>
        </div>

        {reseau.possible && (
          <div className="carte pile">
            <b>{tr('Si aucun de mes livreurs ne répond')}</b>
            <p className="tres-petit muet">{tr('La course est proposée automatiquement aux livreurs indépendants de Kaislo, au prix que vous indiquez. Laissez le prix vide pour ne jamais le faire.')}</p>
            <div className="grille-2">
              <label className="champ"><span>{tr('Prix de la course')}</span>
                <input inputMode="decimal" value={reseau.prix} placeholder={tr('Désactivé')} onChange={(e) => setReseau({ ...reseau, prix: e.target.value, modifie: true })} /></label>
              <label className="champ"><span>{tr('Après (minutes)')}</span>
                <input inputMode="numeric" value={reseau.delai} onChange={(e) => setReseau({ ...reseau, delai: e.target.value.replace(/\D/g, '').slice(0, 2), modifie: true })} /></label>
            </div>
            <button className="btn secondaire petit" disabled={occupe || !reseau.modifie} onClick={enregistrerReseau}>{tr('Enregistrer')}</button>
          </div>
        )}

        {!livreurs ? <p className="muet petit">{tr('Chargement…')}</p> : !livreurs.length && !edition ? <p className="muet petit">{tr('Vous n’avez pas encore de livreur.')}</p> : livreurs.filter((l) => l.actif).map((l) => (
          <div key={l.id} className="carte pile">
            <div className="ligne espace" style={{ flexWrap: 'wrap', gap: 8 }}>
              <b>{l.nom}</b>
              <span className={`badge ${l.enService ? '' : 'gris'}`}>{l.acces ? (l.enService ? tr('En service') : tr('Hors service')) : tr('Sans accès')}</span>
            </div>
            <p className="petit muet">{l.telephone}</p>
            <div className="grille-2">
              <button className="btn secondaire petit" disabled={occupe} onClick={() => { setErreur(''); setEdition({ id: l.id, nom: l.nom, telephone: l.telephone, motDePasse: '' }); }}>{l.acces ? tr('Changer le mot de passe') : tr('Donner un accès')}</button>
              {l.acces && <button className="btn secondaire petit" disabled={occupe} onClick={() => agir(appelApi('POST', '/livreurs', { id: l.id, nom: l.nom, telephone: l.telephone, retirerAcces: true, actif: true }, jeton))}>{tr('Retirer l’accès')}</button>}
              <button className="btn secondaire petit" disabled={occupe} onClick={() => agir(appelApi('POST', '/livreurs', { id: l.id, nom: l.nom, telephone: l.telephone, actif: false }, jeton))}>{tr('Supprimer')}</button>
            </div>
          </div>
        ))}

        {edition ? (
          <form className="carte pile" onSubmit={(e) => { e.preventDefault(); enregistrer(); }}>
            <b>{edition.id ? tr('Accès de {0}', [edition.nom]) : tr('Nouveau livreur')}</b>
            {!edition.id && <label className="champ"><span>{tr('Nom du livreur')}</span><input value={edition.nom} onChange={(e) => setEdition({ ...edition, nom: e.target.value })} autoFocus /></label>}
            {!edition.id && <ChampTelephone libelle={tr('Numéro du livreur (pour se connecter)')} pays={pays} valeur={edition.telephone} surChanger={(v) => setEdition({ ...edition, telephone: v })} />}
            <ChampMotDePasse libelle={edition.id ? tr('Nouveau mot de passe') : tr('Mot de passe du livreur')} valeur={edition.motDePasse} autoComplete="new-password" surChanger={(v) => setEdition({ ...edition, motDePasse: v })} criteres />
            <p className="tres-petit muet">{tr('Donnez-lui ce numéro et ce mot de passe : il se connecte dans l’application Kaislo et arrive directement dans son espace livreur.')}</p>
            <button className="btn bloc" disabled={occupe}>{occupe ? tr('Enregistrement…') : tr('Enregistrer')}</button>
            <button type="button" className="btn fantome bloc" onClick={() => { setEdition(null); setErreur(''); }}>{tr('Annuler')}</button>
          </form>
        ) : <button className="btn secondaire bloc" onClick={() => { setErreur(''); setEdition({ nom: '', telephone: '', motDePasse: '' }); }}><Icone nom="plus" /> {tr('Ajouter un livreur')}</button>}
      </div>
    </Feuille>
  );
}
