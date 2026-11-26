<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Vehicle;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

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
                'odometer' => $v->odometer ?? '0 km',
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
    public function tracking(Request $request): JsonResponse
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

        return response()->json([
            'vehicles' => $vehicles,
            'stats' => $stats,
            'provider' => 'IOP GPS',
            'api_status' => 'ready_for_integration',
            'message' => 'Integrasi API IOP GPS siap dihubungkan.',
        ]);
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
