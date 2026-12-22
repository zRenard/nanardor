<?php
declare(strict_types=1);

use NanardiVote\Ballot;
use NanardiVote\Discord;

ini_set('display_errors', '0');
require __DIR__ . '/src/discord.php';
require __DIR__ . '/src/ballot.php';

const NANARDI_URL = 'https://zrenard.com/nanardi/';

$config = require getenv('NANARDIVOTE_CONFIG') ?: __DIR__ . '/config.php';
$basePath = rtrim((string)parse_url($config['base_url'], PHP_URL_PATH), '/');

session_name('NANARDIVOTE');
session_set_cookie_params([
    'path' => $basePath . '/',
    'secure' => str_starts_with($config['base_url'], 'https://'),
    'httponly' => true,
    'samesite' => 'Lax',
]);
session_start();
$_SESSION['csrf'] ??= bin2hex(random_bytes(32));

header("Content-Security-Policy: default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');

$films = json_decode(file_get_contents(__DIR__ . '/data/films.json'), true, flags: JSON_THROW_ON_ERROR);
$pdo = new PDO($config['database']['dsn'], $config['database']['user'], $config['database']['password'], [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
]);
$ballot = new Ballot($pdo, $films);
$discord = new Discord($config['discord'], $config['base_url'] . '/callback');
$user = $_SESSION['user'] ?? null;
$isAdmin = $user !== null && in_array($user['discord_id'], array_map('strval', $config['admins']), true);

function e(string|int $value): string
{
    return htmlspecialchars((string)$value, ENT_QUOTES);
}

/** URL d'un fichier de assets/, qui change à chaque modification pour contourner le cache. */
function asset(string $file): string
{
    global $basePath;
    return $basePath . '/assets/' . $file . '?v=' . filemtime(__DIR__ . '/assets/' . $file);
}

/** Page du site nanardi qui n'affiche que ce film. */
function nanardiUrl(string $filmId): string
{
    return NANARDI_URL . '?film=' . $filmId;
}

function redirect(string $path, ?string $flash = null): never
{
    global $basePath;
    if ($flash !== null) {
        $_SESSION['flash'] = $flash;
    }
    header('Location: ' . $basePath . $path, true, 303);
    exit;
}

function json(array $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    exit;
}

function render(string $view, array $data = []): never
{
    global $basePath, $user, $isAdmin;
    $flash = $_SESSION['flash'] ?? null;
    unset($_SESSION['flash']);
    extract($data);
    require __DIR__ . '/views/layout.php';
    exit;
}

function checkCsrf(string $token): bool
{
    return hash_equals($_SESSION['csrf'], $token);
}

$path = '/' . trim(substr((string)parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), strlen($basePath)), '/');

switch ($_SERVER['REQUEST_METHOD'] . ' ' . $path) {
    case 'GET /':
        render($user ? 'vote' : 'home', [
            'films' => $films,
            'open' => $ballot->isOpen(),
            'votes' => $user ? $ballot->votesOf($user['id']) : [],
        ]);

    case 'GET /login':
        $_SESSION['oauth_state'] = bin2hex(random_bytes(16));
        header('Location: ' . $discord->authorizeUrl($_SESSION['oauth_state']));
        exit;

    case 'GET /callback':
        $state = $_SESSION['oauth_state'] ?? '';
        unset($_SESSION['oauth_state']);
        if ($state === '' || !is_string($_GET['state'] ?? null) || !hash_equals($state, $_GET['state'])) {
            redirect('/', 'La connexion a expiré, merci de réessayer.');
        }
        if (!is_string($_GET['code'] ?? null)) {
            redirect('/', 'Connexion Discord annulée.');
        }
        try {
            $identity = $discord->identify($_GET['code']);
        } catch (RuntimeException $e) {
            error_log($e->getMessage());
            redirect('/', 'La connexion à Discord a échoué, merci de réessayer.');
        }
        if (!$identity['allowed']) {
            redirect('/', 'Le vote est réservé aux membres du serveur Discord du nanardi.');
        }
        session_regenerate_id(true);
        $_SESSION['user'] = [
            'id' => $ballot->registerUser($identity['id'], $identity['name']),
            'discord_id' => $identity['id'],
            'name' => $identity['name'],
        ];
        redirect('/');

    case 'POST /logout':
        if (checkCsrf((string)($_POST['csrf'] ?? ''))) {
            unset($_SESSION['user']);
            session_regenerate_id(true);
        }
        redirect('/');

    case 'POST /api/vote':
        if ($user === null) {
            json(['error' => 'votre session a expiré, reconnectez-vous'], 401);
        }
        if (!checkCsrf($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) {
            json(['error' => 'page expirée, rechargez-la'], 403);
        }
        if (!$ballot->isOpen()) {
            json(['error' => 'le vote est clos'], 409);
        }
        $input = json_decode((string)file_get_contents('php://input'), true);
        $vote = [$input['film'] ?? null, $input['award'] ?? null, $input['rating'] ?? null];
        $error = $ballot->validate(...$vote);
        if ($error !== null) {
            json(['error' => $error], 422);
        }
        $error = $ballot->save($user['id'], ...$vote);
        if ($error !== null) {
            json(['error' => $error], 409);
        }
        json(['ok' => true]);

    case 'POST /vote/effacer':
        if ($user === null || !checkCsrf((string)($_POST['csrf'] ?? ''))) {
            http_response_code(403);
            exit('Accès refusé');
        }
        if (!$ballot->isOpen()) {
            redirect('/', 'Le vote est clos, vous ne pouvez plus modifier vos votes.');
        }
        $ballot->clearVotesFor($user['id']);
        redirect('/', 'Tous vos votes ont été effacés.');

    case 'GET /resultats':
        if ($user !== null) {
            header('Cache-Control: private, no-store');
        }
        render('results', [
            'open' => $ballot->isOpen(),
            'films' => $films,
            'votes' => $user ? $ballot->votesOf($user['id']) : [],
        ]);

    case 'GET /api/resultats':
        $open = $ballot->isOpen();
        if ($open && !$isAdmin) {
            json(['error' => 'les résultats seront visibles à la clôture du vote'], 403);
        }
        $results = ['open' => $open, 'voters' => $ballot->voterCount(), 'awards' => Ballot::AWARDS, 'films' => $ballot->results()];
        if ($isAdmin) {
            header('Cache-Control: private, no-store');
            $results['voterAwards'] = $ballot->voterAwards();
        }
        json($results);

    case 'POST /admin/statut':
        if (!$isAdmin || !checkCsrf((string)($_POST['csrf'] ?? ''))) {
            http_response_code(403);
            exit('Accès refusé');
        }
        $ballot->setOpen(($_POST['open'] ?? '') === '1');
        redirect('/resultats');

    case 'POST /admin/effacer-votes':
        if (!$isAdmin || !checkCsrf((string)($_POST['csrf'] ?? ''))) {
            http_response_code(403);
            exit('Accès refusé');
        }
        $ballot->clearVotes();
        redirect('/resultats', 'Tous les votes ont été effacés.');

    default:
        http_response_code(404);
        render('not_found');
}
