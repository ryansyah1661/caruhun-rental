<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            if (! Schema::hasColumn('vehicles', 'current_km')) {
                $table->unsignedInteger('current_km')->default(0)->after('odometer');
            }
            if (! Schema::hasColumn('vehicles', 'next_service_km')) {
                $table->unsignedInteger('next_service_km')->nullable()->after('current_km');
            }
        });
    }

    public function down(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            $table->dropColumn(['current_km', 'next_service_km']);
        });
    }
};
