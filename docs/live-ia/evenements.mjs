// Nettoyage et traduction des événements du chat avant qu'ils n'arrivent dans le live.
// Tout ce qui vient du chat est une entrée non fiable : on limite la taille, on retire les liens et les caractères de contrôle.

export function nettoyerPseudo(p) {
  const s = String(p ?? '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 30);
  return s || null;
}

export function nettoyerTexte(t, max = 300) {
  let s = String(t ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.slice(0, max).trim();
  return s;
}

const LIEN = /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|me|ly|co)\b/i;

// type : 'chat' | 'membre' | 'cadeau' ; renvoie null si l'événement doit être ignoré
export function traduire(type, brut) {
  const pseudo = nettoyerPseudo(brut?.pseudo);
  if (type === 'membre') return pseudo ? { type, pseudo } : null;
  if (type === 'cadeau') {
    const cadeau = nettoyerTexte(brut?.cadeau, 40) || null;
    const nombre = Math.min(999, Math.max(1, Math.floor(Number(brut?.nombre) || 1)));
    return { type, pseudo, cadeau, nombre };
  }
  if (type === 'abonne' || type === 'partage') return pseudo ? { type, pseudo } : null;
  if (type !== 'chat') return null;
  const texte = nettoyerTexte(brut?.texte);
  if (texte.length < 3) return null; // « ok », emojis seuls, etc.
  if (LIEN.test(texte)) return null; // pas de liens ni de publicité dans le live
  if (/^[!/]/.test(texte)) return null; // commandes de bots
  return { type, pseudo, texte };
}
