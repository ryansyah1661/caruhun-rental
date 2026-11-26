<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class IopGpsService
{
    private string $baseUrl;
    private string $appid;
    private string $secretKey;

    public function __construct()
    {
        $this->baseUrl = rtrim((string) config('services.iopgps.base_url', 'https://open.iopgps.com'), '/');
        $this->appid = (string) config('services.iopgps.appid', '');
        $this->secretKey = (string) config('services.iopgps.secret_key', '');
    }

    public function getAppId(): string
    {
        return $this->appid;
    }

    public function isConfigured(): bool
    {
        return $this->appid !== '' && $this->secretKey !== '';
    }

    /**
     * Authenticate against IOPGPS POST /api/auth and cache token for 90 minutes.
     */
    public function getAccessToken(bool $forceRefresh = false): string
    {
        if (! $this->isConfigured()) {
            throw new RuntimeException('Kredensial IOP GPS (IOPGPS_APPID / IOPGPS_SECRET_KEY) belum dikonfigurasi.');
        }

        $cacheKey = 'iopgps_access_token_' . md5($this->baseUrl . '|' . $this->appid);

        if (! $forceRefresh) {
            $cached = Cache::get($cacheKey);
            if (is_string($cached) && $cached !== '') {
                return $cached;
            }
        }

        $time = time();
        $signature = md5(md5($this->secretKey) . $time);

        $response = Http::timeout(12)
            ->acceptJson()
            ->post("{$this->baseUrl}/api/auth", [
                'appid' => $this->appid,
                'time' => $time,
                'signature' => $signature,
            ]);

        if (! $response->successful()) {
            throw new RuntimeException("Gagal autentikasi ke IOP GPS (HTTP {$response->status()}).");
        }

        $json = $response->json();
        $token = $json['accessToken'] ?? null;

        if (($json['code'] ?? -1) !== 0 || ! is_string($token) || $token === '') {
            $msg = $json['message'] ?? $json['result'] ?? 'Autentikasi ditolak oleh IOP GPS.';
            throw new RuntimeException("IOP GPS Auth Error: {$msg}");
        }

        // Token berlaku 2 jam; simpan di cache 90 menit agar hemat rate limit (maks 2 req/menit)
        Cache::put($cacheKey, $token, now()->addMinutes(90));

        return $token;
    }

    /**
     * Execute an authenticated GET request to IOPGPS, retrying once on expired token.
     */
    private function get(string $path, array $query = []): array
    {
        $token = $this->getAccessToken();

        $response = Http::timeout(12)
            ->acceptJson()
            ->withHeaders(['accessToken' => $token])
            ->get("{$this->baseUrl}{$path}", $query);

        $json = $response->json() ?? [];

        // Retry once if token is invalid/expired (common IOPGPS token error codes)
        if (in_array($json['code'] ?? null, [57001, 57002, 401], true)) {
            $token = $this->getAccessToken(true);
            $response = Http::timeout(12)
                ->acceptJson()
                ->withHeaders(['accessToken' => $token])
                ->get("{$this->baseUrl}{$path}", $query);
            $json = $response->json() ?? [];
        }

        return is_array($json) ? $json : [];
    }

    /**
     * Fetch registered devices in the IOPGPS account (GET /api/device).
     */
    public function listDevices(int $page = 1, int $pageSize = 100): array
    {
        $json = $this->get('/api/device', [
            'currentPage' => $page,
            'pageSize' => $pageSize,
        ]);

        if (($json['code'] ?? -1) !== 0) {
            $msg = $json['message'] ?? $json['result'] ?? 'Gagal mengambil daftar perangkat IOP GPS.';
            throw new RuntimeException($msg);
        }

        return $json['data'] ?? [];
    }

    /**
     * Fetch device statuses by comma-separated IMEIs (GET /api/device/status).
     */
    public function getDeviceStatuses(array $imeis): array
    {
        $imeis = array_values(array_unique(array_filter(array_map('trim', $imeis))));
        if (empty($imeis)) {
            return [];
        }

        $statuses = [];
        foreach (array_chunk($imeis, 50) as $chunk) {
            $json = $this->get('/api/device/status', [
                'imei' => implode(',', $chunk),
            ]);

            if (($json['code'] ?? -1) === 0 && is_array($json['data'] ?? null)) {
                foreach ($json['data'] as $item) {
                    if (! empty($item['imei'])) {
                        $statuses[$item['imei']] = $item;
                    }
                }
            }
        }

        return $statuses;
    }

    /**
     * Fetch latest GPS location for a single IMEI (GET /api/device/location).
     */
    public function getDeviceLocation(string $imei): array
    {
        $json = $this->get('/api/device/location', ['imei' => trim($imei)]);
        $code = (int) ($json['code'] ?? -1);

        if ($code !== 0) {
            return [
                'ok' => false,
                'has_location' => false,
                'code' => $code,
                'message' => (string) ($json['message'] ?? $json['result'] ?? 'Tidak ada data lokasi.'),
                'raw' => $json,
            ];
        }

        // IOPGPS may return coordinates directly on root or under 'data'/'result'
        $payload = $json['data'] ?? $json['result'] ?? $json;
        if (! is_array($payload)) {
            $payload = $json;
        }

        $lat = $payload['lat'] ?? $payload['latitude'] ?? null;
        $lng = $payload['lng'] ?? $payload['lon'] ?? $payload['long'] ?? $payload['longitude'] ?? null;

        return [
            'ok' => true,
            'has_location' => $lat !== null && $lng !== null,
            'code' => $code,
            'lat' => $lat !== null ? (float) $lat : null,
            'lng' => $lng !== null ? (float) $lng : null,
            'speed' => isset($payload['speed']) ? (int) round((float) $payload['speed']) : 0,
            'acc' => $payload['acc'] ?? $payload['accStatus'] ?? null,
            'gps_time' => $payload['gpsTime'] ?? $payload['posTime'] ?? null,
            'address' => $payload['address'] ?? $payload['location'] ?? null,
            'raw' => $json,
        ];
    }
}
