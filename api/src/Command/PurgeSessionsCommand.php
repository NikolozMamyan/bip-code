<?php

namespace App\Command;

use App\Repository\AuthSessionRepository;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

/** À lancer chaque jour (cron) : supprime les sessions dont le refresh token a expiré. */
#[AsCommand(name: 'app:sessions:purge', description: 'Supprime les sessions expirées')]
final class PurgeSessionsCommand extends Command
{
    public function __construct(private readonly AuthSessionRepository $sessions)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $output->writeln(sprintf('%d session(s) supprimée(s).', $this->sessions->deleteExpired()));

        return Command::SUCCESS;
    }
}
