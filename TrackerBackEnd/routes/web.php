<?php

use Illuminate\Support\Facades\Route;

Route::get('/api/yjack-stock', [\App\Http\Controllers\YjackStockController::class, 'index']);
Route::get('/api/yjack-stock/options', [\App\Http\Controllers\YjackStockController::class, 'options']);
Route::post('/api/yjack-stock', [\App\Http\Controllers\YjackStockController::class, 'store']);
Route::post('/api/yjack-stock/import', [\App\Http\Controllers\YjackStockController::class, 'import']);
Route::get('/api/yjack-stock/{stock}/log-options', [\App\Http\Controllers\YjackStockController::class, 'logOptions'])->whereNumber('stock');
Route::post('/api/yjack-stock/{stock}/logs', [\App\Http\Controllers\YjackStockController::class, 'storeLog'])->whereNumber('stock');
Route::get('/api/users/lookup', [\App\Http\Controllers\UserLookupController::class, 'index'])->middleware('throttle:60,1');
Route::get('/api/yjack-logs', [\App\Http\Controllers\YjackLogController::class, 'index']);
Route::post('/api/yjack-logs/import', [\App\Http\Controllers\YjackLogController::class, 'import']);
Route::get('/api/qr-id', [\App\Http\Controllers\QrIdController::class, 'index']);
Route::post('/api/qr-id/{record}/status', [\App\Http\Controllers\QrIdController::class, 'updateStatus'])->whereNumber('record');

Route::get('/', function () {
    return view('welcome');
});

Route::prefix('api/auth')->group(function () {
    Route::get('/csrf', [\App\Http\Controllers\AuthController::class, 'csrf']);
    Route::post('/login', [\App\Http\Controllers\Auth\LdapLoginController::class, 'login'])->middleware('throttle:5,1');
    Route::get('/user', [\App\Http\Controllers\Auth\LdapLoginController::class, 'user']);
    Route::post('/logout', [\App\Http\Controllers\Auth\LdapLoginController::class, 'destroy']);
});

Route::get('/api/yjack-adfs', [\App\Http\Controllers\YjackAdfController::class, 'index']);
Route::post('/api/yjack-stock/{stock}/adfs', [\App\Http\Controllers\YjackAdfController::class, 'store'])->whereNumber('stock');

Route::post('/api/yjack-adfs/payments/import', [\App\Http\Controllers\YjackAdfPaymentController::class, 'store']);
