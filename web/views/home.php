<section class="hero">
    <h1>Quel nanar mérite quel Nanardor 2026 ?</h1>
    <?php if ($open): ?>
        <p><?= count($films) ?> films de 2026 attendent leur verdict. Donnez-leur un award et une note : le palmarès sera révélé à la clôture.</p>
        <a class="button discord" href="<?= e($basePath) ?>/login">Se connecter avec Discord</a>
        <p class="small">Seuls votre identifiant et votre nom Discord sont conservés, avec vos votes.</p>
    <?php else: ?>
        <p>Le vote est clos, les résultats sont tombés.</p>
        <a class="button" href="<?= e($basePath) ?>/resultats">Voir le palmarès</a>
    <?php endif ?>
</section>
<ul class="wall">
    <?php foreach ($films as $film): ?>
        <li>
            <?php if ($film['poster']): ?>
                <a href="<?= e(nanardiUrl($film['id'])) ?>" target="_blank" rel="noopener"><img src="<?= e($basePath) ?>/assets/posters/<?= e($film['id']) ?>.webp" alt="<?= e($film['title']) ?>" title="<?= e($film['title']) ?>" width="360" height="540" loading="lazy"></a>
            <?php else: ?><a href="<?= e(nanardiUrl($film['id'])) ?>" target="_blank" rel="noopener"><?= e($film['title']) ?></a><?php endif ?>
        </li>
    <?php endforeach ?>
</ul>
