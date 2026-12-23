// ------------------------------------------------------------
// PAGE D'ARRIVÉE « RESTAURANTS » : pour les liens en bio et les pubs (Instagram, TikTok, YouTube, WhatsApp).
// Courte, pour téléphone, sans pays, ville, devise ni numéro : elle sert aux restaurateurs du monde entier.
// Non indexée (la page de référencement est /gestion-restaurant/). L'origine du visiteur est mesurée comme ailleurs (SuiviVisite → inscription).
// ------------------------------------------------------------
import Link from 'next/link';
import { metaPage } from '@/lib/seo';
import { CONTACT_WHATSAPP } from '@/config';
import { EnTeteDecouverte, PiedSite, LIEN_INSCRIPTION, LIEN_DEMO_RESTO } from '@/components/site/Site';

export const metadata = metaPage({
  title: 'Recevez les commandes de vos clients, simplement',
  description: 'Votre restaurant reçoit les commandes en ligne, prépare, confie au livreur, et le client suit tout en direct. Essai gratuit de 15 jours.',
  alternates: { canonical: '/restaurants/' },
  robots: 'noindex',
});

const ETAPES = [
  ['Vous partagez votre lien', 'Votre carte en ligne a son propre lien. Collez-le sur WhatsApp, Instagram, TikTok ou votre porte.'],
  ['Le client commande', 'Il choisit ses plats, en retrait ou en livraison, sans installer d’application.'],
  ['Vous préparez, le livreur livre', 'La commande arrive sur votre téléphone. Vous l’acceptez, la préparez et la confiez à votre livreur.'],
  ['Chacun suit en direct', 'Le client voit « en route », vous voyez tout dans vos ventes du soir.'],
];

const QUESTIONS = [
  ['Il faut du matériel ?', 'Non. Un téléphone suffit, une tablette ou un ordinateur si vous préférez.'],
  ['Et sans internet ?', 'La caisse continue de marcher sans internet et se met à jour dès que le réseau revient.'],
  ['Combien ça coûte ?', 'Les 15 premiers jours sont gratuits. Ensuite, l’abonnement dépend de votre métier et de votre pays : voir la page des tarifs.'],
  ['Et mes propres livreurs ?', 'Vous ajoutez vos livreurs dans votre espace : ils reçoivent vos commandes en direct.'],
];

export default function Page() {
  const message = encodeURIComponent('Bonjour, je suis restaurateur et je veux en savoir plus sur Kaislo.');
  return (
    <div className="site">
      <EnTeteDecouverte lang="fr" />
      <main>
        <section className="section decouverte-section">
          <div className="site-largeur" style={{ maxWidth: 560 }}>
            <h1 className="decouverte-titre">Vos clients commandent. Vous préparez. Le livreur livre.</h1>
            <p className="chapo">Kaislo reçoit les commandes de votre restaurant en ligne, et chacun les suit en direct.</p>
            <p className="boutons">
              <Link prefetch={false} href={LIEN_INSCRIPTION} className="btn grand">Ouvrir mon restaurant, 15 jours gratuits</Link>
            </p>
            <video controls playsInline preload="none" poster="/restaurants/commande-universelle.webp" style={{ width: '100%', borderRadius: 16, margin: '8px 0 24px', background: '#0e6b2f' }} aria-label="La commande en 40 secondes : du client au livreur">
              <source src="/restaurants/commande-universelle.mp4" type="video/mp4" />
            </video>
            <h2>Comment ça marche</h2>
            <ol>
              {ETAPES.map(([t, d]) => <li key={t}><b>{t}.</b> {d}</li>)}
            </ol>
            <p className="boutons">
              <Link prefetch={false} href={LIEN_INSCRIPTION} className="btn grand">Créer mon restaurant gratuitement</Link>
              <Link prefetch={false} href={LIEN_DEMO_RESTO} className="btn secondaire grand">Voir la démonstration</Link>
            </p>
            <h2>Questions fréquentes</h2>
            {QUESTIONS.map(([q, r]) => <details key={q} style={{ marginBottom: 10 }}><summary><b>{q}</b></summary><p>{r}</p></details>)}
            <p className="petit muet">Une question avant de commencer ? <a href={`https://wa.me/${CONTACT_WHATSAPP}?text=${message}`} target="_blank" rel="noreferrer">Écrivez-nous sur WhatsApp</a>, ou utilisez la bulle « Discuter avec nous » en bas de l’écran. <Link href="/tarifs/">Voir les tarifs</Link></p>
          </div>
        </section>
      </main>
      <PiedSite cote="vendeur" />
    </div>
  );
}
