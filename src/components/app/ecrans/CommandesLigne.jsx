'use client';
// Écran « Commandes en ligne » : ce que les clients ont commandé sur la boutique. Visible par le gérant et par les vendeurs.
import { EnTete } from '../EnTete';
import { CommandesEnLigne } from '../TableauSombre';
import { tr } from '@/lib/i18n';

export default function CommandesLigne() {
  return (
    <>
      <EnTete titre={tr('Commandes en ligne')} />
      <div className="contenu tb-sombre"><CommandesEnLigne limite={30} complet /></div>
    </>
  );
}
