'use client';
// ------------------------------------------------------------
// À PROPOS (téléphone) : le contenu du pied de page, rangé dans la zone profil du compte client : informations légales, cookies, contact, langue.
// Sur téléphone, le pied de page n'est plus affiché ; sur ordinateur il reste en bas de la page.
// ------------------------------------------------------------
import Link from 'next/link';
import { CONTACT_EMAIL, CONTACT_WHATSAPP, CONTACT_WHATSAPP_AFFICHE, RESEAUX } from '@/config';
import { PAGES_LEGALES } from '@/lib/pages-legales';
import { langueActive, tr } from '@/lib/i18n';
import GererCookies from '@/components/site/GererCookies';
import SelecteurLangueSite from '@/components/site/SelecteurLangueSite';

export default function APropos({ toujours = false }) {
  return (
    <div className={'carte pile acc-a-propos' + (toujours ? ' toujours' : '')}>
      <b>{tr('À propos')}</b>
      <Link href="/a-propos/">{tr('À propos de Kaislo')}</Link>
      <Link href="/contact/">{tr('Nous contacter')}</Link>
      <a href={`https://wa.me/${CONTACT_WHATSAPP}`} target="_blank" rel="noreferrer">{tr('WhatsApp')} {CONTACT_WHATSAPP_AFFICHE}</a>
      <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      {RESEAUX.youtube && <a href={RESEAUX.youtube} target="_blank" rel="noopener noreferrer me">YouTube</a>}
      {RESEAUX.facebook && <a href={RESEAUX.facebook} target="_blank" rel="noopener noreferrer me">Facebook</a>}
      {RESEAUX.instagram && <a href={RESEAUX.instagram} target="_blank" rel="noopener noreferrer me">Instagram</a>}
      <b style={{ marginTop: 6 }}>{tr('Informations légales')}</b>
      {PAGES_LEGALES().map(([lien, nom]) => <Link key={lien} href={lien}>{nom}</Link>)}
      <GererCookies />
      <div className="ligne" style={{ marginTop: 6 }}><SelecteurLangueSite lang={langueActive()} /></div>
      <p className="tres-petit muet">{tr('Les boutiques sont tenues par des commerçants indépendants. Kaislo est un outil qui relie les boutiques et leurs clients : il n’est pas le vendeur et n’encaisse aucun paiement. Confirmez le prix et la disponibilité avec la boutique.')}</p>
    </div>
  );
}
