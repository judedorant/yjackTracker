<?php

namespace App\Models\bluehost;

use Illuminate\Database\Eloquent\Model;

class bluehostQR extends Model
{
   protected $connection = 'bluehost';

    // Replace with the actual table name
    protected $table = 'employee_qr_info';

    protected $primaryKey = 'id';

    public $incrementing = true;

    protected $keyType = 'int';

    // No created_at or updated_at columns
    public $timestamps = false;

    protected $fillable = [
        'userId',
        'emp_name',
        'employee_number',
        'address',
        'email',
        'emergency_name',
        'relationship',
        'contact_no',
        'profile_path',
        'pic_path',
        'sign_path',
        'section',
        'qrcode_filename',
        'status',
        'intervalOfEdit',
        'cookie',
        'active',
    ];

    protected $hidden = [
        'cookie',
        'email_otp',
        'otp_expires_at',
        'otp_verified',
    ];

    protected function casts(): array
    {
        return [
            'id' => 'integer',
            'userId' => 'integer',
            'active' => 'boolean',
            'intervalOfEdit' => 'date',
            'otp_expires_at' => 'datetime',
            'otp_verified' => 'boolean',
        ];
    }
}
