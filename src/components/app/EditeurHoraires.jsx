'use client';
// ------------------------------------------------------------
// ÉDITEUR D'HORAIRES : un ou plusieurs créneaux (midi et soir, week-end différent), chacun avec ses jours et ses heures.
// Un créneau qui finit avant son début passe minuit (18:00 → 02:00). Format enregistré : lib/horaires.js (horairesDepuisCreneaux).
// ------------------------------------------------------------
import { useState } from 'react';
import { creneauxDe, horairesDepuisCreneaux, CRENEAUX_MAX } from '@/lib/horaires';
import { localeIntl, tr } from '@/lib/i18n';

const TOUS = [1, 2, 3, 4, 5, 6, 7];
const nomJour = (j) => new Date(2026, 11, 20 + j).toLocaleDateString(localeIntl(), { weekday: 'short' });

export default function EditeurHoraires({ valeur, surChanger }) {
  const [creneaux, setCreneaux] = useState(() => creneauxDe(valeur).map((c) => ({ ...c, jours: [...c.jours] })));
  const maj = (liste) => { setCreneaux(liste); surChanger(horairesDepuisCreneaux(liste)); };
  const modifier = (i, x) => maj(creneaux.map((c, k) => (k === i ? { ...c, ...x } : c)));
  const basculer = (i, j) => { const c = creneaux[i]; modifier(i, { jours: c.jours.includes(j) ? c.jours.filter((y) => y !== j) : [...c.jours, j].sort() }); };

  if (!creneaux.length) {
    return (
      <div className="pile" style={{ gap: 8 }}>
        <p className="petit muet">{tr('Aucun horaire renseigné. Choisissez un modèle, vous pourrez l’ajuster.')}</p>
        <button type="button" className="btn secondaire" onClick={() => maj([{ de: '10:00', a: '22:00', jours: TOUS }])}>{tr('Tous les jours, en continu')}</button>
        <button type="button" className="btn secondaire" onClick={() => maj([{ de: '11:30', a: '14:30', jours: TOUS }, { de: '18:30', a: '23:00', jours: TOUS }])}>{tr('Midi et soir')}</button>
      </div>
    );
  }
  return (
    <div className="pile">
      {creneaux.map((c, i) => (
        <div key={i} className="carte pile" role="group" aria-label={tr('Créneau {0}', [i + 1])}>
          <div className="ligne espace">
            <b className="petit">{tr('Créneau {0}', [i + 1])}</b>
            <button type="button" className="lien petit" onClick={() => maj(creneaux.filter((_, k) => k !== i))}>{tr('Retirer')}</button>
          </div>
          <div className="horaires-jours" role="group" aria-label={tr('Jours d’ouverture')}>
            {TOUS.map((j) => <button key={j} type="button" aria-pressed={c.jours.includes(j)} onClick={() => basculer(i, j)}>{nomJour(j)}</button>)}
          </div>
          <div className="horaires-heures">
            <label className="champ"><span>{tr('Ouvre à')}</span><input type="time" value={c.de} onChange={(e) => modifier(i, { de: e.target.value || '08:00' })} /></label>
            <label className="champ"><span>{tr('Ferme à')}</span><input type="time" value={c.a} onChange={(e) => modifier(i, { a: e.target.value || '22:00' })} /></label>
          </div>
          {c.jours.length === 0 && <p className="tres-petit muet">{tr('Choisissez au moins un jour : ce créneau n’est pas enregistré sans jour.')}</p>}
        </div>
      ))}
      {creneaux.length < CRENEAUX_MAX && (
        <button type="button" className="btn secondaire" onClick={() => maj([...creneaux, { de: '18:30', a: '23:00', jours: [] }])}>{tr('+ Ajouter un créneau')}</button>
      )}
    </div>
  );
}
