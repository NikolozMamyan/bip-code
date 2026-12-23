<?php

namespace App\Command;

use Doctrine\DBAL\Connection;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

/**
 * À lancer chaque semaine (cron) : missions Infinite jamais réussies de plus de 30 jours et événements de plus de 400 jours.
 * Retire aussi les visiteurs robots (aucun geste, aucun compte) pas revus depuis 30 jours.
 * Et toute visite de plus de 25 mois. Ne touche jamais à une mission réussie, à un défi du jour, ni à une série Survie.
 */
#[AsCommand(name: 'app:game:purge', description: 'Supprime les missions générées abandonnées et les vieux événements')]
final class PurgeGameDataCommand extends Command
{
    public function __construct(private readonly Connection $db)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $ago = static fn (int $days) => (new \DateTimeImmutable("-$days days"))->format('Y-m-d H:i:s');
        $puzzles = $this->db->executeStatement(<<<'SQL'
            DELETE p FROM puzzle p
            LEFT JOIN puzzle_result r ON r.puzzle_id = p.id
            LEFT JOIN survival_run s ON s.current_id = p.id
            WHERE p.source = 'infinite' AND p.created_at < ? AND r.id IS NULL AND s.id IS NULL
              AND NOT EXISTS (SELECT 1 FROM duel d WHERE JSON_CONTAINS(d.puzzles, CAST(p.id AS CHAR)))
            SQL, [$ago(30)]);
        $events = $this->db->executeStatement('DELETE FROM game_event WHERE created_at < ?', [$ago(400)]);
        $bots = $this->db->executeStatement('DELETE FROM visit WHERE human = 0 AND user_id IS NULL AND mark IS NULL AND last_seen_at < ?', [$ago(30)]);
        // Durée annoncée dans la page Confidentialité
        $visits = $this->db->executeStatement('DELETE FROM visit WHERE last_seen_at < ?', [(new \DateTimeImmutable('-25 months'))->format('Y-m-d H:i:s')]);
        $output->writeln("$puzzles mission(s), $events événement(s), $bots visite(s) de robots et $visits visite(s) de plus de 25 mois supprimés.");

        return Command::SUCCESS;
    }
}
