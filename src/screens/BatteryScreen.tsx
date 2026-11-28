import React from 'react';
import { EditableDashboard } from '../components/EditableDashboard';

/**
 * Tab „Batterie": Frei konfigurierbare Kästchen (standardmäßig SOC Netto,
 * SOC Brutto, SOH, Reichweite, Spannung, Strom, Leistung, Kapazität,
 * Batterie-Temperaturen & Zellspannungen).
 */
export function BatteryScreen() {
  return <EditableDashboard tab="battery" />;
}
