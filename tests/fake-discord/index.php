<?php
// Faux serveur OAuth2 Discord pour le développement et les tests. Ne pas déployer.
declare(strict_types=1);

$users = [
    '100' => ['name' => 'Admin', 'guilds' => ['900']],
    '101' => ['name' => 'Alice', 'guilds' => ['900']],
    '102' => ['name' => 'Bob', 'guilds' => ['900']],
    '103' => ['name' => 'Intrus', 'guilds' => ['901']],
    '104' => ['name' => 'Charlie', 'guilds' => ['900']],
];
for ($i = 1; $i <= 20; $i++) {
    $users[(string)(199 + $i)] = ['name' => sprintf('Votant %02d', $i), 'guilds' => ['900']];
}
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

if ($path === '/oauth2/authorize') {
    echo '<!doctype html><meta charset="utf-8"><title>Faux Discord</title><h1>Faux Discord</h1><p>Se connecter en tant que :</p>';
    foreach ($users as $id => $user) {
        $url = $_GET['redirect_uri'] . '?' . http_build_query(['code' => $id, 'state' => $_GET['state']]);
        echo '<p><a href="' . htmlspecialchars($url) . '">' . $user['name'] . '</a></p>';
    }
    return;
}

header('Content-Type: application/json');
if ($path === '/api/oauth2/token') {
    if (!isset($users[$_POST['code'] ?? '']) || ($_POST['client_secret'] ?? '') !== 'local') {
        http_response_code(400);
        echo '{"error":"invalid_grant"}';
        return;
    }
    echo json_encode(['access_token' => 'token-' . $_POST['code'], 'token_type' => 'Bearer']);
    return;
}

$id = str_replace('Bearer token-', '', $_SERVER['HTTP_AUTHORIZATION'] ?? '');
if (!isset($users[$id])) {
    http_response_code(401);
    echo '{"message":"401: Unauthorized"}';
} elseif ($path === '/api/users/@me') {
    echo json_encode(['id' => (string)$id, 'username' => strtolower($users[$id]['name']), 'global_name' => $users[$id]['name']]);
} elseif ($path === '/api/users/@me/guilds') {
    echo json_encode(array_map(fn ($g) => ['id' => $g], $users[$id]['guilds']));
} else {
    http_response_code(404);
}
