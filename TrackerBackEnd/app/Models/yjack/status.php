<?php

namespace App\Models\yjack;

use Illuminate\Database\Eloquent\Model;

class status extends Model

    {
    public const YJACK_STATUS_IDS = [1, 2, 3, 4, 5, 6];
    public const PROCESSING_ADF_ID = 60;

    protected $connection = 'sqlsrv';

    protected $table = 'computer_peripheral_status';

    protected $primaryKey = 'id';

    public $incrementing = true;

    protected $keyType = 'int';

    public $timestamps = false;

    protected $fillable = [
        'name',
    ];

    protected $casts = [
        'id' => 'integer',
    ];

    public function stocks()
    {
        return $this->hasMany(
            YjackModel::class,
            'status',
            'id'
        );
    }
}
