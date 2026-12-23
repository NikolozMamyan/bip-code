<?php

namespace App\Command;

use App\Entity\Level;
use App\Repository\UserRepository;
use App\Service\BadgeService;
use App\Service\CourseService;
use App\Repository\LevelRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;

/** Charge (ou met à jour) les niveaux depuis content/*.json. Sans risque à relancer : la progression est conservée. */
#[AsCommand(name: 'app:content:load', description: 'Charge les niveaux depuis le dossier content/')]
final class LoadContentCommand extends Command
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly LevelRepository $levels,
        private readonly UserRepository $users,
        private readonly BadgeService $badges,
        private readonly CourseService $courses,
        private readonly string $contentDir,
    ) {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        // Avant de changer les niveaux : les badges déjà gagnés deviennent acquis (un niveau ajouté ne les retire plus)
        foreach ($this->users->findAll() as $user) {
            $this->badges->secure($user);
        }
        foreach (glob($this->contentDir.'/*.json') ?: [] as $file) {
            $data = json_decode((string) file_get_contents($file), true, flags: \JSON_THROW_ON_ERROR);
            $track = $data['track'];
            // Libère les positions pour éviter les conflits d'unicité pendant un réordonnancement
            foreach ($this->levels->findTrack($track) as $i => $existing) {
                $existing->update($track, 1000 + $i, $existing->getOptimalBlocks(), $existing->getMaxBlocks(), $existing->getDefinition(), $existing->getContent());
            }
            $this->em->flush();

            foreach ($data['levels'] as $i => $row) {
                $level = $this->levels->findOneBy(['slug' => $row['slug']]) ?? new Level($row['slug']);
                $level->update($track, $i + 1, $row['optimalBlocks'], $row['maxBlocks'] ?? null, $row['definition'], $row['content']);
                $this->em->persist($level);
            }
            $this->em->flush();
            $io->writeln(sprintf('%s : %d niveau(x) chargé(s) depuis %s', $track, \count($data['levels']), basename($file)));
        }
        $io->writeln(sprintf('parcours : %d mission(s) chargée(s)', $this->courses->sync()));
        $io->success('Contenu à jour.');

        return Command::SUCCESS;
    }
}
