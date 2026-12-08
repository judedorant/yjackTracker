<?php

namespace Tests\Feature;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class YjackStockTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.connections.sqlsrv' => ['driver' => 'sqlite', 'database' => ':memory:', 'prefix' => '']]);
        DB::purge('sqlsrv');
        Schema::connection('sqlsrv')->create('computer_peripheral_status', function (Blueprint $table) {
            $table->id();
            $table->string('name');
        });
        DB::connection('sqlsrv')->table('computer_peripheral_status')->insert([
            ['id' => 1, 'name' => 'Available / Surrendered'],
            ['id' => 2, 'name' => 'Issued'],
            ['id' => 7, 'name' => 'Other equipment status'],
        ]);
        Schema::connection('sqlsrv')->create('users', function (Blueprint $table) {
            $table->id();
            $table->string('ntlogin')->unique();
            $table->string('name')->nullable();
            $table->string('employee_number')->nullable();
            $table->string('ou')->nullable();
            $table->timestamps();
        });
        DB::connection('sqlsrv')->table('users')->insert([
            ['ntlogin' => 'test.user', 'name' => 'Test User', 'employee_number' => 'EMP-100', 'ou' => 'IT'],
            ['ntlogin' => 'recipient.user', 'name' => 'Recipient Person', 'employee_number' => 'EMP-200', 'ou' => null],
            ['ntlogin' => 'jpcatatista', 'name' => 'Juan P. Catatista', 'employee_number' => 'EMP-300', 'ou' => 'Quality'],
        ]);
        Schema::connection('sqlsrv')->create('yjackStock', function (Blueprint $table) {
            $table->id();
            foreach (['serial_number', 'brand', 'ntlogin', 'status'] as $column) $table->string($column)->nullable();
            $table->timestamps();
            $table->softDeletes();
        });
        Schema::connection('sqlsrv')->create('yjackLogs', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('yjackLogs_id');
            foreach (['ntlogin', 'employee_number', 'remarks', 'location', 'ReleasedBy', 'department', 'status'] as $column) $table->string($column)->nullable();
            $table->timestamps();
            $table->softDeletes();
        });
        DB::connection('sqlsrv')->table('yjackStock')->insert([
            ['serial_number' => 'YJ-1', 'brand' => 'Brand A', 'ntlogin' => 'test.user', 'status' => '1', 'deleted_at' => null],
            ['serial_number' => 'YJ-2', 'brand' => 'Brand B', 'ntlogin' => '', 'status' => '2', 'deleted_at' => null],
            ['serial_number' => 'YJ-3', 'brand' => 'Brand A', 'ntlogin' => null, 'status' => null, 'deleted_at' => null],
            ['serial_number' => 'DELETED', 'brand' => 'Brand C', 'ntlogin' => null, 'status' => '1', 'deleted_at' => '2026-01-01'],
        ]);
        DB::connection('sqlsrv')->enableQueryLog();
    }

    public function test_guests_cannot_read_inventory(): void
    {
        $this->getJson('/api/yjack-stock')->assertUnauthorized();
        $this->getJson('/api/yjack-logs')->assertUnauthorized();
        $this->assertSame([], DB::connection('sqlsrv')->getQueryLog());
    }

    public function test_summary_excludes_deleted_records_and_reads_only(): void
    {
        $this->withSession(['ldap_user' => 'test.user'])->getJson('/api/yjack-stock')
            ->assertOk()->assertJsonPath('summary.total', 3)
            ->assertJsonPath('summary.with_ntlogin', 1)->assertJsonPath('summary.brands', 2)
            ->assertJsonPath('inventory.total', 3)->assertJsonCount(3, 'statuses')
            ->assertJsonMissing(['serial_number' => 'DELETED']);
        foreach (DB::connection('sqlsrv')->getQueryLog() as $query) {
            $this->assertMatchesRegularExpression('/^select\b/i', $query['query']);
        }
    }

    public function test_search_status_and_pagination(): void
    {
        $this->withSession(['ldap_user' => 'test.user'])->getJson('/api/yjack-stock?search=YJ-2&status=Issued')
            ->assertOk()->assertJsonPath('inventory.total', 1)
            ->assertJsonPath('inventory.data.0.serial_number', 'YJ-2')
            ->assertJsonPath('inventory.data.0.status', 'Issued')
            ->assertJsonPath('summary.total', 3);
        $this->getJson('/api/yjack-stock?status=Unspecified')->assertOk()->assertJsonPath('inventory.total', 1);
        $this->getJson('/api/yjack-stock?search=%25')->assertOk()->assertJsonPath('inventory.total', 0);
        $this->getJson('/api/yjack-stock?search=Test%20User')->assertOk()->assertJsonPath('inventory.total', 0);
        $this->getJson('/api/yjack-stock?search=EMP-100')->assertOk()->assertJsonPath('inventory.total', 0);
        $this->getJson('/api/yjack-stock?page=2')->assertOk()->assertJsonCount(0, 'inventory.data');
        $this->getJson('/api/yjack-stock?page=0')->assertUnprocessable();
    }

    public function test_models_resolve_status_relationships_and_exclude_deleted_stock(): void
    {
        $stock = \App\Models\yjack\YjackModel::where('serial_number', 'YJ-1')->firstOrFail();
        $this->assertSame('Available / Surrendered', $stock->stockStatus->name);
        $status = \App\Models\yjack\status::findOrFail(1);
        $this->assertSame(['YJ-1'], $status->stocks->pluck('serial_number')->all());
        $this->assertInstanceOf(\App\Models\User::class, $stock->user()->getRelated());
    }

    public function test_unmapped_status_does_not_hide_stock(): void
    {
        // Fixture changes occur only in the isolated in-memory database.
        DB::connection('sqlsrv')->table('yjackStock')->where('serial_number', 'YJ-1')->update(['status' => 'Legacy']);
        $this->withSession(['ldap_user' => 'test.user'])->getJson('/api/yjack-stock?status=Legacy')
            ->assertOk()->assertJsonPath('summary.total', 3)
            ->assertJsonPath('inventory.total', 1)->assertJsonPath('inventory.data.0.status', 'Legacy');
    }

    public function test_add_and_batch_add_use_status_ids_and_do_not_change_existing_rows(): void
    {
        $before = DB::connection('sqlsrv')->table('yjackStock')->orderBy('id')->get()->toJson();
        $this->withSession(['ldap_user' => 'test.user'])->getJson('/api/yjack-stock/options')
            ->assertOk()->assertJsonCount(2, 'statuses')->assertJsonMissing(['id' => 7]);
        $this->postJson('/api/yjack-stock', ['serial_numbers' => ['NEW-1'], 'brand' => 'Jabra', 'status' => 1])
            ->assertCreated()->assertJsonPath('count', 1);
        $this->postJson('/api/yjack-stock', ['serial_numbers' => ['NEW-2', 'NEW-3'], 'brand' => 'Jabra', 'ntlogin' => 'test.user', 'status' => 2])
            ->assertCreated()->assertJsonPath('count', 2);
        $this->assertSame($before, DB::connection('sqlsrv')->table('yjackStock')->where('id', '<=', 4)->orderBy('id')->get()->toJson());
        $item = DB::connection('sqlsrv')->table('yjackStock')->where('serial_number', 'NEW-1')->first();
        $this->assertSame('test.user', $item->ntlogin);
        $this->assertSame('1', $item->status);
        $this->assertNotNull($item->created_at);
    }

    public function test_batch_rejects_duplicates_and_invalid_status_without_partial_inserts(): void
    {
        $this->withSession(['ldap_user' => 'test.user']);
        foreach ([['NEW-1', 'yj-1'], ['NEW-1', 'DELETED'], ['NEW-1', 'new-1']] as $serials) {
            $this->postJson('/api/yjack-stock', ['serial_numbers' => $serials, 'brand' => 'Jabra', 'status' => 1])->assertUnprocessable();
        }
        $this->postJson('/api/yjack-stock', ['serial_numbers' => ['NEW-1'], 'brand' => 'Jabra', 'status' => 999])->assertUnprocessable();
        $this->postJson('/api/yjack-stock', ['serial_numbers' => ['NEW-1'], 'brand' => 'Jabra', 'status' => 7])->assertUnprocessable();
        $this->postJson('/api/yjack-stock', ['serial_numbers' => [str_repeat('A', 51)], 'brand' => 'Jabra', 'status' => 1])->assertUnprocessable();
        $this->assertSame(4, DB::connection('sqlsrv')->table('yjackStock')->count());
    }

    public function test_guest_cannot_add_or_read_form_options(): void
    {
        $this->postJson('/api/yjack-stock', ['serial_numbers' => ['NEW-1'], 'brand' => 'Jabra', 'status' => 1])->assertUnauthorized();
        $this->getJson('/api/yjack-stock/options')->assertUnauthorized();
        $this->postJson('/api/yjack-stock/import', ['rows' => []])->assertUnauthorized();
        $this->postJson('/api/yjack-logs/import', ['rows' => []])->assertUnauthorized();
        $this->getJson('/api/yjack-stock/1/log-options')->assertUnauthorized();
        $this->postJson('/api/yjack-stock/1/logs', ['status' => 2])->assertUnauthorized();
        $this->getJson('/api/users/lookup?search=juan')->assertUnauthorized();
    }

    public function test_user_lookup_searches_name_and_ntlogin(): void
    {
        $this->withSession(['ldap_user' => 'test.user'])
            ->getJson('/api/users/lookup?search=Juan')
            ->assertOk()
            ->assertJsonPath('users.0.name', 'Juan P. Catatista')
            ->assertJsonPath('users.0.ntlogin', 'jpcatatista')
            ->assertJsonPath('users.0.ou', 'Quality');

        $this->getJson('/api/users/lookup?search=recipient.user')
            ->assertOk()->assertJsonPath('users.0.name', 'Recipient Person')
            ->assertJsonPath('users.0.ou', null);
        $this->getJson('/api/users/lookup?search=%25%25')->assertOk()->assertJsonCount(0, 'users');
    }

    public function test_log_options_exclude_current_status_and_log_update_is_atomic(): void
    {
        $this->withSession(['ldap_user' => 'release.agent', 'ldap_ou' => 'Operations']);

        $this->getJson('/api/yjack-stock/1/log-options')->assertOk()
            ->assertJsonPath('stock.status_id', 1)
            ->assertJsonPath('stock.ntlogin', '')
            ->assertJsonPath('action_label', 'Y-jack is for releasing')
            ->assertJsonCount(1, 'statuses')
            ->assertJsonPath('statuses.0.id', 2);

        $this->postJson('/api/yjack-stock/1/logs', ['status' => 1])->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);
        $this->assertDatabaseCount('yjackLogs', 0, 'sqlsrv');

        $this->postJson('/api/yjack-stock/1/logs', [
            'status' => 2,
            'ntlogin' => 'recipient.user',
            'location' => 'Main office',
            'remarks' => 'Released for use',
        ])->assertCreated()->assertJsonPath('status', 'Issued');

        $this->assertDatabaseHas('yjackStock', ['id' => 1, 'status' => '2'], 'sqlsrv');
        $this->assertDatabaseHas('yjackLogs', [
            'yjackLogs_id' => 1,
            'status' => '2',
            'employee_number' => 'EMP-200',
            'ReleasedBy' => 'release.agent',
            'department' => 'Operations',
        ], 'sqlsrv');
        $savedRemarks = DB::connection('sqlsrv')->table('yjackLogs')->where('yjackLogs_id', 1)->value('remarks');
        $this->assertMatchesRegularExpression('/^release\.agent \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\R==========\RReleased for use$/', $savedRemarks);

        $this->getJson('/api/yjack-stock/1/log-options')->assertOk()
            ->assertJsonPath('stock.status_id', 2)
            ->assertJsonPath('stock.ntlogin', 'recipient.user')
            ->assertJsonPath('action_label', 'Y-jack has been released')
            ->assertJsonPath('statuses.0.id', 1);

        $this->getJson('/api/yjack-logs')->assertOk()
            ->assertJsonPath('logs.total', 1)
            ->assertJsonPath('logs.data.0.serial_number', 'YJ-1')
            ->assertJsonPath('logs.data.0.user_name', 'Recipient Person')
            ->assertJsonPath('logs.data.0.released_by', 'release.agent')
            ->assertJsonPath('logs.data.0.status', 'Issued');
        $this->getJson('/api/yjack-logs?search=EMP-200')->assertOk()->assertJsonPath('logs.total', 1);
        $this->getJson('/api/yjack-logs?search=missing')->assertOk()->assertJsonPath('logs.total', 0);
        $this->getJson('/api/yjack-stock?search=YJ-1')->assertOk()
            ->assertJsonPath('inventory.data.0.ntlogin', 'test.user')
            ->assertJsonPath('inventory.data.0.assigned_ntlogin', 'recipient.user')
            ->assertJsonPath('inventory.data.0.assigned_name', 'Recipient Person');
        $this->getJson('/api/yjack-stock?search=Recipient%20Person')->assertOk()
            ->assertJsonPath('inventory.total', 1)
            ->assertJsonPath('inventory.data.0.serial_number', 'YJ-1');
        $this->getJson('/api/yjack-stock?search=EMP-200')->assertOk()
            ->assertJsonPath('inventory.total', 1)
            ->assertJsonPath('inventory.data.0.assigned_name', 'Recipient Person');

        $this->postJson('/api/yjack-stock/1/logs', ['status' => 1])->assertCreated();
        $this->getJson('/api/yjack-stock?search=YJ-1')->assertOk()
            ->assertJsonPath('inventory.data.0.status_id', 1)
            ->assertJsonPath('inventory.data.0.assigned_ntlogin', null)
            ->assertJsonPath('inventory.data.0.assigned_name', null);
    }

    public function test_paid_log_records_clearance_in_remarks(): void
    {
        DB::connection('sqlsrv')->table('computer_peripheral_status')->insert([
            'id' => 3,
            'name' => 'Paid',
        ]);

        $this->withSession(['ldap_user' => 'test.user'])
            ->postJson('/api/yjack-stock/1/logs', [
                'status' => 3,
                'has_clearance' => true,
                'remarks' => 'Damaged cable',
            ])
            ->assertCreated()
            ->assertJsonPath('status', 'Paid');

        $remarks = DB::connection('sqlsrv')->table('yjackLogs')->where('yjackLogs_id', 1)->value('remarks');
        $this->assertMatchesRegularExpression('/^test\.user \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\R==========\RClearance: Yes\RDamaged cable$/', $remarks);
    }

    public function test_excel_import_maps_status_names_to_ids(): void
    {
        $this->withSession(['ldap_user' => 'test.user'])->postJson('/api/yjack-stock/import', ['rows' => [
            ['serial_number' => 'EXCEL-1', 'brand' => 'Jabra', 'ntlogin' => 'agent.one', 'status' => 'Available/Surrender'],
            ['serial_number' => 'EXCEL-2', 'brand' => 'Jabra', 'ntlogin' => '', 'status' => 'Issued'],
        ]])->assertCreated()->assertJsonPath('count', 2);

        $this->assertDatabaseHas('yjackStock', ['serial_number' => 'EXCEL-1', 'status' => '1'], 'sqlsrv');
        $this->assertDatabaseHas('yjackStock', ['serial_number' => 'EXCEL-2', 'status' => '2'], 'sqlsrv');
        $this->assertDatabaseHas('yjackStock', ['serial_number' => 'EXCEL-1', 'ntlogin' => 'test.user'], 'sqlsrv');
        $this->assertDatabaseHas('yjackStock', ['serial_number' => 'EXCEL-2', 'ntlogin' => 'test.user'], 'sqlsrv');
    }

    public function test_excel_import_rejects_unknown_status_without_partial_insert(): void
    {
        $this->withSession(['ldap_user' => 'test.user'])->postJson('/api/yjack-stock/import', ['rows' => [
            ['serial_number' => 'EXCEL-1', 'brand' => 'Jabra', 'status' => 'Available/Surrender'],
            ['serial_number' => 'EXCEL-2', 'brand' => 'Jabra', 'status' => 'Other equipment status'],
        ]])->assertUnprocessable()->assertJsonValidationErrors(['rows.1.status']);

        $this->assertDatabaseMissing('yjackStock', ['serial_number' => 'EXCEL-1'], 'sqlsrv');
        $this->assertDatabaseMissing('yjackStock', ['serial_number' => 'EXCEL-2'], 'sqlsrv');
    }

    public function test_initial_release_import_resolves_users_and_preserves_workbook_dates(): void
    {
        $rows = [
            ['serial_number' => 'YJ-1', 'department' => 'QA', 'location' => 'Desk 1', 'employee_number' => 'EMP-200', 'date' => '2023-07-22', 'released_by' => 'IT', 'remarks' => 'Initial release', 'status' => 'Issued'],
            ['serial_number' => 'YJ-2', 'department' => 'Ops', 'location' => '-', 'employee_number' => 'HIST-404', 'date' => '2024-01-09', 'released_by' => 'Service Desk', 'remarks' => '-', 'status' => 'Issued'],
        ];

        $this->withSession(['ldap_user' => 'test.user'])->postJson('/api/yjack-logs/import', ['rows' => $rows])
            ->assertCreated()->assertJsonPath('count', 2);

        $this->assertDatabaseHas('yjackLogs', [
            'yjackLogs_id' => 1,
            'employee_number' => 'EMP-200',
            'ntlogin' => 'recipient.user',
            'status' => '2',
            'created_at' => '2023-07-22 00:00:00',
            'updated_at' => '2023-07-22 00:00:00',
        ], 'sqlsrv');
        $this->assertDatabaseHas('yjackLogs', [
            'yjackLogs_id' => 2,
            'employee_number' => 'HIST-404',
            'ntlogin' => '',
            'status' => '2',
        ], 'sqlsrv');
        $this->assertDatabaseHas('yjackStock', ['id' => 1, 'status' => '1'], 'sqlsrv');

        $this->postJson('/api/yjack-logs/import', ['rows' => [$rows[0]]])
            ->assertUnprocessable()->assertJsonValidationErrors(['rows.0.date']);
        $this->assertDatabaseCount('yjackLogs', 2, 'sqlsrv');
    }

    public function test_initial_release_import_allows_repeated_serial_on_different_dates_only(): void
    {
        $sameDateRows = [
            ['serial_number' => 'YJ-1', 'employee_number' => 'EMP-200', 'date' => '2023-07-22', 'status' => 'Issued'],
            ['serial_number' => 'yj-1', 'employee_number' => 'EMP-200', 'date' => '2023-07-22', 'status' => 'Available / Surrendered'],
        ];
        $this->withSession(['ldap_user' => 'test.user'])->postJson('/api/yjack-logs/import', ['rows' => $sameDateRows])
            ->assertUnprocessable()->assertJsonValidationErrors(['rows.1.date']);
        $this->assertDatabaseCount('yjackLogs', 0, 'sqlsrv');

        $sameDateRows[1]['date'] = '2023-07-23';
        $this->postJson('/api/yjack-logs/import', ['rows' => $sameDateRows])
            ->assertCreated()->assertJsonPath('count', 2);
        $this->assertDatabaseCount('yjackLogs', 2, 'sqlsrv');
        $this->assertDatabaseHas('yjackLogs', ['yjackLogs_id' => 1, 'status' => '2', 'created_at' => '2023-07-22 00:00:00'], 'sqlsrv');
        $this->assertDatabaseHas('yjackLogs', ['yjackLogs_id' => 1, 'status' => '1', 'created_at' => '2023-07-23 00:00:00'], 'sqlsrv');
    }

    public function test_initial_release_import_rejects_unknown_serial_without_partial_insert(): void
    {
        $this->withSession(['ldap_user' => 'test.user'])->postJson('/api/yjack-logs/import', ['rows' => [
            ['serial_number' => 'YJ-1', 'employee_number' => 'EMP-200', 'date' => '2023-07-22', 'status' => 'Issued'],
            ['serial_number' => 'UNKNOWN', 'employee_number' => 'EMP-300', 'date' => '2023-07-23', 'status' => 'Issued'],
        ]])->assertUnprocessable()->assertJsonValidationErrors(['rows.1.serial_number']);

        $this->assertDatabaseCount('yjackLogs', 0, 'sqlsrv');
    }

    public function test_initial_release_import_rejects_unknown_status_without_partial_insert(): void
    {
        $this->withSession(['ldap_user' => 'test.user'])->postJson('/api/yjack-logs/import', ['rows' => [
            ['serial_number' => 'YJ-1', 'employee_number' => 'EMP-200', 'date' => '2023-07-22', 'status' => 'Issued'],
            ['serial_number' => 'YJ-2', 'employee_number' => 'EMP-300', 'date' => '2023-07-23', 'status' => 'Other equipment status'],
        ]])->assertUnprocessable()->assertJsonValidationErrors(['rows.1.status']);

        $this->assertDatabaseCount('yjackLogs', 0, 'sqlsrv');
    }

    public function test_failed_batch_insert_rolls_back_every_item(): void
    {
        DB::connection('sqlsrv')->statement("CREATE TRIGGER reject_test_serial BEFORE INSERT ON yjackStock WHEN NEW.serial_number = 'FAIL' BEGIN SELECT RAISE(ABORT, 'test failure'); END");
        $this->withSession(['ldap_user' => 'test.user'])->postJson('/api/yjack-stock', [
            'serial_numbers' => ['NEW-1', 'FAIL'], 'brand' => 'Jabra', 'status' => 1,
        ])->assertStatus(503);
        $this->assertSame(4, DB::connection('sqlsrv')->table('yjackStock')->count());
    }

    public function test_database_failure_returns_safe_message(): void
    {
        Schema::connection('sqlsrv')->drop('yjackStock');
        $this->withSession(['ldap_user' => 'test.user'])->getJson('/api/yjack-stock')
            ->assertStatus(503)->assertExactJson(['message' => 'Unable to load Y-jack stock. Check the SQL Server connection and yjackStock table.']);
    }
}
