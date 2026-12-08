<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\yjack\status as StockStatus;
use App\Models\yjack\YjackLogModel;
use App\Models\yjack\YjackModel;
use Carbon\Carbon;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class YjackLogController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->session()->has('ldap_user'), 401);
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        try {
            $logModel = new YjackLogModel;
            $logTable = $logModel->getTable();
            $stockTable = (new YjackModel)->getTable();
            $statusTable = (new StockStatus)->getTable();
            $userTable = (new User)->getTable();
            $statusExpression = "COALESCE(NULLIF(LTRIM(RTRIM(log_status.name)), ''), NULLIF(LTRIM(RTRIM(".$logTable.".status)), ''), 'Unspecified')";

            $logs = $logModel->newQuery()
                ->leftJoin($stockTable.' as log_stock', 'log_stock.id', '=', $logTable.'.yjackLogs_id')
                ->leftJoin($statusTable.' as log_status', function ($join) use ($logTable) {
                    $join->whereRaw($logTable.'.status = CAST(log_status.id AS VARCHAR(255))');
                })
                ->leftJoin($userTable.' as log_user', 'log_user.ntlogin', '=', $logTable.'.ntlogin');

            if ($search = trim($filters['search'] ?? '')) {
                $pattern = '%'.str_replace(['!', '%', '_', '['], ['!!', '!%', '!_', '!['], $search).'%';
                $logs->where(function ($query) use ($pattern, $logTable) {
                    foreach (['ntlogin', 'employee_number', 'location', 'department', 'ReleasedBy', 'remarks'] as $column) {
                        $query->orWhereRaw($logTable.'.'.$column." LIKE ? ESCAPE '!'", [$pattern]);
                    }
                    $query->orWhereRaw("log_stock.serial_number LIKE ? ESCAPE '!'", [$pattern])
                        ->orWhereRaw("log_user.name LIKE ? ESCAPE '!'", [$pattern])
                        ->orWhereRaw("log_user.employee_number LIKE ? ESCAPE '!'", [$pattern]);
                });
            }

            $logs = $logs->select([
                $logTable.'.id',
                $logTable.'.yjackLogs_id as stock_id',
                'log_stock.serial_number',
                'log_stock.brand',
                $logTable.'.ntlogin',
                'log_user.name as user_name',
                $logTable.'.employee_number',
                $logTable.'.location',
                $logTable.'.department',
                $logTable.'.remarks',
                $logTable.'.ReleasedBy as released_by',
                $logTable.'.created_at',
            ])->selectRaw($statusExpression.' AS status')
                ->orderByDesc($logTable.'.id')->paginate(15);

            return response()->json(['logs' => $logs]);
        } catch (QueryException $e) {
            return response()->json(['message' => 'Unable to load Y-jack logs. Please try again.'], 503);
        }
    }

    public function import(Request $request)
    {
        abort_unless($request->session()->has('ldap_user'), 401);
        $data = $request->validate([
            'rows' => ['required', 'array', 'min:1', 'max:500'],
            'rows.*.serial_number' => ['required', 'string', 'max:50'],
            'rows.*.department' => ['nullable', 'string', 'max:255'],
            'rows.*.location' => ['nullable', 'string', 'max:255'],
            'rows.*.employee_number' => ['required', 'string', 'max:50'],
            'rows.*.date' => ['required', 'date'],
            'rows.*.released_by' => ['nullable', 'string', 'max:255'],
            'rows.*.remarks' => ['nullable', 'string', 'max:1000'],
            'rows.*.status' => ['required', 'string', 'max:100'],
        ]);

        try {
            $count = DB::connection('sqlsrv')->transaction(function () use ($data) {
                $serialKeys = array_map(fn ($row) => mb_strtoupper(trim($row['serial_number'])), $data['rows']);
                $placeholders = implode(',', array_fill(0, count($serialKeys), '?'));
                $stocks = YjackModel::whereRaw(
                    'UPPER(LTRIM(RTRIM(serial_number))) IN ('.$placeholders.')',
                    $serialKeys
                )->lockForUpdate()->get(['id', 'serial_number'])->keyBy(
                    fn ($stock) => mb_strtoupper(trim((string) $stock->serial_number))
                );

                $statusIds = StockStatus::whereIn('id', StockStatus::YJACK_STATUS_IDS)->get(['id', 'name'])->mapWithKeys(
                    fn ($status) => [$this->statusKey($status->name) => (string) $status->id]
                );

                $errors = [];
                foreach ($data['rows'] as $index => $row) {
                    if (! $stocks->has(mb_strtoupper(trim($row['serial_number'])))) {
                        $errors['rows.'.$index.'.serial_number'] = 'Excel row '.($index + 2).' references an unknown Y-jack: '.$row['serial_number'].'.';
                    }
                    if (! $statusIds->has($this->statusKey($row['status']))) {
                        $errors['rows.'.$index.'.status'] = 'Excel row '.($index + 2).' has an unknown status: '.$row['status'].'.';
                    }
                }
                if ($errors !== []) {
                    throw ValidationException::withMessages($errors);
                }

                $existingDates = YjackLogModel::whereIn('yjackLogs_id', $stocks->pluck('id'))
                    ->lockForUpdate()->get(['yjackLogs_id', 'created_at'])->mapWithKeys(
                        fn ($log) => [$log->yjackLogs_id.'|'.Carbon::parse($log->created_at)->toDateString() => true]
                    );
                $seenDates = [];
                foreach ($data['rows'] as $index => $row) {
                    $stock = $stocks->get(mb_strtoupper(trim($row['serial_number'])));
                    $date = Carbon::parse($row['date'])->toDateString();
                    $key = $stock->id.'|'.$date;
                    if (isset($seenDates[$key])) {
                        $errors['rows.'.$index.'.date'] = 'Excel row '.($index + 2).' repeats '.$row['serial_number'].' on '.$date.'.';
                    } elseif ($existingDates->has($key)) {
                        $errors['rows.'.$index.'.date'] = $row['serial_number'].' already has a log dated '.$date.'.';
                    }
                    $seenDates[$key] = true;
                }
                if ($errors !== []) {
                    throw ValidationException::withMessages($errors);
                }

                $employeeNumbers = collect($data['rows'])->pluck('employee_number')
                    ->map(fn ($value) => trim((string) $value))->filter()->unique()->values();
                $users = User::whereIn('employee_number', $employeeNumbers)
                    ->get(['employee_number', 'ntlogin'])->keyBy(
                        fn ($user) => mb_strtoupper(trim((string) $user->employee_number))
                    );

                foreach ($data['rows'] as $row) {
                    $stock = $stocks->get(mb_strtoupper(trim($row['serial_number'])));
                    $employeeNumber = trim($row['employee_number']);
                    $user = $users->get(mb_strtoupper($employeeNumber));
                    $timestamp = Carbon::parse($row['date'])->startOfDay();

                    $log = new YjackLogModel;
                    $log->yjackLogs_id = $stock->id;
                    $log->ntlogin = trim((string) ($user?->ntlogin ?? ''));
                    $log->employee_number = $employeeNumber;
                    $log->remarks = trim((string) ($row['remarks'] ?? ''));
                    $log->location = trim((string) ($row['location'] ?? ''));
                    $log->ReleasedBy = trim((string) ($row['released_by'] ?? ''));
                    $log->department = trim((string) ($row['department'] ?? ''));
                    $log->status = $statusIds->get($this->statusKey($row['status']));
                    $log->created_at = $timestamp;
                    $log->updated_at = $timestamp;
                    $log->save();
                }

                return count($data['rows']);
            });

            return response()->json([
                'message' => $count.' initial release log(s) imported.',
                'count' => $count,
            ], 201);
        } catch (QueryException $e) {
            return response()->json(['message' => 'Unable to import initial release logs. No records were added.'], 503);
        }
    }

    private function statusKey(string $status): string
    {
        $words = preg_split('/[^a-z0-9]+/', strtolower(trim($status)), -1, PREG_SPLIT_NO_EMPTY);
        return implode('', array_map(function ($word) {
            return strlen($word) > 4 && str_ends_with($word, 'ed') ? substr($word, 0, -2) : $word;
        }, $words ?: []));
    }
}
