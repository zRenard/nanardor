<div class="toolbar">
    <h1><?= $open ? 'À vous de juger' : 'Le vote est clos' ?></h1>
    <?php if ($open): ?>
        <p>Choisissez un award, une note, ou les deux. Tout est enregistré automatiquement, et vous pouvez ignorer les films que vous n'avez pas vus.</p>
        <p>Chaque award peut être donné à <?= NanardiVote\Ballot::MAX_PER_AWARD ?> films au maximum. Cliquez sur un award pour voir à quels films vous l'avez donné.</p>
        <?php $given = array_count_values(array_filter(array_column($votes, 'award'))); ?>
        <ul class="quota" data-max="<?= NanardiVote\Ballot::MAX_PER_AWARD ?>">
            <?php foreach (NanardiVote\Ballot::AWARDS as $key => $award): $count = $given[$key] ?? 0; ?>
                <li><button type="button" class="chip award-<?= e($key) ?><?= $count >= NanardiVote\Ballot::MAX_PER_AWARD ? ' full' : '' ?>" data-award="<?= e($key) ?>" aria-pressed="false"><span aria-hidden="true"><?= $award['icon'] ?></span> <?= e($award['label']) ?> <strong><?= $count ?></strong>/<?= NanardiVote\Ballot::MAX_PER_AWARD ?></button></li>
            <?php endforeach ?>
        </ul>
        <button class="button danger" type="button" id="clear-my-votes-button">Effacer tous mes votes</button>
        <dialog id="clear-my-votes-dialog" aria-labelledby="clear-my-votes-title">
            <h2 id="clear-my-votes-title">Effacer tous vos votes ?</h2>
            <p>Cette action supprimera vos votes pour tous les films. Les votes des autres participants ne seront pas modifiés.</p>
            <div class="dialog-actions">
                <form method="dialog">
                    <button class="button button-secondary">Annuler</button>
                </form>
                <form method="post" action="<?= e($basePath) ?>/vote/effacer">
                    <input type="hidden" name="csrf" value="<?= e($_SESSION['csrf']) ?>">
                    <button class="button danger">Confirmer l’effacement</button>
                </form>
            </div>
        </dialog>
    <?php else: ?>
        <p>Voici vos votes. <a href="<?= e($basePath) ?>/resultats">Voir le palmarès</a></p>
    <?php endif ?>
    <div class="progress-line">
        <progress id="progress" max="<?= count($films) ?>" value="0" aria-labelledby="progress-text"></progress>
        <span id="progress-text"></span>
        <label><input type="checkbox" id="only-missing" autocomplete="off"> Seulement les films sans vote</label>
    </div>
    <div class="sort-line">
        <label for="sort-films">Trier les films :</label>
        <select id="sort-films" autocomplete="off">
            <option value="original">Ordre initial</option>
            <option value="name">Nom (A à Z)</option>
            <option value="date-desc">Date de visionnage (plus récente d’abord)</option>
            <option value="date-asc" selected>Date de visionnage (plus ancienne d’abord)</option>
            <option value="rating-desc">Ma note (plus élevée d’abord)</option>
            <option value="rating-asc">Ma note (plus basse d’abord)</option>
        </select>
    </div>
</div>
<p id="all-done" class="notice" hidden>Vous avez voté pour tous les films. Merci !</p>
<div class="cards">
    <?php foreach ($films as $film): $vote = $votes[$film['id']] ?? ['award' => null, 'rating' => null]; ?>
        <form class="card" data-film="<?= e($film['id']) ?>" data-title="<?= e($film['title']) ?>" data-date="<?= e($film['date'] ?? '') ?>" aria-label="<?= e($film['title']) ?>" autocomplete="off">
            <?php if ($film['poster']): ?>
                <a class="poster" href="<?= e(nanardiUrl($film['id'])) ?>" target="_blank" rel="noopener" title="Voir sur le site du Nanardi"><img src="<?= e($basePath) ?>/assets/posters/<?= e($film['id']) ?>.webp" alt="<?= e($film['title']) ?> sur le site du Nanardi" width="360" height="540" loading="lazy"></a>
            <?php endif ?>
            <div class="card-body">
                <h2><?= e($film['title']) ?></h2>
                <p class="small"><?= e($film['year']) ?><?php if ($film['date']): ?>, vu le <?= e(date('d/m/Y', strtotime($film['date']))) ?><?php endif ?>
                    · <a href="https://www.imdb.com/fr/title/<?= e($film['id']) ?>" target="_blank" rel="noopener">IMDb</a></p>
                <?php if ($film['comment']): ?><p class="small comment"><?= e($film['comment']) ?></p><?php endif ?>
                <fieldset class="awards" <?= $open ? '' : 'disabled' ?>>
                    <legend>Award</legend>
                    <?php foreach (NanardiVote\Ballot::AWARDS as $key => $award): ?>
                        <label class="award award-<?= e($key) ?>">
                            <input type="radio" name="award" value="<?= e($key) ?>" <?= $vote['award'] === $key ? 'checked' : '' ?>>
                            <span aria-hidden="true"><?= $award['icon'] ?></span> <?= e($award['label']) ?>
                        </label>
                    <?php endforeach ?>
                </fieldset>
                <fieldset class="stars" <?= $open ? '' : 'disabled' ?>>
                    <legend>Note <output></output></legend>
                    <?php for ($i = 1; $i <= 10; $i++): ?>
                        <label><input type="radio" name="rating" value="<?= $i ?>" aria-label="<?= $i ?> sur 10" <?= $vote['rating'] === $i ? 'checked' : '' ?>><span aria-hidden="true">★</span></label>
                    <?php endfor ?>
                </fieldset>
                <div class="card-foot">
                    <span class="status small" role="status"></span>
                    <?php if ($open): ?><button type="button" class="clear" hidden>Effacer mon vote</button><?php endif ?>
                </div>
            </div>
        </form>
    <?php endforeach ?>
</div>
<script src="<?= e(asset('vote.js')) ?>" defer></script>
