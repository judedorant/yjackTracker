<?php

namespace App\Models\yjack;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use App\Models\User;

class YjackModel extends Model
{
     use SoftDeletes;

    protected $connection = 'sqlsrv';

    protected $table = 'yjackStock';

    protected $primaryKey = 'id';

    public $incrementing = true;

    protected $keyType = 'int';

    public $timestamps = true;

    const CREATED_AT = 'created_at';
    const UPDATED_AT = 'updated_at';
    const DELETED_AT = 'deleted_at';

    protected $fillable = [
        'serial_number',
        'brand',
        'ntlogin',
        'status',
    ];

    protected $casts = [
        'id' => 'integer',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
        'deleted_at' => 'datetime',
    ];

    public function user()
    {
        return $this->belongsTo(
            User::class,
            'ntlogin',
            'ntlogin'
        );
    }

    public function stockStatus()
    {
        return $this->belongsTo(status::class, 'status', 'id');
    }

    public function logs()
    {
        return $this->hasMany(YjackLogModel::class, 'yjackLogs_id', 'id');
    }
}
