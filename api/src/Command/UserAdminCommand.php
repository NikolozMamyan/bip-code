<?php

namespace App\Command;

use App\Entity\User;
use App\Repository\UserRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputArgument;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

/**
 * Donne (ou retire) le rôle admin : tous les niveaux ouverts pour les tester, absent du classement.
 * Si l'e-mail n'existe pas encore, le compte est créé (le mot de passe est demandé sans être affiché).
 */
#[AsCommand(name: 'app:user:admin', description: 'Crée ou promeut un compte admin (tous les niveaux ouverts)')]
final class UserAdminCommand extends Command
{
    public function __construct(
        private readonly UserRepository $users,
        private readonly EntityManagerInterface $em,
        private readonly UserPasswordHasherInterface $hasher,
    ) {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this
            ->addArgument('email', InputArgument::REQUIRED, 'E-mail du compte')
            ->addOption('revoke', null, InputOption::VALUE_NONE, 'Retire le rôle admin');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $email = mb_strtolower(trim((string) $input->getArgument('email')));
        if (!filter_var($email, \FILTER_VALIDATE_EMAIL)) {
            $io->error('E-mail invalide.');

            return Command::INVALID;
        }

        $user = $this->users->findOneByEmail($email);
        if ($input->getOption('revoke')) {
            if (!$user) {
                $io->error('Aucun compte avec cet e-mail.');

                return Command::FAILURE;
            }
            $user->setAdmin(false);
            $this->em->flush();
            $io->success(sprintf('%s n\'est plus admin.', $user->getDisplayName()));

            return Command::SUCCESS;
        }

        if (!$user) {
            $name = (string) $io->ask('Pseudo', 'Admin', static function (?string $v): string {
                $v = trim((string) $v);
                if (mb_strlen($v) < 3 || mb_strlen($v) > 24) {
                    throw new \RuntimeException('Entre 3 et 24 caractères.');
                }

                return $v;
            });
            $password = (string) $io->askHidden('Mot de passe (8 caractères minimum)', static function (?string $v): string {
                if (mb_strlen((string) $v) < 8) {
                    throw new \RuntimeException('8 caractères minimum.');
                }

                return (string) $v;
            });
            $user = new User($name);
            $user->register($email, $this->hasher->hashPassword($user, $password), $name);
            $this->em->persist($user);
        }

        $user->setAdmin(true);
        $this->em->flush();
        $io->success(sprintf('%s (%s) est admin : tous les niveaux sont ouverts. Reconnecte-toi dans le jeu si tu l\'étais déjà.', $user->getDisplayName(), $email));

        return Command::SUCCESS;
    }
}
