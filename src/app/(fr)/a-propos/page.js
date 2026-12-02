// ------------------------------------------------------------
// À PROPOS : qui est derrière Kaislo, ce que fait le service, ce qu'il ne fait pas.
// Garder ce texte fidèle à la réalité (voir aussi les mentions légales).
// ------------------------------------------------------------
import Link from 'next/link';
import { EnTeteSite, PiedSite } from '@/components/site/Site';
import { SOCIETE, CONTACT_EMAIL } from '@/config';
import { metaPage } from '@/lib/seo';

export const metadata = metaPage({
  title: 'À propos de Kaislo : caisse, stock et boutiques',
  description: 'Kaislo est édité par Amorac, société marocaine. Une caisse et une gestion de stock qui marchent sans internet pour les commerçants, et des boutiques à découvrir près de chez soi pour les clients.',
  alternates: { canonical: '/a-propos/' },
});

export default function Page() {
  return (
    <div className="site">
      <EnTeteSite />
      <main className="legal site-largeur">
        <header className="legal-tete">
          <span className="etiquette">À propos</span>
          <h1>À propos de Kaislo</h1>
          <p className="chapo">Kaislo aide les commerçants d’Afrique, du Maghreb et d’Europe à tenir leur caisse et leur stock, et aide leurs clients à trouver les boutiques de leur quartier.</p>
        </header>
        <section className="legal-section">
          <h2>Ce que fait Kaislo</h2>
          <ul>
            <li><b>Pour les commerçants</b> : une caisse et une gestion de stock qui marchent sans internet, sur un simple téléphone. Ventes, inventaire, crédit des clients, tickets par WhatsApp, rapports et export pour le comptable.</li>
            <li><b>Pour les clients</b> : une page d’accueil qui classe les boutiques et les produits de la plus proche à la plus lointaine, et qui permet de commander en retrait ou en livraison.</li>
            <li><b>Pour les livreurs indépendants</b> : un espace pour choisir des courses près de soi.</li>
          </ul>
        </section>
        <section className="legal-section">
          <h2>Ce que Kaislo n’est pas</h2>
          <p>Kaislo est un outil qui relie les boutiques et leurs clients. Chaque boutique est tenue par un commerçant indépendant, seul vendeur de ses articles. Kaislo n’encaisse pas l’argent des clients à la place du commerçant.</p>
        </section>
        <section className="legal-section">
          <h2>Qui édite Kaislo</h2>
          <p>Kaislo est édité par <b>{SOCIETE.nom}</b>, {SOCIETE.formeJuridique}, au capital de {SOCIETE.capital}. Siège social : {SOCIETE.adresse}. Gérant : Oumar Sourougé Traoré. Activité : développement informatique.</p>
          <p>Voir les <Link href="/mentions-legales/">mentions légales</Link>, la <Link href="/confidentialite/">politique de confidentialité</Link> et la page <Link href="/securite/">sécurité</Link>.</p>
        </section>
        <section className="legal-section">
          <h2>Nous contacter</h2>
          <p>Par e-mail à <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> ou sur la <Link href="/contact/">page contact</Link>.</p>
        </section>
      </main>
      <PiedSite />
    </div>
  );
}
