<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    protected $connection = 'sqlsrv';

    public function up(): void
    {
        Schema::connection($this->getConnection())->create('dbo.yjack_adfs', function (Blueprint $table) {
            $table->id();
            $table->integer('yjack_log_id');
            $table->string('reference', 50)->nullable();
            $table->string('asset_serial_number', 50);
            $table->string('asset_brand', 50)->nullable();
            $table->string('reason', 20);
            $table->string('employee_number', 40);
            $table->string('employee_name', 120);
            $table->decimal('amount', 10, 2);
            $table->date('cutoff_date');
            $table->smallInteger('payout_count');
            $table->string('created_by_ntlogin', 50);
            $table->string('it_personnel_name', 120);
            $table->timestamps();

            $table->unique('yjack_log_id', 'yjack_adfs_yjack_log_unique');
            $table->foreign('yjack_log_id', 'yjack_adfs_yjack_log_fk')
                ->references('id')->on('dbo.yjackLogs');
            $table->index('asset_serial_number', 'yjack_adfs_serial_idx');
            $table->index('employee_number', 'yjack_adfs_employee_idx');
            $table->index('cutoff_date', 'yjack_adfs_cutoff_idx');
        });

        DB::connection($this->getConnection())->statement(
            "ALTER TABLE [dbo].[yjack_adfs] ADD
                CONSTRAINT [yjack_adfs_reason_check] CHECK ([reason] IN ('Defective', 'Lost')),
                CONSTRAINT [yjack_adfs_payout_count_check] CHECK ([payout_count] BETWEEN 1 AND 120),
                CONSTRAINT [yjack_adfs_amount_check] CHECK ([amount] >= [payout_count] * 0.01)"
        );
    }

    public function down(): void
    {
        Schema::connection($this->getConnection())->dropIfExists('dbo.yjack_adfs');
    }
};
