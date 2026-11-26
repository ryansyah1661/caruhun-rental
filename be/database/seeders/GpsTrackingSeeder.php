<?php

namespace Database\Seeders;

use App\Models\Vehicle;
use Illuminate\Database\Seeder;

class GpsTrackingSeeder extends Seeder
{
    public function run(): void
    {
        $locations = [
            [
                'lat' => -6.595024,
                'lng' => 106.805541,
                'name' => 'Pool Utama Caruhun, Jl. Raya Pajajaran No. 45, Bogor',
                'status' => 'parked',
                'engine' => 'off',
                'speed' => 0,
            ],
            [
                'lat' => -6.535210,
                'lng' => 106.852100,
                'name' => 'Tol Jagorawi KM 38 arah Sentul / Jakarta',
                'status' => 'moving',
                'engine' => 'on',
                'speed' => 74,
            ],
            [
                'lat' => -6.482150,
                'lng' => 106.832250,
                'name' => 'Area Parkir Cibinong City Mall, Jl. Tegar Beriman',
                'status' => 'parked',
                'engine' => 'off',
                'speed' => 0,
            ],
            [
                'lat' => -6.561420,
                'lng' => 106.865180,
                'name' => 'Jl. MH Thamrin Sentul City, Babakan Madang',
                'status' => 'moving',
                'engine' => 'on',
                'speed' => 45,
            ],
            [
                'lat' => -6.596100,
                'lng' => 106.790500,
                'name' => 'Drop Zone Stasiun Bogor, Jl. Nyi Raja Permas',
                'status' => 'moving',
                'engine' => 'on',
                'speed' => 20,
            ],
            [
                'lat' => -6.657200,
                'lng' => 106.857300,
                'name' => 'Rest Area Ciawi Puncak Bawah, Gadog',
                'status' => 'parked',
                'engine' => 'off',
                'speed' => 0,
            ],
            [
                'lat' => -6.125100,
                'lng' => 106.655800,
                'name' => 'Kedatangan Terminal 3 Bandara Soekarno-Hatta',
                'status' => 'parked',
                'engine' => 'on',
                'speed' => 0,
            ],
            [
                'lat' => -6.373200,
                'lng' => 106.832400,
                'name' => 'Jl. Margonda Raya No. 120, Beji, Depok',
                'status' => 'moving',
                'engine' => 'on',
                'speed' => 38,
            ],
        ];

        $vehicles = Vehicle::all();
        $idx = 0;

        foreach ($vehicles as $vehicle) {
            $loc = $locations[$idx % count($locations)];
            $imeiNumber = '86720' . str_pad((string) (1000000000 + $idx * 31415), 10, '0', STR_PAD_LEFT);
            $simNumber = '0812' . rand(10000000, 99999999);

            $vehicle->update([
                'gps_device_id' => $imeiNumber,
                'gps_provider' => 'IOP GPS',
                'gps_status' => $loc['status'],
                'engine_status' => $loc['engine'],
                'last_latitude' => $loc['lat'],
                'last_longitude' => $loc['lng'],
                'last_speed' => $loc['speed'],
                'last_location_name' => $loc['name'],
                'last_gps_updated_at' => now()->subMinutes(rand(1, 35)),
                'gps_sim_number' => $simNumber,
            ]);

            $idx++;
        }
    }
}
