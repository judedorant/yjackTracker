<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;

class UserLookupController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->session()->has('ldap_user'), 401);
        $data = $request->validate(['search' => ['required', 'string', 'min:2', 'max:100']]);
        $search = trim($data['search']);
        $pattern = '%'.str_replace(['!', '%', '_', '['], ['!!', '!%', '!_', '!['], $search).'%';

        try {
            $users = User::query()
                ->where(function ($query) use ($pattern) {
                    $query->whereRaw("ntlogin LIKE ? ESCAPE '!'", [$pattern])
                        ->orWhereRaw("name LIKE ? ESCAPE '!'", [$pattern]);
                })
                ->whereNotNull('ntlogin')
                ->whereRaw("LTRIM(RTRIM(ntlogin)) <> ''")
                ->orderBy('name')
                ->limit(10)
                ->get(['ntlogin', 'name', 'ou']);

            return response()->json(['users' => $users]);
        } catch (QueryException $e) {
            return response()->json(['message' => 'Unable to search users. Please try again.'], 503);
        }
    }
}
