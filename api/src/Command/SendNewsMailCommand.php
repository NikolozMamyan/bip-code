<?php

namespace App\Command;

use App\Service\FeatureFlags;
use App\Service\NewsMail;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;

/** À lancer toutes les heures (cron) : n'envoie qu'entre 17 h et 19 h, heure de Paris, et seulement si l'interrupteur « emails » est allumé. */
#[AsCommand(name: 'app:mail:send', description: "Envoie les e-mails d'animation dus (rappels, monde terminé)")]
final class SendNewsMailCommand extends Command
{
    public function __construct(private readonly NewsMail $news, private readonly FeatureFlags $flags)
    {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addOption('any-hour', null, InputOption::VALUE_NONE, "Envoyer tout de suite, sans attendre 17 h");
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $hour = (int) (new \DateTimeImmutable('now', new \DateTimeZone('Europe/Paris')))->format('G');
        if (!$this->flags->isOn('emails') || (!$input->getOption('any-hour') && ($hour < 17 || $hour >= 19))) {
            $output->writeln('Rien à envoyer à cette heure-ci.');

            return Command::SUCCESS;
        }
        $sent = $this->news->sendDue(new \DateTimeImmutable());
        $output->writeln(sprintf('%d e-mail(s) envoyé(s)%s.', array_sum($sent), $sent ? ' : '.http_build_query($sent, '', ', ') : ''));

        return Command::SUCCESS;
    }
}
