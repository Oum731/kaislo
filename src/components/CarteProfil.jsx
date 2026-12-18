'use client';
// ------------------------------------------------------------
// CARTE « MON PROFIL » (commerciaux, livreurs, équipe Kaislo) : chacun modifie ses informations, s'il le souhaite.
// Champs : [{ cle, libelle, type?, aide?, lecture?, placeholder?, autoComplete? }] ; « enregistrer(changes) » renvoie (promesse) un message d'erreur ou null.
// Seuls les champs modifiés sont envoyés. Les champs « lecture » (ex. numéro de connexion) ne se modifient pas ici.
// ------------------------------------------------------------
import { useState } from 'react';
import { Icone, ChampMotDePasse } from '@/components/ui';
import { tr } from '@/lib/i18n';

export default function CarteProfil({ titre, champs, valeurs, enregistrer, aideMotDePasse }) {
  const initial = Object.fromEntries(champs.filter((c) => !c.lecture && c.type !== 'motdepasse').map((c) => [c.cle, valeurs[c.cle] || '']));
  const [f, setF] = useState({ ...initial, ...Object.fromEntries(champs.filter((c) => c.type === 'motdepasse').map((c) => [c.cle, ''])) });
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [fait, setFait] = useState(false);
  const modifies = {};
  for (const c of champs) {
    if (c.lecture) continue;
    const v = (f[c.cle] ?? '').toString();
    if (c.type === 'motdepasse') { if (v) modifies[c.cle] = v; }
    else if (v.trim() !== (valeurs[c.cle] || '')) modifies[c.cle] = v.trim();
  }
  const manque = champs.some((c) => c.obligatoire && !(f[c.cle] || '').toString().trim());
  const valider = async (e) => {
    e.preventDefault();
    if (!Object.keys(modifies).length || manque) return;
    setEnCours(true); setErreur(''); setFait(false);
    const err = await enregistrer(modifies);
    setEnCours(false);
    if (err) return setErreur(err);
    setF((x) => ({ ...x, ...Object.fromEntries(champs.filter((c) => c.type === 'motdepasse').map((c) => [c.cle, ''])) }));
    setFait(true);
    setTimeout(() => setFait(false), 2200);
  };
  const maj = (cle) => (v) => { setF((x) => ({ ...x, [cle]: v })); setErreur(''); };
  return (
    <form className="carte pile profil-infos" onSubmit={valider}>
      <h3>{titre || tr('Mon profil')}</h3>
      {champs.map((c) => c.type === 'motdepasse' ? (
        <ChampMotDePasse key={c.cle} libelle={c.libelle} valeur={f[c.cle]} autoComplete={c.autoComplete || 'new-password'} surChanger={maj(c.cle)} criteres={c.criteres} />
      ) : (
        <label key={c.cle} className="champ"><span>{c.libelle}</span>
          <input type={c.type || 'text'} inputMode={c.type === 'email' ? 'email' : undefined} autoComplete={c.autoComplete} maxLength={120} placeholder={c.placeholder}
            value={c.lecture ? (valeurs[c.cle] || '') : f[c.cle]} disabled={!!c.lecture} readOnly={!!c.lecture} onChange={(e) => maj(c.cle)(e.target.value)} />
          {c.aide && <span className="tres-petit muet">{c.aide}</span>}
        </label>
      ))}
      {aideMotDePasse && <p className="tres-petit muet">{aideMotDePasse}</p>}
      {erreur && <p className="alerte petit">{erreur}</p>}
      {fait && <p className="profil-enregistre"><Icone nom="ok" taille="sm" /> {tr('Modifications enregistrées')}</p>}
      <button type="submit" className="btn bloc" disabled={enCours || !Object.keys(modifies).length || manque}>{enCours ? tr('Enregistrement…') : tr('Enregistrer les modifications')}</button>
    </form>
  );
}
