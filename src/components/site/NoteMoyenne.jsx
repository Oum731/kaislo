// ------------------------------------------------------------
// NOTES DES CLIENTS : étoile et moyenne d'une boutique (« ★ 4,5 (12) »), et choix d'une note de 1 à 5 étoiles.
// ------------------------------------------------------------
import { tr } from '@/lib/i18n';

const virgule = (n) => String(n).replace('.', ',');

export function NoteMoyenne({ note }) {
  if (!note) return null;
  return <span className="note-moyenne" aria-label={tr('Note {0} sur 5, {1} avis', [virgule(note.moyenne), note.nombre])}><span aria-hidden="true">★</span> {virgule(note.moyenne)} <span className="muet">({note.nombre})</span></span>;
}

export function ChoixEtoiles({ valeur, surChanger, libelle }) {
  return (
    <div className="etoiles-choix" role="radiogroup" aria-label={libelle}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={valeur === n} aria-label={`${n} / 5`} className={n <= valeur ? 'plein' : ''} onClick={() => surChanger(n)}>★</button>
      ))}
    </div>
  );
}
