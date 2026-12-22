<?php
// Configuration de développement, montée par compose.yml. Aucun vrai secret ici.
declare(strict_types=1);

return [
    'base_url' => 'http://localhost:8090',
    'database' => [
        'dsn' => 'mysql:host=db;dbname=nanardivote;charset=utf8mb4',
        'user' => 'nanardivote',
        'password' => 'nanardivote',
    ],
    'discord' => [
        'client_id' => 'local',
        'client_secret' => 'local',
        'guild_id' => '900',
        // Faux Discord : voir tests/fake-discord
        'authorize_url' => 'http://localhost:8091/oauth2/authorize',
        'api_base' => 'http://fake-discord/api',
    ],
    'admins' => ['100'],
];
