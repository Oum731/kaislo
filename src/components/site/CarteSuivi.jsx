'use client';
// ------------------------------------------------------------
// CARTE DE SUIVI : OpenStreetMap (Leaflet), le livreur en mouvement et, si on la connaît, la destination. Les tuiles viennent d'OpenStreetMap.
// Leaflet n'est chargé que sur cet écran (import dynamique) : le reste de l'application n'en est pas alourdi.
// ------------------------------------------------------------
import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import { tr } from '@/lib/i18n';

const puce = (couleur, lettre) => `<span style="display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:${couleur};color:#fff;font:700 13px system-ui;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)">${lettre}</span>`;

export default function CarteSuivi({ position, hauteur = 240 }) {
  const conteneur = useRef(null);
  const etat = useRef({}); // { L, carte, livreur, destination }

  useEffect(() => {
    let annule = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (annule || !conteneur.current) return;
      const carte = L.map(conteneur.current, { zoomControl: true, attributionControl: true }).setView([position.lat, position.lng], 15);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(carte);
      etat.current = { L, carte };
      mettreAJour();
    })();
    return () => { annule = true; etat.current.carte?.remove(); etat.current = {}; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const mettreAJour = () => {
    const { L, carte } = etat.current;
    if (!carte || !position) return;
    const pt = [position.lat, position.lng];
    if (!etat.current.livreur) etat.current.livreur = L.marker(pt, { icon: L.divIcon({ html: puce('#1f7a4d', 'L'), className: '', iconSize: [28, 28], iconAnchor: [14, 14] }) }).addTo(carte);
    else etat.current.livreur.setLatLng(pt);
    const d = position.destination;
    if (d && !etat.current.destination) etat.current.destination = L.marker([d.lat, d.lng], { icon: L.divIcon({ html: puce('#c0392b', 'C'), className: '', iconSize: [28, 28], iconAnchor: [14, 14] }) }).addTo(carte);
    if (d) carte.fitBounds(L.latLngBounds([pt, [d.lat, d.lng]]).pad(0.3), { maxZoom: 17, animate: false });
    else carte.setView(pt, carte.getZoom(), { animate: false });
  };
  useEffect(mettreAJour, [position?.lat, position?.lng, position?.destination?.lat, position?.destination?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={conteneur} role="img" aria-label={tr('Position du livreur')} style={{ width: '100%', height: hauteur, borderRadius: 8, zIndex: 0 }} />;
}
