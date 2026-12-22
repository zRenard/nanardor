<?php
// À copier vers web/config.php (ignoré par git) puis à compléter.
declare(strict_types=1);

return [
    // URL publique, sans / final. L'URL de redirection Discord est {base_url}/callback
    'base_url' => 'https://example.com/nanardor',

    'database' => [
        'dsn' => 'mysql:host=localhost;dbname=nanardivote;charset=utf8mb4',
        'user' => 'YOUR_DATABASE_USER',
        'password' => 'YOUR_DATABASE_PASSWORD',
    ],

    'discord' => [
        'client_id' => 'YOUR_DISCORD_CLIENT_ID',
        'client_secret' => 'YOUR_DISCORD_CLIENT_SECRET',
        // Facultatif : réserve le vote aux membres de ce serveur Discord.
        // Vide : tout compte Discord peut voter.
        'guild_id' => '',
    ],

    // Identifiants Discord (numériques) des personnes qui peuvent clore le vote
    // et voir les résultats en direct.
    'admins' => [],
];
