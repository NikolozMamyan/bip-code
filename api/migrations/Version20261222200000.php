<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261222200000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return "Alertes de jeu par e-mail : accord (user.alerts_opt_in_at, repris de l'accord aux e-mails) et date d'amitié (friendship.accepted_at), additif";
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE `user` ADD alerts_opt_in_at DATETIME DEFAULT NULL');
        $this->addSql('UPDATE `user` SET alerts_opt_in_at = news_opt_in_at WHERE news_opt_in_at IS NOT NULL');
        $this->addSql('ALTER TABLE friendship ADD accepted_at DATETIME DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE `user` DROP alerts_opt_in_at');
        $this->addSql('ALTER TABLE friendship DROP accepted_at');
    }
}
