<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

session_start();

$loginError = '';
if (isset($_GET['logout'])) {
    $_SESSION = [];
    session_destroy();
    header('Location: ./');
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && isset($_POST['password'])) {
    $pw = (string)$_POST['password'];
    if (hash_equals(BIMMERLIVE_ADMIN_PASSWORD, $pw)) {
        $_SESSION['bl_admin_authed'] = true;
        header('Location: ./');
        exit;
    }
    $loginError = 'Falsches Passwort.';
}

$authed = !empty($_SESSION['bl_admin_authed']);
?>
<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>BimmerLive – Diagnose & Telemetrie</title>
<style>
  :root {
    --bg: #111214;
    --card: #1a1d23;
    --card2: #22262e;
    --border: #2d323d;
    --fg: #eef1f6;
    --dim: #8f96a6;
    --accent: #40d6c4;
    --orange: #ff9f43;
    --red: #ff5c6c;
    --green: #3ddc84;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background: var(--bg);
    color: var(--fg);
    font-size: 14px;
  }
  a { color: var(--accent); text-decoration: none; }
  .login-wrap {
    max-width: 390px;
    margin: 12vh auto;
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 28px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 20px;
    font-weight: 800;
    letter-spacing: -0.02em;
  }
  .brand-dot {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 0 12px var(--accent);
  }
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 20px;
    border-bottom: 1px solid var(--border);
    background: #15171c;
    flex-wrap: wrap;
    gap: 12px;
  }
  .topbar-actions {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .btn {
    background: var(--card2);
    color: var(--fg);
    border: 1px solid var(--border);
    padding: 7px 12px;
    border-radius: 9px;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .btn:hover { border-color: var(--accent); }
  .btn.primary { background: var(--accent); color: #111214; border-color: var(--accent); font-weight: 700; }
  .btn.danger { color: var(--red); }
  .btn.active { border-color: var(--accent); color: var(--accent); background: rgba(64,214,196,0.12); }
  input[type="text"], input[type="password"] {
    width: 100%;
    background: #121418;
    color: var(--fg);
    border: 1px solid var(--border);
    border-radius: 9px;
    padding: 9px 12px;
    font-size: 13.5px;
  }
  input:focus { outline: none; border-color: var(--accent); }
  .layout {
    display: grid;
    grid-template-columns: 350px 1fr;
    min-height: calc(100vh - 57px);
  }
  @media (max-width: 960px) {
    .layout { grid-template-columns: 1fr; }
  }
  .sidebar {
    border-right: 1px solid var(--border);
    background: #14161b;
    display: flex;
    flex-direction: column;
    max-height: calc(100vh - 57px);
  }
  .sidebar-head {
    padding: 12px;
    border-bottom: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .chips { display: flex; gap: 6px; flex-wrap: wrap; }
  .chip {
    padding: 4px 9px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 600;
    background: var(--card2);
    color: var(--dim);
    border: 1px solid var(--border);
    cursor: pointer;
  }
  .chip.active { color: var(--accent); border-color: var(--accent); background: rgba(64,214,196,0.12); }
  .session-list {
    overflow-y: auto;
    flex: 1;
  }
  .sess-item {
    padding: 12px 14px;
    border-bottom: 1px solid var(--border);
    cursor: pointer;
    transition: background 0.12s;
  }
  .sess-item:hover { background: rgba(255,255,255,0.03); }
  .sess-item.selected {
    background: rgba(64,214,196,0.10);
    border-left: 3px solid var(--accent);
  }
  .sess-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .sess-name { font-weight: 700; font-size: 13.5px; }
  .sess-code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    color: var(--accent);
    background: rgba(64,214,196,0.12);
    padding: 2px 6px;
    border-radius: 5px;
  }
  .sess-sub { font-size: 11.5px; color: var(--dim); margin-top: 4px; line-height: 1.45; }
  .badge {
    display: inline-block;
    padding: 2px 6px;
    border-radius: 5px;
    font-size: 10.5px;
    font-weight: 700;
    margin-right: 4px;
  }
  .badge.report { background: rgba(255,159,67,0.18); color: var(--orange); }
  .badge.err { background: rgba(255,92,108,0.18); color: var(--red); }
  .badge.ok { background: rgba(61,220,132,0.16); color: var(--green); }
  .main {
    padding: 20px;
    overflow-y: auto;
    max-height: calc(100vh - 57px);
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  .card {
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 16px;
  }
  .card h3 {
    margin: 0 0 12px;
    font-size: 12px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--dim);
  }
  .meta-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
    gap: 10px;
  }
  .meta-box {
    background: var(--card2);
    border-radius: 10px;
    padding: 10px 12px;
  }
  .meta-box .k { font-size: 11px; color: var(--dim); }
  .meta-box .v { font-size: 13.5px; font-weight: 700; margin-top: 3px; word-break: break-all; }
  .sig-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(155px, 1fr));
    gap: 8px;
  }
  .sig-tile {
    background: var(--card2);
    border-radius: 10px;
    padding: 9px 11px;
  }
  .sig-tile .k { font-size: 10.5px; color: var(--dim); text-transform: uppercase; }
  .sig-tile .v {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 16px;
    font-weight: 700;
    margin-top: 3px;
    color: var(--accent);
  }
  .report-box {
    background: rgba(255,159,67,0.11);
    border: 1px solid var(--orange);
    border-radius: 10px;
    padding: 10px 12px;
    margin-bottom: 8px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12.5px;
  }
  th, td {
    text-align: left;
    padding: 7px 9px;
    border-bottom: 1px solid var(--border);
    vertical-align: top;
  }
  th { color: var(--dim); font-size: 11px; text-transform: uppercase; }
  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11.5px;
    word-break: break-all;
  }
  pre.raw-log {
    margin: 0;
    max-height: 360px;
    overflow: auto;
    background: #0d0f13;
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 12px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11.5px;
    line-height: 1.5;
    color: #c7d0e0;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .ev-list { max-height: 420px; overflow-y: auto; }
  .ev-row.error td { background: rgba(255,92,108,0.08); }
  .ev-row.report td { background: rgba(255,159,67,0.10); }
</style>
</head>
<body>
<?php if (!$authed): ?>
  <div class="login-wrap">
    <div class="brand" style="margin-bottom: 6px;">
      <span class="brand-dot"></span> BimmerLive Diagnose
    </div>
    <p style="color: var(--dim); margin: 0 0 18px; font-size: 13px;">
      Geschützter Analyse-Bereich für Fahrzeug-Logs, Adapter-Erkennung & Tester-Fehlermeldungen.
    </p>
    <?php if ($loginError !== ''): ?>
      <p style="color: var(--red); font-size: 13px; margin: 0 0 12px;"><?= htmlspecialchars($loginError) ?></p>
    <?php endif; ?>
    <form method="post">
      <input type="password" name="password" placeholder="Diagnose-Passwort" autofocus required>
      <button type="submit" class="btn primary" style="width: 100%; justify-content: center; margin-top: 12px; padding: 10px;">
        Anmelden
      </button>
    </form>
  </div>
<?php else: ?>
  <div class="topbar">
    <div class="brand">
      <span class="brand-dot"></span>
      <span>BimmerLive Diagnose-Zentrale</span>
      <span id="kpiSummary" style="font-size: 12px; font-weight: 500; color: var(--dim); margin-left: 8px;"></span>
    </div>
    <div class="topbar-actions">
      <button class="btn" id="autoRefreshBtn" onclick="toggleAutoRefresh()">⏱ Auto-Refresh: AUS</button>
      <button class="btn" onclick="loadSessions()">↻ Aktualisieren</button>
      <a class="btn" href="?logout=1">Abmelden</a>
    </div>
  </div>

  <div class="layout">
    <div class="sidebar">
      <div class="sidebar-head">
        <input type="text" id="searchBox" placeholder="Suche: Name, VIN, Adapter, #Code …" oninput="renderSessionList()">
        <div class="chips">
          <span class="chip active" data-filter="all" onclick="setListFilter('all')">Alle</span>
          <span class="chip" data-filter="reports" onclick="setListFilter('reports')">🐞 Meldungen</span>
          <span class="chip" data-filter="errors" onclick="setListFilter('errors')">⚠ Fehler</span>
        </div>
      </div>
      <div class="session-list" id="sessionList">
        <div style="padding: 20px; color: var(--dim);">Lade Sessions …</div>
      </div>
    </div>

    <div class="main" id="mainPane">
      <div class="card" style="color: var(--dim);">
        Wähle links eine Session aus, um Live-Signale, Steuergeräte-Hex-Antworten, BLE-GATT-Profile und Fehlermeldungen zu analysieren.
      </div>
    </div>
  </div>

  <script>
    let allSessions = [];
    let selectedId = null;
    let listFilter = 'all';
    let eventFilter = 'all';
    let currentDetail = null;
    let autoTimer = null;

    const CONNECT_NAMES = {
      0: 'Getrennt',
      1: 'Verbunden',
      2: 'Init OK',
      3: 'Komm.-Fehler',
      4: 'Live OK',
      5: 'Zyklus-Fehler',
      6: 'Lauscht',
      7: 'Verbindet …'
    };

    const SIGNAL_LABELS = {
      speed: ['Geschwindigkeit', 'km/h'],
      soc: ['SOC Netto', '%'],
      socHv: ['SOC Brutto', '%'],
      soh: ['SOH', '%'],
      rangeElectric: ['Reichweite', 'km'],
      batteryVoltage: ['HV-Spannung', 'V'],
      batteryCurrent: ['HV-Strom', 'A'],
      batteryPower: ['HV-Leistung', 'kW'],
      drivePower: ['Antriebsleistung', 'kW'],
      auxPower: ['Verbraucher', 'kW'],
      acCompressor: ['Klimakompressor', ''],
      acCompressorPwm: ['Kompressor PWM', '%'],
      airRecirc: ['Lüftung / Umluft', ''],
      airRecircFlap: ['Umluftklappe', '%'],
      acPressure: ['Kältedruck', 'bar'],
      evapTemp: ['Verdampfertemp.', '°C'],
      auTemp: ['Außentemp.', '°C'],
      interiorTemp: ['Innenraumtemp.', '°C'],
      motorTemp: ['Motortemp.', '°C'],
      batteryTempMin: ['Batt.-Temp Min', '°C'],
      batteryTempMax: ['Batt.-Temp Max', '°C'],
      cellVoltageMin: ['Zelle Min', 'V'],
      cellVoltageMax: ['Zelle Max', 'V'],
      chargingState: ['Ladezustand', ''],
      chargerPower: ['AC-Ladeleistung', 'kW'],
      noOfPhases: ['Phasen', '']
    };

    function esc(s) {
      if (s === null || s === undefined) return '';
      return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function fmtTime(iso) {
      if (!iso) return '-';
      const d = new Date(iso);
      if (isNaN(d.getTime())) return esc(iso);
      return d.toLocaleString('de-AT', {
        day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
      });
    }

    function fmtSignalVal(key, val) {
      if (val === null || val === undefined) return '-.-';
      const n = Number(val);
      if (key === 'acCompressor') return n > 0 ? 'LÄUFT (1)' : 'AUS (0)';
      if (key === 'airRecirc') {
        const map = { 0: 'FRISCHLUFT', 1: 'UMLUFT', 2: 'FRISCH (AUC)', 3: 'UMLUFT (AUC)' };
        return map[Math.round(n)] || String(val);
      }
      if (Number.isFinite(n)) {
        if (key.startsWith('cellVoltage')) return n.toFixed(3);
        if (key === 'auxPower') return n.toFixed(2);
        return Number.isInteger(n) ? String(n) : n.toFixed(1);
      }
      return String(val);
    }

    function setListFilter(f) {
      listFilter = f;
      document.querySelectorAll('.sidebar .chip').forEach(el => {
        el.classList.toggle('active', el.dataset.filter === f);
      });
      renderSessionList();
    }

    function setEventFilter(f) {
      eventFilter = f;
      renderDetail();
    }

    function toggleAutoRefresh() {
      const btn = document.getElementById('autoRefreshBtn');
      if (autoTimer) {
        clearInterval(autoTimer);
        autoTimer = null;
        btn.classList.remove('active');
        btn.textContent = '⏱ Auto-Refresh: AUS';
      } else {
        autoTimer = setInterval(() => {
          loadSessions(true);
          if (selectedId) selectSession(selectedId, true);
        }, 5000);
        btn.classList.add('active');
        btn.textContent = '⏱ Auto-Refresh: 5s AN';
      }
    }

    async function loadSessions(silent = false) {
      try {
        const res = await fetch('api.php?action=list');
        const data = await res.json();
        if (!data.ok) return;
        allSessions = data.sessions || [];
        const totalReports = allSessions.reduce((s, x) => s + (x.reportCount || 0), 0);
        const totalErrors = allSessions.reduce((s, x) => s + (x.errorCount || 0), 0);
        document.getElementById('kpiSummary').textContent =
          `${allSessions.length} Sessions · ${totalReports} Meldungen · ${totalErrors} Fehler`;
        renderSessionList();
        if (!selectedId && allSessions.length > 0 && !silent) {
          selectSession(allSessions[0].sessionId);
        }
      } catch (e) {
        console.error(e);
      }
    }

    function renderSessionList() {
      const q = (document.getElementById('searchBox').value || '').trim().toLowerCase();
      const box = document.getElementById('sessionList');
      const filtered = allSessions.filter(s => {
        if (listFilter === 'reports' && !(s.reportCount > 0)) return false;
        if (listFilter === 'errors' && !(s.errorCount > 0)) return false;
        if (!q) return true;
        const hay = [
          s.testerName, s.shortCode, s.sessionId, s.vin,
          s.peripheralName, s.detectedProfile, s.deviceModel, s.lastReportMessage
        ].join(' ').toLowerCase();
        return hay.includes(q);
      });

      if (filtered.length === 0) {
        box.innerHTML = '<div style="padding:18px;color:var(--dim);">Keine passenden Sessions vorhanden.</div>';
        return;
      }

      box.innerHTML = filtered.map(s => {
        const sel = s.sessionId === selectedId ? 'selected' : '';
        const name = s.testerName || s.deviceModel || 'Unbenannter Tester';
        const adapter = s.peripheralName
          ? `${s.peripheralName}${s.detectedProfile ? ' · ' + s.detectedProfile : ''}`
          : (s.detectedProfile || 'Kein Adapter verbunden');
        return `
          <div class="sess-item ${sel}" onclick="selectSession('${esc(s.sessionId)}')">
            <div class="sess-top">
              <span class="sess-name">${esc(name)}</span>
              <span class="sess-code">#${esc(s.shortCode || s.sessionId.slice(-4))}</span>
            </div>
            <div class="sess-sub">
              ${s.reportCount > 0 ? `<span class="badge report">🐞 ${s.reportCount} Meldung</span>` : ''}
              ${s.errorCount > 0 ? `<span class="badge err">⚠ ${s.errorCount} Fehler</span>` : ''}
              ${s.connectState === 4 ? `<span class="badge ok">Live OK</span>` : ''}
              <div>${esc(adapter)}</div>
              ${s.vin ? `<div>VIN: <span class="mono">${esc(s.vin)}</span></div>` : ''}
              ${s.lastReportMessage ? `<div style="color:var(--orange);margin-top:2px;">„${esc(s.lastReportMessage)}"</div>` : ''}
              <div style="margin-top:3px;">Zuletzt: ${fmtTime(s.updatedAt)} · ${s.eventCount || 0} Events</div>
            </div>
          </div>
        `;
      }).join('');
    }

    async function selectSession(id, silent = false) {
      selectedId = id;
      renderSessionList();
      try {
        const res = await fetch('api.php?action=session&id=' + encodeURIComponent(id));
        const data = await res.json();
        if (!data.ok) return;
        currentDetail = data;
        renderDetail();
      } catch (e) {
        console.error(e);
      }
    }

    async function deleteSession(id) {
      if (!confirm('Diese Diagnose-Session wirklich vom Server löschen?')) return;
      await fetch('api.php?action=remove_session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: id })
      });
      selectedId = null;
      currentDetail = null;
      document.getElementById('mainPane').innerHTML =
        '<div class="card" style="color:var(--dim);">Session gelöscht.</div>';
      loadSessions();
    }

    function renderDetail() {
      if (!currentDetail || !currentDetail.meta) return;
      const m = currentDetail.meta;
      const app = m.appInfo || {};
      const ad = m.adapterInfo || {};
      const veh = m.vehicleInfo || {};
      const sigs = m.latestSignals || {};
      const ecu = m.ecuResponses || {};
      const reports = m.userReports || [];
      const events = currentDetail.events || [];

      const reportsHtml = reports.length > 0 ? `
        <div class="card">
          <h3>🐞 Gemeldete Hinweise / Probleme vom Tester (${reports.length})</h3>
          ${reports.slice().reverse().map(r => `
            <div class="report-box">
              <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--dim);">
                <strong>${esc(r.testerName || 'Tester')}</strong>
                <span>${fmtTime(r.ts)}</span>
              </div>
              <div style="font-size:14px;font-weight:600;margin-top:4px;">${esc(r.message || '(Diagnose-Schnappschuss ohne Freitext)')}</div>
            </div>
          `).join('')}
        </div>
      ` : '';

      const sigKeys = Object.keys(SIGNAL_LABELS).filter(k => sigs[k] !== undefined);
      const otherKeys = Object.keys(sigs).filter(k => !SIGNAL_LABELS[k]);
      const allSigKeys = [...sigKeys, ...otherKeys];
      const sigHtml = allSigKeys.length > 0 ? allSigKeys.map(k => {
        const meta = SIGNAL_LABELS[k] || [k, ''];
        return `
          <div class="sig-tile">
            <div class="k">${esc(meta[0])}</div>
            <div class="v">${esc(fmtSignalVal(k, sigs[k]))} <span style="font-size:11px;color:var(--dim);font-weight:500;">${esc(meta[1])}</span></div>
          </div>
        `;
      }).join('') : '<div style="color:var(--dim);">Noch keine dekodierten Fahrzeug-Signale in dieser Session.</div>';

      const ecuKeys = Object.keys(ecu).sort();
      const ecuHtml = ecuKeys.length > 0 ? `
        <table>
          <thead><tr><th>CAN + UDS</th><th>Status</th><th>Letzte Roh-Antwort (Hex / ASCII)</th><th>Zeit</th></tr></thead>
          <tbody>
            ${ecuKeys.map(k => {
              const row = ecu[k] || {};
              const ok = row.error === 0;
              return `
                <tr>
                  <td class="mono" style="white-space:nowrap;font-weight:700;color:var(--accent);">${esc(k)}</td>
                  <td><span class="badge ${ok ? 'ok' : 'err'}">${ok ? 'OK (0)' : 'ERR ' + esc(row.error)}</span></td>
                  <td class="mono">${esc(row.raw || '')}</td>
                  <td style="white-space:nowrap;color:var(--dim);">${fmtTime(row.ts)}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      ` : '<div style="color:var(--dim);">Noch keine ECU-Antworten aufgezeichnet.</div>';

      const gattHtml = Array.isArray(ad.discoveredGatt) && ad.discoveredGatt.length > 0 ? `
        <details style="margin-top:12px;">
          <summary style="cursor:pointer;color:var(--accent);font-weight:600;font-size:12.5px;">
            Entdeckte Bluetooth-GATT-Services & Characteristics anzeigen (${ad.discoveredGatt.length} Services)
          </summary>
          <pre class="raw-log" style="margin-top:8px;max-height:220px;">${esc(JSON.stringify(ad.discoveredGatt, null, 2))}</pre>
        </details>
      ` : '';

      const filteredEvents = events.filter(ev => {
        if (eventFilter === 'errors') return ev.level === 'error' || ev.level === 'warn' || ev.type === 'user_report';
        if (eventFilter === 'obd') return ev.type === 'obd_tx_rx' || ev.type === 'obd_error';
        if (eventFilter === 'ble') return ev.type === 'ble_event';
        return true;
      }).slice().reverse();

      const eventsHtml = filteredEvents.length > 0 ? `
        <div class="ev-list">
          <table>
            <thead><tr><th>Zeit</th><th>Typ</th><th>Ereignis</th><th>Details / Rohdaten</th></tr></thead>
            <tbody>
              ${filteredEvents.slice(0, 300).map(ev => {
                const cls = ev.type === 'user_report' ? 'report' : (ev.level === 'error' ? 'error' : '');
                const det = ev.detail !== undefined && ev.detail !== null
                  ? (typeof ev.detail === 'string' ? ev.detail : JSON.stringify(ev.detail))
                  : '';
                return `
                  <tr class="ev-row ${cls}">
                    <td style="white-space:nowrap;color:var(--dim);">${fmtTime(ev.ts)}</td>
                    <td class="mono" style="white-space:nowrap;">${esc(ev.type)}</td>
                    <td style="font-weight:600;">${esc(ev.summary)}</td>
                    <td class="mono" style="color:var(--dim);">${esc(det)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : '<div style="color:var(--dim);">Keine Ereignisse für diesen Filter.</div>';

      document.getElementById('mainPane').innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <h2 style="margin:0;font-size:20px;">
              ${esc(m.testerName || app.deviceModel || 'Unbenannter Tester')}
              <span class="sess-code" style="font-size:13px;vertical-align:middle;margin-left:6px;">#${esc(m.shortCode || m.sessionId.slice(-4))}</span>
            </h2>
            <div style="color:var(--dim);font-size:12.5px;margin-top:3px;">
              Session <span class="mono">${esc(m.sessionId)}</span> · Gestartet ${fmtTime(m.startedAt)} · Zuletzt aktiv ${fmtTime(m.updatedAt)}
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a class="btn primary" href="api.php?action=download&id=${encodeURIComponent(m.sessionId)}&format=json">⬇ Komplett-JSON</a>
            <a class="btn" href="api.php?action=download&id=${encodeURIComponent(m.sessionId)}&format=log">⬇ OBD-Log (.log)</a>
            <button class="btn danger" onclick="deleteSession('${esc(m.sessionId)}')">✕ Löschen</button>
          </div>
        </div>

        ${reportsHtml}

        <div class="card">
          <h3>Fahrzeug, Adapter & App-Umgebung</h3>
          <div class="meta-grid">
            <div class="meta-box"><div class="k">Verbindungsstatus</div><div class="v">${esc(CONNECT_NAMES[m.connectState] || m.connectState)}</div></div>
            <div class="meta-box"><div class="k">BLE-Adapter</div><div class="v">${esc(ad.peripheralName || '-')}</div></div>
            <div class="meta-box"><div class="k">Erkanntes GATT-Profil</div><div class="v">${esc(ad.detectedProfile || '-')} (${esc(ad.adapterMode || 'auto')})</div></div>
            <div class="meta-box"><div class="k">Klima-Quelle</div><div class="v">${esc(ad.detectedHvacSource || 'noch offen')} (${esc(ad.hvacMode || 'auto')})</div></div>
            <div class="meta-box"><div class="k">Fahrzeug-VIN</div><div class="v mono">${esc(veh.vin || '-.-')}</div></div>
            <div class="meta-box"><div class="k">Gerät / OS</div><div class="v">${esc(app.platform || '-')} ${esc(app.osVersion || '')} · ${esc(app.deviceModel || '')}</div></div>
            <div class="meta-box"><div class="k">App / OTA-Update</div><div class="v">v${esc(app.appVersion || '1.0.0')} · ${esc(app.updateId || 'embedded')}</div></div>
            <div class="meta-box"><div class="k">Nicht unterstützte PIDs</div><div class="v mono" style="font-size:11.5px;">${esc((m.unsupportedPids || []).join(', ') || 'keine')}</div></div>
          </div>
          ${gattHtml}
        </div>

        <div class="card">
          <h3>Letzte dekodierte Live-Werte</h3>
          <div class="sig-grid">${sigHtml}</div>
        </div>

        <div class="card">
          <h3>Steuergeräte-Antwortmatrix (letzte Roh-Hex-Antwort je UDS-Befehl)</h3>
          ${ecuHtml}
        </div>

        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
            <h3 style="margin:0;">Ereignis- & Fehler-Stream (${currentDetail.totalEventsStored || events.length} gespeichert)</h3>
            <div class="chips">
              <span class="chip ${eventFilter === 'all' ? 'active' : ''}" onclick="setEventFilter('all')">Alle</span>
              <span class="chip ${eventFilter === 'errors' ? 'active' : ''}" onclick="setEventFilter('errors')">Fehler & Meldungen</span>
              <span class="chip ${eventFilter === 'obd' ? 'active' : ''}" onclick="setEventFilter('obd')">AT / UDS</span>
              <span class="chip ${eventFilter === 'ble' ? 'active' : ''}" onclick="setEventFilter('ble')">Bluetooth</span>
            </div>
          </div>
          ${eventsHtml}
        </div>

        <div class="card">
          <h3>Roh-OBD-Protokoll (letzter Mitschnitt aus dem Log-Tab)</h3>
          <pre class="raw-log">${esc(m.rawLogTail || 'Noch kein Roh-Log übermittelt.')}</pre>
        </div>
      `;
    }

    loadSessions();
  </script>
<?php endif; ?>
</body>
</html>
