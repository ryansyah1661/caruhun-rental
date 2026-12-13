<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Customer;
use App\Models\Vehicle;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class AdminBookingController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Booking::with(['vehicle', 'customer', 'payments'])
            ->where('status', '!=', 'cancelled')
            ->orderBy('start_at', 'asc');

        if ($request->filled('month') && $request->filled('year')) {
            $month = (int) $request->month;
            $year = (int) $request->year;
            $startOfMonth = Carbon::create($year, $month, 1)->startOfMonth();
            $endOfMonth = $startOfMonth->copy()->endOfMonth();

            // Ambil booking yang beririsan dengan bulan terpilih (mendukung rentang multi-hari)
            $query->where('start_at', '<=', $endOfMonth)
                  ->where('end_at', '>=', $startOfMonth);
        }

        $bookings = $query->get();

        $statusMap = [
            'pending' => 'Dipesan',
            'confirmed' => 'Dipesan',
            'ongoing' => 'Disewa',
            'completed' => 'Selesai',
            'maintenance' => 'Servis',
            'cancelled' => 'Batal',
        ];

        $mapped = $bookings->map(function ($b) use ($statusMap) {
            $start = Carbon::parse($b->start_at);
            $end = Carbon::parse($b->end_at);

            // Logika tanggal inklusif: tgl 24 s.d. 26 = 3 hari
            $inclusiveDays = max(1, (int) $start->copy()->startOfDay()->diffInDays($end->copy()->startOfDay()) + 1);
            $totalAmount = (int) ($b->price ?? 0);
            $paidAmount = max((int) ($b->paid_amount ?? 0), (int) $b->payments->sum('amount'));
            $isPaid = $b->payment_status === 'paid' || ($totalAmount > 0 && $paidAmount >= $totalAmount);

            $serviceType = $b->service_type ?: ($b->with_driver ? 'Driver' : 'LK');
            $customerCategory = strtoupper((string) ($b->customer_category ?: 'CTN'));

            return [
                'id' => (string) $b->id,
                'bookingCode' => $b->code ?? ('#CRH-' . strtoupper(substr((string) $b->id, 0, 6))),
                'date' => (int) $start->format('j'),
                'month' => ((int) $start->format('n')) - 1,
                'year' => (int) $start->format('Y'),
                'startDate' => $start->format('Y-m-d'),
                'endDate' => $end->format('Y-m-d'),
                'time' => $start->format('H:i') . ' WIB',
                'category' => $b->vehicle->category ?? 'mpv',
                'unitCode' => strtoupper(substr($b->vehicle->model ?? 'UNIT', 0, 3)),
                'shortNopol' => $b->vehicle->plate_number ?? 'B 0000 XX',
                'unitName' => trim(($b->vehicle->brand ?? '') . ' ' . ($b->vehicle->model ?? 'Armada')),
                'renterName' => $b->customer->name ?? 'Pelanggan Caruhun',
                'renterPhone' => $b->customer->phone ?? '',
                'customerCategory' => $customerCategory, // CTN | RTR
                'serviceType' => $serviceType,           // LK | Driver | Bandara
                'packageType' => $b->package_type ?? 'harian',
                'status' => $statusMap[$b->status] ?? 'Dipesan',
                'startDateFull' => $start->translatedFormat('d M Y') . ' • ' . $start->format('H:i') . ' WIB',
                'endDateFull' => $end->translatedFormat('d M Y') . ' • ' . $end->format('H:i') . ' WIB',
                'durationDays' => $inclusiveDays,
                'duration' => $inclusiveDays . ' Hari',
                'totalAmount' => $totalAmount,
                'depositAmount' => $paidAmount,
                'paymentStatus' => $isPaid ? 'Lunas' : 'Belum Lunas',
                'notes' => $b->notes ?? '',
            ];
        });

        return response()->json([
            'bookings' => $mapped,
        ]);
    }

    public function formOptions(): JsonResponse
    {
        $vehicles = Vehicle::orderBy('brand')->orderBy('model')->get()->map(function ($v) {
            return [
                'id' => (string) $v->id,
                'name' => $v->full_name,
                'plate_number' => $v->plate_number,
                'category' => $v->category ?? 'mpv',
                'transmission' => ucfirst($v->transmission ?? 'Matic'),
                'status' => $v->status,
                'daily_price' => (int) ($v->daily_price ?? 0),
                'price_12h' => (int) ($v->price_12h ?? 0),
                'price_30d' => (int) ($v->price_30d ?? 0),
                'driver_price_12h' => (int) ($v->driver_price_12h ?? 0),
                'driver_price_24h' => (int) ($v->driver_price_24h ?? 0),
                'airport_cgk' => (int) ($v->airport_cgk ?? 0),
                'airport_hlp' => (int) ($v->airport_hlp ?? 0),
                'airport_whoosh' => (int) ($v->airport_whoosh ?? 0),
            ];
        });

        $customers = Customer::orderBy('name')->get()->map(function ($c) {
            return [
                'id' => (string) $c->id,
                'name' => $c->name,
                'phone' => $c->phone,
                'category' => $c->category ?? 'CTN',
                'id_number' => $c->id_number,
                'license_number' => $c->license_number,
                'kk_number' => $c->kk_number,
                'address' => $c->address,
            ];
        });

        return response()->json([
            'vehicles' => $vehicles,
            'customers' => $customers,
            'official_whatsapp' => env('OFFICIAL_WHATSAPP_NUMBER', '6281111882026'),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'vehicle_id' => 'required|exists:vehicles,id',
            'service_type' => 'required|in:LK,Driver,Bandara',
            'customer_category' => 'required|in:CTN,RTR',
            'package_type' => 'required|in:12_jam,harian,mingguan,bulanan,bandara',
            'airport_route' => 'nullable|in:cgk,hlp,whoosh',
            'start_at' => 'required|date',
            'end_at' => 'required|date|after_or_equal:start_at',
            'price' => 'required|integer|min:0',
            'paid_amount' => 'nullable|integer|min:0',
            'notes' => 'nullable|string',
            'customer_id' => 'nullable|exists:customers,id',
            'customer_name' => 'required_without:customer_id|string|max:255',
            'customer_phone' => 'required_without:customer_id|string|max:50',
            'customer_ktp_photo' => 'nullable|string',
            'customer_kk_photo' => 'nullable|string',
            'customer_sim_photo' => 'nullable|string',
            'customer_house_photo' => 'nullable|string',
            'customer_employee_id_photo' => 'nullable|string',
            'customer_utility_bill_photo' => 'nullable|string',
            'customer_house_ownership_photo' => 'nullable|string',
        ]);

        // Jika Karhun + Lepas Kunci & Pelanggan Baru, wajib upload 4 foto survei
        if ($data['service_type'] === 'LK' && $data['customer_category'] === 'CTN' && empty($data['customer_id'])) {
            if (
                empty($data['customer_ktp_photo']) ||
                empty($data['customer_kk_photo']) ||
                empty($data['customer_sim_photo']) ||
                empty($data['customer_house_photo'])
            ) {
                return response()->json([
                    'message' => 'Untuk Karhun Lepas Kunci (Pelanggan Baru), wajib mengunggah Foto KTP, Foto KK, Foto SIM A, dan Foto Rumah.',
                ], 422);
            }
        }

        $saveBase64Photo = function (?string $base64, string $folder = 'customer_surveys'): ?string {
            if (! $base64) return null;
            if (str_starts_with($base64, 'data:image')) {
                $parts = explode(',', $base64, 2);
                if (count($parts) === 2) {
                    $decoded = base64_decode($parts[1]);
                    if ($decoded !== false) {
                        $filename = $folder . '/' . Str::random(24) . '.jpg';
                        \Illuminate\Support\Facades\Storage::disk('public')->put($filename, $decoded);
                        return $filename;
                    }
                }
            }
            return null;
        };

        if (! empty($data['customer_id'])) {
            $customer = Customer::findOrFail($data['customer_id']);
        } else {
            $customer = Customer::create([
                'name' => trim($data['customer_name']),
                'phone' => trim($data['customer_phone']),
                'category' => $data['customer_category'],
                'id_card_path' => $saveBase64Photo($data['customer_ktp_photo'] ?? null),
                'kk_card_path' => $saveBase64Photo($data['customer_kk_photo'] ?? null),
                'license_path' => $saveBase64Photo($data['customer_sim_photo'] ?? null),
                'house_photo_path' => $saveBase64Photo($data['customer_house_photo'] ?? null),
                'employee_id_path' => $saveBase64Photo($data['customer_employee_id_photo'] ?? null),
                'utility_bill_path' => $saveBase64Photo($data['customer_utility_bill_photo'] ?? null),
                'house_ownership_path' => $saveBase64Photo($data['customer_house_ownership_photo'] ?? null),
            ]);
        }

        $start = Carbon::parse($data['start_at']);
        $end = Carbon::parse($data['end_at']);
        $durationDays = max(1, (int) $start->copy()->startOfDay()->diffInDays($end->copy()->startOfDay()) + 1);

        $price = (int) $data['price'];
        $paidAmount = (int) ($data['paid_amount'] ?? 0);
        $paymentStatus = ($price > 0 && $paidAmount >= $price) ? 'paid' : 'unpaid';

        $booking = Booking::create([
            'code' => 'CRH-' . $start->format('ymd') . '-' . strtoupper(Str::random(4)),
            'vehicle_id' => $data['vehicle_id'],
            'customer_id' => $customer->id,
            'customer_category' => $data['customer_category'],
            'start_at' => $start,
            'end_at' => $end,
            'duration_days' => $durationDays,
            'with_driver' => in_array($data['service_type'], ['Driver', 'Bandara'], true),
            'service_type' => $data['service_type'],
            'package_type' => $data['package_type'],
            'airport_route' => $data['airport_route'] ?? null,
            'price' => $price,
            'paid_amount' => $paidAmount,
            'payment_status' => $paymentStatus,
            'status' => 'confirmed',
            'notes' => $data['notes'] ?? null,
            'created_by' => $request->user()?->id,
        ]);

        return response()->json([
            'message' => 'Booking baru berhasil disimpan.',
            'booking' => $booking->load(['vehicle', 'customer']),
        ], 201);
    }

    public function show($id): JsonResponse
    {
        $booking = Booking::with(['vehicle', 'customer'])->findOrFail($id);

        return response()->json([
            'booking' => $booking,
        ]);
    }

    public function update(Request $request, $id): JsonResponse
    {
        $booking = Booking::with('customer')->findOrFail($id);

        $data = $request->validate([
            'start_at' => 'nullable|date',
            'end_at' => 'nullable|date',
            'status' => 'nullable|string',
            'customer_category' => 'nullable|in:CTN,RTR',
            'service_type' => 'nullable|in:LK,Driver,Bandara',
            'notes' => 'nullable|string',
            'renter_name' => 'nullable|string|max:255',
            'renter_phone' => 'nullable|string|max:50',
        ]);

        $statusReverse = [
            'Dipesan' => 'confirmed',
            'Disewa' => 'ongoing',
            'Selesai' => 'completed',
            'Servis' => 'maintenance',
        ];

        if (! empty($data['start_at'])) {
            $booking->start_at = Carbon::parse($data['start_at']);
        }

        if (! empty($data['end_at'])) {
            $booking->end_at = Carbon::parse($data['end_at']);
        }

        $booking->duration_days = max(
            1,
            (int) Carbon::parse($booking->start_at)->startOfDay()->diffInDays(Carbon::parse($booking->end_at)->startOfDay()) + 1
        );

        if (! empty($data['status'])) {
            $booking->status = $statusReverse[$data['status']] ?? strtolower($data['status']);
        }

        if (! empty($data['customer_category'])) {
            $booking->customer_category = $data['customer_category'];
        }

        if (! empty($data['service_type'])) {
            $booking->service_type = $data['service_type'];
            $booking->with_driver = in_array($data['service_type'], ['Driver', 'Bandara'], true);
        }

        if (isset($data['notes'])) {
            $booking->notes = $data['notes'];
        }

        $booking->save();

        if ($booking->customer && (! empty($data['renter_name']) || ! empty($data['renter_phone']))) {
            if (! empty($data['renter_name'])) {
                $booking->customer->name = $data['renter_name'];
            }
            if (! empty($data['renter_phone'])) {
                $booking->customer->phone = $data['renter_phone'];
            }
            $booking->customer->save();
        }

        return response()->json([
            'message' => 'Data dan jadwal booking berhasil diperbarui.',
            'booking' => $booking->load(['vehicle', 'customer']),
        ]);
    }

    public function destroy(string $id): JsonResponse
    {
        $booking = Booking::with('vehicle')->findOrFail($id);

        if ($booking->status === 'ongoing' && $booking->vehicle) {
            $booking->vehicle->update(['status' => 'available']);
        }

        $booking->delete(); // Soft delete aman

        return response()->json([
            'message' => 'Data booking berhasil dihapus.',
        ]);
    }
}
