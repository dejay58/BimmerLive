<?php
// BimmerLive Remote Diagnostics – Konfiguration
declare(strict_types=1);

// API-Schlüssel für eingehende Telemetrie-Uploads aus der BimmerLive-App
define('BIMMERLIVE_INGEST_KEY', 'bl_ingest_9f4c2e8a71d04b63');

// Passwort für das Web-Analyse-Dashboard (https://ki.dronepix.at/Bimmerlive/) & Admin-API
define('BIMMERLIVE_ADMIN_PASSWORD', 'Bimmer2026!');

// Speicherpfade & Limits
define('BIMMERLIVE_DATA_DIR', __DIR__ . '/data');
define('BIMMERLIVE_SESSIONS_DIR', BIMMERLIVE_DATA_DIR . '/sessions');
define('BIMMERLIVE_MAX_SESSIONS', 300);
define('BIMMERLIVE_MAX_SESSION_EVENTS_BYTES', 5 * 1024 * 1024); // 5 MB pro Session
define('BIMMERLIVE_MAX_RAW_LOG_CHARS', 60000);
