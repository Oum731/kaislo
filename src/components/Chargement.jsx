// ------------------------------------------------------------
// Écran de chargement : logo Kaislo entouré d'un anneau qui tourne.
// Uniquement du HTML + CSS : il s'affiche dès la première image,
// avant même que le JavaScript soit téléchargé (connexions lentes).
// Utilisé au lancement de l'application, de l'espace Kaislo,
// et entre deux pages du site (src/app/loading.js).
// ------------------------------------------------------------
import Marque from '@/components/Marque';
import { tr } from '@/lib/i18n';

/**
 * texte : message sous le logo · plein : occupe tout l'écran (sinon une zone de page)
 */
export default function Chargement({ texte = 'Chargement…', plein = true }) {
  return (
    <div className={`chargement ${plein ? 'plein' : ''}`} role="status" aria-live="polite">
      <div className="chargement-logo" aria-hidden="true">
        {plein && <span className="chargement-halo" />}
        <span className="chargement-anneau" />
        <Marque />
      </div>
      {plein && <p className="chargement-nom" aria-hidden="true">Kaislo</p>}
      <p className="chargement-texte">{texte}</p>
      {plein && <span className="chargement-barre" aria-hidden="true" />}
      {/* Apparaît seulement si le chargement dure (voir l'animation dans globals.css) */}
      <p className="chargement-lent">{tr('Connexion lente ? Kaislo se charge, merci de patienter.')}</p>
    </div>
  );
}
