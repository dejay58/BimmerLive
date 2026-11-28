<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-BimmerLive-Key, X-Admin-Key');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function jsonResponse(array $payload, int $status = 200): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function ensureDirectories(): void {
    if (!is_dir(BIMMERLIVE_DATA_DIR)) {
        @mkdir(BIMMERLIVE_DATA_DIR, 0750, true);
    }
    if (!is_dir(BIMMERLIVE_SESSIONS_DIR)) {
        @mkdir(BIMMERLIVE_SESSIONS_DIR, 0750, true);
    }
    $htFile = BIMMERLIVE_DATA_DIR . '/.htaccess';
    if (!file_exists($htFile)) {
        @file_put_contents($htFile, "Require all denied\n");
    }
}

function sanitizeId(string $raw, string $fallbackPrefix = 'sess'): string {
    $clean = preg_replace('/[^a-zA-Z0-9_-]/', '', $raw) ?? '';
    if (strlen($clean) < 4) {
        $clean = $fallbackPrefix . '_' . gmdate('Ymd_His') . '_' . substr(bin2hex(random_bytes(4)), 0, 6);
    }
    return substr($clean, 0, 64);
}

function isAdminAuthorized(): bool {
    if (session_status() === PHP_SESSION_NONE) {
        @session_start();
    }
    if (!empty($_SESSION['bl_admin_authed'])) {
        return true;
    }
    $hdr = $_SERVER['HTTP_X_ADMIN_KEY'] ?? ($_GET['admin_key'] ?? '');
    return is_string($hdr) && hash_equals(BIMMERLIVE_ADMIN_PASSWORD, $hdr);
}

function readJsonFile(string $path): ?array {
    if (!is_file($path)) {
        return null;
    }
    $raw = @file_get_contents($path);
    if ($raw === false || $raw === '') {
        return null;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : null;
}

function writeJsonAtomic(string $path, array $data): void {
    $tmp = $path . '.tmp.' . getmypid() . '.' . mt_rand(1000, 9999);
    $encoded = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    if ($encoded !== false && @file_put_contents($tmp, $encoded) !== false) {
        @rename($tmp, $path);
    } else {
        @unlink($tmp);
    }
}

function updateSessionIndex(array $summary): void {
    $indexPath = BIMMERLIVE_DATA_DIR . '/index.json';
    $lockPath = BIMMERLIVE_DATA_DIR . '/index.lock';
    $fp = @fopen($lockPath, 'c+');
    if ($fp) {
        @flock($fp, LOCK_EX);
    }

    $index = readJsonFile($indexPath) ?? ['sessions' => []];
    $sessions = is_array($index['sessions'] ?? null) ? $index['sessions'] : [];

    $found = false;
    foreach ($sessions as $i => $item) {
        if (($item['sessionId'] ?? '') === $summary['sessionId']) {
            $sessions[$i] = $summary;
            $found = true;
            break;
        }
    }
    if (!$found) {
        array_unshift($sessions, $summary);
    }

    usort($sessions, static function (array $a, array $b): int {
        return strcmp((string)($b['updatedAt'] ?? ''), (string)($a['updatedAt'] ?? ''));
    });

    if (count($sessions) > BIMMERLIVE_MAX_SESSIONS) {
        $removed = array_slice($sessions, BIMMERLIVE_MAX_SESSIONS);
        $sessions = array_slice($sessions, 0, BIMMERLIVE_MAX_SESSIONS);
        foreach ($removed as $old) {
            $oldId = sanitizeId((string)($old['sessionId'] ?? ''));
            @unlink(BIMMERLIVE_SESSIONS_DIR . '/' . $oldId . '.meta.json');
            @unlink(BIMMERLIVE_SESSIONS_DIR . '/' . $oldId . '.events.jsonl');
        }
    }

    $index['updatedAt'] = gmdate('c');
    $index['sessions'] = $sessions;
    writeJsonAtomic($indexPath, $index);

    if ($fp) {
        @flock($fp, LOCK_UN);
        @fclose($fp);
    }
}

ensureDirectories();

$action = (string)($_GET['action'] ?? 'ping');

if ($action === 'ping') {
    jsonResponse([
        'ok' => true,
        'service' => 'BimmerLive Remote Diagnostics',
        'serverTime' => gmdate('c'),
    ]);
}

if ($action === 'ingest') {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        jsonResponse(['ok' => false, 'error' => 'Method not allowed'], 405);
    }

    $rawBody = file_get_contents('php://input');
    if ($rawBody === false || $rawBody === '') {
        jsonResponse(['ok' => false, 'error' => 'Empty payload'], 400);
    }
    $body = json_decode($rawBody, true);
    if (!is_array($body)) {
        jsonResponse(['ok' => false, 'error' => 'Invalid JSON'], 400);
    }

    $providedKey = (string)($_SERVER['HTTP_X_BIMMERLIVE_KEY'] ?? ($body['apiKey'] ?? ''));
    if (!hash_equals(BIMMERLIVE_INGEST_KEY, $providedKey)) {
        jsonResponse(['ok' => false, 'error' => 'Unauthorized'], 401);
    }

    $nowIso = gmdate('c');
    $sessionId = sanitizeId((string)($body['sessionId'] ?? ''));
    $shortCode = strtoupper(substr(preg_replace('/[^a-zA-Z0-9]/', '', $sessionId) ?? '0000', -4));

    $metaPath = BIMMERLIVE_SESSIONS_DIR . '/' . $sessionId . '.meta.json';
    $eventsPath = BIMMERLIVE_SESSIONS_DIR . '/' . $sessionId . '.events.jsonl';
    $lockPath = BIMMERLIVE_SESSIONS_DIR . '/' . $sessionId . '.lock';

    $lockFp = @fopen($lockPath, 'c+');
    if ($lockFp) {
        @flock($lockFp, LOCK_EX);
    }

    $meta = readJsonFile($metaPath) ?? [
        'sessionId' => $sessionId,
        'shortCode' => $shortCode,
        'deviceId' => (string)($body['deviceId'] ?? 'unknown'),
        'testerName' => '',
        'startedAt' => (string)($body['startedAt'] ?? $nowIso),
        'updatedAt' => $nowIso,
        'batchCount' => 0,
        'eventCount' => 0,
        'errorCount' => 0,
        'reportCount' => 0,
        'connectState' => 0,
        'appInfo' => [],
        'adapterInfo' => [],
        'vehicleInfo' => [],
        'latestSignals' => [],
        'ecuResponses' => [],
        'unsupportedPids' => [],
        'userReports' => [],
        'recentErrors' => [],
        'rawLogTail' => '',
    ];

    $meta['updatedAt'] = $nowIso;
    $meta['batchCount'] = (int)($meta['batchCount'] ?? 0) + 1;

    if (!empty($body['deviceId']) && is_string($body['deviceId'])) {
        $meta['deviceId'] = substr($body['deviceId'], 0, 80);
    }
    if (isset($body['testerName']) && is_string($body['testerName']) && trim($body['testerName']) !== '') {
        $meta['testerName'] = substr(trim($body['testerName']), 0, 80);
    }
    if (isset($body['connectState'])) {
        $meta['connectState'] = (int)$body['connectState'];
    }
    if (is_array($body['appInfo'] ?? null)) {
        $meta['appInfo'] = array_merge($meta['appInfo'] ?? [], $body['appInfo']);
    }
    if (is_array($body['adapterInfo'] ?? null)) {
        // Behalte zuvor entdeckte GATT-Services, falls ein späteres Paket leer sendet
        $prevGatt = $meta['adapterInfo']['discoveredGatt'] ?? null;
        $meta['adapterInfo'] = array_merge($meta['adapterInfo'] ?? [], $body['adapterInfo']);
        if (empty($meta['adapterInfo']['discoveredGatt']) && !empty($prevGatt)) {
            $meta['adapterInfo']['discoveredGatt'] = $prevGatt;
        }
    }
    if (is_array($body['vehicleInfo'] ?? null)) {
        foreach ($body['vehicleInfo'] as $vk => $vv) {
            if ($vv !== null && $vv !== '' && $vv !== '-.-') {
                $meta['vehicleInfo'][$vk] = $vv;
            }
        }
    }
    if (is_array($body['signals'] ?? null) && !empty($body['signals'])) {
        $meta['latestSignals'] = array_merge($meta['latestSignals'] ?? [], $body['signals']);
    }
    if (is_array($body['ecuResponses'] ?? null)) {
        $ecuMap = is_array($meta['ecuResponses'] ?? null) ? $meta['ecuResponses'] : [];
        foreach ($body['ecuResponses'] as $cmdKey => $entry) {
            if (is_string($cmdKey) && is_array($entry)) {
                $ecuMap[substr($cmdKey, 0, 40)] = $entry;
            }
        }
        if (count($ecuMap) > 120) {
            $ecuMap = array_slice($ecuMap, -120, null, true);
        }
        $meta['ecuResponses'] = $ecuMap;
    }
    if (is_array($body['unsupportedPids'] ?? null)) {
        $mergedUnsupported = array_values(array_unique(array_merge(
            is_array($meta['unsupportedPids'] ?? null) ? $meta['unsupportedPids'] : [],
            array_map('strval', $body['unsupportedPids'])
        )));
        $meta['unsupportedPids'] = array_slice($mergedUnsupported, 0, 80);
    }
    if (isset($body['rawLogTail']) && is_string($body['rawLogTail']) && $body['rawLogTail'] !== '') {
        $meta['rawLogTail'] = substr($body['rawLogTail'], -BIMMERLIVE_MAX_RAW_LOG_CHARS);
    }

    $incomingEvents = is_array($body['events'] ?? null) ? $body['events'] : [];
    $linesToAppend = '';
    $newErrors = 0;
    $newReports = 0;

    foreach ($incomingEvents as $ev) {
        if (!is_array($ev)) {
            continue;
        }
        $level = (string)($ev['level'] ?? 'info');
        $type = (string)($ev['type'] ?? 'event');
        $ts = (string)($ev['ts'] ?? $nowIso);
        $summaryText = substr((string)($ev['summary'] ?? ''), 0, 500);

        if ($level === 'error') {
            $newErrors++;
            $recentErrors = is_array($meta['recentErrors'] ?? null) ? $meta['recentErrors'] : [];
            $recentErrors[] = [
                'ts' => $ts,
                'type' => $type,
                'summary' => $summaryText,
                'detail' => isset($ev['detail']) ? substr( is_string($ev['detail']) ? $ev['detail'] : json_encode($ev['detail']), 0, 800 ) : null,
            ];
            if (count($recentErrors) > 40) {
                $recentErrors = array_slice($recentErrors, -40);
            }
            $meta['recentErrors'] = $recentErrors;
        }

        if ($type === 'user_report' || $level === 'report') {
            $newReports++;
            $reports = is_array($meta['userReports'] ?? null) ? $meta['userReports'] : [];
            $reports[] = [
                'ts' => $ts,
                'testerName' => $meta['testerName'] ?: 'Unbenannter Tester',
                'message' => $summaryText,
                'detail' => $ev['detail'] ?? null,
            ];
            if (count($reports) > 30) {
                $reports = array_slice($reports, -30);
            }
            $meta['userReports'] = $reports;
        }

        $linesToAppend .= json_encode($ev, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n";
    }

    $meta['eventCount'] = (int)($meta['eventCount'] ?? 0) + count($incomingEvents);
    $meta['errorCount'] = (int)($meta['errorCount'] ?? 0) + $newErrors;
    $meta['reportCount'] = (int)($meta['reportCount'] ?? 0) + $newReports;

    if ($linesToAppend !== '') {
        $curSize = is_file($eventsPath) ? (int)@filesize($eventsPath) : 0;
        if ($curSize < BIMMERLIVE_MAX_SESSION_EVENTS_BYTES) {
            @file_put_contents($eventsPath, $linesToAppend, FILE_APPEND | LOCK_EX);
        }
    }

    writeJsonAtomic($metaPath, $meta);

    if ($lockFp) {
        @flock($lockFp, LOCK_UN);
        @fclose($lockFp);
        @unlink($lockPath);
    }

    $lastReportMsg = '';
    if (!empty($meta['userReports'])) {
        $lastRep = end($meta['userReports']);
        $lastReportMsg = (string)($lastRep['message'] ?? '');
    }

    updateSessionIndex([
        'sessionId' => $sessionId,
        'shortCode' => $shortCode,
        'deviceId' => $meta['deviceId'],
        'testerName' => $meta['testerName'] ?? '',
        'startedAt' => $meta['startedAt'],
        'updatedAt' => $meta['updatedAt'],
        'platform' => $meta['appInfo']['platform'] ?? '',
        'osVersion' => $meta['appInfo']['osVersion'] ?? '',
        'deviceModel' => $meta['appInfo']['deviceModel'] ?? '',
        'appVersion' => $meta['appInfo']['appVersion'] ?? '',
        'updateId' => $meta['appInfo']['updateId'] ?? '',
        'peripheralName' => $meta['adapterInfo']['peripheralName'] ?? '',
        'detectedProfile' => $meta['adapterInfo']['detectedProfile'] ?? '',
        'detectedHvac' => $meta['adapterInfo']['detectedHvacSource'] ?? '',
        'vin' => $meta['vehicleInfo']['vin'] ?? '',
        'connectState' => $meta['connectState'] ?? 0,
        'batchCount' => $meta['batchCount'],
        'eventCount' => $meta['eventCount'],
        'errorCount' => $meta['errorCount'],
        'reportCount' => $meta['reportCount'],
        'lastReportMessage' => $lastReportMsg,
    ]);

    jsonResponse([
        'ok' => true,
        'sessionId' => $sessionId,
        'shortCode' => $shortCode,
        'receivedEvents' => count($incomingEvents),
        'serverTime' => $nowIso,
    ]);
}

// Alle weiteren Aktionen erfordern Admin-Authentifizierung
if (!isAdminAuthorized()) {
    jsonResponse(['ok' => false, 'error' => 'Admin authorization required'], 401);
}

if ($action === 'list') {
    $index = readJsonFile(BIMMERLIVE_DATA_DIR . '/index.json') ?? ['sessions' => []];
    jsonResponse([
        'ok' => true,
        'updatedAt' => $index['updatedAt'] ?? null,
        'sessions' => $index['sessions'] ?? [],
    ]);
}

if ($action === 'session') {
    $sessionId = sanitizeId((string)($_GET['id'] ?? ''));
    $limit = max(50, min(5000, (int)($_GET['limit'] ?? 800)));
    $metaPath = BIMMERLIVE_SESSIONS_DIR . '/' . $sessionId . '.meta.json';
    $eventsPath = BIMMERLIVE_SESSIONS_DIR . '/' . $sessionId . '.events.jsonl';

    $meta = readJsonFile($metaPath);
    if (!$meta) {
        jsonResponse(['ok' => false, 'error' => 'Session not found'], 404);
    }

    $events = [];
    if (is_file($eventsPath)) {
        $lines = @file($eventsPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (is_array($lines)) {
            $slice = count($lines) > $limit ? array_slice($lines, -$limit) : $lines;
            foreach ($slice as $line) {
                $decoded = json_decode($line, true);
                if (is_array($decoded)) {
                    $events[] = $decoded;
                }
            }
        }
    }

    jsonResponse([
        'ok' => true,
        'meta' => $meta,
        'events' => $events,
        'totalEventsStored' => isset($lines) && is_array($lines) ? count($lines) : 0,
    ]);
}

if ($action === 'download') {
    $sessionId = sanitizeId((string)($_GET['id'] ?? ''));
    $format = (string)($_GET['format'] ?? 'json');
    $metaPath = BIMMERLIVE_SESSIONS_DIR . '/' . $sessionId . '.meta.json';
    $eventsPath = BIMMERLIVE_SESSIONS_DIR . '/' . $sessionId . '.events.jsonl';
    $meta = readJsonFile($metaPath);
    if (!$meta) {
        jsonResponse(['ok' => false, 'error' => 'Session not found'], 404);
    }

    if ($format === 'log') {
        header('Content-Type: text/plain; charset=utf-8');
        header('Content-Disposition: attachment; filename="bimmerlive_' . $sessionId . '.log"');
        echo "=== BimmerLive Session " . $sessionId . " ===\n";
        echo "Tester: " . ($meta['testerName'] ?? '-') . "\n";
        echo "VIN:    " . ($meta['vehicleInfo']['vin'] ?? '-') . "\n";
        echo "Adapter:" . ($meta['adapterInfo']['peripheralName'] ?? '-') . " (" . ($meta['adapterInfo']['detectedProfile'] ?? '-') . ")\n";
        echo "Updated:" . ($meta['updatedAt'] ?? '-') . "\n\n";
        echo $meta['rawLogTail'] ?? '';
        exit;
    }

    $events = [];
    if (is_file($eventsPath)) {
        $lines = @file($eventsPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (is_array($lines)) {
            foreach ($lines as $line) {
                $d = json_decode($line, true);
                if (is_array($d)) {
                    $events[] = $d;
                }
            }
        }
    }

    header('Content-Type: application/json; charset=utf-8');
    header('Content-Disposition: attachment; filename="bimmerlive_' . $sessionId . '.json"');
    echo json_encode(['meta' => $meta, 'events' => $events], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    exit;
}

if ($action === 'remove_session' && ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $raw = file_get_contents('php://input');
    $payload = is_string($raw) ? json_decode($raw, true) : null;
    $rawId = is_array($payload) && isset($payload['sessionId'])
        ? (string)$payload['sessionId']
        : (string)($_GET['sid'] ?? '');
    $sessionId = sanitizeId($rawId);
    @unlink(BIMMERLIVE_SESSIONS_DIR . '/' . $sessionId . '.meta.json');
    @unlink(BIMMERLIVE_SESSIONS_DIR . '/' . $sessionId . '.events.jsonl');

    $indexPath = BIMMERLIVE_DATA_DIR . '/index.json';
    $index = readJsonFile($indexPath) ?? ['sessions' => []];
    $sessions = array_values(array_filter(
        $index['sessions'] ?? [],
        static fn($s) => ($s['sessionId'] ?? '') !== $sessionId
    ));
    $index['sessions'] = $sessions;
    $index['updatedAt'] = gmdate('c');
    writeJsonAtomic($indexPath, $index);

    jsonResponse(['ok' => true]);
}

jsonResponse(['ok' => false, 'error' => 'Unknown action'], 400);
