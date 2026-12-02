'use client';
// Liens discrets vers la même page dans les autres langues (petit globe + EN, AR…, sans cadre)
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { languesDe } from '@/lib/site-routes';

const LIBELLES = {
  fr: { libelle: 'FR', titre: 'Voir cette page en français' },
  en: { libelle: 'EN', titre: 'View this page in English' },
  ar: { libelle: 'عربي', titre: 'عرض هذه الصفحة بالعربية' },
};

export default function SelecteurLangueSite({ lang }) {
  const page = usePathname() || '/';
  let cibles = languesDe(page);
  if (!cibles.length) cibles = lang === 'fr' ? [{ langue: 'en', adresse: '/en/' }] : [{ langue: 'fr', adresse: '/' }];
  return (
    <span className="liens-langue">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z" /></svg>
      {cibles.map((c) => (
        <Link key={c.langue} prefetch={false} href={c.adresse} className="lien-langue" hrefLang={c.langue} lang={c.langue} title={LIBELLES[c.langue].titre} aria-label={LIBELLES[c.langue].titre}>
          {LIBELLES[c.langue].libelle}
        </Link>
      ))}
    </span>
  );
}
