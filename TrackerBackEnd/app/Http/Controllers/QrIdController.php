<?php

namespace App\Http\Controllers;

use App\Models\bluehost\bluehostQR;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class QrIdController extends Controller
{
    private const WORKFLOW_STATUSES = ['For Printing', 'Done Printing', 'Released'];

    public function index(Request $request)
    {
        abort_unless($request->session()->has('ldap_user'), 401);
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'string', 'max:100'],
            'section' => ['nullable', 'string', 'max:255'],
            'active' => ['nullable', Rule::in(['0', '1'])],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        try {
            $model = new bluehostQR;
            $table = $model->getTable();
            $statusExpression = "COALESCE(NULLIF(TRIM(status), ''), 'Unspecified')";
            $base = $model->newQuery();
            $summary = [
                'total' => (clone $base)->count(),
                'active' => (clone $base)->whereRaw('active + 0 = 1')->count(),
                'inactive' => (clone $base)->whereRaw('active + 0 <> 1')->count(),
                'sections' => (clone $base)->whereNotNull('section')->whereRaw("TRIM(section) <> ''")->distinct()->count('section'),
            ];
            $statuses = (clone $base)->selectRaw($statusExpression.' AS status, COUNT(*) AS total')
                ->groupByRaw($statusExpression)->orderByDesc('total')->get();
            $sections = (clone $base)->whereNotNull('section')->whereRaw("TRIM(section) <> ''")
                ->select('section')->distinct()->orderBy('section')->pluck('section');

            $rows = clone $base;
            if ($search = trim($filters['search'] ?? '')) {
                $pattern = '%'.str_replace(['!', '%', '_', '['], ['!!', '!%', '!_', '!['], $search).'%';
                $rows->where(function ($query) use ($pattern) {
                    foreach (['emp_name', 'employee_number', 'section', 'status'] as $column) {
                        $query->orWhereRaw($column." LIKE ? ESCAPE '!'", [$pattern]);
                    }
                    if (ctype_digit($search = trim($pattern, '%'))) {
                        $query->orWhere('userId', (int) $search);
                    }
                });
            }
            if (($filters['status'] ?? '') !== '') {
                $rows->whereRaw($statusExpression.' = ?', [$filters['status']]);
            }
            if (($filters['section'] ?? '') !== '') {
                $rows->where('section', $filters['section']);
            }
            if (array_key_exists('active', $filters) && $filters['active'] !== null && $filters['active'] !== '') {
                $rows->whereRaw('active + 0 = ?', [(int) $filters['active']]);
            }

            $records = $rows->select([
                $table.'.id', $table.'.userId as user_id', $table.'.emp_name',
                $table.'.employee_number', $table.'.section', $table.'.status',
            ])->selectRaw("CASE WHEN pic_path IS NOT NULL AND TRIM(pic_path) <> '' THEN 1 ELSE 0 END AS picture_uploaded")
                ->selectRaw("CASE WHEN sign_path IS NOT NULL AND TRIM(sign_path) <> '' THEN 1 ELSE 0 END AS signature_uploaded")
                ->selectRaw("CASE WHEN qrcode_filename IS NOT NULL AND TRIM(qrcode_filename) <> '' THEN 1 ELSE 0 END AS qr_uploaded")
                ->selectRaw('active + 0 AS active')
                ->orderByDesc($table.'.intervalOfEdit')->orderByDesc($table.'.id')->paginate(15);

            return response()->json([
                'summary' => $summary,
                'statuses' => $statuses,
                'sections' => $sections,
                'records' => $records,
            ]);
        } catch (QueryException $e) {
            return response()->json(['message' => 'Unable to load QR ID records from Bluehost. Please retry.'], 503);
        }
    }

    public function updateStatus(Request $request, int $record)
    {
        abort_unless($request->session()->has('ldap_user'), 401);
        $data = $request->validate([
            'status' => ['required', 'string', Rule::in(self::WORKFLOW_STATUSES)],
        ]);

        try {
            return DB::connection('bluehost')->transaction(function () use ($record, $data) {
                $qrRecord = bluehostQR::lockForUpdate()->find($record);
                if (! $qrRecord) {
                    return response()->json(['message' => 'QR ID record was not found.'], 404);
                }
                $qrRecord->status = $data['status'];
                $qrRecord->save();

                return response()->json([
                    'message' => 'QR ID status updated to '.$data['status'].'.',
                    'status' => $data['status'],
                ]);
            });
        } catch (QueryException $e) {
            return response()->json(['message' => 'Unable to update the QR ID status. No changes were made.'], 503);
        }
    }
}
