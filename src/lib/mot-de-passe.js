import { tr } from './i18n/index.js';

// ------------------------------------------------------------
// MOT DE PASSE DU GÉRANT : 8 caractères au moins, une lettre et un chiffre au moins, 72 octets au plus (limite de bcrypt).
// Mêmes règles que erreurMotDePasseGerant() de api/lib/outils.php (tests/mot-de-passe.test.mjs compare les deux).
// Les vendeurs gardent un code PIN à 4 chiffres. Renvoie le message d'erreur (en français, à passer dans tr()) ou null.
// ------------------------------------------------------------
export function erreurMotDePasse(s) {
  const t = String(s ?? '');
  if (Array.from(t).length < 8) return 'Le mot de passe doit contenir au moins 8 caractères';
  if (new TextEncoder().encode(t).length > 72) return 'Le mot de passe est trop long (72 caractères au plus)';
  if (!/\p{L}/u.test(t) || !/\d/.test(t)) return 'Le mot de passe doit contenir au moins une lettre et un chiffre';
  return null;
}

// Critères affichés sous le champ (vert quand remplis, rouge sinon) : mêmes règles que ci-dessus. Renvoie [{ id, texte (déjà traduit), ok }].
export function criteresMotDePasse(s) {
  const t = String(s ?? '');
  return [
    { id: 'longueur', texte: tr('8 caractères au moins'), ok: Array.from(t).length >= 8 },
    { id: 'lettre', texte: tr('Une lettre'), ok: /\p{L}/u.test(t) },
    { id: 'chiffre', texte: tr('Un chiffre'), ok: /\d/.test(t) },
    { id: 'taille', texte: tr('72 caractères au plus'), ok: new TextEncoder().encode(t).length <= 72 },
  ];
}
