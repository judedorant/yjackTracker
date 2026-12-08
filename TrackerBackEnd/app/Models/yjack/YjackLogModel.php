<?php

namespace App\Models\yjack;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class YjackLogModel extends Model
{
    use SoftDeletes;

    protected $connection = 'sqlsrv';

    protected $table = 'yjackLogs';

    protected $primaryKey = 'id';

    public $incrementing = true;

    protected $keyType = 'int';

    public $timestamps = true;

    const CREATED_AT = 'created_at';
    const UPDATED_AT = 'updated_at';
    const DELETED_AT = 'deleted_at';

    protected $fillable = [
        'yjackLogs_id',
        'ntlogin',
        'remarks',
        'location',
        'ReleasedBy',
        'department',
        'status',
        'employee_number',
    ];

    protected $casts = [
        'id' => 'integer',
        'yjackLogs_id' => 'integer',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
        'deleted_at' => 'datetime',
    ];

    // Related stock record
    public function stock()
    {
        return $this->belongsTo(
            YjackModel::class,
            'yjackLogs_id',
            'id'
        );
    }

    // Related user
    public function user()
    {
        return $this->belongsTo(
            User::class,
            'ntlogin',
            'ntlogin'
        );
    }
}
