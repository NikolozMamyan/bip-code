<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261222121500 extends AbstractMigration
{
    public function getDescription(): string
    {
        return "E-mails d'animation : maximum par semaine promis à chaque joueur (user.news_per_week, additif ; 2 pour les accords déjà donnés)";
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE `user` ADD news_per_week SMALLINT DEFAULT 2 NOT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE `user` DROP news_per_week');
    }
}
