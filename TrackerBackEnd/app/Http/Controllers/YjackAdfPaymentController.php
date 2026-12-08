<?php

namespace App\Http\Controllers;

use App\Models\yjack\YjackLogModel;
use App\Models\yjack\YjackModel;
use App\Models\yjack\status as StockStatus;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class YjackAdfPaymentController extends Controller
{
    public function store(Request $request)
    {
        abort_unless($request->session()->has('ldap_user'), 401);
        $data = $request->validate([
            'rows' => ['required', 'array', 'max:500'],
            'rows.*.row' => ['required', 'integer', 'min:2'],
            'rows.*.reference' => ['nullable', 'string', 'max:50'],
            'rows.*.processedAt' => ['nullable', 'date_format:Y-m-d H:i:s'],
            'rows.*.employeeId' => ['required', 'string', 'max:40'],
            'rows.*.serial' => ['required', 'string', 'max:50'],
            'rows.*.payperiod' => ['required', 'date_format:Y-m-d'],
            'rows.*.cents' => ['required', 'integer', 'min:1', 'max:9999999999'],
        ]);

        $db = DB::connection('sqlsrv');
        return $db->transaction(function () use ($db, $data, $request) {
            $imported = $skipped = $settled = 0;
            $login = (string) $request->session()->get('ldap_user');

            foreach ($data['rows'] as $row) {
                $fail = static function (string $message) use ($row): never {
                    throw ValidationException::withMessages(['rows' => 'Excel row '.$row['row'].': '.$message]);
                };
                $reference = trim($row['reference'] ?? '');
                $query = $db->table('dbo.yjack_adfs')->where([
                    'employee_number' => $row['employeeId'],
                    'asset_serial_number' => $row['serial'],
                ]);
                if ($reference !== '') {
                    $query->where('reference', $reference);
                    $matchFields = 'Reference, employee number, and serial';
                } else {
                    if (empty($row['processedAt'])) {
                        $fail('Keep the original Processed Date when Reference is blank.');
                    }
                    $query->where(fn ($condition) => $condition->whereNull('reference')->orWhere('reference', ''))
                        ->whereRaw('CONVERT(varchar(19), created_at, 120) = ?', [$row['processedAt']]);
                    $matchFields = 'Processed Date, employee number, and serial';
                }
                $matches = $query->limit(2)->get();
                if ($matches->count() !== 1) {
                    $fail($matchFields.' must match exactly one ADF. Use the values from a fresh export.');
                }
                $adf = $matches->first();
                $source = YjackLogModel::withTrashed()->find($adf->yjack_log_id);
                $item = YjackModel::lockForUpdate()->find($source?->yjackLogs_id);
                if (! $item) {
                    $fail('The linked Y-jack could not be found.');
                }

                $payments = $db->table('dbo.yjack_adf_payments')->where('adf_id', $adf->id);
                $cents = (int) $row['cents'];
                $prior = (clone $payments)->where('payperiod', $row['payperiod'])->first();
                if ($prior) {
                    if ((int) round((float) $prior->amount * -100) !== $cents) {
                        $fail('This pay period already has a payment with a different amount.');
                    }
                    $skipped++;
                    continue;
                }

                $balance = (int) round(((float) $adf->amount + (float) $payments->sum('amount')) * 100);
                if ($cents > $balance) {
                    $fail('Payment exceeds the outstanding balance.');
                }

                $db->table('dbo.yjack_adf_payments')->insert([
                    'adf_id' => $adf->id,
                    'amount' => sprintf('-%d.%02d', intdiv($cents, 100), $cents % 100),
                    'payperiod' => $row['payperiod'],
                    'imported_by' => $login,
                    'created_at' => now(),
                ]);
                $imported++;

                if ($cents === $balance) {
                    $paid = StockStatus::find(6);
                    abort_unless(strcasecmp(trim((string) $paid?->name), 'Paid') === 0, 503, 'Paid status is unavailable.');
                    $item->logs()->create([
                        'ntlogin' => $source->ntlogin ?? '',
                        'employee_number' => $adf->employee_number,
                        'remarks' => 'ADF '.$adf->id.' paid in full.',
                        'location' => $source->location ?? '',
                        'ReleasedBy' => $login,
                        'department' => $source->department ?? '',
                        'status' => '6',
                    ]);
                    if (in_array((string) $item->status, ['3', '5', (string) StockStatus::PROCESSING_ADF_ID], true)) {
                        $item->update(['status' => '6']);
                    }
                    $settled++;
                }
            }

            return response()->json(compact('imported', 'skipped', 'settled'));
        }, 3);
    }
}