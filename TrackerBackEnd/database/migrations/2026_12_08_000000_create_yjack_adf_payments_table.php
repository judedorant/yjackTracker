<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    protected $connection = 'sqlsrv';

    public function up(): void
    {
        Schema::connection('sqlsrv')->create('dbo.yjack_adf_payments', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('adf_id');
            $table->decimal('amount', 10, 2);
            $table->date('payperiod');
            $table->string('imported_by', 50);
            $table->timestamp('created_at');
            $table->foreign('adf_id')->references('id')->on('dbo.yjack_adfs');
            $table->unique(['adf_id', 'payperiod'], 'yjack_adf_payment_period_unique');
        });
        DB::connection('sqlsrv')->statement('ALTER TABLE dbo.yjack_adf_payments ADD CONSTRAINT yjack_adf_payment_negative CHECK (amount < 0)');
    }

    public function down(): void
    {
        Schema::connection('sqlsrv')->dropIfExists('dbo.yjack_adf_payments');
    }
};