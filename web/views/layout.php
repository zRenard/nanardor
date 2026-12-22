<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf" content="<?= e($_SESSION['csrf']) ?>">
    <meta name="base" content="<?= e($basePath) ?>">
    <meta name="nanardi" content="<?= e(NANARDI_URL) ?>">
    <title>Nanardor 2026 : le vote</title>
    <link rel="icon" href="<?= e(asset('fav.png')) ?>" type="image/png">
    <link rel="stylesheet" href="<?= e(asset('app.css')) ?>">
</head>
<body>
<header class="top">
    <a class="brand" href="<?= e($basePath) ?>/"><img src="<?= e($basePath) ?>/assets/nanardi.png" alt="Nanardi"> <span> Nanardor 2026</span></a>
    <nav>
        <?php if ($user): ?><a href="<?= e($basePath) ?>/">Voter</a><?php endif ?>
        <a href="<?= e($basePath) ?>/resultats">Résultats</a>
        <?php if ($user): ?>
            <form method="post" action="<?= e($basePath) ?>/logout">
                <input type="hidden" name="csrf" value="<?= e($_SESSION['csrf']) ?>">
                <span class="who"><?= e($user['name']) ?></span>
                <button>Déconnexion</button>
            </form>
        <?php else: ?>
            <a href="<?= e($basePath) ?>/login">Connexion</a>
        <?php endif ?>
    </nav>
</header>
<main>
    <?php if ($flash): ?><p class="notice" role="alert"><?= e($flash) ?></p><?php endif ?>
    <?php require __DIR__ . "/$view.php" ?>
</main>
</body>
</html>
