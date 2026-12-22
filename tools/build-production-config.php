<?php
declare(strict_types=1);

function requiredEnv(string $name): string
{
    $value = getenv($name);
    if ($value === false || $value === '') {
        throw new RuntimeException("Secret GitHub manquant : $name");
    }
    return $value;
}

try {
    if ($argc !== 2) {
        throw new RuntimeException('Indiquer le chemin de la configuration à générer.');
    }

    $baseUrl = rtrim(requiredEnv('APP_BASE_URL'), '/');
    $url = parse_url($baseUrl);
    if (!filter_var($baseUrl, FILTER_VALIDATE_URL) || ($url['scheme'] ?? '') !== 'https'
        || isset($url['user']) || isset($url['query']) || isset($url['fragment'])) {
        throw new RuntimeException('APP_BASE_URL doit être une URL HTTPS sans identifiants, requête ni fragment.');
    }

    $dsn = requiredEnv('DB_DSN');
    if (!str_starts_with($dsn, 'mysql:')) {
        throw new RuntimeException('DB_DSN doit être un DSN MySQL.');
    }
    $clientId = requiredEnv('DISCORD_CLIENT_ID');
    $guildId = getenv('DISCORD_GUILD_ID') ?: '';
    $admins = array_map('trim', explode(',', requiredEnv('ADMIN_IDS')));
    foreach ([$clientId, ...$admins, ...($guildId === '' ? [] : [$guildId])] as $id) {
        if (!preg_match('/^\d+$/D', $id)) {
            throw new RuntimeException('Les identifiants Discord doivent être numériques.');
        }
    }

    $config = [
        'base_url' => $baseUrl,
        'database' => [
            'dsn' => $dsn,
            'user' => requiredEnv('DB_USERNAME'),
            'password' => requiredEnv('DB_PASSWORD'),
        ],
        'discord' => [
            'client_id' => $clientId,
            'client_secret' => requiredEnv('DISCORD_CLIENT_SECRET'),
            'guild_id' => $guildId,
        ],
        'admins' => $admins,
    ];
    if (file_put_contents($argv[1], "<?php\nreturn " . var_export($config, true) . ";\n") === false) {
        throw new RuntimeException('Impossible d’écrire la configuration de production.');
    }
} catch (RuntimeException $error) {
    fwrite(STDERR, $error->getMessage() . PHP_EOL);
    exit(1);
}
