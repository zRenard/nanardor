<?php
declare(strict_types=1);

namespace NanardiVote;

use PDO;

/** Le scrutin : votants, votes, ouverture et dépouillement. */
class Ballot
{
    public const AWARDS = [
        'or' => ['icon' => '⭐', 'label' => "Ninja d'Or"],
        'cringe' => ['icon' => '😬', 'label' => 'Cringe'],
        'kong' => ['icon' => '🦧', 'label' => 'Un petit truc en plus'],
        'jaquette' => ['icon' => '🎬', 'label' => 'CarJaquette'],
        'nanarvet' => ['icon' => '💀', 'label' => 'Nanarvet'],
    ];

    /** Nombre maximum de films auxquels une personne peut donner un même award. */
    public const MAX_PER_AWARD = 3;

    /** @param array<int, array> $films */
    public function __construct(private PDO $pdo, private array $films)
    {
    }

    public function isOpen(): bool
    {
        return $this->pdo->query("SELECT value FROM nanardvote_settings WHERE name = 'open'")->fetchColumn() === '1';
    }

    public function setOpen(bool $open): void
    {
        $this->pdo->prepare("REPLACE INTO nanardvote_settings (name, value) VALUES ('open', ?)")->execute([$open ? '1' : '0']);
    }

    public function clearVotes(): void
    {
        $this->pdo->exec('DELETE FROM nanardvote_votes');
    }

    public function clearVotesFor(int $userId): void
    {
        $this->pdo->prepare('DELETE FROM nanardvote_votes WHERE user_id = ?')->execute([$userId]);
    }

    public function registerUser(string $discordId, string $name): int
    {
        $this->pdo->prepare(
            'INSERT INTO nanardvote_users (discord_id, name) VALUES (?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name)'
        )->execute([$discordId, $name]);
        $stmt = $this->pdo->prepare('SELECT id FROM nanardvote_users WHERE discord_id = ?');
        $stmt->execute([$discordId]);
        return (int)$stmt->fetchColumn();
    }

    /** Retourne un message d'erreur, ou null si le vote est valide. */
    public function validate(mixed $film, mixed $award, mixed $rating): ?string
    {
        if (!is_string($film) || !in_array($film, array_column($this->films, 'id'), true)) {
            return 'film inconnu';
        }
        if ($award !== null && (!is_string($award) || !isset(self::AWARDS[$award]))) {
            return 'award inconnu';
        }
        if ($rating !== null && (!is_int($rating) || $rating < 1 || $rating > 10)) {
            return 'la note doit être un entier de 1 à 10';
        }
        return null;
    }

    /** Enregistre le vote, ou retourne un message d'erreur si l'award a atteint sa limite. */
    public function save(int $userId, string $film, ?string $award, ?int $rating): ?string
    {
        if ($award === null && $rating === null) {
            $this->pdo->prepare('DELETE FROM nanardvote_votes WHERE user_id = ? AND film_id = ?')->execute([$userId, $film]);
            return null;
        }

        // Le verrou sur le votant sérialise ses votes simultanés, pour que la limite tienne.
        $this->pdo->beginTransaction();
        try {
            $this->pdo->prepare('SELECT id FROM nanardvote_users WHERE id = ? FOR UPDATE')->execute([$userId]);
            if ($award !== null) {
                $stmt = $this->pdo->prepare(
                    'SELECT COUNT(*) FROM nanardvote_votes WHERE user_id = ? AND award = ? AND film_id <> ?'
                );
                $stmt->execute([$userId, $award, $film]);
                if ((int)$stmt->fetchColumn() >= self::MAX_PER_AWARD) {
                    $this->pdo->rollBack();
                    return sprintf(
                        '« %s » est déjà donné à %d films, retirez-le d\'un autre film d\'abord',
                        self::AWARDS[$award]['label'],
                        self::MAX_PER_AWARD
                    );
                }
            }
            $this->pdo->prepare(
                'INSERT INTO nanardvote_votes (user_id, film_id, award, rating) VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE award = VALUES(award), rating = VALUES(rating)'
            )->execute([$userId, $film, $award, $rating]);
            $this->pdo->commit();
            return null;
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }
    }

    /** @return array<string, array{award: ?string, rating: ?int}> votes indexés par film */
    public function votesOf(int $userId): array
    {
        $stmt = $this->pdo->prepare('SELECT film_id, award, rating FROM nanardvote_votes WHERE user_id = ?');
        $stmt->execute([$userId]);
        return $stmt->fetchAll(PDO::FETCH_UNIQUE | PDO::FETCH_ASSOC);
    }

    public function voterCount(): int
    {
        return (int)$this->pdo->query('SELECT COUNT(DISTINCT user_id) FROM nanardvote_votes')->fetchColumn();
    }

    /** @return array<int, array{name: string, awards: object}> */
    public function voterAwards(): array
    {
        $voters = [];
        foreach ($this->pdo->query(
            'SELECT u.id, u.name, v.award, v.film_id, v.rating
             FROM nanardvote_users u JOIN nanardvote_votes v ON v.user_id = u.id
             ORDER BY u.name, u.id, v.rating DESC, v.film_id'
        ) as $row) {
            $id = $row['id'];
            $voters[$id] ??= ['name' => $row['name'], 'awards' => []];
            if ($row['award'] !== null) {
                $voters[$id]['awards'][$row['award']] ??= [
                    'film' => $row['film_id'],
                    'rating' => $row['rating'] === null ? null : (int)$row['rating'],
                ];
            }
        }
        return array_map(
            fn (array $voter): array => ['name' => $voter['name'], 'awards' => (object)$voter['awards']],
            array_values($voters)
        );
    }

    /** Films classés par moyenne décroissante, avec le ou les awards en tête (plusieurs si ex æquo). */
    public function results(): array
    {
        $empty = ['awards' => [], 'ratings' => 0, 'total' => 0];
        $tally = [];
        foreach ($this->pdo->query(
            'SELECT film_id, award, COUNT(*) AS votes, COUNT(rating) AS ratings, SUM(rating) AS total
             FROM nanardvote_votes GROUP BY film_id, award'
        ) as $row) {
            $film = $tally[$row['film_id']] ?? $empty;
            if ($row['award'] !== null) {
                $film['awards'][$row['award']] = (int)$row['votes'];
            }
            $film['ratings'] += (int)$row['ratings'];
            $film['total'] += (int)$row['total'];
            $tally[$row['film_id']] = $film;
        }

        $results = [];
        foreach ($this->films as $film) {
            $count = $tally[$film['id']] ?? $empty;
            $results[] = $film + [
                'awards' => (object)$count['awards'],
                'winners' => $count['awards'] ? array_keys($count['awards'], max($count['awards']), true) : [],
                'ratings' => $count['ratings'],
                'average' => $count['ratings'] ? round($count['total'] / $count['ratings'], 2) : null,
            ];
        }
        usort($results, fn (array $a, array $b): int => [$b['average'], $b['ratings']] <=> [$a['average'], $a['ratings']]);
        return $results;
    }
}
