<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Vehicle;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminDashboardController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $dateParam = $request->query('date');
        $targetDate = $dateParam ? Carbon::parse($dateParam)->startOfDay() : Carbon::today();
        $startOfDay = $targetDate->copy()->startOfDay();
        $endOfDay = $targetDate->copy()->endOfDay();

        $month = (int) ($request->query('month') ?: Carbon::now()->month);
        $year = (int) ($request->query('year') ?: Carbon::now()->year);

        // Ambil semua booking aktif yang beririsan dengan tanggal yang dipilih (Fokus Harian)
        $dailyBookings = Booking::where('status', '!=', 'cancelled')
            ->where('start_at', '<=', $endOfDay)
            ->where('end_at', '>=', $startOfDay)
            ->get()
            ->groupBy('vehicle_id');

        $allVehicles = Vehicle::latest()->get();

        $availableCount = 0;
        $bookedCount = 0;
        $rentedCount = 0;
        $maintenanceCount = 0;

        // 1 & 2. Hitung Status Armada Harian & Daftar Armada
        $vehicles = $allVehicles->map(function ($v) use (
            $dailyBookings,
            $targetDate,
            &$availableCount,
            &$bookedCount,
            &$rentedCount,
            &$maintenanceCount
        ) {
            $bookingsForUnit = $dailyBookings->get($v->id, collect());

            if ($v->status === 'maintenance') {
                $dailyStatus = 'Servis';
                $maintenanceCount++;
            } elseif ($bookingsForUnit->contains(fn ($b) => in_array($b->status, ['ongoing', 'rented'], true))
                || ($targetDate->isToday() && $v->status === 'rented')) {
                $dailyStatus = 'Disewa';
                $rentedCount++;
            } elseif ($bookingsForUnit->contains(fn ($b) => in_array($b->status, ['confirmed', 'pending', 'booked'], true))
                || ($targetDate->isToday() && $v->status === 'booked')) {
                $dailyStatus = 'Dipesan';
                $bookedCount++;
            } else {
                $dailyStatus = 'Tersedia';
                $availableCount++;
            }

            return [
                'id' => (string) $v->id,
                'name' => $v->full_name,
                'nopol' => $v->plate_number,
                'transmission' => ucfirst($v->transmission ?? 'Matic'),
                'year' => (int) ($v->year ?? Carbon::now()->year),
                'category' => $v->category ?? ($v->seats ? "{$v->seats}-Seater" : 'MPV'),
                'status' => $dailyStatus,
                'odometer' => $v->odometer ?? '0 km',
                'fuel' => $v->fuel ?? 'BBM 80%',
                'fuelPercentage' => (int) ($v->fuel_percentage ?? 80),
                'actionText' => 'Kelola Unit',
                'actionHref' => "/admin/vehicles",
            ];
        })->values();

        // 3. Jadwal Keberangkatan pada tanggal terpilih
        $departures = Booking::with(['vehicle', 'customer'])
            ->where('status', '!=', 'cancelled')
            ->whereDate('start_at', $targetDate)
            ->orderBy('start_at', 'asc')
            ->get()
            ->map(function ($b) {
                $service = $b->service_type ?: ($b->with_driver ? 'Driver' : 'LK');
                return [
                    'id' => (string) $b->id,
                    'time' => Carbon::parse($b->start_at)->format('H:i'),
                    'unitName' => $b->vehicle ? $b->vehicle->full_name : 'Unit Tidak Ditemukan',
                    'nopol' => $b->vehicle ? $b->vehicle->plate_number : '-',
                    'renterName' => $b->customer ? $b->customer->name : 'Pelanggan',
                    'type' => $service === 'LK' ? 'Lepas Kunci' : $service,
                    'status' => $b->status,
                ];
            });

        // 4. Jadwal Kedatangan/Pengembalian pada tanggal terpilih
        $arrivals = Booking::with(['vehicle', 'customer'])
            ->where('status', '!=', 'cancelled')
            ->whereDate('end_at', $targetDate)
            ->orderBy('end_at', 'asc')
            ->get()
            ->map(function ($b) {
                $isOverdue = Carbon::now()->gt(Carbon::parse($b->end_at)) && in_array($b->status, ['ongoing', 'confirmed'], true);
                return [
                    'id' => (string) $b->id,
                    'time' => Carbon::parse($b->end_at)->format('H:i'),
                    'unitName' => $b->vehicle ? $b->vehicle->full_name : 'Unit Tidak Ditemukan',
                    'nopol' => $b->vehicle ? $b->vehicle->plate_number : '-',
                    'renterName' => $b->customer ? $b->customer->name : 'Pelanggan',
                    'isOverdue' => $isOverdue,
                    'status' => $b->status,
                ];
            });

        // 5. Peringatan Keterlambatan (Overdue Bookings)
        $overdueAlerts = Booking::with(['vehicle', 'customer'])
            ->where('end_at', '<', Carbon::now())
            ->whereIn('status', ['ongoing', 'confirmed'])
            ->get()
            ->map(function ($b) {
                $diffHours = Carbon::parse($b->end_at)->diffInHours(Carbon::now());
                return [
                    'id' => (string) $b->id,
                    'unitName' => $b->vehicle ? $b->vehicle->full_name : 'Unit',
                    'nopol' => $b->vehicle ? $b->vehicle->plate_number : '-',
                    'renterName' => $b->customer ? $b->customer->name : 'Penyewa',
                    'renterPhone' => $b->customer ? $b->customer->phone : null,
                    'hoursLate' => max(1, $diffHours),
                ];
            });

        // 6. Tabel Riwayat Sewa (Default 1 bulan berjalan, urut tanggal terbaru di atas)
        $rentalHistory = Booking::with(['vehicle', 'customer', 'payments'])
            ->whereYear('start_at', $year)
            ->whereMonth('start_at', $month)
            ->orderBy('start_at', 'desc')
            ->get()
            ->map(function ($b) {
                $start = Carbon::parse($b->start_at);
                $end = Carbon::parse($b->end_at);

                $totalAmount = (int) ($b->price ?? 0);
                $paymentsSum = (int) $b->payments->sum('amount');
                $paidAmount = max((int) ($b->paid_amount ?? 0), $paymentsSum);
                $remainingAmount = max(0, $totalAmount - $paidAmount);

                $isPaid = $b->payment_status === 'paid'
                    || ($totalAmount > 0 && $remainingAmount === 0);

                $serviceType = $b->service_type ?: ($b->with_driver ? 'Driver' : 'LK');
                $customerCategory = strtoupper((string) ($b->customer_category ?: 'CTN'));

                return [
                    'id' => (string) $b->id,
                    'date' => $start->translatedFormat('d M Y'),
                    'endDate' => $end->translatedFormat('d M Y'),
                    'rawDate' => $start->format('Y-m-d'),
                    'unitName' => $b->vehicle ? $b->vehicle->full_name : 'Unit Kendaraan',
                    'nopol' => $b->vehicle ? $b->vehicle->plate_number : '-',
                    'renterName' => $b->customer ? $b->customer->name : 'Pelanggan',
                    'renterPhone' => $b->customer ? ($b->customer->phone ?? '') : '',
                    'customerCategory' => $customerCategory, // RTR | CTN
                    'serviceType' => $serviceType,           // LK | Driver | Bandara
                    'totalAmount' => $totalAmount,
                    'paidAmount' => $paidAmount,
                    'remainingAmount' => $isPaid ? 0 : $remainingAmount,
                    'paymentStatus' => $isPaid ? 'Lunas' : 'Belum Lunas',
                    'bookingStatus' => $b->status,
                ];
            })
            ->values();

        return response()->json([
            'selectedDate' => $targetDate->format('Y-m-d'),
            'selectedMonth' => $month,
            'selectedYear' => $year,
            'kpi' => [
                'total' => $allVehicles->count(),
                'available' => $availableCount,
                'booked' => $bookedCount,
                'rented' => $rentedCount,
                'maintenance' => $maintenanceCount,
            ],
            'vehicles' => $vehicles,
            'departures' => $departures,
            'arrivals' => $arrivals,
            'overdueAlerts' => $overdueAlerts,
            'rentalHistory' => $rentalHistory,
        ]);
    }
}
