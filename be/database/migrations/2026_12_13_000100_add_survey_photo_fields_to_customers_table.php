<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            if (! Schema::hasColumn('customers', 'house_photo_path')) {
                $table->string('house_photo_path')->nullable()->after('kk_card_path');
            }
            if (! Schema::hasColumn('customers', 'employee_id_path')) {
                $table->string('employee_id_path')->nullable()->after('house_photo_path');
            }
            if (! Schema::hasColumn('customers', 'utility_bill_path')) {
                $table->string('utility_bill_path')->nullable()->after('employee_id_path');
            }
            if (! Schema::hasColumn('customers', 'house_ownership_path')) {
                $table->string('house_ownership_path')->nullable()->after('utility_bill_path');
            }
        });
    }

    public function down(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            $table->dropColumn([
                'house_photo_path',
                'employee_id_path',
                'utility_bill_path',
                'house_ownership_path',
            ]);
        });
    }
};
