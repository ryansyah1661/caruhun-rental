<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            $table->string('gps_device_id')->nullable()->after('notes')->comment('IMEI / Device ID GPS');
            $table->string('gps_provider')->default('IOP GPS')->after('gps_device_id')->comment('Nama Platform / Provider GPS');
            $table->string('gps_status')->default('offline')->after('gps_provider')->comment('moving, parked, offline, uninstalled');
            $table->string('engine_status')->default('off')->after('gps_status')->comment('on, off (ACC status)');
            $table->decimal('last_latitude', 10, 7)->nullable()->after('engine_status');
            $table->decimal('last_longitude', 10, 7)->nullable()->after('last_latitude');
            $table->unsignedInteger('last_speed')->default(0)->after('last_longitude')->comment('Kecepatan km/h');
            $table->string('last_location_name')->nullable()->after('last_speed')->comment('Nama jalan / area terakhir');
            $table->timestamp('last_gps_updated_at')->nullable()->after('last_location_name');
            $table->string('gps_sim_number')->nullable()->after('last_gps_updated_at');
        });
    }

    public function down(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            $table->dropColumn([
                'gps_device_id',
                'gps_provider',
                'gps_status',
                'engine_status',
                'last_latitude',
                'last_longitude',
                'last_speed',
                'last_location_name',
                'last_gps_updated_at',
                'gps_sim_number',
            ]);
        });
    }
};
