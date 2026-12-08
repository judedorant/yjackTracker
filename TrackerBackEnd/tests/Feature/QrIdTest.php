<?php

namespace Tests\Feature;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class QrIdTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.connections.bluehost' => ['driver' => 'sqlite', 'database' => ':memory:', 'prefix' => '']]);
        DB::purge('bluehost');
        Schema::connection('bluehost')->create('employee_qr_info', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('userId');
            $table->string('emp_name')->nullable();
            $table->string('employee_number')->nullable();
            $table->string('section')->nullable();
            $table->string('status')->nullable();
            $table->string('pic_path')->nullable();
            $table->string('sign_path')->nullable();
            $table->string('qrcode_filename')->nullable();
            $table->date('intervalOfEdit');
            $table->boolean('active')->default(true);
            $table->string('email')->nullable();
            $table->string('cookie')->nullable();
        });
        DB::connection('bluehost')->table('employee_qr_info')->insert([
            ['userId' => 10, 'emp_name' => 'Active Person', 'employee_number' => 'EMP-10', 'section' => 'QA', 'status' => 'Done Upload', 'pic_path' => 'picture.jpg', 'sign_path' => 'signature.png', 'qrcode_filename' => 'qr.png', 'intervalOfEdit' => '2026-10-01', 'active' => 1, 'email' => 'private@example.com', 'cookie' => 'secret'],
            ['userId' => 11, 'emp_name' => 'Inactive Person', 'employee_number' => 'EMP-11', 'section' => 'IT', 'status' => 'For Printing', 'pic_path' => null, 'sign_path' => '', 'qrcode_filename' => null, 'intervalOfEdit' => '2026-09-01', 'active' => 0, 'email' => 'hidden@example.com', 'cookie' => 'hidden'],
            ['userId' => 12, 'emp_name' => 'Another Person', 'employee_number' => 'EMP-12', 'section' => 'QA', 'status' => '', 'pic_path' => null, 'sign_path' => null, 'qrcode_filename' => null, 'intervalOfEdit' => '2026-08-01', 'active' => 1, 'email' => null, 'cookie' => null],
        ]);
        DB::connection('bluehost')->enableQueryLog();
    }

    public function test_qr_dashboard_requires_authentication(): void
    {
        $this->getJson('/api/qr-id')->assertUnauthorized();
        $this->postJson('/api/qr-id/1/status', ['status' => 'Released'])->assertUnauthorized();
        $this->assertSame([], DB::connection('bluehost')->getQueryLog());
    }

    public function test_qr_dashboard_returns_safe_summary_and_records(): void
    {
        $this->withSession(['ldap_user' => 'test.user'])->getJson('/api/qr-id')
            ->assertOk()
            ->assertJsonPath('summary.total', 3)
            ->assertJsonPath('summary.active', 2)
            ->assertJsonPath('summary.inactive', 1)
            ->assertJsonPath('summary.sections', 2)
            ->assertJsonPath('records.total', 3)
            ->assertJsonPath('records.data.0.emp_name', 'Active Person')
            ->assertJsonPath('records.data.0.picture_uploaded', 1)
            ->assertJsonPath('records.data.0.signature_uploaded', 1)
            ->assertJsonPath('records.data.0.qr_uploaded', 1)
            ->assertJsonMissing(['email' => 'private@example.com'])
            ->assertJsonMissing(['cookie' => 'secret']);
    }

    public function test_qr_dashboard_searches_and_filters_records(): void
    {
        $this->withSession(['ldap_user' => 'test.user'])
            ->getJson('/api/qr-id?search=Inactive%20Person&active=0&status=For%20Printing&section=IT')
            ->assertOk()
            ->assertJsonPath('records.total', 1)
            ->assertJsonPath('records.data.0.employee_number', 'EMP-11')
            ->assertJsonPath('records.data.0.active', false);

        $this->getJson('/api/qr-id?search=EMP-12')->assertOk()
            ->assertJsonPath('records.total', 1)
            ->assertJsonPath('records.data.0.emp_name', 'Another Person');
        $this->getJson('/api/qr-id?page=0')->assertUnprocessable();
        $this->getJson('/api/qr-id?active=2')->assertUnprocessable();
    }

    public function test_qr_status_can_only_use_the_configured_workflow_options(): void
    {
        $this->withSession(['ldap_user' => 'test.user'])
            ->postJson('/api/qr-id/1/status', ['status' => 'Released'])
            ->assertOk()
            ->assertJsonPath('status', 'Released');
        $this->assertDatabaseHas('employee_qr_info', ['id' => 1, 'status' => 'Released'], 'bluehost');

        $this->postJson('/api/qr-id/1/status', ['status' => 'Done Upload'])
            ->assertUnprocessable()->assertJsonValidationErrors(['status']);
        $this->assertDatabaseHas('employee_qr_info', ['id' => 1, 'status' => 'Released'], 'bluehost');
        $this->postJson('/api/qr-id/999/status', ['status' => 'For Printing'])->assertNotFound();
    }
}
