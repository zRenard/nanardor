<div class="toolbar">
    <h1><?= $open ? 'Résultats' : 'Le palmarès' ?></h1>
    <?php if ($isAdmin): ?>
        <?php if ($open): ?><p>Résultats provisoires, visibles des admins seulement et mis à jour en direct.</p><?php endif ?>
        <?php if ($open): ?>
            <button class="button" type="button" id="close-ballot-button">Clore le vote et publier le palmarès</button>
            <dialog id="close-ballot-dialog" aria-labelledby="close-ballot-title">
                <h2 id="close-ballot-title">Clore le vote ?</h2>
                <p>Le palmarès sera publié et les participants ne pourront plus modifier leurs votes.</p>
                <div class="dialog-actions">
                    <form method="dialog">
                        <button class="button button-secondary">Annuler</button>
                    </form>
                    <form method="post" action="<?= e($basePath) ?>/admin/statut" id="status-form">
                        <input type="hidden" name="csrf" value="<?= e($_SESSION['csrf']) ?>">
                        <input type="hidden" name="open" value="0">
                        <button class="button danger">Confirmer la clôture</button>
                    </form>
                </div>
            </dialog>
        <?php else: ?>
            <form method="post" action="<?= e($basePath) ?>/admin/statut" id="status-form">
                <input type="hidden" name="csrf" value="<?= e($_SESSION['csrf']) ?>">
                <input type="hidden" name="open" value="1">
                <button class="button">Rouvrir le vote</button>
            </form>
        <?php endif ?>
        <button class="button danger" type="button" id="delete-votes-button">Effacer tous les votes</button>
        <dialog id="delete-votes-dialog" aria-labelledby="delete-votes-title">
            <h2 id="delete-votes-title">Effacer tous les votes ?</h2>
            <p>Cette action supprimera définitivement les votes de tous les participants et ne peut pas être annulée.</p>
            <div class="dialog-actions">
                <form method="dialog">
                    <button class="button button-secondary">Annuler</button>
                </form>
                <form method="post" action="<?= e($basePath) ?>/admin/effacer-votes">
                    <input type="hidden" name="csrf" value="<?= e($_SESSION['csrf']) ?>">
                    <button class="button danger">Confirmer l’effacement</button>
                </form>
            </div>
        </dialog>
        <script src="<?= e(asset('admin.js')) ?>" defer></script>
    <?php endif ?>
</div>
<?php if ($open && !$isAdmin): ?>
    <p class="notice">Le vote est encore ouvert. Le palmarès sera révélé ici à la clôture.</p>
<?php else: ?>
    <p id="voters"></p>
    <div class="results-switch" role="group" aria-label="Affichage des résultats">
        <button type="button" data-results-view="podium" aria-pressed="true">Podium seulement</button>
        <button type="button" data-results-view="complete" aria-pressed="false">Classement complet</button>
    </div>
    <div id="palmares"></div>
<?php endif ?>
<?php if ($user): ?>
    <?php $awardVotes = array_filter($votes, fn (array $vote): bool => $vote['award'] !== null); ?>
    <section class="personal-votes-section" id="my-votes" aria-labelledby="my-votes-title">
        <h2 id="my-votes-title">Mes votes (<?= count($awardVotes) ?>)</h2>
        <?php if (!$awardVotes): ?>
            <p class="notice"><?= $votes ? "Vous n'avez pas encore attribué d'award." : "Vous n'avez pas encore voté." ?></p>
        <?php else: ?>
            <?php
            $filmsById = array_column($films, null, 'id');
            $groups = [];
            foreach (NanardiVote\Ballot::AWARDS as $key => $award) {
                $groups[$key] = ['title' => $award['icon'] . ' ' . $award['label'], 'class' => 'award-' . $key, 'votes' => []];
            }
            foreach ($awardVotes as $filmId => $vote) {
                $key = $vote['award'];
                $groups[$key] ??= [
                    'title' => "Award inconnu ($key)",
                    'class' => 'personal-votes-unknown',
                    'votes' => [],
                ];
                $groups[$key]['votes'][$filmId] = $vote;
            }
            ?>
            <div class="personal-votes">
                <?php foreach ($groups as $group): ?>
                    <div class="palmares-group <?= e($group['class']) ?>">
                        <h3><?= e($group['title']) ?></h3>
                        <?php if (!$group['votes']): ?>
                            <p class="small">Aucun film</p>
                        <?php else: ?>
                            <ul>
                                <?php foreach ($group['votes'] as $filmId => $vote): $film = $filmsById[$filmId] ?? null; ?>
                                    <li data-film="<?= e($filmId) ?>">
                                        <?php if ($film && $film['poster']): ?>
                                            <a class="poster" href="<?= e(nanardiUrl($filmId)) ?>" target="_blank" rel="noopener" title="Voir sur le site du Nanardi"><img src="<?= e($basePath) ?>/assets/posters/<?= e($filmId) ?>.webp" alt="<?= e($film['title']) ?> sur le site du Nanardi" width="40" height="60" loading="lazy"></a>
                                        <?php endif ?>
                                        <span><strong><?= e($film['title'] ?? "Film indisponible ($filmId)") ?></strong><br><?= $vote['rating'] === null ? 'Non noté' : e($vote['rating']) . '/10' ?></span>
                                    </li>
                                <?php endforeach ?>
                            </ul>
                        <?php endif ?>
                    </div>
                <?php endforeach ?>
            </div>
        <?php endif ?>
    </section>
<?php endif ?>
<?php if (!$open || $isAdmin): ?>
    <h2>Classement par note</h2>
    <ol id="ranking"></ol>
    <?php if ($isAdmin): ?>
        <details class="voter-awards-panel">
            <summary>Votes par participant (<span id="voter-awards-count">chargement…</span>)</summary>
            <p>Pour chaque award : film ayant la meilleure note personnelle. À égalité ou sans note, le premier par identifiant est affiché.</p>
            <div id="voter-awards"></div>
        </details>
    <?php endif ?>
    <script src="<?= e(asset('results.js')) ?>" defer></script>
<?php endif ?>
