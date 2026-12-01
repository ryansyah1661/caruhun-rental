<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Vehicle;
use App\Services\IopGpsService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

class AdminVehicleController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $statusMap = [
            'available' => 'Tersedia',
            'rented' => 'Disewa',
            'booked' => 'Dipesan',
            'maintenance' => 'Servis',
            'washing' => 'Cuci',
        ];

        $vehicles = Vehicle::latest()->get()->map(function ($v) use ($statusMap) {
            $currentKm = (int) ($v->current_km ?? 0);
            $nextServiceKm = $v->next_service_km !== null ? (int) $v->next_service_km : null;
            $kmToService = $nextServiceKm !== null ? ($nextServiceKm - $currentKm) : null;
            $serviceWarning = null;
            if ($kmToService !== null) {
                if ($kmToService <= 100) {
                    $serviceWarning = 'urgent';
                } elseif ($kmToService <= 500) {
                    $serviceWarning = 'soon';
                } else {
                    $serviceWarning = 'ok';
                }
            }

            return [
                'id' => (string) $v->id,
                'name' => $v->full_name,
                'brand' => $v->brand,
                'model' => $v->model,
                'nopol' => $v->plate_number,
                'category' => $v->category ? strtoupper($v->category) : ($v->seats ? "{$v->seats}-Seater" : 'MPV'),
                'transmission' => ucfirst($v->transmission ?? 'Matic'),
                'year' => (int) ($v->year ?? 2023),
                'status' => $statusMap[$v->status] ?? 'Tersedia',
                'rawStatus' => $v->status,
                'daily_price' => (int) ($v->daily_price ?? 0),
                'odometer' => $v->odometer ?? (number_format($currentKm, 0, ',', '.') . ' km'),
                'current_km' => $currentKm,
                'next_service_km' => $nextServiceKm,
                'km_to_service' => $kmToService,
                'service_warning' => $serviceWarning,
                'notes' => $v->notes,
                // GPS Data
                'gps_device_id' => $v->gps_device_id,
                'gps_provider' => $v->gps_provider ?? 'IOP GPS',
                'gps_status' => $v->gps_status ?? ($v->gps_device_id ? 'parked' : 'uninstalled'),
                'engine_status' => $v->engine_status ?? 'off',
                'last_latitude' => $v->last_latitude ? (float) $v->last_latitude : null,
                'last_longitude' => $v->last_longitude ? (float) $v->last_longitude : null,
                'last_speed' => (int) ($v->last_speed ?? 0),
                'last_location_name' => $v->last_location_name,
                'last_gps_updated_at' => $v->last_gps_updated_at ? Carbon::parse($v->last_gps_updated_at)->toIso8601String() : null,
                'gps_sim_number' => $v->gps_sim_number,
            ];
        });

        // Hitung statistik status unit
        $stats = [
            'total' => $vehicles->count(),
            'available' => $vehicles->where('status', 'Tersedia')->count(),
            'rented' => $vehicles->where('status', 'Disewa')->count(),
            'maintenance' => $vehicles->where('status', 'Servis')->count(),
            'washing' => $vehicles->where('status', 'Cuci')->count(),
            'service_alerts' => $vehicles->whereIn('service_warning', ['urgent', 'soon'])->count(),
        ];

        return response()->json([
            'vehicles' => $vehicles,
            'total' => $vehicles->count(),
            'stats' => $stats,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'plate_number' => 'required|string|max:20|unique:vehicles,plate_number',
            'brand' => 'required|string|max:100',
            'model' => 'required|string|max:100',
            'category' => 'nullable|string|max:50',
            'transmission' => 'nullable|string|max:50',
            'year' => 'nullable|integer',
            'seats' => 'nullable|integer',
            'daily_price' => 'required|numeric|min:0',
            'status' => 'nullable|string',
            'notes' => 'nullable|string',
            'gps_device_id' => 'nullable|string|max:100',
            'gps_provider' => 'nullable|string|max:100',
            'gps_sim_number' => 'nullable|string|max:30',
        ]);

        $reverseMap = [
            'Tersedia' => 'available',
            'Disewa' => 'rented',
            'Dipesan' => 'booked',
            'Servis' => 'maintenance',
            'Cuci' => 'washing',
        ];

        $status = $data['status'] ?? 'available';
        $status = $reverseMap[$status] ?? strtolower($status);

        $vehicle = Vehicle::create([
            'plate_number' => strtoupper(trim($data['plate_number'])),
            'brand' => trim($data['brand']),
            'model' => trim($data['model']),
            'category' => strtolower($data['category'] ?? 'mpv'),
            'category_label' => strtoupper($data['category'] ?? 'MPV'),
            'transmission' => strtolower($data['transmission'] ?? 'automatic'),
            'year' => $data['year'] ?? 2023,
            'seats' => $data['seats'] ?? 7,
            'daily_price' => (int) $data['daily_price'],
            'status' => $status,
            'notes' => $data['notes'] ?? null,
            'show_on_web' => true,
            'gps_device_id' => !empty($data['gps_device_id']) ? trim($data['gps_device_id']) : null,
            'gps_provider' => !empty($data['gps_provider']) ? trim($data['gps_provider']) : 'IOP GPS',
            'gps_sim_number' => !empty($data['gps_sim_number']) ? trim($data['gps_sim_number']) : null,
            'gps_status' => !empty($data['gps_device_id']) ? 'parked' : 'uninstalled',
            'engine_status' => 'off',
            'last_latitude' => -6.595024,
            'last_longitude' => 106.805541,
            'last_location_name' => 'Pool Utama Caruhun, Jl. Raya Pajajaran No. 45, Bogor',
            'last_gps_updated_at' => now(),
        ]);

        return response()->json([
            'message' => 'Armada baru berhasil ditambahkan.',
            'vehicle' => $vehicle,
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $vehicle = Vehicle::findOrFail($id);
        $data = $request->validate([
            'plate_number' => 'nullable|string|max:20|unique:vehicles,plate_number,' . $vehicle->id,
            'brand' => 'nullable|string|max:100',
            'model' => 'nullable|string|max:100',
            'status' => 'nullable|string',
            'daily_price' => 'nullable|numeric',
            'current_km' => 'nullable|integer|min:0',
            'next_service_km' => 'nullable|integer|min:0',
            'notes' => 'nullable|string',
            'gps_device_id' => 'nullable|string|max:100',
            'gps_provider' => 'nullable|string|max:100',
            'gps_status' => 'nullable|string|max:50',
            'engine_status' => 'nullable|string|max:20',
            'last_latitude' => 'nullable|numeric',
            'last_longitude' => 'nullable|numeric',
            'last_speed' => 'nullable|integer',
            'last_location_name' => 'nullable|string|max:255',
            'gps_sim_number' => 'nullable|string|max:30',
        ]);

        if (!empty($data['plate_number'])) {
            $vehicle->plate_number = strtoupper(trim($data['plate_number']));
        }

        if (!empty($data['brand'])) {
            $vehicle->brand = trim($data['brand']);
        }

        if (!empty($data['model'])) {
            $vehicle->model = trim($data['model']);
        }

        if (!empty($data['status'])) {
            $reverseMap = [
                'Tersedia' => 'available',
                'Disewa' => 'rented',
                'Dipesan' => 'booked',
                'Servis' => 'maintenance',
                'Cuci' => 'washing',
            ];
            $vehicle->status = $reverseMap[$data['status']] ?? strtolower($data['status']);
        }

        if (isset($data['daily_price'])) {
            $vehicle->daily_price = (int) $data['daily_price'];
        }

        if (array_key_exists('current_km', $data) && $data['current_km'] !== null) {
            $vehicle->current_km = (int) $data['current_km'];
            $vehicle->odometer = number_format((int) $data['current_km'], 0, ',', '.') . ' km';
        }

        if (array_key_exists('next_service_km', $data)) {
            $vehicle->next_service_km = $data['next_service_km'] !== null ? (int) $data['next_service_km'] : null;
        }

        if (array_key_exists('notes', $data)) {
            $vehicle->notes = $data['notes'];
        }

        // GPS updates
        if (array_key_exists('gps_device_id', $data)) {
            $vehicle->gps_device_id = !empty($data['gps_device_id']) ? trim($data['gps_device_id']) : null;
            if (empty($vehicle->gps_device_id)) {
                $vehicle->gps_status = 'uninstalled';
            } elseif ($vehicle->gps_status === 'uninstalled') {
                $vehicle->gps_status = 'parked';
            }
        }

        if (array_key_exists('gps_provider', $data)) {
            $vehicle->gps_provider = $data['gps_provider'] ?: 'IOP GPS';
        }

        if (array_key_exists('gps_status', $data) && !empty($data['gps_status'])) {
            $vehicle->gps_status = $data['gps_status'];
        }

        if (array_key_exists('engine_status', $data) && !empty($data['engine_status'])) {
            $vehicle->engine_status = $data['engine_status'];
        }

        if (array_key_exists('last_latitude', $data)) {
            $vehicle->last_latitude = $data['last_latitude'];
            $vehicle->last_gps_updated_at = now();
        }

        if (array_key_exists('last_longitude', $data)) {
            $vehicle->last_longitude = $data['last_longitude'];
            $vehicle->last_gps_updated_at = now();
        }

        if (array_key_exists('last_speed', $data)) {
            $vehicle->last_speed = (int) $data['last_speed'];
        }

        if (array_key_exists('last_location_name', $data)) {
            $vehicle->last_location_name = $data['last_location_name'];
        }

        if (array_key_exists('gps_sim_number', $data)) {
            $vehicle->gps_sim_number = $data['gps_sim_number'];
        }

        $vehicle->save();

        return response()->json([
            'message' => 'Data armada berhasil diperbarui.',
            'vehicle' => $vehicle,
        ]);
    }

    // Monitoring GPS Armada
    public function tracking(Request $request, IopGpsService $iopGps): JsonResponse
    {
        $statusMap = [
            'available' => 'Tersedia',
            'rented' => 'Disewa',
            'booked' => 'Dipesan',
            'maintenance' => 'Servis',
            'washing' => 'Cuci',
        ];

        $vehicles = Vehicle::with(['bookings' => function ($q) {
            $q->whereIn('status', ['confirmed', 'active', 'Berjalan', 'Dikonfirmasi'])->latest();
        }])->get()->map(function ($v) use ($statusMap) {
            $activeBooking = $v->bookings->first();
            $customerName = $activeBooking ? ($activeBooking->customer_name ?? $activeBooking->customer?->name ?? 'Penyewa Aktif') : null;

            return [
                'id' => (string) $v->id,
                'name' => $v->full_name,
                'brand' => $v->brand,
                'model' => $v->model,
                'nopol' => $v->plate_number,
                'category' => $v->category ? strtoupper($v->category) : 'MPV',
                'status' => $statusMap[$v->status] ?? 'Tersedia',
                'rawStatus' => $v->status,
                'current_customer' => $customerName,
                // GPS Tracking specifics
                'gps_device_id' => $v->gps_device_id,
                'gps_provider' => $v->gps_provider ?? 'IOP GPS',
                'gps_status' => $v->gps_status ?? ($v->gps_device_id ? 'parked' : 'uninstalled'),
                'engine_status' => $v->engine_status ?? 'off',
                'last_latitude' => $v->last_latitude ? (float) $v->last_latitude : -6.595024,
                'last_longitude' => $v->last_longitude ? (float) $v->last_longitude : 106.805541,
                'last_speed' => (int) ($v->last_speed ?? 0),
                'last_location_name' => $v->last_location_name ?? 'Pool Utama Caruhun, Jl. Raya Pajajaran, Bogor',
                'last_gps_updated_at' => $v->last_gps_updated_at ? Carbon::parse($v->last_gps_updated_at)->diffForHumans() : 'Baru saja',
                'last_gps_timestamp' => $v->last_gps_updated_at ? Carbon::parse($v->last_gps_updated_at)->toIso8601String() : null,
                'gps_sim_number' => $v->gps_sim_number,
                'has_gps' => !empty($v->gps_device_id),
            ];
        });

        $stats = [
            'total' => $vehicles->count(),
            'with_gps' => $vehicles->where('has_gps', true)->count(),
            'moving' => $vehicles->where('gps_status', 'moving')->count(),
            'parked' => $vehicles->where('gps_status', 'parked')->count(),
            'offline' => $vehicles->whereIn('gps_status', ['offline', 'uninstalled'])->count(),
        ];

        $appid = $iopGps->getAppId();
        $apiStatus = ! $iopGps->isConfigured()
            ? 'unconfigured'
            : ($appid === 'testdemo' ? 'connected_demo' : 'connected');

        return response()->json([
            'vehicles' => $vehicles,
            'stats' => $stats,
            'provider' => 'IOP GPS',
            'iopgps_appid' => $appid,
            'api_status' => $apiStatus,
            'message' => $appid === 'testdemo'
                ? 'Terhubung ke IOP GPS Open API (Mode Demo: testdemo).'
                : 'Terhubung ke IOP GPS Open API.',
        ]);
    }

    // Ambil daftar perangkat terdaftar di akun IOP GPS
    public function iopGpsDevices(IopGpsService $iopGps): JsonResponse
    {
        try {
            $devices = $iopGps->listDevices(1, 100);
            $imeis = array_values(array_filter(array_column($devices, 'imei')));
            $statuses = $iopGps->getDeviceStatuses($imeis);

            $linkedVehicles = Vehicle::whereNotNull('gps_device_id')
                ->where('gps_device_id', '!=', '')
                ->get()
                ->keyBy('gps_device_id');

            $items = collect($devices)->map(function ($dev) use ($statuses, $linkedVehicles) {
                $imei = (string) ($dev['imei'] ?? '');
                $st = $statuses[$imei] ?? [];
                $linked = $linkedVehicles->get($imei);

                return [
                    'imei' => $imei,
                    'device_name' => $dev['deviceName'] ?? $imei,
                    'device_type' => $dev['deviceType'] ?? '-',
                    'sim_number' => $dev['mobile'] ?? null,
                    'license_number' => $st['licenseNumber'] ?? null,
                    'iop_status' => $st['status'] ?? 'Tidak diketahui',
                    'linked_vehicle' => $linked ? [
                        'id' => (string) $linked->id,
                        'name' => $linked->full_name,
                        'nopol' => $linked->plate_number,
                    ] : null,
                ];
            })->values();

            return response()->json([
                'appid' => $iopGps->getAppId(),
                'devices' => $items,
                'count' => $items->count(),
            ]);
        } catch (Throwable $e) {
            return response()->json([
                'message' => 'Gagal terhubung ke IOP GPS: ' . $e->getMessage(),
            ], 502);
        }
    }

    // Sinkronisasi lokasi real-time dari IOP GPS Open API
    public function syncIopGps(Request $request, IopGpsService $iopGps): JsonResponse
    {
        $query = Vehicle::whereNotNull('gps_device_id')->where('gps_device_id', '!=', '');
        if ($request->filled('vehicle_id')) {
            $query->where('id', $request->input('vehicle_id'));
        }
        $vehicles = $query->get();

        if ($vehicles->isEmpty()) {
            return response()->json([
                'appid' => $iopGps->getAppId(),
                'checked_count' => 0,
                'updated_count' => 0,
                'details' => [],
                'message' => 'Belum ada armada yang dipasangi IMEI GPS. Isi IMEI melalui tombol Edit Unit & GPS terlebih dahulu.',
            ]);
        }

        try {
            $imeis = $vehicles->pluck('gps_device_id')->all();
            $statuses = $iopGps->getDeviceStatuses($imeis);

            $updatedCount = 0;
            $details = [];

            foreach ($vehicles as $vehicle) {
                $imei = trim((string) $vehicle->gps_device_id);
                $statusInfo = $statuses[$imei] ?? [];
                $iopStatus = (string) ($statusInfo['status'] ?? 'Tidak diketahui');
                $loc = $iopGps->getDeviceLocation($imei);

                if ($loc['has_location']) {
                    $speed = (int) ($loc['speed'] ?? 0);
                    $vehicle->last_latitude = $loc['lat'];
                    $vehicle->last_longitude = $loc['lng'];
                    $vehicle->last_speed = $speed;
                    if (! empty($loc['address'])) {
                        $vehicle->last_location_name = $loc['address'];
                    }
                    if ($loc['acc'] !== null) {
                        $accVal = strtoupper((string) $loc['acc']);
                        $vehicle->engine_status = in_array($accVal, ['1', 'ON', 'TRUE'], true) ? 'on' : 'off';
                    } else {
                        $vehicle->engine_status = $speed > 0 ? 'on' : 'off';
                    }
                    $vehicle->gps_status = $speed > 0 ? 'moving' : 'parked';
                    $vehicle->last_gps_updated_at = now();
                    $vehicle->save();
                    $updatedCount++;

                    $details[] = [
                        'vehicle_id' => (string) $vehicle->id,
                        'nopol' => $vehicle->plate_number,
                        'imei' => $imei,
                        'iop_status' => $iopStatus,
                        'updated' => true,
                        'message' => "Koordinat diperbarui ({$loc['lat']}, {$loc['lng']}).",
                    ];
                } else {
                    if (str_contains($iopStatus, '离线') || stripos($iopStatus, 'offline') !== false) {
                        $vehicle->gps_status = 'offline';
                        $vehicle->last_speed = 0;
                        $vehicle->save();
                    }

                    $details[] = [
                        'vehicle_id' => (string) $vehicle->id,
                        'nopol' => $vehicle->plate_number,
                        'imei' => $imei,
                        'iop_status' => $iopStatus,
                        'updated' => false,
                        'message' => $loc['message'] ?? 'Belum ada data koordinat dari perangkat.',
                    ];
                }
            }

            $appid = $iopGps->getAppId();
            $message = $updatedCount > 0
                ? "Sinkronisasi IOP GPS ({$appid}) berhasil: {$updatedCount} dari {$vehicles->count()} unit diperbarui."
                : "Terhubung ke IOP GPS ({$appid}). {$vehicles->count()} IMEI dicek, belum ada data koordinat aktif dari alat.";

            return response()->json([
                'appid' => $appid,
                'checked_count' => $vehicles->count(),
                'updated_count' => $updatedCount,
                'details' => $details,
                'message' => $message,
            ]);
        } catch (Throwable $e) {
            return response()->json([
                'message' => 'Gagal sinkronisasi dengan IOP GPS: ' . $e->getMessage(),
            ], 502);
        }
    }

    // Update GPS per vehicle
    public function updateGps(Request $request, string $id): JsonResponse
    {
        return $this->update($request, $id);
    }

    // Simulasi live update koordinat GPS
    public function simulatePing(Request $request): JsonResponse
    {
        $movingVehicles = Vehicle::where('gps_status', 'moving')->get();
        foreach ($movingVehicles as $v) {
            // Slight jitter in coordinates to simulate vehicle movement along road
            $latJitter = (mt_rand(-50, 50) / 100000);
            $lngJitter = (mt_rand(-50, 50) / 100000);
            $v->last_latitude = ($v->last_latitude ?: -6.595024) + $latJitter;
            $v->last_longitude = ($v->last_longitude ?: 106.805541) + $lngJitter;
            $v->last_speed = rand(30, 85);
            $v->last_gps_updated_at = now();
            $v->save();
        }

        return response()->json([
            'message' => 'Koordinat armada berhasil disinkronisasi.',
            'updated_count' => $movingVehicles->count(),
        ]);
    }

    public function destroy(string $id): JsonResponse
    {
        $vehicle = Vehicle::findOrFail($id);
        $vehicle->delete(); // Soft delete aman

        return response()->json([
            'message' => 'Armada berhasil dihapus.',
        ]);
    }
}
