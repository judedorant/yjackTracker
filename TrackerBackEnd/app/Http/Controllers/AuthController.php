<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

class AuthController extends Controller
{
    public function csrf(Request $request)
    {
        return response()->json(['token' => $request->session()->token()]);
    }
}
