import React from 'react';
import { EditableDashboard } from '../components/EditableDashboard';

/**
 * Tab „Ladegerät": Frei konfigurierbare Kästchen (standardmäßig Ladezustand,
 * AC-Leistung, Ph1-Spannung, Ph1-Strom & Ladeende).
 */
export function ChargerScreen() {
  return <EditableDashboard tab="charger" />;
}
