'use client';
// Logo Kaislo cliquable : sur l'accueil client il referme ce qui est ouvert (boutique, compte, suivi) sans recharger la page ;
// ailleurs, c'est un simple lien vers l'accueil.
import Link from 'next/link';
import { demanderRetourAccueil } from '@/lib/accueil-etat';

export default function LogoLien({ href, children }) {
  return <Link href={href} className="logo" onClick={(e) => { if (demanderRetourAccueil()) e.preventDefault(); }}>{children}</Link>;
}
