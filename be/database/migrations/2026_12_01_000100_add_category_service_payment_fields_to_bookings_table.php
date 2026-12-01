<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            if (! Schema::hasColumn('bookings', 'customer_category')) {
                $table->string('customer_category', 10)->default('CTN')->after('customer_id'); // CTN | RTR
            }
            if (! Schema::hasColumn('bookings', 'service_type')) {
                $table->string('service_type', 20)->default('LK')->after('with_driver'); // LK | Driver | Bandara
            }
            if (! Schema::hasColumn('bookings', 'paid_amount')) {
                $table->unsignedBigInteger('paid_amount')->default(0)->after('price');
            }
            if (! Schema::hasColumn('bookings', 'payment_status')) {
                $table->string('payment_status', 20)->default('unpaid')->after('paid_amount'); // paid | unpaid
            }
        });

        // Backfill service_type based on with_driver for existing bookings
        DB::table('bookings')->where('with_driver', true)->update(['service_type' => 'Driver']);
        DB::table('bookings')->where('with_driver', false)->update(['service_type' => 'LK']);
    }

    public function down(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropColumn(['customer_category', 'service_type', 'paid_amount', 'payment_status']);
        });
    }
};
