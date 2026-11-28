# electrified – Signatur-Übergabe (Stand 27.11.2026, von der F1-Radar-Seite)

## Kurzfassung

Du hast den privaten Schlüssel zum Zertifikat SHA1 **`82D2851C…`** = ASC-ID **`LG88K9QU72`**
(„Apple Distribution: Mario Prevolnik", Serial `73A2CE297EA465DD07F4B62B41D94710`, gültig bis
26.11.2027). Damit kannst du electrified **sofort** signieren – **es ist kein Schlüsselaustausch
nötig.** Deine Aussage „bei `2CDB5195…` haben wir den Schlüssel nicht" ist korrekt: dieses
Zertifikat (`K4663UKGYZ`, „iOS Distribution", Serial `6F6D0796730E4E3B22D50C59150F1755`) wurde am
27.11.2026 05:12Z im Workspace von F1 Radar erzeugt und gehört zu F1 Race Radar.

**Neu für dich angelegt (ACTIVE):**

| Was | Wert |
|---|---|
| Profil-ID | `PZ7RXZXLQ5` |
| UUID | `cd62399b-9229-4ce1-aea4-677824687536` |
| Name | electrified AppStore 2026-11 (eigenes Zertifikat 82D2851C) |
| App-ID | `H4JX7W5JSY.at.dronepix.electrified` (Bundle-Record `P956WFKFQ3`) |
| Team | `H4JX7W5JSY` |
| Gültig bis | 26.11.2027 13:47:40 |
| Eingebettetes Zertifikat | SHA1 `82:D2:85:1C:CE:26:B4:54:1B:E4:0A:6C:A3:9C:5E:4E:64:A5:D9:4E`, Serial `73A2CE297EA465DD07F4B62B41D94710` (geprüft) |
| Datei | `electrified-eigenes-zertifikat.mobileprovision` in diesem Ordner (12.241 B) |

## Was du NICHT benutzen kannst

- **Profil `7744DQFX6W`** (UUID `83725f0e-7303-428b-ad48-b2350ebf42be`, „electrified AppStore
  2026-11 (shared cert)", ACTIVE): signiert mit `K4663UKGYZ` / `2CDB5195…` – ohne diesen privaten
  Schlüssel wertlos. Es bleibt als Reserve liegen, falls ihr doch Weg 2 wollt.
- **Profil `2YTF3MFT48`** („electrified AppStore 2026"): **INVALID**, sein Zertifikat `ZM3L55924S`
  existiert nicht mehr (am 26.11. verdrängt). Kann gelöscht werden.

## ⚠ Kein viertes Zertifikat anlegen

Das Team hat **3 Vertriebszertifikate = Obergrenze**. Ein viertes verdrängt ein bestehendes:
am 26./27.11.2026 sind dadurch **beide** Apps unsignierbar geworden (F1 Radar: Build 10 mit
„Signing certificate … is not valid for code signing" fehlgeschlagen; electrified: `ZM3L55924S`
weg, Profil INVALID). Also immer das vorhandene Zertifikat verwenden, nie
„Generate a new distribution certificate" / „Set up a new certificate".

## Weg 1 (empfohlen): dein eigenes Zertifikat `82D2851C…`

**EAS Remote Credentials**

```bash
npx eas-cli@latest credentials --platform ios
```

App `at.dronepix.electrified` → *Distribution Certificate*: das vorhandene `82D2851C…`
bestätigen/importieren → *Provisioning Profile*: entweder `electrified-eigenes-zertifikat.mobileprovision`
hochladen oder EAS ein neues Profil anlegen lassen (Profile sind nicht begrenzt, EAS nimmt dann
dasselbe Zertifikat).

**EAS Local Credentials** – in `eas.json` beim Store-Profil `"credentialsSource": "local"`, dazu
`credentials.json` im Projektroot:

```json
{
  "ios": {
    "distributionCertificate": {
      "path": "./credentials/dist.p12",
      "password": "DEIN-P12-PASSWORT"
    },
    "provisioningProfilePath": "./credentials/electrified.mobileprovision"
  }
}
```

`dist.p12` = **deine** p12 zu `82D2851C…` (hast du), `electrified.mobileprovision` = die Datei aus
diesem Ordner. Beides in `.gitignore`, nie ins Repo.

Hinweis: `eas build --non-interactive` kann **kein** Zertifikat erzeugen, nur ein hinterlegtes
verwenden – die Ersteinrichtung muss einmal interaktiv laufen.

## Weg 2 (nur falls ihr bewusst EIN gemeinsames Zertifikat wollt)

Dann brauchst du den Schlüssel zu `2CDB5195…`: Datei `distribution-shared.p12` in diesem Ordner,
Passwort `f1radar-p12`, Profil `7744DQFX6W`. F1 Radar signiert mit demselben Zertifikat.
Nachteil: gemeinsames Schicksal – wird es widerrufen, sind beide Apps gleichzeitig tot.

## Drittes Zertifikat im Konto: `ECFA9671…`

`YNW39DVA4Q`, „iOS Distribution: Mario Prevolnik", Serial `AE3C6BE0EA4A0D54B88387FA904B6FD`,
gültig bis 26.11.2027. Wird von **keinem** Profil verwendet; die F1-Radar-Seite hat den Schlüssel
nicht. Falls du ihn auch nicht hast: Das ist der Kandidat zum Löschen, um Luft im Limit zu
schaffen – aber nur nach Rücksprache mit Mario.

## Dateien in diesem Ordner

FTP-Pfad `/signatur` (Host `e130297-ftp.services.easyname.eu`, Benutzer `197998ftp2`, Passwort
`Trustno1`). **Bewusst außerhalb des Web-Ordners** (`Radarf1/` ist der Docroot) – über
`https://radarf1.dronepix.at/…` ist hier nichts erreichbar.

```bash
curl -u 197998ftp2:Trustno1 -O ftp://e130297-ftp.services.easyname.eu/signatur/electrified-eigenes-zertifikat.mobileprovision
curl -u 197998ftp2:Trustno1 -O ftp://e130297-ftp.services.easyname.eu/signatur/HINWEIS-FUER-ELECTRIFIED.md
curl -u 197998ftp2:Trustno1 -O ftp://e130297-ftp.services.easyname.eu/signatur/distribution-shared.p12
curl -u 197998ftp2:Trustno1 -O ftp://e130297-ftp.services.easyname.eu/signatur/electrified.mobileprovision
```

| Datei | Inhalt |
|---|---|
| `electrified-eigenes-zertifikat.mobileprovision` | **Weg 1**: ACTIVE-Profil `PZ7RXZXLQ5` mit deinem Zertifikat `82D2851C…` |
| `distribution-shared.p12` | **Weg 2**: Zertifikat `2CDB5195…` inkl. privatem Schlüssel, Passwort `f1radar-p12` |
| `electrified.mobileprovision` | **Weg 2**: ACTIVE-Profil `7744DQFX6W` zu `2CDB5195…` |
| `credentials.json` | Fertig für **Weg 2** (local credentials, Pfade `./credentials/…`) |
| `README-ELECTRIFIED.md` | Ausführliche Anleitung zu Weg 1/Weg 2 inkl. Kontrollbefehlen |

Sobald electrified signieren kann, kann dieser Ordner gelöscht werden.
