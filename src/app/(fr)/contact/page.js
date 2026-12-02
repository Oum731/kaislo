// ------------------------------------------------------------
// CONTACT : e-mail, WhatsApp, adresse du siège.
// ------------------------------------------------------------
import { EnTeteSite, PiedSite } from '@/components/site/Site';
import { SOCIETE, CONTACT_EMAIL, CONTACT_WHATSAPP, CONTACT_WHATSAPP_AFFICHE } from '@/config';
import { metaPage } from '@/lib/seo';

export const metadata = metaPage({
  title: 'Contact : écrire à l’équipe Kaislo',
  description: 'Contactez l’équipe Kaislo par e-mail ou par WhatsApp pour une question sur la caisse, le stock, les commandes en ligne ou la livraison.',
  alternates: { canonical: '/contact/' },
});

export default function Page() {
  return (
    <div className="site">
      <EnTeteSite />
      <main className="legal site-largeur">
        <header className="legal-tete">
          <span className="etiquette">Contact</span>
          <h1>Contacter Kaislo</h1>
          <p className="chapo">Une question, un problème, une idée ? Écrivez-nous : nous répondons en français, en anglais et en arabe.</p>
        </header>
        <section className="legal-section">
          <ul>
            <li><b>E-mail</b> : <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></li>
            <li><b>WhatsApp</b> : <a href={`https://wa.me/${CONTACT_WHATSAPP}`} target="_blank" rel="noreferrer">{CONTACT_WHATSAPP_AFFICHE}</a></li>
            <li><b>Adresse</b> : {SOCIETE.nom}, {SOCIETE.adresse}</li>
          </ul>
          <p>Dans l’application, la bulle de discussion en bas à droite permet aussi d’écrire à l’équipe.</p>
          <p>Pour signaler une faille de sécurité, écrivez à <a href={`mailto:${SOCIETE.emailSecurite}`}>{SOCIETE.emailSecurite}</a>.</p>
        </section>
      </main>
      <PiedSite />
    </div>
  );
}
