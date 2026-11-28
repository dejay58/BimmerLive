import React from 'react';
import { EditableDashboard } from '../components/EditableDashboard';

/**
 * Tab „Car": Frei konfigurierbare Kästchen (standardmäßig Geschwindigkeit,
 * Außen-/Innen-/Motortemperatur, Klimakompressor-Druck (HD),
 * Verdampfer-/Kältemitteltemperatur & VIN).
 */
export function CarScreen() {
  return <EditableDashboard tab="car" />;
}
