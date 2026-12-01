<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            if (! Schema::hasColumn('customers', 'kk_number')) {
                $table->string('kk_number')->nullable()->after('license_number');
            }
            if (! Schema::hasColumn('customers', 'kk_card_path')) {
                $table->string('kk_card_path')->nullable()->after('license_path');
            }
            if (! Schema::hasColumn('customers', 'category')) {
                $table->string('category', 10)->default('CTN')->after('name');
            }
        });

        Schema::table('bookings', function (Blueprint $table) {
            if (! Schema::hasColumn('bookings', 'package_type')) {
                $table->string('package_type', 30)->default('harian')->after('service_type');
            }
            if (! Schema::hasColumn('bookings', 'airport_route')) {
                $table->string('airport_route', 30)->nullable()->after('package_type');
            }
            if (! Schema::hasColumn('bookings', 'duration_days')) {
                $table->unsignedInteger('duration_days')->default(1)->after('end_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            $table->dropColumn(['kk_number', 'kk_card_path', 'category']);
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->dropColumn(['package_type', 'airport_route', 'duration_days']);
        });
    }
};
