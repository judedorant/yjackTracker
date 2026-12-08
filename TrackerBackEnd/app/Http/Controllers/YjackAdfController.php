<?php

namespace App\Http\Controllers;

use App\Models\yjack\YjackLogModel;
use App\Models\yjack\YjackModel;
use App\Models\yjack\status as StockStatus;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class YjackAdfController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->session()->has('ldap_user'), 401);

        $db = DB::connection('sqlsrv');
        $payments = $db->table('dbo.yjack_adf_payments')->select('adf_id')
            ->selectRaw('SUM(amount) as total')->groupBy('adf_id');
        $rows = $db->table('dbo.yjack_adfs as adf')->leftJoinSub($payments, 'payments', 'payments.adf_id', '=', 'adf.id')
            ->select('adf.*')->selectRaw('adf.amount + COALESCE(payments.total, 0) as balance')
            ->orderByDesc('adf.id')->get();

        return response()->json(['records' => $rows->map($this->record(...))]);
    }

    public function store(Request $request, int $stock)
    {
        abort_unless($request->session()->has('ldap_user'), 401);
        $data = $request->validate([
            'logId' => ['required', 'integer', 'min:1'],
            'reference' => ['nullable', 'string', 'max:50'],
            'employeeId' => ['required', 'string', 'max:40'],
            'employee' => ['required', 'string', 'max:120'],
            'startDate' => ['required', 'date_format:Y-m-d'],
            'cents' => ['required', 'integer', 'min:1', 'max:9999999999', 'gte:payouts'],
            'payouts' => ['required', 'integer', 'between:1,120'],
        ]);

        $db = DB::connection('sqlsrv');
        return $db->transaction(function () use ($db, $request, $stock, $data) {
            $item = YjackModel::lockForUpdate()->findOrFail($stock);
            $table = $db->table('dbo.yjack_adfs');
            $existing = (clone $table)->where('yjack_log_id', $data['logId'])
                ->whereIn('yjack_log_id', $item->logs()->select('id'))->first();
            if ($existing) {
                return response()->json(['record' => $this->record($existing), 'existing' => true]);
            }

            $log = $item->logs()->latest('id')->first();
            $status = StockStatus::find($item->status);
            $reason = match (strtolower(trim((string) $status?->name))) {
                'defective' => 'Defective',
                'lost' => 'Lost',
                default => null,
            };

            if (! $reason || ! $log || $log->id !== (int) $data['logId'] || (string) $log->status !== (string) $item->status) {
                throw ValidationException::withMessages(['logId' => 'The Y-jack status has changed or has no matching status log. Reopen the Y-jack and try again.']);
            }

            $login = (string) $request->session()->get('ldap_user');
            $cents = (int) $data['cents'];
            $id = $table->insertGetId([
                'yjack_log_id' => $log->id,
                'reference' => $data['reference'] ?? null,
                'asset_serial_number' => (string) $item->serial_number,
                'asset_brand' => $item->brand,
                'reason' => $reason,
                'employee_number' => $data['employeeId'],
                'employee_name' => $data['employee'],
                'amount' => sprintf('%d.%02d', intdiv($cents, 100), $cents % 100),
                'cutoff_date' => $data['startDate'],
                'payout_count' => $data['payouts'],
                'created_by_ntlogin' => $login,
                'it_personnel_name' => $request->session()->get('ldap_name') ?: $login,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $processingStatus = StockStatus::find(StockStatus::PROCESSING_ADF_ID);
            abort_unless($processingStatus?->name === 'Processing ADF', 503, 'Processing ADF status is unavailable.');

            $item->logs()->create([
                'ntlogin' => $log->ntlogin ?? '',
                'employee_number' => $data['employeeId'],
                'remarks' => 'ADF created.',
                'location' => $log->location ?? '',
                'ReleasedBy' => $login,
                'department' => $log->department ?? '',
                'status' => (string) $processingStatus->id,
            ]);
            $item->update(['status' => (string) $processingStatus->id]);

            return response()->json(['record' => $this->record($table->find($id)), 'existing' => false], 201);
        });
    }

    private function record(object $row): array
    {
        return [
            'id' => (string) $row->id,
            'stock' => [
                'serial_number' => $row->asset_serial_number,
                'brand' => $row->asset_brand,
                'status' => $row->reason,
            ],
            'balanceCents' => (int) round((float) ($row->balance ?? $row->amount) * 100),
            'processedAt' => $row->created_at === null ? null : substr((string) $row->created_at, 0, 19),
            'personnel' => $row->it_personnel_name,
            'details' => [
                'reference' => $row->reference ?? '',
                'employee' => $row->employee_name,
                'employeeId' => $row->employee_number,
                'startDate' => substr((string) $row->cutoff_date, 0, 10),
                'cents' => (int) round((float) $row->amount * 100),
                'payouts' => (int) $row->payout_count,
            ],
        ];
    }
}