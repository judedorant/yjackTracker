<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\yjack\YjackModel;
use App\Models\yjack\YjackLogModel;
use App\Models\yjack\status as StockStatus;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Database\QueryException;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class YjackStockController extends Controller
{
    public function logOptions(Request $request, int $stock)
    {
        abort_unless($request->session()->has('ldap_user'), 401);
        try {
            $item = YjackModel::findOrFail($stock);
            $currentStatusId = ctype_digit(trim((string) $item->status)) ? (int) $item->status : null;
            $currentStatus = $currentStatusId ? StockStatus::find($currentStatusId) : null;
            $latestLog = $item->logs()->latest('id')->first();
            $logLogin = trim((string) $latestLog?->ntlogin);
            $recentLogNtlogin = $currentStatusId === 2 ? $logLogin : '';
            $employeeNumber = trim((string) $latestLog?->employee_number);
            if ($employeeNumber === '' && $logLogin !== '' && in_array(strtolower(trim((string) $currentStatus?->name)), ['defective', 'lost'], true)) {
                $employeeNumber = trim((string) User::where('ntlogin', $logLogin)->value('employee_number'));
            }

            return response()->json([
                'stock' => [
                    'id' => $item->id,
                    'serial_number' => $item->serial_number,
                    'brand' => $item->brand,
                    'ntlogin' => $recentLogNtlogin,
                    'status_id' => $currentStatusId,
                    'status' => $currentStatus?->name ?? (trim((string) $item->status) ?: 'Unspecified'),
                ],
                'statuses' => StockStatus::whereIn('id', StockStatus::YJACK_STATUS_IDS)
                    ->when($currentStatusId, fn ($query) => $query->where('id', '<>', $currentStatusId))
                    ->orderBy('id')->get(['id', 'name']),
                'log_id' => $latestLog?->id,
                'employee_number' => $employeeNumber,
                'action_label' => $this->logActionLabel($currentStatusId),
            ]);
        } catch (\Illuminate\Database\Eloquent\ModelNotFoundException $e) {
            return response()->json(['message' => 'Y-jack was not found.'], 404);
        } catch (QueryException $e) {
            return response()->json(['message' => 'Unable to load Y-jack log options. Please try again.'], 503);
        }
    }

    public function storeLog(Request $request, int $stock)
    {
        abort_unless($request->session()->has('ldap_user'), 401);
        $data = $request->validate([
            'status' => ['required', 'integer', Rule::in(StockStatus::YJACK_STATUS_IDS), Rule::exists(StockStatus::class, 'id')],
            'ntlogin' => ['nullable', 'string', 'max:50', Rule::exists(User::class, 'ntlogin')],
            'remarks' => ['nullable', 'string', 'max:1000'],
            'location' => ['nullable', 'string', 'max:255'],
            'department' => ['nullable', 'string', 'max:255'],
            'has_clearance' => ['nullable', 'boolean'],
        ]);

        try {
            return DB::connection('sqlsrv')->transaction(function () use ($request, $stock, $data) {
                $item = YjackModel::lockForUpdate()->find($stock);
                if (! $item) {
                    return response()->json(['message' => 'Y-jack was not found.'], 404);
                }
                $currentStatusId = ctype_digit(trim((string) $item->status)) ? (int) $item->status : null;
                if ($currentStatusId === (int) $data['status']) {
                    throw ValidationException::withMessages(['status' => 'Select a status different from the current Y-jack status.']);
                }

                $creatorNtlogin = (string) $request->session()->get('ldap_user');
                $targetStatus = StockStatus::find((int) $data['status']);
                $remarks = trim($data['remarks'] ?? '');
                if (strcasecmp(trim((string) $targetStatus?->name), 'Paid') === 0) {
                    $clearance = ($data['has_clearance'] ?? false) ? 'Yes' : 'No';
                    $remarks = 'Clearance: '.$clearance.($remarks !== '' ? PHP_EOL.$remarks : '');
                }
                if ($remarks !== '') {
                    $remarks = $creatorNtlogin.' '.now()->format('Y-m-d H:i:s').PHP_EOL
                        .'=========='.PHP_EOL
                        .$remarks;
                }

                $log = YjackLogModel::create([
                    'yjackLogs_id' => $item->id,
                    'ntlogin' => trim($data['ntlogin'] ?? ''),
                    'employee_number' => isset($data['ntlogin'])
                        ? trim((string) User::where('ntlogin', $data['ntlogin'])->value('employee_number'))
                        : '',
                    'remarks' => $remarks,
                    'location' => trim($data['location'] ?? ''),
                    'ReleasedBy' => $creatorNtlogin,
                    'department' => trim($data['department'] ?? (string) $request->session()->get('ldap_ou', '')),
                    'status' => (string) $data['status'],
                ]);
                $item->update(['status' => (string) $data['status']]);

                return response()->json([
                    'message' => 'Y-jack status updated and log recorded.',
                    'status' => $targetStatus?->name,
                    'log_id' => $log->id,
                    'employee_number' => $log->employee_number,
                ], 201);
            });
        } catch (QueryException $e) {
            return response()->json(['message' => 'Unable to save the Y-jack log. No changes were made.'], 503);
        }
    }

    private function logActionLabel(?int $statusId): string
    {
        return match ($statusId) {
            1 => 'Y-jack is for releasing',
            2 => 'Y-jack has been released',
            default => 'Update this Y-jack status',
        };
    }

    public function options(Request $request)
    {
         abort_unless($request->session()->has('ldap_user'), 401);
         try {
            return response()->json(['statuses' => StockStatus::whereIn('id', StockStatus::YJACK_STATUS_IDS)->orderBy('id')->get(['id', 'name'])]);
         } catch (QueryException $e) {
            return response()->json(['message' => 'Unable to load stock statuses. Please try again.'], 503);
         }
        
    }

    public function store(Request $request)
    {
        abort_unless($request->session()->has('ldap_user'), 401);
        try {
            $data = $request->validate([
                'serial_numbers' => ['required', 'array', 'min:1', 'max:100'],
                'serial_numbers.*' => ['required', 'string', 'max:50', 'distinct:ignore_case'],
                'brand' => ['required', 'string', 'max:50'],
                'status' => ['required', 'integer', Rule::in(StockStatus::YJACK_STATUS_IDS), Rule::exists(StockStatus::class, 'id')],
            ]);
            $uploaderNtlogin = (string) $request->session()->get('ldap_user');
            $rows = array_map(fn ($serial) => [
                'serial_number' => $serial,
                'brand' => $data['brand'],
                'ntlogin' => $uploaderNtlogin,
                'status' => (string) $data['status'],
            ], $data['serial_numbers']);
            $count = $this->createRows($rows, 'serial_numbers');
            return response()->json(['message' => $count.' Y-jack(s) added.', 'count' => $count], 201);
        } catch (QueryException $e) {
            return response()->json(['message' => 'Unable to save Y-jacks. No items were added. Please check the data and try again.'], 503);
        }
    }

    public function import(Request $request)
    {
        abort_unless($request->session()->has('ldap_user'), 401);
        try {
            $data = $request->validate([
                'rows' => ['required', 'array', 'min:1', 'max:500'],
                'rows.*.serial_number' => ['required', 'string', 'max:50', 'distinct:ignore_case'],
                'rows.*.brand' => ['required', 'string', 'max:50'],
                'rows.*.status' => ['required', 'string', 'max:100'],
            ]);

            $uploaderNtlogin = (string) $request->session()->get('ldap_user');

            $statusIds = [];
            foreach (StockStatus::whereIn('id', StockStatus::YJACK_STATUS_IDS)->get(['id', 'name']) as $status) {
                $statusIds[$this->statusKey($status->name)] = (string) $status->id;
            }

            $errors = [];
            $rows = [];
            foreach ($data['rows'] as $index => $row) {
                $statusId = $statusIds[$this->statusKey($row['status'])] ?? null;
                if ($statusId === null) {
                    $errors['rows.'.$index.'.status'] = 'Excel row '.($index + 2).' has an unknown status: '.$row['status'].'.';
                    continue;
                }
                $rows[] = [
                    'serial_number' => $row['serial_number'],
                    'brand' => $row['brand'],
                    'ntlogin' => $uploaderNtlogin,
                    'status' => $statusId,
                ];
            }
            if ($errors !== []) {
                throw ValidationException::withMessages($errors);
            }

            $count = $this->createRows($rows, 'rows');
            return response()->json(['message' => $count.' Y-jack(s) imported.', 'count' => $count], 201);
        } catch (QueryException $e) {
            return response()->json(['message' => 'Unable to import Y-jacks. No items were added.'], 503);
        }
    }

    private function createRows(array $rows, string $errorKey): int
    {
        $model = new YjackModel;
        return $model->getConnection()->transaction(function () use ($rows, $errorKey) {
            $serials = array_map(fn ($row) => mb_strtoupper(trim($row['serial_number'])), $rows);
            $existing = YjackModel::withTrashed()
                ->whereRaw('UPPER(LTRIM(RTRIM(serial_number))) IN ('.implode(',', array_fill(0, count($serials), '?')).')', $serials)
                ->lockForUpdate()->pluck('serial_number');
            if ($existing->isNotEmpty()) {
                throw ValidationException::withMessages([$errorKey => 'Already recorded: '.$existing->implode(', ').'. No items were added.']);
            }
            foreach ($rows as $row) {
                YjackModel::create([
                    'serial_number' => trim($row['serial_number']),
                    'brand' => trim($row['brand']),
                    'ntlogin' => trim($row['ntlogin'] ?? ''),
                    'status' => (string) $row['status'],
                ]);
            }
            return count($rows);
        });
    }

    private function statusKey(string $status): string
    {
        $words = preg_split('/[^a-z0-9]+/', strtolower(trim($status)), -1, PREG_SPLIT_NO_EMPTY);
        return implode('', array_map(function ($word) {
            return strlen($word) > 4 && str_ends_with($word, 'ed') ? substr($word, 0, -2) : $word;
        }, $words ?: []));
    }

    public function index(Request $request)
    {
        if (! $request->session()->has('ldap_user')) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }
        $filters = $request->validate([
            'search' => 'nullable|string|max:100',
            'status' => 'nullable|string|max:255',
            'page' => 'nullable|integer|min:1',
        ]);
        // try {
            $stockModel = new YjackModel;
            $statusModel = new StockStatus;
            $stockTable = $stockModel->getTable();
            $logTable = (new YjackLogModel)->getTable();
            $userTable = (new User)->getTable();
            // The stock status column is NVARCHAR; cast the lookup ID rather than
            // implicitly converting legacy stock values to integers in SQL Server.
            $base = $stockModel->newQuery()->leftJoin($statusModel->getTable().' as stock_status', function ($join) use ($stockTable) {
                $join->whereRaw($stockTable.'.status = CAST(stock_status.id AS VARCHAR(255))');
            })->toBase();
            $statusExpression = "COALESCE(NULLIF(LTRIM(RTRIM(stock_status.name)), ''), NULLIF(LTRIM(RTRIM(".$stockTable.".status)), ''), 'Unspecified')";
            $statuses = (clone $base)->selectRaw($statusExpression.' AS status, COUNT(*) AS total')
                ->groupByRaw($statusExpression)->orderByDesc('total')->get();
            $summary = [
                'total' => (int) $statuses->sum('total'),
                'with_ntlogin' => (clone $base)->whereNotNull($stockTable.'.ntlogin')->whereRaw('LTRIM(RTRIM('.$stockTable.".ntlogin)) <> ''")->count(),
                'brands' => (clone $base)->whereNotNull($stockTable.'.brand')->whereRaw('LTRIM(RTRIM('.$stockTable.".brand)) <> ''")->distinct()->count($stockTable.'.brand'),
            ];
            $rows = clone $base;
            if ($search = trim($filters['search'] ?? '')) {
                // Treat SQL LIKE wildcards as literal search characters.
                $pattern = '%'.str_replace(['!', '%', '_', '['], ['!!', '!%', '!_', '!['], $search).'%';
                $rows->where(function ($query) use ($pattern, $stockTable, $logTable, $userTable) {
                    foreach (['serial_number', 'brand'] as $column) {
                        $query->orWhereRaw($stockTable.'.'.$column." LIKE ? ESCAPE '!'", [$pattern]);
                    }
                    $query->orWhereExists(function ($logs) use ($pattern, $stockTable, $logTable, $userTable) {
                        $logs->selectRaw('1')->from($logTable.' as assigned_log')
                            ->leftJoin($userTable.' as assigned_user', 'assigned_user.ntlogin', '=', 'assigned_log.ntlogin')
                            ->whereColumn('assigned_log.yjackLogs_id', $stockTable.'.id')
                            ->whereNull('assigned_log.deleted_at')
                            ->whereRaw('assigned_log.id = (SELECT MAX(latest_log.id) FROM '.$logTable.' AS latest_log WHERE latest_log.yjackLogs_id = '.$stockTable.'.id AND latest_log.deleted_at IS NULL)')
                            ->where(function ($assigned) use ($pattern) {
                                $assigned->whereRaw("assigned_user.name LIKE ? ESCAPE '!'", [$pattern])
                                    ->orWhereRaw("assigned_log.ntlogin LIKE ? ESCAPE '!'", [$pattern])
                                    ->orWhereRaw("assigned_log.employee_number LIKE ? ESCAPE '!'", [$pattern]);
                            });
                    });
                });
            }
            if (isset($filters['status']) && $filters['status'] !== '') {
                $rows->whereRaw($statusExpression.' = ?', [$filters['status']]);
            }
            $inventory = $rows->select(array_map(fn ($column) => $stockTable.'.'.$column, ['id', 'serial_number', 'brand', 'ntlogin', 'created_at', 'updated_at']))
                ->addSelect('stock_status.id as status_id')
                ->addSelect(['assigned_ntlogin' => YjackLogModel::query()
                    ->select('ntlogin')
                    ->whereColumn('yjackLogs_id', $stockTable.'.id')
                    ->orderByDesc('id')
                    ->limit(1)])
                ->selectRaw($statusExpression.' AS status')
                ->orderByDesc($stockTable.'.id')->paginate(15);

            $userNames = User::whereIn('ntlogin', $inventory->getCollection()
                ->pluck('assigned_ntlogin')
                ->filter()->unique()->values())
                ->pluck('name', 'ntlogin');
            $inventory->getCollection()->transform(function ($row) use ($userNames) {
                if ((int) $row->status_id === 1) {
                    $row->assigned_ntlogin = null;
                    $row->assigned_name = null;
                } else {
                    $row->assigned_name = $userNames->get($row->assigned_ntlogin);
                }
                return $row;
            });

            return response()->json(['summary' => $summary, 'statuses' => $statuses, 'inventory' => $inventory]);
        // } catch (QueryException $e) {
        //     return response()->json(['message' => 'Unable to load Y-jack stock. Check the SQL Server connection and yjackStock table.'], 503);
        // }
    }
}
