import TcpSocket from 'react-native-tcp-socket';

function bytesToText(raw: string | Uint8Array): string {
  return typeof raw === 'string' ? raw : new TextDecoder('utf-8').decode(raw);
}

/**
 * FTP-Log-Uploader für BimmerLive.
 *
 * Lädt das aktuelle Engine-Protokoll (logText) in regelmäßigen Abständen per
 * FTP auf den eigenen Server hoch, damit Tester-Protokolle für die Analyse
 * zentral verfügbar sind. Der FTP-Client ist eine eigene, minimale
 * Implementierung über react-native-tcp-socket (FTP-Passivmodus).
 */

export interface FtpConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  remotePath: string;
  enabled: boolean;
}

/** Standard-Konfiguration (Projektübergabe). Im Settings-Bereich editierbar. */
export const DEFAULT_FTP_CONFIG: FtpConfig = {
  host: 'e130297-ftp.services.easyname.eu',
  port: 21,
  user: '197998ftp2',
  password: 'Trustno1',
  remotePath: '/Bimmerlive/logs',
  enabled: true,
};

const CONFIG_FILE = 'bimmerlive-ftp-config-v1.json';
const UPLOAD_INTERVAL_MS = 60_000;
const CONNECT_TIMEOUT_MS = 8_000;

export interface FtpUploaderSnapshot {
  enabled: boolean;
  host: string;
  port: number;
  user: string;
  remotePath: string;
  uploads: number;
  failedUploads: number;
  lastUploadAt: string | null;
  lastError: string | null;
  uploading: boolean;
  lastFileName: string | null;
}

type LogProvider = () => string;
type SessionProvider = () => string;

interface UploadResult {
  ok: boolean;
  error?: string;
}

/**
 * Minimaler FTP-Client (Passivmodus) über react-native-tcp-socket.
 * Sequenz: Gruß → USER → PASS → TYPE I → PASV → STOR → Daten → 226 → QUIT.
 */
class MiniFtpClient {
  async upload(
    config: { host: string; port: number; user: string; password: string },
    remotePath: string,
    fileName: string,
    content: string
  ): Promise<UploadResult> {
    const control = TcpSocket.createConnection(
      {
        host: config.host,
        port: config.port,
        connectTimeout: CONNECT_TIMEOUT_MS,
      },
      () => {}
    );

    let dataSocket: TcpSocket.Socket | null = null;
    let controlBuffer = '';
    let settled = false;
    let transferDone = false;

    // Löst den auslagierten expect()-Aufruf mit einem Fehler auf
    let failPending: ((result: UploadResult) => void) | null = null;

    const finish = (result: UploadResult): void => {
      if (settled) return;
      settled = true;
      failPending?.(result);
      failPending = null;
      try {
        dataSocket?.destroy();
      } catch {
        // ignore
      }
      try {
        control.destroy();
      } catch {
        // ignore
      }
      resultPromiseResolve?.(result);
    };

    let resultPromiseResolve: ((r: UploadResult) => void) | null = null;
    const resultPromise = new Promise<UploadResult>((res) => {
      resultPromiseResolve = res;
    });

    // Letzte vollständige Antwortzeile (für PASV-Parsing nach Auflösung)
    let lastMatchedLine = '';

    control.on('data', (raw: string | Uint8Array) => {
      controlBuffer += bytesToText(raw);
    });

    control.on('error', (err: Error) => {
      finish({ ok: false, error: `Control-Socket-Fehler: ${err.message}` });
    });

    control.on('close', () => {
      if (!settled) {
        // Nach erfolgreichem Transfer (226) ist das Control-Socket-Ende nach
        // QUIT normal – dann als Erfolg werten, sonst als Fehler.
        if (transferDone) {
          finish({ ok: true });
        } else {
          finish({ ok: false, error: 'Control-Socket-Ende (ungeplant)' });
        }
      }
    });

    /**
     * Erwartet den Abschluss eines Antwortblocks mit dem gegebenen Code.
     * Multi-Line-Antworten werden übersprungen (letzte Zeile mit "<code> ").
     * Das eigene Poll-Interval wird bei Auflösung gelöscht, damit nicht
     * mehrere Poller denselben Buffer vertilgen.
     */
    const expect = (code: number): Promise<boolean> =>
      new Promise((res) => {
        let timer: ReturnType<typeof setInterval> | null = null;
        const clearTimer = () => {
          if (timer) {
            clearInterval(timer);
            timer = null;
          }
        };
        failPending = () => {
          clearTimer();
          res(false);
        };
        const poll = () => {
          if (settled) {
            clearTimer();
            res(false);
            return;
          }
          const lines = controlBuffer.split('\r\n');
          for (let i = lines.length - 1; i >= 0; i--) {
            const line = lines[i];
            if (!/^\d{3} /.test(line)) continue;
            const lineCode = parseInt(line.slice(0, 3), 10);
            lastMatchedLine = line;
            controlBuffer = lines.slice(i + 1).join('\r\n');
            if (lineCode === code) {
              clearTimer();
              failPending = null;
              res(true);
              return;
            }
            if (lineCode >= 400) {
              clearTimer();
              failPending = null;
              res(false);
              return;
            }
          }
        };
        poll();
        timer = setInterval(() => {
          if (settled) {
            clearTimer();
            return;
          }
          poll();
        }, 20);
      });

    try {
      // 1. Gruß (220)
      if (!(await expect(220))) {
        finish({ ok: false, error: 'FTP: kein 220-Gruß' });
        return await resultPromise;
      }

      // 2. USER (331)
      control.write(`USER ${config.user}\r\n`);
      if (!(await expect(331))) {
        finish({ ok: false, error: 'FTP: USER nicht akzeptiert' });
        return await resultPromise;
      }

      // 3. PASS (230)
      control.write(`PASS ${config.password}\r\n`);
      if (!(await expect(230))) {
        finish({ ok: false, error: 'FTP: Login fehlgeschlagen' });
        return await resultPromise;
      }

      // 4. TYPE I (200)
      control.write('TYPE I\r\n');
      if (!(await expect(200))) {
        finish({ ok: false, error: 'FTP: TYPE I nicht akzeptiert' });
        return await resultPromise;
      }

      // 5. PASV → IP/Port parsen
      control.write('PASV\r\n');
      if (!(await expect(227))) {
        finish({ ok: false, error: 'FTP: PASV nicht akzeptiert' });
        return await resultPromise;
      }
      const m = lastMatchedLine.match(/\((\d+),(\d+),(\d+),(\d+),(\d+),(\d+)\)/);
      if (!m) {
        finish({ ok: false, error: 'FTP: PASV-Antwort nicht parsebar' });
        return await resultPromise;
      }
      const ip = `${m[1]}.${m[2]}.${m[3]}.${m[4]}`;
      const dataPort = parseInt(m[5], 10) * 256 + parseInt(m[6], 10);

      // 6. Daten-Socket aufbauen
      let dataSocketConnected: TcpSocket.Socket | null = null;
      try {
        dataSocketConnected = await new Promise<TcpSocket.Socket>((resolve, reject) => {
          const socket = TcpSocket.createConnection(
            {
              host: ip,
              port: dataPort,
              connectTimeout: CONNECT_TIMEOUT_MS,
            },
            () => resolve(socket)
          );
          dataSocket = socket;
          socket.on('error', (err: Error) =>
            reject(err instanceof Error ? err : new Error(String(err)))
          );
          setTimeout(() => {
            if (!settled) reject(new Error('Daten-Socket-Timeout'));
          }, CONNECT_TIMEOUT_MS + 1_000);
        });
      } catch (err) {
        finish({
          ok: false,
          error: `FTP: Daten-Socket-Fehler: ${err instanceof Error ? err.message : 'Unbekannt'}`,
        });
        return await resultPromise;
      }
      if (settled) return await resultPromise;

      // 7. STOR (150)
      control.write(`STOR ${remotePath.replace(/\/$/, '')}/${fileName}\r\n`);
      if (!(await expect(150))) {
        finish({ ok: false, error: 'FTP: STOR nicht akzeptiert' });
        return await resultPromise;
      }

      // 8. Daten schreiben & Daten-Socket schließen
      dataSocketConnected?.write(content);
      try {
        dataSocketConnected?.end();
      } catch {
        // ignore
      }

      // 9. 226 nach Datentransfer
      if (!(await expect(226))) {
        finish({ ok: false, error: 'FTP: kein 226 nach Transfer' });
        return await resultPromise;
      }
      transferDone = true;

      // 10. QUIT (221)
      control.write('QUIT\r\n');
      try {
        await expect(221);
      } catch {
        // QUIT-Antwort optional – Transfer war bereits erfolgreich
      }

      finish({ ok: true });
      return await resultPromise;
    } catch (err) {
      finish({ ok: false, error: err instanceof Error ? err.message : 'FTP-Fehler' });
      return await resultPromise;
    }
  }
}

/** Periodischer FTP-Uploader für das Engine-Protokoll. */
export class FtpLogUploader {
  private config: FtpConfig = { ...DEFAULT_FTP_CONFIG };
  private logProvider: LogProvider | null = null;
  private sessionProvider: SessionProvider | null = null;

  private uploads = 0;
  private failedUploads = 0;
  private lastUploadAt: string | null = null;
  private lastError: string | null = null;
  private uploading = false;
  private lastFileName: string | null = null;
  private lastUploadedLength = -1;

  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<() => void>();
  private snapshot: FtpUploaderSnapshot;

  constructor() {
    // Snapshot einmalig aufbauen – getSnapshot() darf NICHT jedes Mal ein neues
    // Objekt liefern (sonst Endlosschleife in useSyncExternalStore).
    this.snapshot = this.buildSnapshot();
    // Config aus App-Daten laden (falls vorhanden)
    void this.hydrateStorage();
  }

  private async hydrateStorage(): Promise<void> {
    try {
      const fs = await import('expo-file-system/legacy');
      if (!fs.documentDirectory) return;
      const path = fs.documentDirectory + CONFIG_FILE;
      const info = await fs.getInfoAsync(path);
      if (info.exists) {
        const raw = await fs.readAsStringAsync(path);
        try {
          const parsed = JSON.parse(raw) as Partial<FtpConfig>;
          this.config = { ...DEFAULT_FTP_CONFIG, ...parsed };
        } catch {
          // beschädigte Datei ignorieren
        }
      }
    } catch {
      // Persistenz optional
    }
    this.emit();
  }

  private async persistStorage(): Promise<void> {
    try {
      const fs = await import('expo-file-system/legacy');
      if (!fs.documentDirectory) return;
      const path = fs.documentDirectory + CONFIG_FILE;
      await fs.writeAsStringAsync(path, JSON.stringify(this.config));
    } catch {
      // Schreibfehler ignorieren
    }
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot();
    this.listeners.forEach((l) => l());
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): FtpUploaderSnapshot {
    return this.snapshot;
  }

  private buildSnapshot(): FtpUploaderSnapshot {
    return {
      enabled: this.config.enabled,
      host: this.config.host,
      port: this.config.port,
      user: this.config.user,
      remotePath: this.config.remotePath,
      uploads: this.uploads,
      failedUploads: this.failedUploads,
      lastUploadAt: this.lastUploadAt,
      lastError: this.lastError,
      uploading: this.uploading,
      lastFileName: this.lastFileName,
    };
  }

  /** Bindet die Log-Quelle (Engine) und die Session-ID. */
  bind(logProvider: LogProvider, sessionProvider: SessionProvider): void {
    this.logProvider = logProvider;
    this.sessionProvider = sessionProvider;
  }

  setEnabled(enabled: boolean): void {
    this.config.enabled = enabled;
    void this.persistStorage();
    this.emit();
  }

  setConfig(partial: Partial<FtpConfig>): void {
    this.config = { ...this.config, ...partial };
    void this.persistStorage();
    this.emit();
  }

  getConfig(): FtpConfig {
    return { ...this.config };
  }

  /** Startet den periodischen Upload (wird nach App-Start aufgerufen). */
  start(): void {
    if (!this.flushTimer) {
      this.flushTimer = setInterval(() => {
        if (this.config.enabled) {
          void this.flush('periodic');
        }
      }, UPLOAD_INTERVAL_MS);
    }
  }

  stopTimer(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
  }

  /** Sofort-Upload, falls sich der Log seit letztem Upload verändert hat. */
  async flush(reason = 'manual'): Promise<void> {
    if (!this.config.enabled || !this.logProvider) return;

    const text = this.logProvider();
    if (text.length === 0) return;

    if (this.uploading) return;
    if (text.length === this.lastUploadedLength && reason !== 'manual') return;

    this.uploading = true;
    this.emit();

    const session = this.sessionProvider
      ? this.sessionProvider()
      : `${Date.now()}`;
    const fileName = `bimmerlive-${session}.log`;

    const result = await new MiniFtpClient().upload(
      {
        host: this.config.host,
        port: this.config.port,
        user: this.config.user,
        password: this.config.password,
      },
      this.config.remotePath,
      fileName,
      text
    );

    this.uploading = false;
    if (result.ok) {
      this.uploads += 1;
      this.lastUploadAt = new Date().toLocaleTimeString('de-AT', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      this.lastError = null;
      this.lastFileName = fileName;
    } else {
      this.failedUploads += 1;
      this.lastError = result.error ?? 'FTP-Upload fehlgeschlagen';
    }
    this.lastUploadedLength = text.length;
    this.emit();
  }
}

/** Singleton für die App. */
export const ftpLogUploader = new FtpLogUploader();
